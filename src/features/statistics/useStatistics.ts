import { useCallback, useEffect, useRef, useState } from "react";

import { getTasks } from "../../services/taskApi";
import { getFocusSessions } from "../../services/focusApi";
import { getErrorMessage } from "../../services/api";
import { calculateStatistics } from "./statisticsUtils";
import { toDateString } from "../tasks/taskUtils";
import type { Task } from "../../types/task";
import type { FocusHistoryEntry } from "../../types/focus";
import type { DateRange, StatisticsPeriod } from "../../types/statistics";

function defaultRange(): DateRange {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 13);
  return { from: toDateString(from), to: toDateString(to) };
}

export default function useStatistics() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [focusSessions, setFocusSessions] = useState<FocusHistoryEntry[] | null>(null);
  const [period, setPeriod] = useState<StatisticsPeriod>("week");
  const [range, setRange] = useState<DateRange>(defaultRange);
  const [isLoading, setIsLoading] = useState(true);
  const [isFocusLoading, setIsFocusLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const tasksRequest = useRef(0);
  const focusRequest = useRef(0);

  const loadTasks = useCallback(() => {
    const request = ++tasksRequest.current;
    return getTasks().then((loaded) => {
      if (request === tasksRequest.current) setTasks(loaded);
    }, (e: unknown) => {
      if (request === tasksRequest.current) setError(getErrorMessage(e, "Не удалось загрузить статистику задач. Попробуйте позже"));
    }).finally(() => {
      if (request === tasksRequest.current) setIsLoading(false);
    });
  }, []);

  const loadFocus = useCallback(() => {
    const request = ++focusRequest.current;
    return getFocusSessions().then((loaded) => {
      if (request === focusRequest.current) setFocusSessions(loaded);
    }, () => {
      if (request === focusRequest.current) setFocusSessions(null);
    }).finally(() => {
      if (request === focusRequest.current) setIsFocusLoading(false);
    });
  }, []);

  function reloadStatistics() {
    setError(null);
    setIsLoading(true);
    return loadTasks();
  }

  function reloadFocus() {
    setIsFocusLoading(true);
    return loadFocus();
  }

  useEffect(() => {
    void loadTasks();
    void loadFocus();
    const focusSaved = () => void loadFocus();
    window.addEventListener("studyhub:focus-saved", focusSaved);
    return () => {
      tasksRequest.current += 1;
      focusRequest.current += 1;
      window.removeEventListener("studyhub:focus-saved", focusSaved);
    };
  }, [loadFocus, loadTasks]);

  let rangeError: string | null = null;
  if (period === "range") {
    if (!range.from || !range.to) rangeError = "Укажите обе даты";
    else if (range.from > range.to) rangeError = "Дата «с» должна быть не позже даты «по»";
  }
  const statistics = calculateStatistics(tasks, focusSessions, rangeError ? "week" : period, range);

  return { statistics, period, setPeriod, range, setRange, rangeError, isLoading, isFocusLoading, error, reloadStatistics, reloadFocus };
}
