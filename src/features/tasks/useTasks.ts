import { useEffect, useState } from "react";

import {
  completeTask,
  createTask,
  deleteTask,
  failTask,
  getTasks,
  updateTask,
} from "../../services/taskApi";
import type { CompleteTaskResponse } from "../../services/taskApi";
import { getErrorMessage } from "../../services/api";
import { failure, success } from "../../shared/result";
import type { ActionResult } from "../../shared/result";

import type { TaskInput, Task } from "../../types/task";

// CONTROLLER задач (C в MVC).
//
// Связывает Model (types/task.ts + services/taskApi.ts) и View (TaskList, TaskCard, HomePage):
//  - загружает задачи;
//  - хранит их в состоянии;
//  - создаёт, изменяет, отмечает и удаляет задачи.
//
// Правило из требований: отмеченную (выполненную или невыполненную) задачу
// нельзя изменить, отменить или удалить. Сервер это тоже проверяет.

export default function useTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function loadTasks() {
    return getTasks()
      .then(setTasks)
      .catch((e) => setError(getErrorMessage(e, "Не удалось загрузить задачи. Попробуйте позже")))
      .finally(() => setIsLoading(false));
  }

  //загружаем задачи один раз при открытии страницы
  function reloadTasks() {
    setError(null);
    setIsLoading(true);
    return loadTasks();
  }

  useEffect(() => {
    void loadTasks();
  }, []);

  function replaceTask(updated: Task) {
    setTasks((current) => current.map((task) => (task.id === updated.id ? updated : task)));
  }

  async function handleCreateTask(data: TaskInput): Promise<ActionResult<Task>> {
    try {
      const created = await createTask(data);
      setTasks((current) => [...current, created]);
      return success(created);
    } catch (e) {
      return failure(getErrorMessage(e, "Не удалось создать задачу. Попробуйте позже"));
    }
  }

  async function handleUpdateTask(id: number, data: TaskInput): Promise<ActionResult<Task>> {
    try {
      const updated = await updateTask(id, data);
      replaceTask(updated);
      return success(updated);
    } catch (e) {
      return failure(getErrorMessage(e, "Не удалось сохранить. Попробуйте позже"));
    }
  }

  //«Выполнено»: задача отмечается, в костёр летят брёвна (ответ сервера содержит новый костёр)
  async function handleCompleteTask(id: number, fromCampfire: boolean): Promise<ActionResult<CompleteTaskResponse>> {
    try {
      const result = await completeTask(id, fromCampfire);
      replaceTask(result.task);
      return success(result);
    } catch (e) {
      return failure(getErrorMessage(e, fromCampfire
        ? "Не удалось завершить задачу. Попробуйте ещё раз"
        : "Не удалось обновить задачу. Попробуйте позже"));
    }
  }

  //«Не выполнил»: задача попадает в статистику как невыполненная, брёвен не даёт
  async function handleFailTask(id: number): Promise<ActionResult<Task>> {
    try {
      const updated = await failTask(id);
      replaceTask(updated);
      return success(updated);
    } catch (e) {
      return failure(getErrorMessage(e, "Не удалось обновить задачу. Попробуйте позже"));
    }
  }

  async function handleDeleteTask(id: number): Promise<ActionResult> {
    try {
      await deleteTask(id);
      setTasks((current) => current.filter((task) => task.id !== id));
      return success(undefined);
    } catch (e) {
      return failure(getErrorMessage(e, "Не удалось удалить задачу. Попробуйте позже"));
    }
  }

  return {
    tasks,
    isLoading,
    error,
    reloadTasks,
    handleCreateTask,
    handleUpdateTask,
    handleCompleteTask,
    handleFailTask,
    handleDeleteTask,
  };
}
