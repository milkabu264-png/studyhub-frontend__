import { createContext } from "react";

//idle — таймер не запущен; running — идёт; paused — на паузе; finished — показываем итог
export type FocusPhase = | "idle" | "running" | "paused" | "finished";

export interface FocusSummary {
  sessionId: number;
  status: "completed" | "interrupted";
  focusedSeconds: number;
  plannedSeconds: number;
}

export type FocusSaveStatus = "saving" | "pending" | "saved" | "failed";

export interface FocusController {
  phase: FocusPhase;
  remainingMs: number;
  busy: boolean;
  plannedSeconds: number;
  summary: FocusSummary | null;
  saveStatus: FocusSaveStatus | null;
  saveError: string | null;
  error: string | null;
  //звук окончания заблокирован браузером — показываем подсказку
  soundBlocked: boolean;

  start: (seconds: number) => Promise<boolean>;
  pause: () => void;
  resume: () => void;
  stop: () => Promise<void>;
  dismissSummary: () => void;
  clearError: () => void;
}

export const FocusContext = createContext<FocusController | null>(null);
