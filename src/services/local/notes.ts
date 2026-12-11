import { NOTE_MAX_LENGTH, NOTE_TITLE_MAX_LENGTH, type Note, type NoteInput } from "../../types/note";
import { fail, type LocalAccount, type LocalState } from "./storage";

function validateNote(input: NoteInput): NoteInput {
  const title = input.title.trim();
  const text = input.text.trim();
  if (!title) fail(400, "Введите заголовок");
  if (!text) fail(400, "Запись не может быть пустой");
  if (title.length > NOTE_TITLE_MAX_LENGTH || text.length > NOTE_MAX_LENGTH) fail(400, "Запись слишком длинная");
  return { title, text };
}

export function noteRequest(db: LocalState, account: LocalAccount, path: string, method: string, readBody: <T>() => T) {
  if (path === "/notes" && method === "GET") return account.notes;
  if (path === "/notes" && method === "POST") {
    const input = validateNote(readBody<NoteInput>());
    const now = new Date().toISOString();
    const note: Note = { ...input, id: db.nextId++, createdAt: now, updatedAt: now };
    account.notes.unshift(note);
    return note;
  }

  const match = /^\/notes\/(\d+)$/.exec(path);
  const note = match && account.notes.find(({ id }) => id === Number(match[1]));
  if (!note) return fail(404, method === "DELETE" ? "Запись уже удалена" : "Запись не найдена или удалена");
  if (method === "PUT") {
    Object.assign(note, validateNote(readBody<NoteInput>()), { updatedAt: new Date().toISOString() });
    return note;
  }
  if (method === "DELETE") {
    account.notes = account.notes.filter(({ id }) => id !== note.id);
    return undefined;
  }
  return fail(404, "Запрос не найден");
}
