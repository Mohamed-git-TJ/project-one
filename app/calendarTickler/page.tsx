"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  Authenticated,
  Unauthenticated,
  AuthLoading,
  useQuery,
  useMutation,
} from "convex/react";

import TaskDetailsModal from "@/components/TaskDetailsModal";
import { useSettings } from "@/components/SettingsProvider";

import {
  DndContext,
  DragOverlay,
  useDraggable,
  useDroppable,
  PointerSensor,
  useSensor,
  useSensors,
  pointerWithin,
  type DragEndEvent,
} from "@dnd-kit/core";

import type { ReactNode } from "react";

import { SignInButton } from "@clerk/nextjs";

import {
  Bell,
  CalendarDays,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  Plus,
  CheckCircle2,
  Pencil,
  Trash2,
  X,
} from "lucide-react";

import {
  addDays,
  addMonths,
  format,
  startOfMonth,
  startOfWeek,
  isSameMonth,
} from "date-fns";

import { api } from "../../convex/_generated/api";

import type { Doc, Id } from "../../convex/_generated/dataModel";

// ==================== TYPES ====================

type Reminder = Doc<"reminders">;
type Task = Doc<"tasks">;

type Draft = {
  id?: Id<"reminders">;
  title: string;
  notes: string;
  date: string;
  time: string;
};

type Entry = {
  id: string;
  title: string;
  reminder: boolean;
  done: boolean;
  priority?: string;
};

// ==================== HELPERS ====================

const key = (d: Date) => format(d, "yyyy-MM-dd");

const localDate = (s: string) => new Date(s + "T00:00:00");

