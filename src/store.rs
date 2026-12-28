use crate::model::{fmt_dt, parse_dt, TimeRange};
use anyhow::{bail, Context, Result};
use std::fs;
use std::path::PathBuf;

const HEADER: &str = "from,to";

fn validate_task_name(task: &str) -> Result<()> {
    if task.is_empty() {
        bail!("task name must not be empty");
    }
    if task.contains('/') || task.contains('\\') || task == "." || task == ".." {
        bail!("invalid task name '{}': must not contain path separators or be '.'/'..'", task);
    }
    Ok(())
}

fn find_overlap(entries: &[TimeRange]) -> Option<(TimeRange, TimeRange)> {
    let mut furthest: Option<TimeRange> = None;
    for &e in entries {
        if let Some(prev) = furthest {
            if prev.overlaps(&e) {
                return Some((prev, e));
            }
        }
        furthest = Some(match furthest {
            Some(f) if f.to >= e.to => f,
            _ => e,
        });
    }
    None
}

pub struct Store {
    root: PathBuf,
}

impl Store {
    pub fn new(root: impl Into<PathBuf>) -> Self {
        Self { root: root.into() }
    }

    fn task_path(&self, task: &str) -> Result<PathBuf> {
        validate_task_name(task)?;
        Ok(self.root.join(format!("{task}.csv")))
    }

    pub fn list_tasks(&self) -> Result<Vec<String>> {
        if !self.root.exists() {
            return Ok(Vec::new());
        }
        let mut tasks: Vec<String> = fs::read_dir(&self.root)
            .with_context(|| format!("reading store dir '{}'", self.root.display()))?
            .filter_map(|entry| entry.ok())
            .filter_map(|entry| {
                let path = entry.path();
                if path.extension().and_then(|e| e.to_str()) == Some("csv") {
                    path.file_stem().and_then(|s| s.to_str()).map(String::from)
                } else {
                    None
                }
            })
            .collect();
        tasks.sort();
        Ok(tasks)
    }

    pub fn create_task(&self, task: &str) -> Result<()> {
        let path = self.task_path(task)?;
        if path.exists() {
            bail!("task '{}' already exists", task);
        }
        fs::create_dir_all(&self.root)
            .with_context(|| format!("creating store dir '{}'", self.root.display()))?;
        fs::write(path, format!("{HEADER}\n"))
            .with_context(|| format!("creating task file for '{}'", task))?;
        Ok(())
    }

    pub fn load(&self, task: &str) -> Result<Vec<TimeRange>> {
        let path = self.task_path(task)?;
        if !path.exists() {
            bail!("task '{}' does not exist", task);
        }
        let content = fs::read_to_string(path)
            .with_context(|| format!("reading task file for '{}'", task))?;
        let mut entries = Vec::new();
        for (i, line) in content.lines().enumerate() {
            if i == 0 || line.trim().is_empty() {
                continue;
            }
            let (from_s, to_s) = line
                .split_once(',')
                .ok_or_else(|| anyhow::anyhow!("malformed row in '{}': {}", task, line))?;
            entries.push(TimeRange::new(parse_dt(from_s)?, parse_dt(to_s)?)?);
        }
        entries.sort_by_key(|r| r.from);
        if let Some((a, b)) = find_overlap(&entries) {
            bail!("task '{}' has overlapping entries: {} and {}", task, a, b);
        }
        Ok(entries)
    }

    fn save(&self, task: &str, entries: &[TimeRange]) -> Result<()> {
        let mut out = String::from(HEADER);
        out.push('\n');
        for r in entries {
            out.push_str(&fmt_dt(r.from));
            out.push(',');
            out.push_str(&fmt_dt(r.to));
            out.push('\n');
        }
        fs::write(self.task_path(task)?, out)
            .with_context(|| format!("writing task file for '{}'", task))?;
        Ok(())
    }

    pub fn append_checked(&self, task: &str, range: TimeRange) -> Result<()> {
        let mut entries = self.load(task)?;
        if let Some(conflict) = entries.iter().find(|e| e.overlaps(&range)) {
            bail!(
                "range {} overlaps existing entry {} in task '{}'",
                range,
                conflict,
                task
            );
        }
        entries.push(range);
        entries.sort_by_key(|r| r.from);
        self.save(task, &entries)
    }

    pub fn replace(&self, task: &str, old: TimeRange, new: TimeRange) -> Result<()> {
        let mut entries = self.load(task)?;
        let Some(slot) = entries.iter_mut().find(|e| **e == old) else {
            bail!("entry {} no longer exists in task '{}'", old, task);
        };
        *slot = new;
        entries.sort_by_key(|r| r.from);
        if let Some((a, b)) = find_overlap(&entries) {
            bail!("range {} would overlap {} in task '{}'", a, b, task);
        }
        self.save(task, &entries)
    }
}
