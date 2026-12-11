import { apiRequest } from "./api";

import type {
  Task,
  TaskInput,
} from "../types/task.ts";
import type { Campfire } from "../types/campfire.ts";

//ответ на выполнение задачи: задача, обновлённый костёр и сколько брёвен реально добавилось
//(меньше положенного — значит, костёр уже был почти полон)
export interface CompleteTaskResponse {
  task: Task;
  campfire: Campfire;
  logsAdded: number;
}

//без даты — все задачи пользователя (для статистики и календаря),
//с датой — только задачи на этот день
export function getTasks(date?: string) {
  return apiRequest<Task[]>(
    date ? `/tasks?date=${date}` : "/tasks",
  );
}

export function createTask(
  data: TaskInput,
) {
  return apiRequest<Task>(
    "/tasks",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
}

export function updateTask(
  id: number,
  data: TaskInput,
) {
  return apiRequest<Task>(
    `/tasks/${id}`,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
  );
}

export function deleteTask(
  id: number,
) {
  return apiRequest<void>(
    `/tasks/${id}`,
    {
      method: "DELETE",
    },
  );
}

export function completeTask(
  id: number,
  fromCampfire: boolean,
) {
  return apiRequest<CompleteTaskResponse>(
    `/tasks/${id}/complete?fromCampfire=${fromCampfire}`,
    {
      method: "POST",
    },
  );
}

export function failTask(
  id: number,
) {
  return apiRequest<Task>(
    `/tasks/${id}/fail`,
    {
      method: "POST",
    },
  );
}
