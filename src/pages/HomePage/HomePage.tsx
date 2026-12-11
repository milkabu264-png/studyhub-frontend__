import { useState } from "react";
import { useLocation } from "react-router-dom";

import CreateTaskModal from "../../features/tasks/CreateTaskModal";
import TaskList from "../../features/tasks/TaskList";
import useTasks from "../../features/tasks/useTasks";
import CampfireCard from "../../features/campfire/CampfireCard";
import useCampfire from "../../features/campfire/useCampfire";
import Calendar from "../../features/calendar/Calendar";
import { flyLogToFire } from "../../features/tasks/logDrag";
import {
  DEFAULT_FILTERS,
  addDays,
  formatDayTitle,
  getDateLabel,
  getDayMarks,
  getVisibleTasks,
  isPastDay,
  plural,
  todayString,
} from "../../features/tasks/taskUtils";
import useConfirm from "../../components/ConfirmDialog/useConfirm";
import useToast from "../../components/Toast/useToast";

import type { TaskInput, Task } from "../../types/task";
import { LOGS_BY_DIFFICULTY, POINTS_BY_DIFFICULTY } from "../../types/task";

import "./HomePage.css";

// Главная страница (View).
// Задачи берёт из контроллера useTasks, костёр — из useCampfire,
// сама связывает их: выполненная задача подкидывает брёвна в костёр.

//какое окно задачи открыто: создание (с подставленным названием и датой) или редактирование
type ModalState =
  | { mode: "create"; date: string }
  | { mode: "edit"; task: Task }
  | null;

function logsText(count: number): string {
  return `${count} ${plural(count, ["бревно", "бревна", "брёвен"])}`;
}

