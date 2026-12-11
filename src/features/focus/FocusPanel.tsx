import { useState, type FormEvent } from "react";

import useFocus from "./useFocus";
import type { FocusSaveStatus } from "./FocusContext";
import useConfirm from "../../components/ConfirmDialog/useConfirm";
import { formatClock, formatDuration } from "./focusUtils";

import "./FocusPanel.css";

const SAVE_MESSAGES: Record<FocusSaveStatus, string> = {
  saving: "Сохраняем сессию…",
  pending: "Ожидает подключения. Сессия отправится автоматически.",
  saved: "Сессия сохранена.",
  failed: "Не удалось сохранить сессию.",
};

export default function FocusPanel() {
  const focus = useFocus();
  const confirm = useConfirm();

  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("25");

  async function handleStart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const h = Number(hours || 0);
    const m = Number(minutes || 0);
    const valid = Number.isInteger(h) && h >= 0 && h <= 12 && Number.isInteger(m) && m >= 0 && m <= 59;
    await focus.start(valid ? h * 3600 + m * 60 : NaN);
  }

  async function handleStop() {
    const ok = await confirm({
      title: "Остановить фокус?",
      text: "Сессия сохранится как прерванная, а время до остановки попадёт в статистику.",
      confirmText: "Остановить",
    });

    if (ok) {
      await focus.stop();
    }
  }

  const saveNotice = focus.saveStatus && (
    <p className={focus.saveStatus === "failed" ? "focus-error" : "focus-caption"} role="status">
      {focus.saveError ?? SAVE_MESSAGES[focus.saveStatus]}
    </p>
  );

  // ---------- итог сессии ----------

  if (focus.phase === "finished" && focus.summary) {
    const isCompleted = focus.summary.status === "completed";

    return (
      <div className="focus-panel focus-panel-finished" role="status">
        <p className="focus-finished-title">{isCompleted ? "Время вышло" : "Фокус остановлен"}</p>

        <p className="focus-finished-text">
          Фокус длился {formatDuration(focus.summary.focusedSeconds)}
          {!isCompleted && ` из ${formatDuration(focus.summary.plannedSeconds)}`}.
        </p>

        {saveNotice}
        {isCompleted && focus.soundBlocked && (
          <p className="focus-sound-hint">
            Разрешите звук для этого сайта
          </p>
        )}

        <button type="button" className="focus-button focus-button-primary" onClick={focus.dismissSummary}>
          Готово
        </button>
      </div>
    );
  }

  // ---------- таймер идёт или на паузе ----------

  if (focus.phase === "running" || focus.phase === "paused") {
    const done = 1 - focus.remainingMs / (focus.plannedSeconds * 1000);

    return (
      <div className="focus-panel">
        <p className={focus.phase === "paused" ? "focus-clock focus-clock-paused" : "focus-clock"} aria-live="off">
          {formatClock(focus.remainingMs)}
        </p>

        <p className="focus-caption">
          {focus.phase === "paused" ? "На паузе · " : ""}таймер на {formatDuration(focus.plannedSeconds)}
        </p>

        <div className="focus-progress" aria-hidden="true">
          <div className="focus-progress-fill" style={{ width: `${Math.min(100, done * 100)}%` }} />
        </div>

        <div className="focus-actions">
          {focus.phase === "running" ? (
            <button type="button" className="focus-button" onClick={focus.pause} disabled={focus.busy || focus.remainingMs === 0}>
              Пауза
            </button>
          ) : (
            <button type="button" className="focus-button focus-button-primary" onClick={focus.resume} disabled={focus.busy}>
              Продолжить
            </button>
          )}

          <button type="button" className="focus-button" onClick={() => void handleStop()} disabled={focus.busy || focus.remainingMs === 0}>
            Стоп
          </button>
        </div>
        {focus.error && <p className="focus-error" role="alert">{focus.error}</p>}
      </div>
    );
  }

  // ---------- выбор времени ----------

  return (
    <form className="focus-panel" onSubmit={handleStart} noValidate>
      <p className="focus-question">На сколько сосредоточиться?</p>
      {saveNotice}

      <div className="focus-inputs">
        <label>
          <input
            id="focusHours"
            type="number"
            inputMode="numeric"
            aria-label="Часы"
            min="0"
            max="12"
            value={hours}
            onChange={(event) => {
              setHours(event.target.value);
              focus.clearError();
            }}
          />
          ч
        </label>

        <label>
          <input
            id="focusMinutes"
            type="number"
            inputMode="numeric"
            aria-label="Минуты"
            min="0"
            max="59"
            value={minutes}
            onChange={(event) => {
              setMinutes(event.target.value);
              focus.clearError();
            }}
          />
          мин
        </label>
      </div>

      {focus.error && <p className="focus-error" role="alert">{focus.error}</p>}

      <button type="submit" className="focus-button focus-button-primary focus-start" disabled={focus.busy}>
        Старт
      </button>

      <p className="focus-note">От 1 минуты до 12 часов. После сохранения время фокуса появится в статистике.</p>
    </form>
  );
}
