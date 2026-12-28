import { useEffect, useState } from "react";
import { parseDt, type Range } from "./time";

export type Task = { name: string; entries: Range[]; error: string | null };

export type StoreState = {
  tasks: Task[];
  running: Record<string, number>;
  error: string | null;
};

type Snapshot = {
  tasks: { name: string; entries: [string, string][]; error: string | null }[];
  running: Record<string, string>;
  error: string | null;
};

function fromSnapshot(s: Snapshot): StoreState {
  return {
    tasks: s.tasks.map((t) => ({
      name: t.name,
      error: t.error,
      entries: t.entries.map(([from, to]) => ({ from: parseDt(from), to: parseDt(to) })),
    })),
    running: Object.fromEntries(Object.entries(s.running).map(([task, from]) => [task, parseDt(from)])),
    error: s.error,
  };
}

export function useStore(): { state: StoreState | null; connected: boolean } {
  const [state, setState] = useState<StoreState | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const source = new EventSource("/api/events");
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = (event) => setState(fromSnapshot(JSON.parse(event.data)));
    return () => source.close();
  }, []);

  return { state, connected };
}

async function request(method: string, path: string, body?: unknown): Promise<void> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error ?? `${response.status} ${response.statusText}`);
  }
}

const taskPath = (task: string) => `/api/tasks/${encodeURIComponent(task)}`;

export const api = {
  create: (name: string) => request("POST", "/api/tasks", { name }),
  add: (task: string, from: string, to: string) => request("POST", `${taskPath(task)}/entries`, { from, to }),
  start: (task: string) => request("POST", `${taskPath(task)}/stopwatch`),
  stop: (task: string) => request("DELETE", `${taskPath(task)}/stopwatch`),
};
