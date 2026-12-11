import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import useAuth from "../auth/useAuth";
import useToast from "../../components/Toast/useToast";
import { finishFocusSession, getActiveFocusSession, setFocusPaused, startFocusSession } from "../../services/focusApi";
import { ApiRequestError, getErrorMessage, getToken } from "../../services/api";
import { FOCUS_MAX_SECONDS, FOCUS_MIN_SECONDS, type FocusEndStatus, type FocusSession } from "../../types/focus";
import { FocusContext, type FocusSaveStatus, type FocusSummary } from "./FocusContext";
import { getFocusedMs, readPending, writePending } from "./focusUtils";
import { playChime, unlockSound } from "./sound";

const TICK_MS = 250;

function sessionSummary(session: FocusSession): FocusSummary {
  return {
    sessionId: session.id,
    status: session.status === "completed" ? "completed" : "interrupted",
    plannedSeconds: session.plannedSeconds,
    focusedSeconds: Math.floor(session.focusedMs / 1000),
  };
}

function canRetry(error: unknown): boolean {
  return !(error instanceof ApiRequestError) || error.status === 0 || error.status >= 500
    || [401, 408, 429].includes(error.status) || error.message === "Время ещё не вышло";
}

export default function FocusProvider({ children }: { children: ReactNode }) {
  const userId = useAuth().user!.id;
  const showToast = useToast();
  const [session, setSession] = useState<FocusSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [restoredPending] = useState(() => readPending(userId));
  const [summary, setSummary] = useState<FocusSummary | null>(restoredPending?.summary ?? null);
  const [saveStatus, setSaveStatus] = useState<FocusSaveStatus | null>(restoredPending ? "pending" : null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [timeOffset, setTimeOffset] = useState(0);
  const mutating = useRef(false);
  const syncInFlight = useRef<Promise<boolean> | null>(null);
  const pendingInMemory = useRef(restoredPending);

  const syncPending = useCallback(async () => {
    if (syncInFlight.current) return syncInFlight.current;
    const pending = pendingInMemory.current ?? readPending(userId);
    if (!pending) return true;
    const token = getToken();
    const request = (async () => {
      let saved: FocusSession;
      try {
        saved = await finishFocusSession(pending.sessionId, { status: pending.status, endedAt: pending.endedAt });
      } catch (e) {
        if (getToken() !== token) return false;
        if (canRetry(e)) {
          setSaveStatus("pending");
          return false;
        }
        pendingInMemory.current = null;
        if (readPending(userId)?.sessionId === pending.sessionId) writePending(userId, null);
        setSaveStatus("failed");
        setSaveError(getErrorMessage(e, "Не удалось сохранить сессию"));
        return true;
      }
      if (getToken() !== token) return false;
      pendingInMemory.current = null;
      if (readPending(userId)?.sessionId === pending.sessionId) writePending(userId, null);
      setSummary((current) => current?.sessionId === saved.id ? sessionSummary(saved) : current);
      setSaveStatus("saved");
      setSaveError(null);
      window.dispatchEvent(new Event("studyhub:focus-saved"));
      return true;
    })();
    syncInFlight.current = request;
    try {
      return await request;
    } finally {
      syncInFlight.current = null;
    }
  }, [userId]);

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
    const result = { sessionId: session.id, status, plannedSeconds: session.plannedSeconds, focusedSeconds: Math.floor(focusedMs / 1000) };
    const pending = { sessionId: session.id, status, endedAt: new Date(serverNow).toISOString(), summary: result };
    pendingInMemory.current = pending;
    writePending(userId, pending);
    setSaveStatus("saving");
    setSaveError(null);
    showSummary(result);
    mutating.current = false;
    await syncPending();
  }, [session, showSummary, syncPending, timeOffset, userId]);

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
      setSaveStatus(null);
      setSaveError(null);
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
      if (next.status === "active") {
        applyActive(next);
      } else {
        showSummary(sessionSummary(next));
        setSaveStatus("saved");
        setSaveError(null);
        window.dispatchEvent(new Event("studyhub:focus-saved"));
      }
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
      summary, saveStatus, saveError, error, soundBlocked, start,
      pause: () => void togglePause(true),
      resume: () => void togglePause(false),
      stop: () => finish("interrupted"),
      dismissSummary: () => {
        setSummary(null);
        setSaveStatus((current) => current === "saving" || current === "pending" ? current : null);
        setSoundBlocked(false);
      },
      clearError: () => setError(null),
    }}>
      {children}
    </FocusContext.Provider>
  );
}