const button =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-[#222426] px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed";

const primary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed";

const field =
  "w-full rounded-lg border border-zinc-700 bg-[#111214] px-3 py-2.5 text-sm text-zinc-100 outline-none focus:border-zinc-400 [color-scheme:dark]";

const blank = (date: string): Draft => ({
  title: "",
  notes: "",
  date,
  time: "",
});

// ==================== AUTHENTICATION ====================

export default function CalendarTickler() {
  return (
    <>
      <AuthLoading>
        <div className="p-8 text-zinc-400">Loading calendar…</div>
      </AuthLoading>

      <Unauthenticated>
        <div className="space-y-4 p-8">
          <h1 className="text-2xl font-semibold">Calendar / Tickler File</h1>

          <p className="text-zinc-400">
            Sign in to access your personal calendar.
          </p>

          <SignInButton>
            <button className={primary}>Sign in</button>
          </SignInButton>
        </div>
      </Unauthenticated>

      <Authenticated>
        <MonthlyCalendar />
      </Authenticated>
    </>
  );
}

// ==================== DRAGGABLE ENTRY ====================

function Chip({
  entry,
  onOpen,
  disabled,
}: {
  entry: Entry;
  onOpen: () => void;
  disabled: boolean;
}) {
  const { showPriorityIndicators } = useSettings();
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: entry.id,
    disabled,
  });

  return (
    <div
      ref={setNodeRef}
      className={`flex w-full min-w-0 rounded-md text-[11px] ${
        entry.reminder
          ? "bg-amber-400/10 text-amber-200"
          : "bg-zinc-700/60 text-zinc-200"
      } ${entry.done ? "line-through opacity-50" : ""} ${
        isDragging ? "opacity-30" : ""
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        style={{ touchAction: "none" }}
        className="shrink-0 cursor-grab px-1 active:cursor-grabbing"
        aria-label={`Drag ${entry.title}`}
      >
        ⋮⋮
      </button>

      <button
        type="button"
        onClick={onOpen}
        disabled={disabled}
        title={entry.title}
        className="min-w-0 flex-1 truncate py-1 [[data-display-density=compact]_&]:py-0.5 text-left"
      >
        {!entry.reminder && showPriorityIndicators && (
          <span
            className={`mr-1 inline-block h-1.5 w-1.5 rounded-full ${entry.priority === "high" ? "bg-red-400" : entry.priority === "low" ? "bg-zinc-500" : "bg-amber-400"}`}
          />
        )}
        {entry.title}
      </button>
    </div>
  );
}

// ==================== DROPPABLE DAY ====================

function DayCell({
  date,
  children,
  className,
}: {
  date: string;
  children: ReactNode;
  className: string;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: date,
  });

  return (
    <div
      ref={setNodeRef}
      className={`${className} ${
        isOver ? "ring-2 ring-inset ring-zinc-100" : ""
      }`}
    >
      {children}
    </div>
  );
}

// ==================== MONTHLY CALENDAR ====================

function PanelHandle({
  id,
  title,
  disabled,
}: {
  id: string;
  title: string;
  disabled: boolean;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: `panel:${id}`,
    disabled,
  });
  return (
    <button
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      type="button"
      disabled={disabled}
      aria-label={`Drag ${title}`}
      style={{ touchAction: "none", opacity: isDragging ? 0.3 : 1 }}
      className="shrink-0 cursor-grab px-2 py-2 text-zinc-400"
    >
      ⋮⋮
    </button>
  );
}
function MonthlyCalendar() {
  const settings = useSettings();
  const weekStartsOn = settings.weekStartsOn === "sunday" ? 0 : 1;
  // DRAG AND DROP

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
  );

  const [dragTitle, setDragTitle] = useState("");
  const [quickAdd, setQuickAdd] = useState<string | null>(null);
  const [agendaDays, setAgendaDays] = useState(7);
  const [undo, setUndo] = useState<{
    action: () => Promise<unknown>;
    date: string;
  } | null>(null);
  const [postpone, setPostpone] = useState<Reminder | null>(null);
  const [postponeDate, setPostponeDate] = useState("");
  const dragTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function clearDragTimer() {
    if (dragTimer.current) clearTimeout(dragTimer.current);
    dragTimer.current = null;
  }
  useEffect(
    () => () => {
      if (dragTimer.current) clearTimeout(dragTimer.current);
    },
    [],
  );

  // TASK MODALS

  const [taskId, setTaskId] = useState<Id<"tasks"> | null>(null);

  const [newTask, setNewTask] = useState<string | null>(null);

  // TASK MUTATIONS

  const createTask = useMutation(api.tasks.createTask);

  const moveTask = useMutation(api.tasks.updateTask);
  const toggleTask = useMutation(api.tasks.toggleComplete);

  // REMINDER MUTATIONS

  const moveReminder = useMutation(api.reminders.moveReminder);

  const convert = useMutation(api.reminders.convertToInboxTask);

  const create = useMutation(api.reminders.createReminder);

  const update = useMutation(api.reminders.updateReminder);

  const dismiss = useMutation(api.reminders.setDismissed);

  const remove = useMutation(api.reminders.deleteReminder);

  // DATABASE QUERIES

  const tasks = useQuery(api.tasks.getTasks);

  const reminders = useQuery(api.reminders.getReminders);

  // CALENDAR STATE

  const [today, setToday] = useState(() => key(new Date()));

  const [month, setMonth] = useState(() => startOfMonth(new Date()));

  const [selected, setSelected] = useState(() => key(new Date()));
  const [expandedDay, setExpandedDay] = useState(false);
  const expandedClose = useRef<HTMLButtonElement>(null);
  const expandedScroll = useRef<HTMLDivElement>(null);
  const expandTrigger = useRef<HTMLElement | null>(null);

  // FILTERS

  const [showTasks, setShowTasks] = useState(true);

  const [showReminders, setShowReminders] = useState(true);

  const [showDismissed, setShowDismissed] = useState(false);

  // REMINDER MODAL

  const [draft, setDraft] = useState<Draft | null>(null);

  // ACTION STATE

  const [busy, setBusy] = useState(false);

  const lock = useRef(false);

  const [error, setError] = useState("");

  const [notice, setNotice] = useState("");

  const dialog = useRef<HTMLDialogElement>(null);

  // ==================== REFRESH TODAY ====================

  useEffect(() => {
    const refresh = () => setToday(key(new Date()));

    const timer = window.setInterval(refresh, 30000);

    window.addEventListener("focus", refresh);

    return () => {
      window.clearInterval(timer);

      window.removeEventListener("focus", refresh);
    };
  }, []);

  // ==================== REMINDER DIALOG ====================

  useEffect(() => {
    if (draft && !dialog.current?.open) {
      dialog.current?.showModal();
    } else if (!draft && dialog.current?.open) {
      dialog.current.close();
    }
  }, [draft]);

  useEffect(() => {
    if (!expandedDay) return;
    expandedClose.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      expandTrigger.current?.focus();
    };
  }, [expandedDay]);

  useEffect(() => {
    if (expandedDay) expandedScroll.current?.scrollTo({ top: 0 });
  }, [selected, expandedDay]);

  useEffect(() => {
    if (
      !expandedDay ||
      draft ||
      taskId ||
      newTask !== null ||
      postpone ||
      quickAdd
    )
      return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !lock.current && !dragTitle) {
        event.preventDefault();
        setExpandedDay(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [expandedDay, draft, taskId, newTask, postpone, quickAdd, dragTitle]);

  // ==================== CALENDAR DAYS ====================

  const days = useMemo(() => {
    const first = startOfWeek(month, {
      weekStartsOn,
    });

    return Array.from({ length: 42 }, (_, i) => addDays(first, i));
  }, [month, weekStartsOn]);

  // ==================== GROUP TASKS AND REMINDERS ====================

  const grouped = useMemo(() => {
    const map = new Map<
      string,
      {
        tasks: Task[];
        reminders: Reminder[];
      }
    >();

    const get = (date: string) => {
      if (!map.has(date)) {
        map.set(date, {
          tasks: [],
          reminders: [],
        });
      }

      return map.get(date)!;
    };

    if (showTasks) {
      for (const task of tasks ?? []) {
        if (
          task.status !== "scheduled" ||
          !task.date ||
          (!settings.showCompletedTasks && task.completed)
        ) {
          continue;
        }

        const date = new Date(task.date);

        if (Number.isFinite(date.getTime())) {
          get(key(date)).tasks.push(task);
        }
      }
    }

    if (showReminders) {
      for (const reminder of reminders ?? []) {
        if (showDismissed || !reminder.dismissed) {
          get(reminder.date).reminders.push(reminder);
        }
      }
    }

    for (const group of map.values()) {
      group.tasks.sort(
        (a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt),
      );

      group.reminders.sort(
        (a, b) =>
          (a.time ?? "").localeCompare(b.time ?? "") ||
          a.createdAt - b.createdAt,
      );
    }

    return map;
  }, [
    tasks,
    reminders,
    showTasks,
    showReminders,
    showDismissed,
    settings.showCompletedTasks,
  ]);

  // SELECTED DAY

  const active = grouped.get(selected) ?? {
    tasks: [],
    reminders: [],
  };

  // DUE AND OVERDUE REMINDERS

  const due = (reminders ?? [])
    .filter((reminder) => !reminder.dismissed && reminder.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));

  // ==================== NAVIGATION ====================

  function select(date: string) {
    setSelected(date);

    setMonth(startOfMonth(localDate(date)));
  }

  function expandDay(date: string) {
    expandTrigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    select(date);
    setExpandedDay(true);
  }

  function navigate(amount: number) {
    const next = addMonths(month, amount);

    setMonth(next);
    setSelected(key(next));
  }

  // ==================== OPEN REMINDER ====================

  function open(date: string, reminder?: Reminder) {
    setError("");

    setDraft(
      reminder
        ? {
            id: reminder._id,
            title: reminder.title,
            notes: reminder.notes ?? "",
            date: reminder.date,
            time: reminder.time ?? "",
          }
        : blank(date),
    );
  }

  // ==================== OPEN NEW TASK ====================

  function openNewTask(date: string) {
    setError("");
    select(date);
    setNewTask("");
  }

  // ==================== SAFE DATABASE ACTION ====================

  async function run(action: () => Promise<unknown>, message: string) {
    if (lock.current) return false;

    lock.current = true;

    setBusy(true);
    setError("");
    setNotice("");
    setUndo(null);

    try {
      await action();

      setNotice(message);

      return true;
    } catch (e) {
      console.error(e);

      setError("Could not save the change. Please try again.");

      return false;
    } finally {
      lock.current = false;

      setBusy(false);
    }
  }

  // ==================== SAVE REMINDER ====================

  async function save() {
    if (!draft || !draft.title.trim() || !draft.date) {
      return;
    }

    const { id, title, notes, date, time } = draft;

    const args = {
      title: title.trim(),
      notes: notes.trim() || undefined,
      date,
      time: time || undefined,
    };

    const success = await run(
      () =>
        id
          ? update({
              id,
              ...args,
            })
          : create(args),

      id ? "Reminder updated" : "Reminder created",
    );

    if (success) {
      setDraft(null);
      setShowReminders(true);

      select(date);
    }
  }

  // ==================== DRAG AND DROP ====================

  async function drop({ active, over }: DragEndEvent) {
    clearDragTimer();
    setDragTitle("");

    if (!over || lock.current) {
      return;
    }

    const target = String(over.id);
    const expandedTarget =
      target === "expanded-prev" || target === "expanded-next";
    // Reject stale or background drop targets before any database mutation.
    if (expandedDay !== expandedTarget) return;
    const date = expandedTarget
      ? key(addDays(localDate(selected), target === "expanded-prev" ? -1 : 1))
      : target;

    if (!expandedTarget && !days.some((day) => key(day) === date)) {
      return;
    }

    const sourceId = String(active.id).replace(/^panel:/, "");
    const reminder = reminders?.find((reminder) => reminder._id === sourceId);

    const task = tasks?.find((task) => task._id === sourceId);

    // MOVE REMINDER

    if (reminder && reminder.date !== date) {
      const success = await run(
        () =>
          moveReminder({
            id: reminder._id,
            date,
          }),

        "Reminder moved",
      );

      if (success) {
        setUndo({
          action: () => moveReminder({ id: reminder._id, date: reminder.date }),
          date: reminder.date,
        });
        select(date);
      }

      return;
    }

    // MOVE SCHEDULED TASK

    if (task && task.date && key(new Date(task.date)) !== date) {
      const old = new Date(task.date);

      const next = localDate(date);

      // Preserve the task's existing time.

      next.setHours(
        old.getHours(),
        old.getMinutes(),
        old.getSeconds(),
        old.getMilliseconds(),
      );

      const success = await run(
        () =>
          moveTask({
            id: task._id,
            status: "scheduled",
            date: next.toISOString(),
          }),

        "Task moved",
      );

      if (success) {
        setUndo({
          action: () =>
            moveTask({ id: task._id, status: "scheduled", date: task.date }),
          date: key(old),
        });
        select(date);
      }
    }
  }

  // ==================== CONVERT REMINDER ====================

  function convertReminder(reminder: Reminder) {
    const confirmed = window.confirm(
      `Move “${reminder.title}” to Inbox? Its reminder date and time will be removed.`,
    );

    if (!confirmed) return;

    void run(
      () =>
        convert({
          id: reminder._id,
        }),

      "Moved to Inbox",
    );
  }

  // CURRENTLY SELECTED TASK

  const task = tasks?.find((task) => task._id === taskId);

  // ==================== RENDER ====================

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={(args) =>
        pointerWithin({
          ...args,
          droppableContainers: args.droppableContainers.filter((container) => {
            const isExpandedTarget =
              container.id === "expanded-prev" ||
              container.id === "expanded-next";
            return expandedDay ? isExpandedTarget : !isExpandedTarget;
          }),
        })
      }
      onDragStart={({ active }) => {
        setDragTitle(
          tasks?.find(
            (task) => task._id === String(active.id).replace(/^panel:/, ""),
          )?.title ??
            reminders?.find(
              (reminder) =>
                reminder._id === String(active.id).replace(/^panel:/, ""),
            )?.title ??
            "",
        );
      }}
      onDragOver={({ over }) => {
        clearDragTimer();
        if (expandedDay) return;
        const direction =
          over?.id === "month-prev" ? -1 : over?.id === "month-next" ? 1 : 0;
        if (direction)
          dragTimer.current = setTimeout(
            () => setMonth((m) => addMonths(m, direction)),
            650,
          );
      }}
      onDragCancel={() => {
        clearDragTimer();
        setDragTitle("");
      }}
      onDragEnd={drop}
    >
      <main className="min-h-svh min-w-0 bg-[#111214] p-4 text-zinc-100 sm:p-7">
        <div className="mx-auto max-w-[1720px] space-y-5">
          {/* ==================== HEADER ==================== */}

          <header className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Calendar / Tickler File
              </h1>

              <p className="mt-1 text-sm text-zinc-400">
                Plan ahead. Remember what matters.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                className={button}
                onClick={() => openNewTask(selected)}
                disabled={busy || tasks === undefined}
              >
                <Plus size={16} />
                Task
              </button>

              <button
                className={primary}
                onClick={() => open(selected)}
                disabled={busy || reminders === undefined}
              >
                <Plus size={16} />
                Reminder
              </button>
            </div>
          </header>

          {/* ==================== NOTIFICATIONS ==================== */}

          {notice && (
            <p role="status" className="text-sm text-zinc-300">
              {notice}
              {undo && (
                <button
                  className="ml-3 underline"
                  disabled={busy}
                  onClick={async () => {
                    const previous = undo;
                    if (await run(previous.action, "Move undone"))
                      select(previous.date);
                  }}
                >
                  Undo
                </button>
              )}
            </p>
          )}

          {error && !draft && newTask === null && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}

          {/* ==================== CALENDAR ==================== */}

          <section className="rounded-2xl border border-zinc-700/60 bg-[#191a1c] p-3 sm:p-4">
            {/* CALENDAR TOOLBAR */}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-700/60 bg-[#242628] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  className={button}
                  aria-label="Previous month"
                  onClick={() => navigate(-1)}
                >
                  <ChevronLeft size={16} />
                </button>

                <button
                  className={button}
                  aria-label="Next month"
                  onClick={() => navigate(1)}
                >
                  <ChevronRight size={16} />
                </button>

                <button className={button} onClick={() => select(today)}>
                  Today
                </button>

                <h2 className="ml-2 text-base font-semibold sm:text-lg">
                  {format(month, "MMMM yyyy")}
                </h2>
              </div>

              {/* FILTERS */}

              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-300">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={showTasks}
                    onChange={(e) => setShowTasks(e.target.checked)}
                    className="accent-zinc-300"
                  />
                  Tasks
                </label>

                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={showReminders}
                    onChange={(e) => setShowReminders(e.target.checked)}
                    className="accent-amber-400"
                  />
                  Reminders
                </label>

                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={showDismissed}
                    onChange={(e) => setShowDismissed(e.target.checked)}
                    className="accent-zinc-300"
                  />
                  Dismissed
                </label>
              </div>
            </div>

            {dragTitle && !expandedDay && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <DayCell
                  date="month-prev"
                  className="rounded border border-dashed p-2 text-center text-xs"
                >
                  Hold here: previous month
                </DayCell>
                <DayCell
                  date="month-next"
                  className="rounded border border-dashed p-2 text-center text-xs"
                >
                  Hold here: next month
                </DayCell>
              </div>
            )}
            {/* CALENDAR GRID */}

            <div className="mt-4 overflow-x-auto">
              <div className="min-w-[700px]">
                {/* WEEKDAY HEADINGS */}

                <div className="grid grid-cols-7 gap-1">
                  {(weekStartsOn === 0
                    ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
                    : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
                  ).map((day) => (
                    <div
                      key={day}
                      className="py-2 text-center text-xs font-medium uppercase tracking-wider text-zinc-500"
                    >
                      {day}
                    </div>
                  ))}
                </div>

                {/* MONTH DAYS */}

                <div className="grid grid-cols-7 gap-1">
                  {days.map((day) => {
                    const date = key(day);

                    const group = grouped.get(date) ?? {
                      tasks: [],
                      reminders: [],
                    };

                    const isToday = date === today;

                    const isSelected = date === selected;

                    const inMonth = isSameMonth(day, month);

                    const entries: Entry[] = [
                      ...group.reminders.map((reminder) => ({
                        id: reminder._id,
                        title: reminder.time
                          ? `${reminder.time} ${reminder.title}`
                          : reminder.title,
                        reminder: true,
                        done: reminder.dismissed,
                      })),

                      ...group.tasks.map((task) => ({
                        id: task._id,
                        title: task.title,
                        reminder: false,
                        done: !!task.completed,
                        priority: task.priority,
                      })),
                    ];

                    const visibleEntries =
                      settings.visibleTasksPerDay === "all"
                        ? entries
                        : entries.slice(0, Number(settings.visibleTasksPerDay));

                    return (
                      <DayCell
                        key={date}
                        date={date}
                        className={`group min-h-[120px] min-w-0 rounded-lg border p-2 transition-colors ${
                          isSelected
                            ? "border-zinc-400 bg-[#292b2d]"
                            : "border-zinc-800 bg-[#202123] hover:border-zinc-600"
                        } ${!inMonth ? "opacity-50" : ""}`}
                      >
                        {/* DAY HEADER */}

                        <div className="mb-2 flex items-center justify-between gap-1">
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => select(date)}
                            className={`flex h-7 min-w-7 items-center justify-center rounded-md text-xs font-medium ${
                              isToday
                                ? "bg-zinc-100 text-zinc-950"
                                : "text-zinc-300 hover:bg-zinc-700"
                            }`}
                          >
                            {format(day, "d")}
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title="Expand day"
                              aria-label={`Expand ${date}`}
                              onClick={() => expandDay(date)}
                              className="rounded p-1 text-zinc-500 hover:bg-zinc-700 hover:text-white"
                            >
                              <Maximize2 size={13} />
                            </button>
                            <button
                              type="button"
                              title="Add task or reminder"
                              aria-label={`Add entry on ${date}`}
                              disabled={busy || tasks === undefined}
                              onClick={() => setQuickAdd(date)}
                              className="rounded-md p-1 text-zinc-500 opacity-60 hover:bg-zinc-700 hover:text-white group-hover:opacity-100"
                            >
                              <Plus size={13} />
                            </button>
                          </div>
                        </div>

                        {/* DRAGGABLE ENTRIES */}

                        <div className="space-y-1">
                          {visibleEntries.map((entry) => (
                            <Chip
                              key={entry.id}
                              entry={entry}
                              disabled={busy}
                              onOpen={() => {
                                if (entry.reminder) {
                                  const reminder = group.reminders.find(
                                    (r) => r._id === entry.id,
                                  );

                                  if (reminder) {
                                    open(date, reminder);
                                  }
                                } else {
                                  setTaskId(entry.id as Id<"tasks">);
                                }
                              }}
                            />
                          ))}

                          {entries.length > visibleEntries.length && (
                            <button
                              type="button"
                              onClick={() => expandDay(date)}
                              className="w-full px-1 text-left text-[11px] text-zinc-400 hover:text-zinc-100"
                            >
                              +{entries.length - visibleEntries.length} more
                            </button>
                          )}
                        </div>
                      </DayCell>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* CALENDAR LEGEND */}

            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-zinc-500">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-zinc-400" />
                Scheduled task
              </span>

              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                Reminder
              </span>

              <span>Drag entries using their handles to move them.</span>
            </div>
          </section>

          {/* ==================== LOWER PANELS ==================== */}

          <div className="grid gap-5 xl:grid-cols-2">
            {/* SELECTED DAY */}

            {expandedDay && (
              <div
                className="fixed inset-0 z-50 bg-black/75"
                onClick={() => {
                  if (!busy && !dragTitle) setExpandedDay(false);
                }}
              />
            )}
            <section
              role={expandedDay ? "dialog" : undefined}
              aria-modal={expandedDay ? true : undefined}
              aria-label={expandedDay ? "Expanded calendar day" : undefined}
              className={
                expandedDay
                  ? "fixed inset-3 z-[55] mx-auto flex max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-[#191a1c] p-4 shadow-2xl sm:inset-8 sm:p-6"
                  : "space-y-3 rounded-2xl border border-zinc-700/60 bg-[#191a1c] p-5"
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 font-semibold">
                    <CalendarDays size={17} />

                    {format(localDate(selected), "EEEE, d MMMM yyyy")}
                  </h2>

                  <p className="mt-1 text-xs text-zinc-500">
                    {active.tasks.length} tasks · {active.reminders.length}{" "}
                    reminders
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {expandedDay ? (
                    <>
                      <button
                        className={button}
                        aria-label="Previous day"
                        disabled={busy || !!dragTitle}
                        onClick={() =>
                          select(key(addDays(localDate(selected), -1)))
                        }
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <button
                        className={button}
                        aria-label="Next day"
                        disabled={busy || !!dragTitle}
                        onClick={() =>
                          select(key(addDays(localDate(selected), 1)))
                        }
                      >
                        <ChevronRight size={16} />
                      </button>
                      <button
                        ref={expandedClose}
                        className={button}
                        aria-label="Close expanded day"
                        disabled={busy || !!dragTitle}
                        onClick={() => setExpandedDay(false)}
                      >
                        <X size={16} />
                      </button>
                    </>
                  ) : (
                    <button
                      className={button}
                      aria-label="Expand selected day"
                      onClick={() => expandDay(selected)}
                    >
                      <Maximize2 size={15} />
                    </button>
                  )}
                  <button
                    className={button}
                    disabled={busy || tasks === undefined}
                    onClick={() => openNewTask(selected)}
                  >
                    <Plus size={14} />
                    Task
                  </button>

                  <button
                    className={button}
                    disabled={busy || reminders === undefined}
                    onClick={() => open(selected)}
                  >
                    <Plus size={14} />
                    Reminder
                  </button>
                </div>
              </div>

              {expandedDay && (
                <div className="mt-3 grid shrink-0 grid-cols-2 gap-2 text-xs text-zinc-400">
                  <DayCell
                    date="expanded-prev"
                    className="rounded-lg border border-dashed border-zinc-600 p-2 text-center"
                  >
                    Drop to previous day
                  </DayCell>
                  <DayCell
                    date="expanded-next"
                    className="rounded-lg border border-dashed border-zinc-600 p-2 text-center"
                  >
                    Drop to next day
                  </DayCell>
                </div>
              )}
              {expandedDay && (notice || error) && (
                <div className="mt-2 text-sm" role="status">
                  {error || notice}
                  {undo && (
                    <button
                      className="ml-3 underline"
                      disabled={busy}
                      onClick={async () => {
                        const previous = undo;
                        if (await run(previous.action, "Move undone"))
                          select(previous.date);
                      }}
                    >
                      Undo
                    </button>
                  )}
                </div>
              )}
              <div
                ref={expandedScroll}
                className={
                  expandedDay
                    ? "mogtd-task-list mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1"
                    : "mogtd-task-list space-y-3"
                }
              >
                {/* EMPTY DAY */}

                {!active.tasks.length && !active.reminders.length && (
                  <p className="py-4 text-sm text-zinc-400">
                    Nothing scheduled for this day.
                  </p>
                )}

                {/* SELECTED DAY REMINDERS */}

                {active.reminders.length > 0 && (
                  <h3 className="text-sm font-semibold text-amber-200">
                    Reminders · {active.reminders.length}
                  </h3>
                )}
                {active.reminders.map((reminder) => (
                  <div
                    key={reminder._id}
                    className={`mogtd-task-row rounded-lg border border-amber-400/15 bg-amber-400/5 p-3 ${
                      reminder.dismissed ? "opacity-50" : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <PanelHandle
                        id={reminder._id}
                        title={reminder.title}
                        disabled={busy}
                      />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => open(reminder.date, reminder)}
                          className={`break-words text-left text-sm font-medium text-amber-200 hover:text-amber-100 ${
                            reminder.dismissed ? "line-through" : ""
                          }`}
                        >
                          {reminder.title}
                        </button>

                        <p className="mt-1 text-xs text-zinc-500">
                          Reminder
                          {reminder.time ? ` · ${reminder.time}` : ""}
                          {reminder.dismissed ? " · Dismissed" : ""}
                        </p>

                        {reminder.notes && (
                          <p className="mt-2 whitespace-pre-wrap break-words text-xs text-zinc-400">
                            {reminder.notes}
                          </p>
                        )}
                      </div>

                      {/* REMINDER ACTIONS */}

                      <div className="flex flex-wrap items-center gap-1">
                        {!reminder.dismissed && (
                          <button
                            className={button}
                            disabled={busy}
                            onClick={() => {
                              setError("");
                              setPostpone(reminder);
                              setPostponeDate(
                                key(addDays(localDate(today), 1)),
                              );
                            }}
                          >
                            Postpone
                          </button>
                        )}
                        <button
                          type="button"
                          className={button}
                          disabled={busy}
                          title="Convert to Inbox task"
                          onClick={() => convertReminder(reminder)}
                        >
                          To Inbox
                        </button>

                        <button
                          type="button"
                          className={button}
                          disabled={busy}
                          aria-label={
                            reminder.dismissed
                              ? "Restore reminder"
                              : "Dismiss reminder"
                          }
                          title={
                            reminder.dismissed
                              ? "Restore reminder"
                              : "Dismiss reminder"
                          }
                          onClick={() =>
                            void run(
                              () =>
                                dismiss({
                                  id: reminder._id,
                                  dismissed: !reminder.dismissed,
                                }),

                              reminder.dismissed
                                ? "Reminder restored"
                                : "Reminder dismissed",
                            )
                          }
                        >
                          <CheckCircle2 size={15} />
                        </button>

                        <button
                          type="button"
                          className={button}
                          disabled={busy}
                          aria-label="Edit reminder"
                          onClick={() => open(reminder.date, reminder)}
                        >
                          <Pencil size={14} />
                        </button>

                        <button
                          type="button"
                          className={`${button} hover:text-red-400`}
                          disabled={busy}
                          aria-label="Delete reminder"
                          onClick={() => {
                            if (window.confirm("Delete this reminder?")) {
                              void run(
                                () =>
                                  remove({
                                    id: reminder._id,
                                  }),

                                "Reminder deleted",
                              );
                            }
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {/* SELECTED DAY TASKS */}

                {active.tasks.length > 0 && (
                  <h3 className="text-sm font-semibold text-zinc-300">
                    Tasks · {active.tasks.filter((t) => t.completed).length}/
                    {active.tasks.length} completed
                  </h3>
                )}
                {active.tasks.map((task) => (
                  <div
                    key={task._id}
                    className="mogtd-task-row flex items-start gap-3 rounded-lg border border-zinc-700/60 bg-[#222426] p-3"
                  >
                    <PanelHandle
                      id={task._id}
                      title={task.title}
                      disabled={busy}
                    />
                    <button
                      type="button"
                      aria-label={
                        task.completed ? "Mark incomplete" : "Complete task"
                      }
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => toggleTask({ id: task._id }),
                          task.completed ? "Task reopened" : "Task completed",
                        )
                      }
                      className={`mt-0.5 shrink-0 ${
                        task.completed ? "text-zinc-300" : "text-zinc-600"
                      }`}
                    >
                      <CheckCircle2 size={17} />
                    </button>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setTaskId(task._id)}
                        className={`break-words text-left text-sm font-medium hover:text-white ${
                          task.completed
                            ? "text-zinc-500 line-through"
                            : "text-zinc-200"
                        }`}
                      >
                        {settings.showPriorityIndicators && (
                          <span
                            className={`mr-2 inline-block h-2 w-2 rounded-full ${task.priority === "high" ? "bg-red-400" : task.priority === "low" ? "bg-zinc-500" : "bg-amber-400"}`}
                          />
                        )}
                        {task.title}
                      </button>

                      <p className="text-xs text-zinc-500">
                        Scheduled task ·{" "}
                        {task.completed ? "Completed" : "Pending"}
                      </p>

                      {task.notes && (
                        <p className="mt-1 whitespace-pre-wrap break-words text-xs text-zinc-400">
                          {task.notes}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      className={button}
                      aria-label="Edit task details"
                      onClick={() => setTaskId(task._id)}
                    >
                      <Pencil size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* ==================== DUE AND OVERDUE ==================== */}

            <section className="space-y-3 rounded-2xl border border-zinc-700/60 bg-[#191a1c] p-5">
              <h2 className="flex items-center gap-2 font-semibold">
                <Bell size={16} className="text-amber-300" />
                Due & overdue
                <span className="text-xs text-zinc-400">{due.length}</span>
              </h2>

              <p className="text-xs text-zinc-500">
                Undismissed reminders through today, regardless of calendar
                filters.
              </p>

              {!due.length && (
                <p className="text-sm text-zinc-400">You're all caught up.</p>
              )}

              {due.map((reminder) => (
                <div
                  key={reminder._id}
                  className="mogtd-task-row flex flex-wrap items-center gap-2 rounded-lg border border-zinc-700/60 p-3"
                >
                  <button
                    className="min-w-0 flex-1 text-left"
                    onClick={() => {
                      setShowReminders(true);

                      select(reminder.date);
                    }}
                  >
                    <span className="block break-words text-sm">
                      {reminder.title}
                    </span>

                    <span className="text-xs text-zinc-400">
                      {format(localDate(reminder.date), "d MMM yyyy")}

                      {reminder.time ? ` · ${reminder.time}` : ""}
                    </span>
                  </button>

                  <button
                    className={button}
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setPostpone(reminder);
                      setPostponeDate(key(addDays(localDate(today), 1)));
                    }}
                  >
                    Postpone
                  </button>
                  <button
                    type="button"
                    className={button}
                    disabled={busy}
                    onClick={() => convertReminder(reminder)}
                  >
                    To Inbox
                  </button>

                  <button
                    className={button}
                    disabled={busy}
                    aria-label="Dismiss reminder"
                    onClick={() =>
                      void run(
                        () =>
                          dismiss({
                            id: reminder._id,
                            dismissed: true,
                          }),

                        "Reminder dismissed",
                      )
                    }
                  >
                    <CheckCircle2 size={15} />
                  </button>
                </div>
              ))}
            </section>
          </div>

          <section className="rounded-2xl border border-zinc-700/60 bg-[#191a1c] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Upcoming agenda</h2>
              <select
                aria-label="Agenda range"
                className={button}
                value={agendaDays}
                onChange={(e) => setAgendaDays(Number(e.target.value))}
              >
                {[7, 14, 30].map((n) => (
                  <option key={n} value={n}>
                    Next {n} days
                  </option>
                ))}
              </select>
            </div>
            {Array.from({ length: agendaDays }, (_, i) =>
              key(addDays(localDate(today), i)),
            ).map((date) => {
              const group = grouped.get(date);
              const pending = group?.tasks.filter((t) => !t.completed) ?? [];
              const alerts = group?.reminders.filter((r) => !r.dismissed) ?? [];
              if (!pending.length && !alerts.length) return null;
              return (
                <div
                  key={date}
                  className="border-t border-zinc-800 pt-2 space-y-1"
                >
                  <h3 className="text-xs text-zinc-400">
                    {format(localDate(date), "EEE, d MMM")}
                  </h3>
                  {pending.map((t) => (
                    <button
                      key={t._id}
                      className="block text-left text-sm hover:underline"
                      onClick={() => setTaskId(t._id)}
                    >
                      {t.title}
                    </button>
                  ))}
                  {alerts.map((r) => (
                    <button
                      key={r._id}
                      className="block text-left text-sm text-amber-200 hover:underline"
                      onClick={() => open(r.date, r)}
                    >
                      {r.time ? `${r.time} ` : ""}
                      {r.title}
                    </button>
                  ))}
                </div>
              );
            })}
            {!Array.from({ length: agendaDays }, (_, i) =>
              grouped.get(key(addDays(localDate(today), i))),
            ).some(
              (g) =>
                g?.tasks.some((t) => !t.completed) ||
                g?.reminders.some((r) => !r.dismissed),
            ) && <p className="text-sm text-zinc-400">Nothing upcoming.</p>}
          </section>
          {quickAdd && (
            <div
              className="fixed inset-0 z-[75] grid place-items-center bg-black/70 p-4"
              onClick={() => setQuickAdd(null)}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Add entry"
                className="w-full max-w-xs space-y-3 rounded-xl border border-zinc-700 bg-[#191a1c] p-5"
                onClick={(e) => e.stopPropagation()}
              >
                <h2>Add to {format(localDate(quickAdd), "d MMMM")}</h2>
                <button
                  className={`${button} w-full`}
                  onClick={() => {
                    openNewTask(quickAdd);
                    setQuickAdd(null);
                  }}
                >
                  Create task
                </button>
                <button
                  className={`${button} w-full text-amber-200`}
                  onClick={() => {
                    open(quickAdd);
                    setQuickAdd(null);
                  }}
                >
                  Create reminder
                </button>
                <button
                  className={`${button} w-full`}
                  onClick={() => setQuickAdd(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
          {postpone && (
            <div className="fixed inset-0 z-[75] grid place-items-center bg-black/70 p-4">
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Postpone reminder"
                className="w-full max-w-sm space-y-3 rounded-xl border border-zinc-700 bg-[#191a1c] p-5"
              >
                <h2>Postpone {postpone.title}</h2>
                <div className="flex flex-wrap gap-2">
                  {[
                    ["Tomorrow", key(addDays(localDate(today), 1))],
                    ["In 7 days", key(addDays(localDate(today), 7))],
                    ["In 1 month", key(addMonths(localDate(today), 1))],
                  ].map(([label, date]) => (
                    <button
                      key={label}
                      className={button}
                      onClick={() => setPostponeDate(date)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <input
                  type="date"
                  aria-label="New reminder date"
                  className={field}
                  min={key(addDays(localDate(today), 1))}
                  value={postponeDate}
                  onChange={(e) => setPostponeDate(e.target.value)}
                />
                {error && (
                  <p role="alert" className="text-red-400 text-sm">
                    {error}
                  </p>
                )}
                <button
                  className={primary}
                  disabled={busy || postponeDate <= today}
                  onClick={async () => {
                    const previous = postpone;
                    if (
                      await run(
                        () =>
                          moveReminder({
                            id: previous._id,
                            date: postponeDate,
                          }),
                        "Reminder postponed",
                      )
                    ) {
                      setUndo({
                        action: () =>
                          moveReminder({
                            id: previous._id,
                            date: previous.date,
                          }),
                        date: previous.date,
                      });
                      setPostpone(null);
                    }
                  }}
                >
                  Postpone
                </button>{" "}
                <button
                  className={button}
                  disabled={busy}
                  onClick={() => setPostpone(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
          {/* ==================== REMINDER MODAL ==================== */}

          <dialog
            ref={dialog}
            onCancel={(e) => {
              e.preventDefault();

              if (!lock.current) {
                setDraft(null);
              }
            }}
            className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-zinc-600 bg-[#191a1c] p-0 text-zinc-100 shadow-2xl backdrop:bg-black/75"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();

                void save();
              }}
            >
              {draft && (
                <>
                  {/* REMINDER HEADER */}

                  <header className="flex items-center justify-between border-b border-zinc-700 bg-[#242628] p-5">
                    <h2 className="font-semibold">
                      {draft.id ? "Edit reminder" : "New reminder"}
                    </h2>

                    <button
                      type="button"
                      className={button}
                      disabled={busy}
                      aria-label="Close"
                      onClick={() => setDraft(null)}
                    >
                      <X size={16} />
                    </button>
                  </header>

                  {/* REMINDER FIELDS */}

                  <fieldset disabled={busy} className="space-y-4 p-5">
                    <label className="block space-y-1 text-sm">
                      Title
                      <input
                        autoFocus
                        required
                        maxLength={200}
                        className={field}
                        value={draft.title}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            title: e.target.value,
                          })
                        }
                      />
                    </label>

                    <label className="block space-y-1 text-sm">
                      Notes
                      <textarea
                        rows={4}
                        maxLength={10000}
                        className={field}
                        value={draft.notes}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            notes: e.target.value,
                          })
                        }
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1 text-sm">
                        Date
                        <input
                          type="date"
                          required
                          className={field}
                          value={draft.date}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              date: e.target.value,
                            })
                          }
                        />
                      </label>

                      <label className="block space-y-1 text-sm">
                        Time (optional)
                        <input
                          type="time"
                          className={field}
                          value={draft.time}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              time: e.target.value,
                            })
                          }
                        />
                      </label>
                    </div>

                    {error && (
                      <p role="alert" className="text-sm text-red-400">
                        {error}
                      </p>
                    )}
                  </fieldset>

                  {/* REMINDER FOOTER */}

                  <footer className="flex justify-end gap-2 border-t border-zinc-700 p-4">
                    <button
                      type="button"
                      className={button}
                      disabled={busy}
                      onClick={() => setDraft(null)}
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      className={primary}
                      disabled={busy || !draft.title.trim() || !draft.date}
                    >
                      {busy ? "Saving…" : "Save reminder"}
                    </button>
                  </footer>
                </>
              )}
            </form>
          </dialog>

          {/* ==================== CREATE SCHEDULED TASK MODAL ==================== */}

          {newTask !== null && (
            <div className="fixed inset-0 z-[70] grid place-items-center bg-black/75 p-4">
              <form
                role="dialog"
                aria-modal="true"
                aria-label="Create scheduled task"
                className="w-full max-w-md space-y-4 rounded-xl border border-zinc-700 bg-[#191a1c] p-5"
                onSubmit={async (e) => {
                  e.preventDefault();

                  if (!newTask.trim()) {
                    return;
                  }

                  const success = await run(
                    () =>
                      createTask({
                        title: newTask.trim(),

                        status: "scheduled",

                        date: localDate(selected).toISOString(),
                      }),

                    "Task created",
                  );

                  if (success) {
                    setNewTask(null);

                    setShowTasks(true);
                  }
                }}
              >
                <div>
                  <h2 className="text-lg font-semibold">Add scheduled task</h2>

                  <p className="mt-1 text-xs text-zinc-400">
                    {format(localDate(selected), "EEEE, d MMMM yyyy")}
                  </p>
                </div>

                <label className="block space-y-2 text-sm">
                  Task title
                  <input
                    autoFocus
                    className={field}
                    value={newTask}
                    placeholder="What needs to be done?"
                    disabled={busy}
                    onChange={(e) => setNewTask(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && !lock.current) {
                        setNewTask(null);
                      }
                    }}
                    required
                  />
                </label>

                {error && (
                  <p role="alert" className="text-sm text-red-400">
                    {error}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className={button}
                    disabled={busy}
                    onClick={() => setNewTask(null)}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className={primary}
                    disabled={busy || !newTask.trim()}
                  >
                    {busy ? "Creating…" : "Create task"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ==================== SHARED TASK DETAILS MODAL ==================== */}

          {task && (
            <MonthlyTaskDetails
              key={task._id}
              task={task}
              contexts={Array.from(
                new Set([
                  "@Work",
                  "@Home",
                  "@Computer",
                  "@Phone",
                  "@Errands",

                  ...(tasks ?? []).flatMap((task) => task.contexts ?? []),
                ]),
              )}
              onClose={() => setTaskId(null)}
              onSaved={(date) => {
                select(date);

                setTaskId(null);

                setNotice("Task updated");
              }}
            />
          )}
        </div>
      </main>

      {/* ==================== DRAG OVERLAY ==================== */}

      <DragOverlay zIndex={100}>
        {dragTitle ? (
          <div className="rounded-lg border border-zinc-500 bg-zinc-800 p-2 text-sm text-white shadow-xl">
            {dragTitle}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

// ==================== MONTHLY TASK DETAILS ====================

function MonthlyTaskDetails({
  task: selectedTask,
  contexts: allContexts,
  onClose,
  onSaved,
}: {
  task: Task;
  contexts: string[];
  onClose: () => void;
  onSaved: (date: string) => void;
}) {
  // DATABASE

  const projects = useQuery(api.projects.getProjects) ?? [];

  const update = useMutation(api.tasks.updateTaskDetails);

  const complete = useMutation(api.tasks.toggleComplete);

  const remove = useMutation(api.tasks.deleteTask);
  const { confirmTaskDeletion } = useSettings();

  // ACTION STATE

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const lock = useRef(false);

  // SCHEDULED DATE

  const [date, setDate] = useState(() => key(new Date(selectedTask.date!)));

  // RECURRENCE WEEKDAYS

  const recurrenceWeekdays = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ].map((value) => ({
    value,
    label: value.slice(0, 3),
  }));

  // ==================== TASK DETAILS STATE ====================

  const [detailsTitle, setDetailsTitle] = useState(selectedTask.title);

  const [detailsNotes, setDetailsNotes] = useState(selectedTask.notes ?? "");

  const [detailsPriority, setDetailsPriority] = useState<
    "low" | "medium" | "high"
  >(
    selectedTask.priority === "high" || selectedTask.priority === "low"
      ? selectedTask.priority
      : "medium",
  );

  const [detailsContexts, setDetailsContexts] = useState(
    selectedTask.contexts ?? [],
  );

  const [newContext, setNewContext] = useState("");

  const [detailsProjectId, setDetailsProjectId] = useState(
    selectedTask.projectId,
  );

  const [detailsRecurring, setDetailsRecurring] = useState(
    !!selectedTask.recurring,
  );

  const [detailsRecurrenceType, setDetailsRecurrenceType] = useState<
    "daily" | "weekly" | "monthly" | "yearly"
  >(
    selectedTask.recurrenceType === "daily" ||
      selectedTask.recurrenceType === "monthly" ||
      selectedTask.recurrenceType === "yearly"
      ? selectedTask.recurrenceType
      : "weekly",
  );

  const [detailsRecurrenceInterval, setDetailsRecurrenceInterval] = useState(
    selectedTask.recurrenceInterval ?? 1,
  );

  const [detailsRecurrenceCount, setDetailsRecurrenceCount] = useState(
    selectedTask.recurrenceCount,
  );

  const [detailsRecurrenceDays, setDetailsRecurrenceDays] = useState(
    selectedTask.recurrenceDays?.length
      ? selectedTask.recurrenceDays
      : [
          recurrenceWeekdays[(new Date(selectedTask.date!).getUTCDay() + 6) % 7]
            .value,
        ],
  );

  const [detailsRecurrenceEndDate, setDetailsRecurrenceEndDate] = useState(
    selectedTask.recurrenceEndDate ?? "",
  );

  const isBusy = () => busy;

  // ==================== SAFE ACTION ====================

  async function run(action: () => Promise<unknown>, done: () => void) {
    if (lock.current) return;

    lock.current = true;

    setBusy(true);
    setError("");

    try {
      await action();

      done();
    } catch (e) {
      console.error(e);

      setError("Could not update task. Check your entries and retry.");
    } finally {
      lock.current = false;

      setBusy(false);
    }
  }

  // ==================== SAVE TASK DETAILS ====================

  async function saveTaskDetails() {
    if (!date || !detailsTitle.trim()) {
      setError("A title and scheduled date are required.");

      return;
    }

    if (
      detailsRecurring &&
      (!Number.isInteger(detailsRecurrenceInterval) ||
        detailsRecurrenceInterval < 1)
    ) {
      setError("Enter a valid recurrence interval.");

      return;
    }

    if (
      detailsRecurring &&
      detailsRecurrenceCount !== undefined &&
      (!Number.isInteger(detailsRecurrenceCount) || detailsRecurrenceCount < 0)
    ) {
      setError("Enter a valid number of repeats.");

      return;
    }

    if (
      detailsRecurring &&
      detailsRecurrenceType === "weekly" &&
      detailsRecurrenceDays.length === 0
    ) {
      setError("Select at least one recurrence weekday.");

      return;
    }

    const next = localDate(date);

    const old = new Date(selectedTask.date!);

    // Preserve the original task time.

    next.setHours(
      old.getHours(),
      old.getMinutes(),
      old.getSeconds(),
      old.getMilliseconds(),
    );

    await run(
      () =>
        update({
          id: selectedTask._id,

          title: detailsTitle.trim(),

          notes: detailsNotes,

          priority: detailsPriority,

          contexts: detailsContexts,

          projectId: detailsProjectId,

          date: date === key(old) ? undefined : next.toISOString(),

          recurring: detailsRecurring,

          recurrenceType: detailsRecurring ? detailsRecurrenceType : undefined,

          recurrenceInterval: detailsRecurring
            ? detailsRecurrenceInterval
            : undefined,

          recurrenceCount: detailsRecurring
            ? detailsRecurrenceCount
            : undefined,

          recurrenceDays:
            detailsRecurring && detailsRecurrenceType === "weekly"
              ? detailsRecurrenceDays
              : undefined,

          recurrenceEndDate: detailsRecurring
            ? detailsRecurrenceEndDate || undefined
            : undefined,
        }),

      () => onSaved(date),
    );
  }

  // ==================== DELETE TASK ====================

  async function deleteItem(id: Id<"tasks">) {
    if (!confirmTaskDeletion || window.confirm("Delete this task?")) {
      await run(
        () => remove({ id }),

        onClose,
      );
    }
  }

  // ==================== ESCAPE TO CLOSE ====================

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !lock.current) {
        onClose();
      }
    };

    window.addEventListener("keydown", handler);

    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  // ==================== SHARED MODAL ====================

  return (
    <>
      {/* BACKDROP */}

      <div
        className="fixed inset-0 z-[65] bg-black/75"
        onClick={() => {
          if (!lock.current) {
            onClose();
          }
        }}
      />

      <TaskDetailsModal
        selectedTask={selectedTask}
        projects={projects}
        allContexts={allContexts}
        recurrenceWeekdays={recurrenceWeekdays}
        isBusy={isBusy}
        saveTaskDetails={saveTaskDetails}
        deleteItem={deleteItem}
        onClose={() => {
          if (!lock.current) {
            onClose();
          }
        }}
        detailsTitle={detailsTitle}
        setDetailsTitle={setDetailsTitle}
        detailsNotes={detailsNotes}
        setDetailsNotes={setDetailsNotes}
        detailsPriority={detailsPriority}
        setDetailsPriority={setDetailsPriority}
        detailsContexts={detailsContexts}
        setDetailsContexts={setDetailsContexts}
        newContext={newContext}
        setNewContext={setNewContext}
        detailsProjectId={detailsProjectId}
        setDetailsProjectId={setDetailsProjectId}
        detailsRecurring={detailsRecurring}
        setDetailsRecurring={setDetailsRecurring}
        detailsRecurrenceType={detailsRecurrenceType}
        setDetailsRecurrenceType={setDetailsRecurrenceType}
        detailsRecurrenceInterval={detailsRecurrenceInterval}
        setDetailsRecurrenceInterval={setDetailsRecurrenceInterval}
        detailsRecurrenceCount={detailsRecurrenceCount}
        setDetailsRecurrenceCount={setDetailsRecurrenceCount}
        detailsRecurrenceDays={detailsRecurrenceDays}
        setDetailsRecurrenceDays={setDetailsRecurrenceDays}
        detailsRecurrenceEndDate={detailsRecurrenceEndDate}
        setDetailsRecurrenceEndDate={setDetailsRecurrenceEndDate}
        // SCHEDULED DATE EDITOR

        scheduleControl={
          <div className="space-y-2">
            <label className="block space-y-1 text-sm">
              Scheduled date
              <input
                type="date"
                className={field}
                value={date}
                disabled={busy}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>

            {error && (
              <p role="alert" className="text-sm text-red-400">
                {error}
              </p>
            )}
          </div>
        }
        // COMPLETE / UNCOMPLETE TASK

        extraActions={
          <button
            type="button"
            className={button}
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  "Change completion status? Unsaved edits will not be saved.",
                )
              ) {
                void run(
                  () =>
                    complete({
                      id: selectedTask._id,
                    }),

                  onClose,
                );
              }
            }}
          >
            {selectedTask.completed ? "Mark incomplete" : "Complete"}
          </button>
        }
      />
    </>
  );
}
