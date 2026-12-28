use crate::model::{fmt_dt, TimeRange};
use crate::parse::parse_range;
use crate::stopwatch;
use crate::store::Store;
use anyhow::{bail, Result};
use serde::Serialize;
use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};
use tokio::sync::watch;

#[derive(Serialize, PartialEq)]
struct TaskSnapshot {
    name: String,
    entries: Vec<[String; 2]>,
    error: Option<String>,
}

#[derive(Serialize, PartialEq)]
struct Snapshot {
    tasks: Vec<TaskSnapshot>,
    running: BTreeMap<String, String>,
    error: Option<String>,
}

pub struct App {
    store: Store,
    running: Mutex<BTreeMap<String, TimeRange>>,
    snapshot: watch::Sender<Arc<String>>,
}

impl App {
    pub fn new(store: Store) -> Arc<Self> {
        let (snapshot, _) = watch::channel(Arc::new(String::new()));
        let app = Arc::new(Self { store, running: Mutex::new(BTreeMap::new()), snapshot });
        app.refresh();
        app
    }

    pub fn subscribe(&self) -> watch::Receiver<Arc<String>> {
        self.snapshot.subscribe()
    }

    pub fn current(&self) -> Arc<String> {
        self.snapshot.borrow().clone()
    }

    pub fn refresh(&self) {
        let json = serde_json::to_string(&self.build_snapshot()).expect("snapshot serializes");
        self.snapshot.send_if_modified(|current| {
            if **current == json {
                return false;
            }
            *current = Arc::new(json);
            true
        });
    }

    fn build_snapshot(&self) -> Snapshot {
        let running = self
            .running
            .lock()
            .unwrap()
            .iter()
            .map(|(task, range)| (task.clone(), fmt_dt(range.from)))
            .collect();
        let (tasks, error) = match self.store.list_tasks() {
            Ok(names) => (names.into_iter().map(|name| self.task_snapshot(name)).collect(), None),
            Err(e) => (Vec::new(), Some(format!("{e:#}"))),
        };
        Snapshot { tasks, running, error }
    }

    fn task_snapshot(&self, name: String) -> TaskSnapshot {
        match self.store.load(&name) {
            Ok(entries) => TaskSnapshot {
                entries: entries.iter().map(|r| [fmt_dt(r.from), fmt_dt(r.to)]).collect(),
                name,
                error: None,
            },
            Err(e) => TaskSnapshot { name, entries: Vec::new(), error: Some(format!("{e:#}")) },
        }
    }

    fn mutate<T>(&self, f: impl FnOnce(&Store, &mut BTreeMap<String, TimeRange>) -> Result<T>) -> Result<T> {
        let result = f(&self.store, &mut self.running.lock().unwrap());
        self.refresh();
        result
    }

    pub fn create(&self, task: &str) -> Result<()> {
        self.mutate(|store, _| store.create_task(task.trim()))
    }

    pub fn add(&self, task: &str, from: &str, to: &str) -> Result<TimeRange> {
        self.mutate(|store, _| {
            let range = parse_range(from, to.trim())?;
            store.append_checked(task, range)?;
            Ok(range)
        })
    }

    pub fn start(&self, task: &str) -> Result<TimeRange> {
        self.mutate(|store, running| {
            if running.contains_key(task) {
                bail!("stopwatch already running on '{}'", task);
            }
            let open = stopwatch::open(store, task)?;
            running.insert(task.to_string(), open);
            Ok(open)
        })
    }

    pub fn stop(&self, task: &str) -> Result<TimeRange> {
        self.mutate(|store, running| {
            let Some(open) = running.remove(task) else {
                bail!("no stopwatch running on '{}'", task);
            };
            stopwatch::close(store, task, open)
        })
    }

    pub fn tick(&self) {
        let _ = self.mutate(|store, running| {
            for (task, open) in running.clone() {
                match stopwatch::tick(store, &task, open) {
                    Ok(updated) => {
                        running.insert(task, updated);
                    }
                    Err(e) => {
                        eprintln!("stopping stopwatch on '{task}': {e:#}");
                        running.remove(&task);
                    }
                }
            }
            Ok(())
        });
    }

    pub fn stop_all(&self) {
        let _ = self.mutate(|store, running| {
            for (task, open) in std::mem::take(running) {
                if let Err(e) = stopwatch::close(store, &task, open) {
                    eprintln!("closing stopwatch on '{task}': {e:#}");
                }
            }
            Ok(())
        });
    }
}
