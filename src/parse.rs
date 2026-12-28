use crate::model::{parse_dt, TimeRange};
use anyhow::Result;
use chrono::Duration;

pub fn parse_range(from_str: &str, to_str: &str) -> Result<TimeRange> {
    let from = parse_dt(from_str)?;
    let to = if let Some(digits) = to_str.strip_suffix('m') {
        let minutes: i64 = digits
            .parse()
            .map_err(|_| anyhow::anyhow!("invalid duration '{}' (expected digits followed by 'm')", to_str))?;
        let delta = Duration::try_minutes(minutes)
            .ok_or_else(|| anyhow::anyhow!("duration '{}' is out of range", to_str))?;
        from.checked_add_signed(delta)
            .ok_or_else(|| anyhow::anyhow!("duration '{}' pushes the time out of range", to_str))?
    } else {
        parse_dt(to_str)?
    };
    TimeRange::new(from, to)
}
