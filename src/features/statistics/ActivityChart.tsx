import { useState } from "react";
import type { Statistics } from "../../types/statistics";
import { addDays, parseDate, plural } from "../tasks/taskUtils";
import "./ActivityChart.css";

const DAYS_PER_PAGE = 14;
const shortDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" });
const fullDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" });

export default function ActivityChart({ range, completedByDate }: Statistics["activity"]) {
  const [offset, setOffset] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const lastDay = addDays(range.to, -offset);
  const columns: { date: string; completed: number }[] = [];
  for (let day = lastDay; day >= range.from && columns.length < DAYS_PER_PAGE; day = addDays(day, -1)) {
    columns.unshift({ date: day, completed: completedByDate.get(day) ?? 0 });
  }
  if (!columns.length) return null;

  const firstDay = columns[0].date;
  const max = Math.max(4, ...columns.map(({ completed }) => Math.ceil(completed / 2) * 2));
  const description = ({ date, completed }: typeof columns[number]) =>
    `${fullDate.format(parseDate(date))}, ${completed} ${plural(completed, ["задача", "задачи", "задач"])}`;
  const hoveredItem = hovered === null ? null : columns[hovered];

  function move(days: number) {
    setHovered(null);
    setOffset(offset + days);
  }

  return (
    <div className="activity-chart">
      <div className="activity-chart-nav">
        <button type="button" disabled={firstDay === range.from} onClick={() => move(DAYS_PER_PAGE)} aria-label="Предыдущие дни">‹</button>
        <span aria-live="polite">{firstDay === lastDay ? fullDate.format(parseDate(lastDay)) : `${shortDate.format(parseDate(firstDay))} — ${fullDate.format(parseDate(lastDay))}`}</span>
        <button type="button" disabled={offset === 0} onClick={() => move(-DAYS_PER_PAGE)} aria-label="Следующие дни">›</button>
      </div>
      <div className="activity-plot" onMouseLeave={() => setHovered(null)}>
        {[max, max / 2, 0].map((tick) => (
          <div key={tick} className="activity-gridline" style={{ bottom: `${(tick / max) * 100}%` }}>
            <span>{tick}</span>
          </div>
        ))}
        <div className="activity-columns">
          {columns.map((item, index) => (
            <div
              key={item.date}
              className={hovered === index ? "activity-slot activity-slot-hovered" : "activity-slot"}
              tabIndex={0}
              aria-label={description(item)}
              onMouseEnter={() => setHovered(index)}
              onFocus={() => setHovered(index)}
              onBlur={() => setHovered(null)}
            >
              <span className="activity-bar" style={{ height: `${(item.completed / max) * 100}%` }} />
            </div>
          ))}
        </div>
        {hoveredItem && hovered !== null && (
          <div className="activity-tooltip" style={{ left: `${((hovered + 0.5) / columns.length) * 100}%` }} role="status">
            {description(hoveredItem)}
          </div>
        )}
      </div>
      <div className="activity-axis" aria-hidden="true">
        {columns.map(({ date }, index) => (
          <span key={date}>{index % 2 === 0 ? shortDate.format(parseDate(date)) : ""}</span>
        ))}
      </div>
    </div>
  );
}
