import { useState } from "react";

import NoteCard from "../../features/notes/NoteCard";
import NoteForm from "../../features/notes/NoteForm";
import useNotes from "../../features/notes/useNotes";
import useConfirm from "../../components/ConfirmDialog/useConfirm";
import useToast from "../../components/Toast/useToast";

import type { Note } from "../../types/note";

import "./NotebookPage.css";

// Страница «Блокнот» (View).
// Данные и действия берёт из контроллера useNotes,
// сама только раскладывает форму и список записей.

function NotebookPage() {
  const {
    notes,
    isLoading,
    error,
    reloadNotes,
    clearError,
    handleCreateNote,
    handleUpdateNote,
    handleDeleteNote,
  } = useNotes();

  const confirm = useConfirm();
  const showToast = useToast();

  //заметка, открытая в форме для редактирования
  const [editingNote, setEditingNote] = useState<Note | null>(null);

  async function deleteNote(note: Note) {
    const ok = await confirm({
      title: "Удалить запись?",
      text: `«${note.title}» исчезнет из блокнота.`,
      confirmText: "Удалить",
      danger: true,
    });

    if (!ok) {
      return;
    }

    const result = await handleDeleteNote(note.id);

    if (!result.ok) {
      showToast(result.error, "error");
      return;
    }

    showToast("Запись удалена");

    //удалили заметку, которую редактировали, — закрываем редактирование
    if (editingNote?.id === note.id) {
      setEditingNote(null);
    }
  }

  return (
    <div className="notebook-page">
      <div className="notebook-header">
        <h1>Блокнот</h1>
      </div>

      <div className="notebook-content">
        {/* key пересоздаёт форму, когда выбрали другую заметку, — поля заполняются заново */}
        <NoteForm
          key={editingNote?.id ?? "new"}
          editingNote={editingNote}
          onCreate={async (data) => {
            const result = await handleCreateNote(data);
            return result.ok ? null : result.error;
          }}
          onUpdate={async (id, data) => {
            const result = await handleUpdateNote(id, data);

            if (!result.ok) {
              return result.error;
            }

            showToast("Запись сохранена");
            setEditingNote(null);
            return null;
          }}
          onCancelEdit={() => setEditingNote(null)}
        />

        <section className="notebook-notes">
          <div className="notebook-notes-header">
            <h2>Записи</h2>
          </div>
          {error && (
            <div className="notebook-error" role="alert">
              <span>{error}</span>

              <button type="button" onClick={() => void reloadNotes()}>
                Повторить
              </button>

              <button type="button" aria-label="Скрыть ошибку" onClick={clearError}>
                ✕
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="notebook-grid">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="notebook-skeleton" />
              ))}
            </div>
          ) : notes.length === 0 ? (
            <p className="notebook-empty">
              Здесь пока пусто
            </p>
          ) : (
            <div className="notebook-grid">
              {notes.map((note) => (
                <NoteCard
                  key={note.id}
                  note={note}
                      onEdit={(item) => {
                    setEditingNote(item);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onDelete={(item) => void deleteNote(item)}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default NotebookPage;
