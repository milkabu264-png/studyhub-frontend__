import type { TaskDifficulty } from "./task";

export type StatisticsPeriod = "day" | "week" | "month" | "range" | "all";

export interface DateRange {
  from: string;
  to: string;
}

export interface Statistics {
  points: number;
  totalPoints: number;
  focusSeconds: number | null;
  completed: number;
  failed: number;
  byDifficulty: Record<TaskDifficulty, number>;
  activity: { range: DateRange; completedByDate: Map<string, number> };
}
