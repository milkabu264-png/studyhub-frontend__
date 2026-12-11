export type FocusSessionStatus = "active" | "completed" | "interrupted";

export interface FocusSession {
  id: number;
  plannedSeconds: number;
  focusedMs: number;
  focusedSeconds: number;
  status: FocusSessionStatus;
  startedAt: string;
  runningSince: string | null;
  endedAt: string | null;
  serverTime: string;
  segments: { startedAt: string; endedAt: string }[];
}

export type FocusEndStatus = Exclude<FocusSessionStatus, "active">;

export interface FinishFocusRequest {
  status: FocusEndStatus;
  endedAt: string;
}

export const FOCUS_MIN_SECONDS = 60;
export const FOCUS_MAX_SECONDS = 12 * 60 * 60;
