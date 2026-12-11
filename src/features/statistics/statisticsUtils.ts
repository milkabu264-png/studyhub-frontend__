import type { Task } from "../../types/task";
import { POINTS_BY_DIFFICULTY } from "../../types/task";
import type { FocusSession } from "../../types/focus";
import type { DateRange, Statistics, StatisticsPeriod } from "../../types/statistics";
import { addDays, parseDate, toDateString } from "../tasks/taskUtils";

export const PERIOD_LABELS: Record<StatisticsPeriod, string> = {
  day: "День",
  week: "Неделя",
  month: "Месяц",
  range: "Диапазон дат",
  all: "Всё время",
};

const PERIOD_DAYS = { day: 1, week: 7, month: 30 };

export function calculateStatistics(
  tasks: Task[],
  focusSessions: FocusSession[],
  period: StatisticsPeriod,
  selectedRange: DateRange,
  now = new Date(),
): Statistics {
  const today = toDateString(now);
  const range = period === "range" ? selectedRange : {
    from: period === "all" ? "" : addDays(today, 1 - PERIOD_DAYS[period]),
    to: today,
  };
  const inPeriod = (day: string) => day >= range.from && day <= range.to;
  const byDifficulty = { easy: 0, medium: 0, hard: 0 };
  const completedByDate = new Map<string, number>();
  let firstActivity = today;
  let points = 0;
  let totalPoints = 0;
  let completed = 0;
  let failed = 0;

  for (const task of tasks) {
    if (!task.completedAt || task.status === "active") continue;
    const day = toDateString(new Date(task.completedAt));
    if (task.status === "completed") totalPoints += POINTS_BY_DIFFICULTY[task.difficulty];
    if (!inPeriod(day)) continue;
    if (day < firstActivity) firstActivity = day;
    if (task.status === "failed") {
      failed += 1;
    } else {
      completed += 1;
      points += POINTS_BY_DIFFICULTY[task.difficulty];
      byDifficulty[task.difficulty] += 1;
      completedByDate.set(day, (completedByDate.get(day) ?? 0) + 1);
    }
  }

  const from = range.from ? parseDate(range.from).getTime() : -Infinity;
  const until = parseDate(addDays(range.to, 1)).getTime();
  let focusedMs = 0;
  for (const session of focusSessions) {
    if (session.status === "active") continue;
    for (const segment of session.segments) {
      const start = Date.parse(segment.startedAt);
      const end = Date.parse(segment.endedAt);
      focusedMs += Math.max(0, Math.min(end, until) - Math.max(start, from));
      const day = toDateString(new Date(start));
      if (inPeriod(day) && day < firstActivity) firstActivity = day;
    }
  }
  const focusSeconds = Math.floor(focusedMs / 1000);

  return {
    points, totalPoints, completed, failed, byDifficulty, focusSeconds,
    activity: { range: { from: range.from || firstActivity, to: range.to }, completedByDate },
  };
}
