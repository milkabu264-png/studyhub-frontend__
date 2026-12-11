import { apiRequest } from "./api";
import type { FinishFocusRequest, FocusSession } from "../types/focus";

const SESSIONS = "/focus/sessions";

export function getFocusSessions() {
  return apiRequest<FocusSession[]>(SESSIONS);
}

export function getActiveFocusSession() {
  return apiRequest<FocusSession | undefined>(`${SESSIONS}/active`);
}

export function startFocusSession(plannedSeconds: number) {
  return apiRequest<FocusSession>(SESSIONS, {
    method: "POST",
    body: JSON.stringify({ plannedSeconds }),
  });
}

export function setFocusPaused(id: number, paused: boolean) {
  return apiRequest<FocusSession>(`${SESSIONS}/${id}/${paused ? "pause" : "resume"}`, { method: "POST" });
}

export function finishFocusSession(id: number, input: FinishFocusRequest) {
  return apiRequest<FocusSession>(`${SESSIONS}/${id}/finish`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
