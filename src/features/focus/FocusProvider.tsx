import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import useAuth from "../auth/useAuth";
import useToast from "../../components/Toast/useToast";
import { finishFocusSession, getActiveFocusSession, setFocusPaused, startFocusSession } from "../../services/focusApi";
import { ApiRequestError, getErrorMessage, getToken } from "../../services/api";
import { FOCUS_MAX_SECONDS, FOCUS_MIN_SECONDS, type FocusEndStatus, type FocusSession } from "../../types/focus";
import { FocusContext, type FocusSummary } from "./FocusContext";
import { getFocusedMs, readPending, writePending } from "./focusUtils";
import { playChime, unlockSound } from "./sound";

const TICK_MS = 250;

export default function FocusProvider({ children }: { children: ReactNode }) {
  const userId = useAuth().user!.id;
  const showToast = useToast();
  const [session, setSession] = useState<FocusSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<FocusSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [timeOffset, setTimeOffset] = useState(0);
  const mutating = useRef(false);
  const syncInFlight = useRef<Promise<boolean> | null>(null);
  const pendingInMemory = useRef<ReturnType<typeof readPending>>(null);

  const syncPending = useCallback(async () => {
    if (syncInFlight.current) return syncInFlight.current;
    const pending = pendingInMemory.current ?? readPending(userId);
    if (!pending) return true;
    const request = (async () => {
      try {
        await finishFocusSession(pending.sessionId, { status: pending.status, endedAt: pending.endedAt });
      } catch (e) {
        if (!(e instanceof ApiRequestError) || ![404, 409].includes(e.status)) return false;
        if (e.message === "Время ещё не вышло") return false;
        if (e.status === 409) showToast(e.message, "error");
      }
      pendingInMemory.current = null;
      if (readPending(userId)?.sessionId === pending.sessionId) writePending(userId, null);
      window.dispatchEvent(new Event("studyhub:focus-saved"));
      return true;
    })();
    syncInFlight.current = request;
    try {
      return await request;
    } finally {
      syncInFlight.current = null;
    }
  }, [showToast, userId]);

  const applyActive = useCallback((next: FocusSession | undefined) => {
    if (next) setTimeOffset(Date.parse(next.serverTime) - Date.now());
    setNow(Date.now());
    setSession(next ?? null);
  }, []);

  useEffect(() => {
    let live = true;
    const token = getToken();
    async function restore() {
      if (!(await syncPending()) || !live || getToken() !== token) return;
      try {
        const active = await getActiveFocusSession();
        if (live) applyActive(active);
      } catch (e) {
        if (live) setError(getErrorMessage(e, "Не удалось загрузить таймер. Попробуйте позже"));
      }
    }
    void restore().finally(() => { if (live) setLoading(false); });
    const retry = () => { if (live && getToken() === token) void syncPending(); };
    window.addEventListener("online", retry);
    const retryInterval = window.setInterval(retry, 5000);
    return () => {
      live = false;
      window.removeEventListener("online", retry);
      window.clearInterval(retryInterval);
    };
  }, [applyActive, syncPending]);

  const running = Boolean(session?.runningSince);
  useEffect(() => {
    if (!running) return;
    const refresh = () => setNow(Date.now());
    const tick = window.setInterval(refresh, TICK_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [running]);

  const showSummary = useCallback((result: FocusSummary) => {
    setSession(null);
    setSummary(result);
    setError(null);
    if (result.status === "completed") {
      showToast("Время вышло", "info");
      void playChime().then((played) => setSoundBlocked(!played), () => setSoundBlocked(true));
    }
  }, [showToast]);

  const finish = useCallback(async (requestedStatus: FocusEndStatus) => {
    if (!session || mutating.current) return;
    mutating.current = true;
    const serverNow = Date.now() + timeOffset;
    const focusedMs = getFocusedMs(session, serverNow);
    const status = focusedMs >= session.plannedSeconds * 1000 ? "completed" : requestedStatus;
    const pending = { sessionId: session.id, status, endedAt: new Date(serverNow).toISOString() };
    pendingInMemory.current = pending;
    writePending(userId, pending);
    showSummary({ status, plannedSeconds: session.plannedSeconds, focusedSeconds: Math.floor(focusedMs / 1000) });
    mutating.current = false;
    if (!(await syncPending())) showToast("Итог сессии будет отправлен при подключении", "info");
  }, [session, showSummary, showToast, syncPending, timeOffset, userId]);

  const remainingMs = session ? session.plannedSeconds * 1000 - getFocusedMs(session, now + timeOffset) : 0;
  useEffect(() => {
    if (running && remainingMs === 0) void finish("completed");
  }, [finish, remainingMs, running]);

  async function start(seconds: number) {
    if (loading || mutating.current) return false;
    if (session) {
      setError("Сначала остановите текущий таймер");
      return false;
    }
    if (!Number.isInteger(seconds) || seconds % 60 !== 0 || seconds < FOCUS_MIN_SECONDS || seconds > FOCUS_MAX_SECONDS) {
      setError("Укажите время от 1 минуты до 12 часов");
      return false;
    }
    unlockSound();
    mutating.current = true;
    setBusy(true);
    try {
      if (!(await syncPending())) {
        setError("Дождитесь подключения, чтобы сохранить предыдущую сессию");
        return false;
      }
      applyActive(await startFocusSession(seconds));
      setError(null);
      setSummary(null);
      setSoundBlocked(false);
      return true;
    } catch (e) {
      setError(getErrorMessage(e, "Не удалось запустить таймер. Попробуйте позже"));
      if (e instanceof ApiRequestError && e.status === 409) {
        try { applyActive(await getActiveFocusSession()); } catch { /* The start error is already visible. */ }
      }
      return false;
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  }

  async function togglePause(paused: boolean) {
    if (!session || mutating.current || remainingMs === 0) return;
    if (!paused) unlockSound();
    mutating.current = true;
    setBusy(true);
    setError(null);
    try {
      const next = await setFocusPaused(session.id, paused);
      if (next.status === "active") applyActive(next);
      else showSummary({ status: next.status, plannedSeconds: next.plannedSeconds, focusedSeconds: next.focusedSeconds });
    } catch (e) {
      setError(getErrorMessage(e, paused
        ? "Не удалось поставить на паузу. Попробуйте ещё раз"
        : "Не удалось продолжить таймер. Попробуйте ещё раз"));
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  }

  return (
    <FocusContext.Provider value={{
      phase: session ? running ? "running" : "paused" : summary ? "finished" : "idle",
      remainingMs,
      plannedSeconds: session?.plannedSeconds ?? summary?.plannedSeconds ?? 0,
      busy: busy || loading,
      summary, error, soundBlocked, start,
      pause: () => void togglePause(true),
      resume: () => void togglePause(false),
      stop: () => finish("interrupted"),
      dismissSummary: () => { setSummary(null); setSoundBlocked(false); },
      clearError: () => setError(null),
    }}>
      {children}
    </FocusContext.Provider>
  );
}
