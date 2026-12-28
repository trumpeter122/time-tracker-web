use crate::model::TimeRange;
use crate::store::Store;
use anyhow::Result;
use chrono::{Duration, Local, NaiveDateTime, Timelike};

fn current_minute() -> NaiveDateTime {
    let now = Local::now().naive_local();
    now.with_second(0).unwrap().with_nanosecond(0).unwrap()
}

pub fn open(store: &Store, task: &str) -> Result<TimeRange> {
    let from = current_minute();
    let range = TimeRange::new(from, from + Duration::minutes(1))?;
    store.append_checked(task, range)?;
    Ok(range)
}

pub fn tick(store: &Store, task: &str, open: TimeRange) -> Result<TimeRange> {
    let to = current_minute() + Duration::minutes(1);
    if to == open.to {
        return Ok(open);
    }
    let range = TimeRange::new(open.from, to)?;
    store.replace(task, open, range)?;
    Ok(range)
}

pub fn close(store: &Store, task: &str, open: TimeRange) -> Result<TimeRange> {
    let to = current_minute().max(open.from + Duration::minutes(1));
    let range = TimeRange::new(open.from, to)?;
    store.replace(task, open, range)?;
    Ok(range)
}
