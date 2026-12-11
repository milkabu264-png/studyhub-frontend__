import { getFocusedMs } from "../../features/focus/focusUtils";
import { FOCUS_MAX_SECONDS, FOCUS_MIN_SECONDS, type FinishFocusRequest, type FocusSession } from "../../types/focus";
import { fail, type LocalAccount, type LocalState } from "./storage";

const timestamp = (ms: number) => new Date(ms).toISOString();

function deadline(session: FocusSession) {
  if (session.runningSince === null) return Infinity;
  return Date.parse(session.runningSince) + session.plannedSeconds * 1_000 - session.focusedMs;
}

function pauseAt(session: FocusSession, at: number) {
  if (session.runningSince === null) return;
  const end = Math.max(Date.parse(session.runningSince), at);
  session.segments.push({ startedAt: session.runningSince, endedAt: timestamp(end) });
  session.focusedMs = getFocusedMs(session, end);
  session.focusedSeconds = Math.floor(session.focusedMs / 1_000);
  session.runningSince = null;
}

function endAt(session: FocusSession, at: number, status: FinishFocusRequest["status"]) {
  pauseAt(session, at);
  session.status = status;
  session.endedAt = timestamp(at);
}

function expire(account: LocalAccount, now: number) {
  const current = account.focusSessions.find((session) => session.status === "active");
  if (current && deadline(current) <= now) endAt(current, deadline(current), "completed");
}

function response(session: FocusSession, now: number) {
  return { ...session, serverTime: timestamp(now) };
}

export function focusRequest(
  db: LocalState, account: LocalAccount, path: string, method: string, readBody: <T>() => T,
) {
  const now = Date.now();
  if (path === "/focus/sessions" && method === "GET") {
    expire(account, now);
    return account.focusSessions.map((session) => response(session, now));
  }
  if (path === "/focus/sessions/active" && method === "GET") {
    const active = account.focusSessions.find((session) => session.status === "active");
    return active ? response(active, now) : undefined;
  }
  if (path === "/focus/sessions" && method === "POST") {
    const { plannedSeconds } = readBody<{ plannedSeconds: number }>();
    if (!Number.isInteger(plannedSeconds) || plannedSeconds % 60 !== 0 || plannedSeconds < FOCUS_MIN_SECONDS || plannedSeconds > FOCUS_MAX_SECONDS) {
      fail(400, "Укажите время от 1 минуты до 12 часов");
    }
    expire(account, now);
    if (account.focusSessions.some((session) => session.status === "active")) fail(409, "Сначала остановите текущий таймер");
    const startedAt = timestamp(now);
    const session: FocusSession = {
      id: db.nextId++, plannedSeconds, focusedMs: 0, focusedSeconds: 0, status: "active",
      startedAt, runningSince: startedAt, endedAt: null, serverTime: startedAt, segments: [],
    };
    account.focusSessions.unshift(session);
    return session;
  }

  const match = /^\/focus\/sessions\/(\d+)\/(pause|resume|finish)$/.exec(path);
  if (!match || method !== "POST") return fail(404, "Запрос не найден");
  const session = account.focusSessions.find(({ id }) => id === Number(match[1]));
  if (!session) return fail(404, "Сессия не найдена или удалена");
  if (session.status !== "active") return response(session, now);

  if (match[2] === "finish") {
    const input = readBody<FinishFocusRequest>();
    const end = input.status === "completed" ? now : Math.min(now, Date.parse(input.endedAt));
    if (!Number.isFinite(end) || end < Date.parse(session.runningSince ?? session.startedAt)) {
      fail(409, "Таймер уже изменился. Обновите страницу");
    }
    if (deadline(session) <= end) endAt(session, deadline(session), "completed");
    else if (input.status === "completed") fail(409, "Время ещё не вышло");
    else endAt(session, end, "interrupted");
  } else if (deadline(session) <= now) {
    endAt(session, deadline(session), "completed");
  } else if (match[2] === "pause") {
    pauseAt(session, now);
  } else if (session.runningSince === null) {
    session.runningSince = timestamp(now);
  }
  return response(session, now);
}
