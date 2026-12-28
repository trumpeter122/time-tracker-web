# ttckr-web

A self-hosted web interface for tracking time spent on tasks.

Time is stored as plain CSV files, one per task, so it can be read, edited and versioned with
ordinary tools. The format is specified in [STORE.md](STORE.md).

## Features

- Start and stop a timer on any task, from a phone or a desktop browser
- Add past time with a start and either a duration or an end time
- Totals per day, week or month, as a history for one task or a comparison across tasks
- Live updates: changes to the store, including manual edits to the files, appear immediately
- Mobile-first layout, light and dark themes

## Getting started

Build with [Nix](https://nixos.org):

```sh
nix build
./result/bin/ttckr-web path/to/store
```

Then open <http://127.0.0.1:7878>.

```
Usage: ttckr-web [OPTIONS] [STORE]

Arguments:
  [STORE]  Store directory (see STORE.md) [default: store]

Options:
      --addr <ADDR>  [default: 127.0.0.1:7878]
```

The store directory is created when the first task is added.

### Access from other devices

By default the server only accepts connections from the local machine. To use it from a phone on
the same network, listen on all interfaces:

```sh
ttckr-web path/to/store --addr 0.0.0.0:7878
```

The server has no authentication. Anyone who can reach it can read and change the store, so only
expose it on networks you trust.

## How it works

The server is written in Rust with [axum](https://github.com/tokio-rs/axum). The frontend is built
with React and Vite and embedded in the binary, so the build produces a single executable.

The server reads the store every 500 ms and pushes the full state to connected browsers via
server-sent events whenever it changes.

Timers run on the server. Starting a timer adds an entry beginning at the current minute, which is
extended every minute while the timer runs and closed at the current minute when it stops. Timers
keep running when the browser is closed. When the server shuts down, it closes all running timers.

### HTTP API

| Method   | Path                           | Body                                                      |
| -------- | ------------------------------ | --------------------------------------------------------- |
| `GET`    | `/api/state`                   |                                                           |
| `GET`    | `/api/events`                  | Server-sent events, one state per change                  |
| `POST`   | `/api/tasks`                   | `{ "name": "..." }`                                       |
| `POST`   | `/api/tasks/{task}/entries`    | `{ "from": "2026-11-09 10:00", "to": "2026-11-09 11:00" }` |
| `POST`   | `/api/tasks/{task}/stopwatch`  | Starts the timer                                          |
| `DELETE` | `/api/tasks/{task}/stopwatch`  | Stops the timer                                           |

`to` is either a time or a duration in minutes, such as `"30m"`. Errors return status `400` with
`{ "error": "..." }`.

## Development

```sh
nix develop
cd frontend && npm install && npm run build && cd ..
cargo run -- path/to/store
```

For frontend work with hot reload, keep the server running and start Vite in `frontend/`. It
proxies `/api` to the server on port 7878:

```sh
cd frontend && npm run dev
```

When frontend dependencies change, update `npmDepsHash` in `flake.nix`:

```sh
prefetch-npm-deps frontend/package-lock.json
```
