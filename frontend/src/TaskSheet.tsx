import { useState, type FormEvent } from "react";
import type { Task } from "./api";
import { totalMinutes } from "./bucket";
import { fmtDay, fmtDuration, fmtTime, fromInputValue, nowMinute, toInputValue } from "./time";

const QUICK_DURATIONS = [15, 30, 45, 60, 90, 120];
const RECENT_COUNT = 10;

type Props = {
  task: Task;
  runningSince: number | undefined;
  now: number;
  onToggleStopwatch: () => void;
  onAdd: (from: string, to: string) => Promise<boolean>;
};

export function TaskSheet({ task, runningSince, now, onToggleStopwatch, onAdd }: Props) {
  const recent = task.entries.slice(-RECENT_COUNT).reverse();
  return (
    <div className="task-sheet">
      {task.error && <p className="notice error">{task.error}</p>}
      <div className="task-summary">
        <div>
          <span className="summary-value">{fmtDuration(totalMinutes(task.entries))}</span>
          <span className="muted"> tracked in {task.entries.length} entries</span>
        </div>
        <button className={`primary${runningSince !== undefined ? " danger" : ""}`} onClick={onToggleStopwatch}>
          {runningSince !== undefined ? `Stop · ${fmtDuration(Math.max(0, now - runningSince))}` : "Start timer"}
        </button>
      </div>
      <AddForm onAdd={onAdd} />
      <section>
        <h3>Recent</h3>
        {recent.length === 0 ? (
          <p className="muted">No tracked time yet.</p>
        ) : (
          <ul className="entries">
            {recent.map((e) => (
              <li key={e.from}>
                <span className="entry-day">{fmtDay(e.from)}</span>
                <span className="entry-time">
                  {fmtTime(e.from)}–{fmtTime(e.to)}
                </span>
                <span className="entry-duration">{fmtDuration(e.to - e.from)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function AddForm({ onAdd }: { onAdd: (from: string, to: string) => Promise<boolean> }) {
  const [from, setFrom] = useState(() => toInputValue(nowMinute() - 30));
  const [byDuration, setByDuration] = useState(true);
  const [minutes, setMinutes] = useState(30);
  const [to, setTo] = useState(() => toInputValue(nowMinute()));
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await onAdd(fromInputValue(from), byDuration ? `${minutes}m` : fromInputValue(to));
    setBusy(false);
    if (ok) setFrom(toInputValue(nowMinute() - minutes));
  };

  return (
    <form className="add-form" onSubmit={submit}>
      <h3>Add time</h3>
      <label className="field">
        <span>Start</span>
        <input type="datetime-local" required value={from} onChange={(e) => setFrom(e.target.value)} />
      </label>
      <div className="segmented small" role="radiogroup" aria-label="Specify by">
        <button type="button" role="radio" aria-checked={byDuration} onClick={() => setByDuration(true)}>
          Duration
        </button>
        <button type="button" role="radio" aria-checked={!byDuration} onClick={() => setByDuration(false)}>
          End time
        </button>
      </div>
      {byDuration ? (
        <>
          <div className="chips">
            {QUICK_DURATIONS.map((d) => (
              <button type="button" key={d} className="chip" aria-pressed={minutes === d} onClick={() => setMinutes(d)}>
                {fmtDuration(d)}
              </button>
            ))}
          </div>
          <label className="field">
            <span>Minutes</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              required
              value={minutes}
              onChange={(e) => setMinutes(Math.max(1, Math.floor(Number(e.target.value) || 0)))}
            />
          </label>
        </>
      ) : (
        <label className="field">
          <span>End</span>
          <input type="datetime-local" required value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      )}
      <button type="submit" className="primary wide" disabled={busy}>
        Add
      </button>
    </form>
  );
}