export default function HomePage() {
  const location = useLocation();
  const confirm = useConfirm();
  const showToast = useToast();

  const {
    tasks,
    isLoading,
    error,
    reloadTasks,
    handleCreateTask,
    handleUpdateTask,
    handleCompleteTask,
    handleFailTask,
    handleDeleteTask,
  } = useTasks();

  const campfire = useCampfire();

  //выбранный в календаре день
  const [selectedDate, setSelectedDate] = useState(todayString);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [modal, setModal] = useState<ModalState>(null);

  const today = todayString();
  const isPast = isPastDay(selectedDate);
  const visibleTasks = getVisibleTasks(tasks, selectedDate, filters);

  function selectDate(date: string) {
    if (date === selectedDate) return;
    setSelectedDate(date);
    setFilters(DEFAULT_FILTERS);
  }

  //пришли из шапки по ссылке «Идёт фокус» — сразу открываем таймер
  const openFocus = (location.state as { openFocus?: boolean } | null)?.openFocus ?? false;

  //«Выполнено» — галочкой (from = галочка, бревно полетит от неё) или перетаскиванием в костёр
  async function completeTask(task: Task, from?: HTMLElement): Promise<boolean> {
    const points = POINTS_BY_DIFFICULTY[task.difficulty];
    const logs = LOGS_BY_DIFFICULTY[task.difficulty];

    const ok = await confirm({
      title: "Вы точно подтверждаете выполнение?",
      text: `«${task.title}»: +${points} очков и ${logsText(logs)} в костёр. Отменить выполнение будет нельзя.`,
      confirmText: "Да, выполнено",
    });

    if (!ok) {
      return false;
    }

    const result = await handleCompleteTask(task.id, !from);

    if (!result.ok) {
      showToast(result.error, "error");
      return false;
    }

    if (from) await flyLogToFire(from, task.title);
    campfire.applyCampfire(result.data.campfire);

    if (result.data.logsAdded < logs) {
      showToast("Костёр полон: брёвна сверх 100 не добавлены", "info");
    } else {
      showToast(`+${points} очков, ${logsText(logs)} в костёр`);
    }
    return true;
  }

  async function failTask(task: Task) {
    const ok = await confirm({
      title: "Вы точно отмечаете задачу как невыполненную?",
      text: `«${task.title}» попадёт в статистику как невыполненная и не даст брёвен. Изменить это будет нельзя.`,
      confirmText: "Да, не выполнил",
    });

    if (!ok) {
      return;
    }

    const result = await handleFailTask(task.id);
    showToast(result.ok ? "Задача отмечена как невыполненная" : result.error, result.ok ? "info" : "error");
  }

  async function deleteTask(task: Task) {
    const ok = await confirm({
      title: "Удалить задачу?",
      text: `«${task.title}» исчезнет из списка.`,
      confirmText: "Удалить",
      danger: true,
    });

    if (!ok) {
      return;
    }

    const result = await handleDeleteTask(task.id);
    showToast(result.ok ? "Задача удалена" : result.error, result.ok ? "success" : "error");
  }

  //сохранить форму задачи; вернуть текст ошибки — форма покажет его у себя
  async function submitTask(data: TaskInput): Promise<string | null> {
    if (modal?.mode === "edit") {
      const result = await handleUpdateTask(modal.task.id, data);

      if (!result.ok) return result.error;

      showToast("Изменения сохранены");
      return null;
    }

    const result = await handleCreateTask(data);

    if (!result.ok) return result.error;

    showToast(
      data.date === selectedDate ? "Задача создана" : `Задача добавлена на ${getDateLabel(data.date).toLowerCase()}`,
    );
    return null;
  }

  return (
    <div className="home-page">
      <div className="home-date">
        <div>
          {/* выбранный день и стрелки «назад» / «вперёд» (п. 1.2.8) */}
          <div className="home-day-nav">
            <button
              type="button"
              className="home-day-arrow"
              aria-label="Предыдущий день"
              onClick={() => selectDate(addDays(selectedDate, -1))}
            >
              ‹
            </button>

            <h1 className="home-day-title" aria-live="polite">
              {formatDayTitle(selectedDate)}
              {selectedDate === today && <span className="home-day-badge">сегодня</span>}
            </h1>

            <button
              type="button"
              className="home-day-arrow"
              aria-label="Следующий день"
              onClick={() => selectDate(addDays(selectedDate, 1))}
            >
              ›
            </button>

            {selectedDate !== today && (
              <button type="button" className="home-day-today" onClick={() => selectDate(today)}>
                Сегодня
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          className="home-add-button"
          disabled={isPast}
          title={isPast ? "На прошедший день задачу добавить нельзя" : undefined}
          onClick={() => setModal({ mode: "create", date: selectedDate })}
        >
          + Добавить задачу
        </button>
      </div>

      <div className="home-content">
        <section className="tasks-section">
          <div className="tasks-header">
            <h2>Задачи</h2>
          </div>

          <TaskList
            tasks={tasks}
            visibleTasks={visibleTasks}
            key={selectedDate}
            selectedDate={selectedDate}
            filters={filters}
            onFiltersChange={setFilters}
            isLoading={isLoading}
            error={error}
            onRetry={() => void reloadTasks()}
            onComplete={(task, from) => void completeTask(task, from)}
            onDropToFire={completeTask}
            onFail={(task) => void failTask(task)}
            onEdit={(task) => setModal({ mode: "edit", task })}
            onDelete={(task) => void deleteTask(task)}
          />
        </section>

        <aside className="home-side">
          <CampfireCard
            key={location.key}
            logs={campfire.logs}
            state={campfire.state}
            logsToNextState={campfire.logsToNextState}
            minutesToNextBurn={campfire.minutesToNextBurn}
            isLoading={campfire.isLoading}
            error={campfire.error}
            onRetry={() => void campfire.reloadCampfire()}
            hasActiveTasks={!isLoading && visibleTasks.some((task) => task.status === "active")}
            openFocus={openFocus}
          />

          <Calendar
            key={selectedDate}
            selectedDate={selectedDate}
            onSelect={selectDate}
            marks={getDayMarks(tasks)}
          />
        </aside>
      </div>
      {modal && (
        <CreateTaskModal
          key={modal.mode === "edit" ? modal.task.id : "new"}
          onClose={() => setModal(null)}
          onSubmit={submitTask}
          editingTask={modal.mode === "edit" ? modal.task : null}
          initialDate={modal.mode === "create" ? modal.date : ""}
        />
      )}
    </div>
  );
}
