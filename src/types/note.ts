export interface Note {
  id: number;
  title: string;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export interface NoteInput {
  title: string;
  text: string;
}

export const NOTE_MAX_LENGTH = 5000;
export const NOTE_TITLE_MAX_LENGTH = 200;
