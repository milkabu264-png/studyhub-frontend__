import { apiRequest } from "./api";

import type {
  Note,
  NoteInput,
} from "../types/note.ts";

export function getNotes() {
  return apiRequest<Note[]>(
    "/notes",
  );
}

export function createNote(
  data: NoteInput,
) {
  return apiRequest<Note>(
    "/notes",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );
}

export function updateNote(
  id: number,
  data: NoteInput,
) {
  return apiRequest<Note>(
    `/notes/${id}`,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
  );
}

export function deleteNote(
  id: number,
) {
  return apiRequest<void>(
    `/notes/${id}`,
    {
      method: "DELETE",
    },
  );
}
