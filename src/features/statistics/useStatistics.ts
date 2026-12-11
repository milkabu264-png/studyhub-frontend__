import { useEffect, useState } from "react";

import { getTasks } from "../../services/taskApi";
import { getFocusSessions } from "../../services/focusApi";
import { getErrorMessage } from "../../services/api";
import { calculateStatistics } from "./statisticsUtils";

import { toDateString } from "../tasks/taskUtils";
import type { Task } from "../../types/task";
import type { FocusSession } from "../../types/focus";
import type { DateRange, StatisticsPeriod } from "../../types/statistics";

// CONTROLLER статистики (C в MVC).
//
// Загружает задачи и фокус-сессии (Model: services/taskApi.ts, services/focusApi.ts),
// хранит выбранный период и отдаёт странице (View) уже посчитанную статистику.

function defaultRange(): DateRange {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 13);

  return { from: toDateString(from), to: toDateString(to) };
}

export default function useStatistics() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);
  const [period, setPeriod] = useState<StatisticsPeriod>("week");
  const [range, setRange] = useState<DateRange>(defaultRange);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function loadData() {
    return Promise.all([getTasks(), getFocusSessions()])
      .then(([loadedTasks, loadedSessions]) => {
        setTasks(loadedTasks);
        setFocusSessions(loadedSessions);
      })
      .catch((e) => setError(getErrorMessage(e, "Не удалось загрузить статистику. Попробуйте позже")))
      .finally(() => setIsLoading(false));
  }

  function reloadStatistics() {
    setError(null);
    setIsLoading(true);
    return loadData();
  }

  useEffect(() => {
    void loadData();
    const reload = () => void loadData();
    window.addEventListener("studyhub:focus-saved", reload);
    return () => window.removeEventListener("studyhub:focus-saved", reload);
  }, []);

  let rangeError: string | null = null;
  if (period === "range") {
    if (!range.from || !range.to) rangeError = "Укажите обе даты";
    else if (range.from > range.to) rangeError = "Дата «с» должна быть не позже даты «по»";
  }
  const statistics = calculateStatistics(tasks, focusSessions, rangeError ? "week" : period, range);

  return {
    statistics,
    period,
    setPeriod,
    range,
    setRange,
    rangeError,
    isLoading,
    error,
    reloadStatistics,
  };
}
