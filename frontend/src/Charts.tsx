import { useState } from "react";
import type { BucketTotal } from "./bucket";
import { fmtDuration } from "./time";

const STEP_HOURS = [0.25, 0.5, 1, 2, 4, 8, 12, 24, 48, 96, 168, 336, 720];
const MAX_GRIDLINES = 3;

function scale(max: number): { top: number; ticks: number[] } {
  const hours = Math.max(max, 60) / 60;
  const step = (STEP_HOURS.find((s) => hours / s <= MAX_GRIDLINES) ?? STEP_HOURS[STEP_HOURS.length - 1]) * 60;
  const top = Math.ceil(Math.max(max, 1) / step) * step;
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
}

export function TimelineChart({ totals }: { totals: BucketTotal[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const index = picked ?? totals.length - 1;
  const current = totals[index];
  const { top, ticks } = scale(Math.max(0, ...totals.map((t) => t.minutes)));

  return (
    <figure className="timeline">
      <figcaption className="readout" aria-live="polite">
        <span className="readout-value">{fmtDuration(current?.minutes ?? 0)}</span>
        <span className="readout-label">{current?.label}</span>
      </figcaption>
      <div className="plot" onPointerLeave={(e) => e.pointerType === "mouse" && setPicked(null)}>
        <div className="grid" aria-hidden>
          {ticks.map((t) => (
            <div key={t} className="gridline" style={{ bottom: `${(t / top) * 100}%` }}>
              <span>{t === 0 ? "" : fmtDuration(t)}</span>
            </div>
          ))}
        </div>
        <div className="columns">
          {totals.map((t, i) => (
            <button
              key={t.start}
              className={`column${i === index ? " picked" : ""}${i === totals.length - 1 ? " now" : ""}`}
              aria-label={`${t.label}: ${fmtDuration(t.minutes)}`}
              aria-pressed={i === index}
              onPointerEnter={(e) => e.pointerType === "mouse" && setPicked(i)}
              onClick={() => setPicked(i)}
            >
              <span className="track">
                <span className="bar" style={{ height: `${(t.minutes / top) * 100}%` }} />
              </span>
              <span className="axis">
                <span>{t.axis[0]}</span>
                <span>{t.axis[1]}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </figure>
  );
}

export type CompareRow = { name: string; minutes: number; running: boolean };

export function CompareChart({ rows, onOpen }: { rows: CompareRow[]; onOpen: (name: string) => void }) {
  const max = Math.max(1, ...rows.map((r) => r.minutes));
  const total = rows.reduce((sum, r) => sum + r.minutes, 0);
  const sorted = [...rows].sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));

  return (
    <figure className="compare">
      <figcaption className="readout">
        <span className="readout-value">{fmtDuration(total)}</span>
        <span className="readout-label">across {rows.length} tasks</span>
      </figcaption>
      <ul>
        {sorted.map((r) => (
          <li key={r.name}>
            <button className="compare-row" onClick={() => onOpen(r.name)}>
              <span className="compare-name">
                {r.running && <span className="dot" aria-label="running" />}
                {r.name}
              </span>
              <span className="compare-track">
                <span className="bar" style={{ width: `${(r.minutes / max) * 100}%` }} />
              </span>
              <span className="compare-value">{fmtDuration(r.minutes)}</span>
            </button>
          </li>
        ))}
      </ul>
    </figure>
  );
}
