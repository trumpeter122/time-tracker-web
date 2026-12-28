use anyhow::{bail, Result};
use chrono::NaiveDateTime;
use std::fmt;

pub const DATETIME_FMT: &str = "%Y-%m-%d %H:%M";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TimeRange {
    pub from: NaiveDateTime,
    pub to: NaiveDateTime,
}

impl TimeRange {
    pub fn new(from: NaiveDateTime, to: NaiveDateTime) -> Result<Self> {
        if to <= from {
            bail!("to ({}) must be after from ({})", fmt_dt(to), fmt_dt(from));
        }
        Ok(Self { from, to })
    }

    pub fn overlaps(&self, other: &TimeRange) -> bool {
        self.from < other.to && other.from < self.to
    }
}

impl fmt::Display for TimeRange {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{},{}", fmt_dt(self.from), fmt_dt(self.to))
    }
}

pub fn fmt_dt(dt: NaiveDateTime) -> String {
    dt.format(DATETIME_FMT).to_string()
}

pub fn parse_dt(s: &str) -> Result<NaiveDateTime> {
    NaiveDateTime::parse_from_str(s.trim(), DATETIME_FMT)
        .map_err(|e| anyhow::anyhow!("invalid datetime '{}' (expected '{}'): {}", s, DATETIME_FMT, e))
}
