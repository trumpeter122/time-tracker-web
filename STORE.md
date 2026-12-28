# Store Format

A plain-text format for tracked time.

## Store

A store is a directory.

Each task is one file in the store, named `<task>.csv`. The task's name is the filename without `.csv`.

Files not ending in `.csv` are not tasks.

A task name must not be empty, must not contain `/` or `\`, and must not be `.` or `..`.

```
store/
├── foo.csv
├── bar.csv
└── baz.csv
```

## Task File

A task file is UTF-8 text.

The first line is the header:

```
from,to
```

Every following line is one tracked time:

```
<from>,<to>
```

Empty lines are ignored.

```
from,to
2026-11-09 08:30,2026-11-09 10:00
2026-11-10 09:00,2026-11-10 12:00
2026-11-11 15:00,2026-11-11 15:36
```

A task file containing only the header is a task with no tracked time.

## Time

A time is written as `YYYY-MM-DD HH:MM`, 24-hour clock, zero-padded:

```
2026-11-09 10:46
```

Times are local time.

Time resolves to minutes.

## Tracked Time

A tracked time is the half-open interval `[from, to)`.

`to` must be later than `from`.

Its duration is `to - from` in minutes.

```
2026-11-09 10:00,2026-11-09 10:30   30 minutes
```

## Rules

Tracked times within one task must not overlap. Two tracked times `a` and `b` overlap when `a.from < b.to` and `b.from < a.to`.

Touching tracked times do not overlap:

```
2026-11-09 10:00,2026-11-09 11:00
2026-11-09 11:00,2026-11-09 12:00
```

Lines may appear in any order. Writers write them sorted by `from`, ascending.

A file that breaks any rule is invalid.
