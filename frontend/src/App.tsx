import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, useStore, type Task } from "./api";
import { BUCKETS, bucketTotals, totalInBucket, type Bucket } from "./bucket";
import { CompareChart, TimelineChart } from "./Charts";
import { Sheet } from "./Sheet";
import { TaskSheet } from "./TaskSheet";
import { fmtDuration, fmtTime, nowMinute } from "./time";

const BUCKET_COUNT = 14;
const TOAST_MS = 3500;
const BUCKET_NAMES: Record<Bucket, string> = { day: "Day", week: "Week", month: "Month" };
const CURRENT_PERIOD: Record<Bucket, string> = { day: "today", week: "this week", month: "this month" };

type Toast = { text: string; error: boolean; id: number };

function readSelection(): string[] | null {
  const param = new URLSearchParams(window.location.search).get("tasks");
  return param === null ? null : param.split(",").filter(Boolean);
}

function writeSelection(selection: string[] | null) {
  const url = new URL(window.location.href);
  if (selection === null) url.searchParams.delete("tasks");
  else url.searchParams.set("tasks", selection.join(","));
  window.history.replaceState(null, "", url);
}

function useNow(): number {
  const [now, setNow] = useState(nowMinute);
  useEffect(() => {
    const id = setInterval(() => setNow(nowMinute()), 5_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function App() {
  const { state, connected } = useStore();
  const now = useNow();
  const [selection, setSelection] = useState<string[] | null>(readSelection);
  const [bucket, setBucket] = useState<Bucket>("day");
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  const tasks = state?.tasks ?? [];
  const running = state?.running ?? {};
  const shown = useMemo(
    () => (selection === null ? tasks : tasks.filter((t) => selection.includes(t.name))),
    [tasks, selection],
  );
  const opened = tasks.find((t) => t.name === openTask) ?? null;

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  const notify = (text: string, error = false) => setToast({ text, error, id: Date.now() });

  const attempt = async (action: () => Promise<void>, success: string): Promise<boolean> => {
    try {
      await action();
      notify(success);
      return true;
    } catch (e) {
      notify(errorText(e), true);
      return false;
    }
  };

  const updateSelection = (next: string[] | null) => {
    setSelection(next);
    writeSelection(next);
  };

  const toggleChip = (name: string) => {
    if (selection === null) return updateSelection([name]);
    const next = selection.includes(name) ? selection.filter((n) => n !== name) : [...selection, name];
    updateSelection(next.length === 0 || next.length === tasks.length ? null : next);
  };

  const toggleStopwatch = (task: Task) =>
    task.name in running
      ? attempt(() => api.stop(task.name), `Stopped ${task.name}`)
      : attempt(() => api.start(task.name), `Started ${task.name}`);

  const create = async (name: string) => {
    const ok = await attempt(() => api.create(name), `Created ${name}`);
    if (!ok) return;
    setCreating(false);
    if (selection !== null) updateSelection([...selection, name]);
  };

  const toastNode = toast && (
    <div key={toast.id} className={`toast${toast.error ? " error" : ""}`} role="status">
      {toast.text}
    </div>
  );

  const runningTasks = tasks.filter((t) => t.name in running);

  return (
    <div className="app">
      <header className="topbar">
        <h1>ttckr</h1>
        <span className={`connection ${connected ? "ok" : "down"}`}>{connected ? "Live" : "Offline"}</span>
      </header>

      <main className="content">
        {state?.error && <p className="notice error">{state.error}</p>}

        {runningTasks.map((t) => (
          <section key={t.name} className="running-card">
            <div>
              <span className="running-label">
                <span className="dot" aria-hidden /> Tracking since {fmtTime(running[t.name])}
              </span>
              <button className="running-name" onClick={() => setOpenTask(t.name)}>
                {t.name}
              </button>
            </div>
            <span className="running-elapsed">{fmtDuration(Math.max(0, now - running[t.name]))}</span>
            <button className="primary danger" onClick={() => toggleStopwatch(t)}>
              Stop
            </button>
          </section>
        ))}

        <section className="card chart-card">
          <div className="segmented" role="radiogroup" aria-label="Group by">
            {BUCKETS.map((b) => (
              <button key={b} role="radio" aria-checked={bucket === b} onClick={() => setBucket(b)}>
                {BUCKET_NAMES[b]}
              </button>
            ))}
          </div>
          {tasks.length > 1 && (
            <div className="chips scroll" role="group" aria-label="Tasks in chart">
              <button className="chip" aria-pressed={selection === null} onClick={() => updateSelection(null)}>
                All
              </button>
              {tasks.map((t) => (
                <button
                  key={t.name}
                  className="chip"
                  aria-pressed={selection !== null && selection.includes(t.name)}
                  onClick={() => toggleChip(t.name)}
                >
                  {t.name}
                </button>
              ))}
            </div>
          )}
          {!state ? (
            <p className="muted">Connecting…</p>
          ) : shown.length === 0 ? (
            <p className="muted">No tasks yet.</p>
          ) : shown.length === 1 ? (
            <TimelineChart key={`${shown[0].name}-${bucket}`} totals={bucketTotals(shown[0].entries, bucket, BUCKET_COUNT, now)} />
          ) : (
            <CompareChart
              rows={shown.map((t) => ({ name: t.name, minutes: totalInBucket(t.entries, bucket, now), running: t.name in running }))}
              onOpen={setOpenTask}
            />
          )}
          {shown.length > 1 && <p className="chart-note muted">Totals {CURRENT_PERIOD[bucket]}. Pick one task to see its history.</p>}
        </section>

        <section className="card">
          <header className="card-head">
            <h2>Tasks</h2>
            <button className="text-button" onClick={() => setCreating(true)}>
              + New task
            </button>
          </header>
          <ul className="task-list">
            {tasks.map((t) => {
              const since = running[t.name];
              return (
                <li key={t.name}>
                  <button className="task-open" onClick={() => setOpenTask(t.name)}>
                    <span className="task-name">{t.name}</span>
                    {t.error ? (
                      <span className="error">Invalid file</span>
                    ) : (
                      <span className="muted">
                        {fmtDuration(totalInBucket(t.entries, bucket, now))} {CURRENT_PERIOD[bucket]}
                      </span>
                    )}
                  </button>
                  <button
                    className={`round${since !== undefined ? " danger" : ""}`}
                    aria-label={since !== undefined ? `Stop ${t.name}` : `Start ${t.name}`}
                    onClick={() => toggleStopwatch(t)}
                  >
                    {since !== undefined ? "■" : "▶"}
                  </button>
                </li>
              );
            })}
          </ul>
          {state && tasks.length === 0 && (
            <button className="primary wide" onClick={() => setCreating(true)}>
              Create your first task
            </button>
          )}
        </section>
      </main>

      <Sheet title={opened?.name ?? ""} open={opened !== null} onClose={() => setOpenTask(null)}>
        {opened && (
          <TaskSheet
            task={opened}
            runningSince={running[opened.name]}
            now={now}
            onToggleStopwatch={() => toggleStopwatch(opened)}
            onAdd={(from, to) => attempt(() => api.add(opened.name, from, to), `Added to ${opened.name}`)}
          />
        )}
        {toastNode}
      </Sheet>

      <Sheet title="New task" open={creating} onClose={() => setCreating(false)}>
        <CreateForm onCreate={create} />
        {toastNode}
      </Sheet>

      {!opened && !creating && toastNode}
    </div>
  );
}

function CreateForm({ onCreate }: { onCreate: (name: string) => void }) {
  const [name, setName] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) onCreate(name.trim());
  };
  return (
    <form className="create-form" onSubmit={submit}>
      <label className="field">
        <span>Name</span>
        <input autoFocus required value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="off" enterKeyHint="done" />
      </label>
      <button type="submit" className="primary wide">
        Create
      </button>
    </form>
  );
}
