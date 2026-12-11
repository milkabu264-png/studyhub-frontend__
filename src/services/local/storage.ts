import type { User } from "../../types/auth";
import type { Campfire } from "../../types/campfire";
import type { FocusSession } from "../../types/focus";
import type { Note } from "../../types/note";
import type { Task } from "../../types/task";
import { ApiRequestError } from "../apiError";

export interface LocalAccount {
  user: User;
  credential: { salt: string; hash: string };
  tasks: Task[];
  notes: Note[];
  focusSessions: FocusSession[];
  campfire: Campfire;
}

export interface LocalState {
  nextId: number;
  accounts: LocalAccount[];
  tokens: Record<string, { userId: number; expiresAt: number }>;
  loginAttempts: Record<string, { failures: number; lockedUntil?: number }>;
}

const KEY = "studyhub:local-data:v1";
let queue: Promise<unknown> = Promise.resolve();

export function fail(status: number, message: string): never {
  throw new ApiRequestError(status, message);
}

export function withLocalState<T>(action: (db: LocalState, save: () => void) => Promise<T> | T): Promise<T> {
  const run = async () => {
    const original = localStorage.getItem(KEY);
    const db: LocalState = original ? JSON.parse(original) as LocalState : {
      nextId: 1, accounts: [], tokens: {}, loginAttempts: {},
    };
    const save = () => {
      const next = JSON.stringify(db);
      if (next !== original) localStorage.setItem(KEY, next);
    };
    const result = await action(db, save);
    save();
    return result;
  };

  if (navigator.locks) return navigator.locks.request(KEY, run);
  const next = queue.then(run);
  queue = next.catch(() => undefined);
  return next;
}
