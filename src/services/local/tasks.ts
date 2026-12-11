import { getCurrentLogs } from "../../features/campfire/campfireUtils";
import { isPastDay } from "../../features/tasks/taskUtils";
import { MAX_LOGS } from "../../types/campfire";
import { LOGS_BY_DIFFICULTY, TASK_TITLE_MAX_LENGTH, type Task, type TaskInput } from "../../types/task";
import { fail, type LocalAccount, type LocalState } from "./storage";

const HOUR_MS = 60 * 60 * 1_000;

function validateTask(input: TaskInput): TaskInput {
  const title = input.title.trim();
  if (!title) fail(400, "Введите название задачи");
  if (title.length > TASK_TITLE_MAX_LENGTH) fail(400, "Название слишком длинное");
  if (!Object.hasOwn(LOGS_BY_DIFFICULTY, input.difficulty)) fail(400, "Выберите уровень сложности");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date))) fail(400, "Выберите дату");
  return { ...input, title };
}

export function taskRequest(db: LocalState, account: LocalAccount, url: URL, method: string, readBody: <T>() => T) {
  if (url.pathname === "/tasks" && method === "GET") {
    const date = url.searchParams.get("date");
    return date ? account.tasks.filter((task) => task.date === date) : account.tasks;
  }
  if (url.pathname === "/tasks" && method === "POST") {
    const input = validateTask(readBody<TaskInput>());
    if (isPastDay(input.date)) fail(400, "Нельзя добавить задачу на прошедший день");
    const task: Task = { ...input, id: db.nextId++, status: "active", createdAt: new Date().toISOString(), completedAt: null };
    account.tasks.push(task);
    return task;
  }

  const match = /^\/tasks\/(\d+)(?:\/(complete|fail))?$/.exec(url.pathname);
  if (!match) return fail(404, "Запрос не найден");
  const task = account.tasks.find(({ id }) => id === Number(match[1]));
  if (!task) return fail(404, "Задача не найдена или удалена");

  if (!match[2] && method === "PUT") {
    if (task.status !== "active") fail(409, "Отмеченную задачу нельзя изменить");
    const input = validateTask(readBody<TaskInput>());
    if (isPastDay(task.date)) fail(409, "Прошедшую задачу можно только отметить или удалить");
    if (isPastDay(input.date)) fail(400, "Нельзя перенести задачу на прошедший день");
    Object.assign(task, input);
    return task;
  }
  if (!match[2] && method === "DELETE") {
    if (task.status !== "active") fail(409, "Отмеченную задачу удалить нельзя");
    account.tasks = account.tasks.filter(({ id }) => id !== task.id);
    return undefined;
  }
  if (!match[2] || method !== "POST") return fail(404, "Запрос не найден");
  if (task.status !== "active") fail(409, "Задача уже отмечена, изменить её нельзя");

  const now = new Date();
  task.completedAt = now.toISOString();
  if (match[2] === "fail") {
    task.status = "failed";
    return task;
  }

  task.status = "completed";
  const remaining = getCurrentLogs(account.campfire, now);
  const logsAdded = Math.min(MAX_LOGS - remaining, LOGS_BY_DIFFICULTY[task.difficulty]);
  const previous = Date.parse(account.campfire.updatedAt);
  const passedHours = Math.max(0, Math.floor((now.getTime() - previous) / HOUR_MS));
  const burnFrom = remaining === 0 ? now : new Date(previous + passedHours * HOUR_MS);
  account.campfire = { logs: remaining + logsAdded, updatedAt: burnFrom.toISOString() };
  return { task, campfire: account.campfire, logsAdded };
}
