"use client";

import { useRef, useState } from "react";

import {
  Authenticated,
  Unauthenticated,
  AuthLoading,
  useQuery,
  useMutation,
} from "convex/react";

import { SignInButton, useClerk, useUser } from "@clerk/nextjs";

import {
  Settings as SettingsIcon,
  ListTodo,
  UserRound,
  RotateCcw,
  Palette,
  Check,
  CalendarDays,
  Database,
  Download,
  Folder,
  CalendarClock,
  ShieldAlert,
} from "lucide-react";

import { api } from "../../convex/_generated/api";

import { DEFAULT_SETTINGS, type Settings } from "../../lib/settings";
import { exportWorkspace, exportTasks } from "../../lib/workspaceExport";

// ==================== SHARED STYLES ====================

const button =
  "rounded-lg border border-zinc-700 bg-[#222426] px-4 py-2 text-sm text-zinc-200 transition hover:bg-zinc-700 disabled:opacity-40";

const section =
  "overflow-hidden rounded-2xl border border-zinc-700/70 bg-[#191a1c]";

const sectionHeader =
  "flex items-center gap-2 border-b border-zinc-700/70 bg-[#282a2c] px-5 py-4 font-semibold";

const selectStyle =
  "rounded-lg border border-zinc-700 bg-[#111214] px-3 py-2 text-sm text-zinc-100 disabled:opacity-50";

// ==================== TOGGLE ====================

function Toggle({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-40 ${
        checked ? "border-zinc-200 bg-zinc-200" : "border-zinc-600 bg-zinc-800"
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 size-[18px] rounded-full transition-transform ${
          checked ? "translate-x-5 bg-zinc-900" : "translate-x-0 bg-zinc-500"
        }`}
      />
    </button>
  );
}

// ==================== DENSITY PREVIEW ====================

function DensityPreview({ compact }: { compact: boolean }) {
  return (
    <div
      className={`rounded-lg border border-zinc-700/60 bg-[#111214] p-3 ${
        compact ? "space-y-1" : "space-y-2"
      }`}
    >
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className={`flex items-center gap-2 rounded-md border border-zinc-700/60 bg-[#282a2c] px-2 ${
            compact ? "py-1" : "py-2"
          }`}
        >
          <span className="size-3 rounded-full border border-zinc-500" />

          <span
            className={`h-1.5 rounded-full bg-zinc-600 ${
              index === 1 ? "w-16" : "w-24"
            }`}
          />
        </div>
      ))}
    </div>
  );
}

// ==================== PREFERENCES ====================

function Preferences() {
  const settings = useQuery(api.settings.get);
  const save = useMutation(api.settings.save);

  const clerk = useClerk();
  const { user } = useUser();
  const accountLock = useRef(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountConfirmation, setAccountConfirmation] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [accountError, setAccountError] = useState("");
  const workspace = useQuery(api.workspace.getWorkspace);
  const [exportError, setExportError] = useState("");
  const clearWorkspace = useMutation(api.workspace.clearWorkspace);
  const clearLock = useRef(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState("");
  const [clearNotice, setClearNotice] = useState("");
  const hasData =
    !!workspace &&
    workspace.tasks.length +
      workspace.projects.length +
      workspace.reminders.length >
      0;

  async function confirmClear() {
    if (
      accountLock.current ||
      !clearOpen ||
      confirmation !== "DELETE" ||
      clearLock.current ||
      !hasData
    )
      return;
    clearLock.current = true;
    setClearing(true);
    setClearError("");
    try {
      const result = await clearWorkspace({ confirmation: "DELETE" });
      setClearNotice(
        `Workspace cleared: ${result.tasks} tasks, ${result.projects} projects and ${result.reminders} reminders removed.`,
      );
      setClearOpen(false);
      setConfirmation("");
    } catch {
      setClearError(
        "Could not confirm that your workspace was cleared. Check your workspace before retrying.",
      );
    } finally {
      clearLock.current = false;
      setClearing(false);
    }
  }

  function downloadData(format: "json" | "csv") {
    if (!workspace) return;
    setExportError("");
    try {
      if (format === "json") exportWorkspace(workspace);
      else exportTasks(workspace);
    } catch {
      setExportError("Could not export your data. Please try again.");
    }
  }
  const lock = useRef(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const current = settings ?? DEFAULT_SETTINGS;
  const disabled = !settings || busy || deletingAccount;

  async function update(value: Partial<Settings>) {
    if (lock.current || accountLock.current) return;

    lock.current = true;
    setBusy(true);
    setError("");

    try {
      await save(value);
    } catch {
      setError("Could not save settings. Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function confirmAccountDeletion() {
    if (
      !user ||
      !accountOpen ||
      accountConfirmation !== "DELETE MY ACCOUNT" ||
      accountLock.current ||
      clearLock.current ||
      lock.current
    )
      return;
    accountLock.current = true;
    setDeletingAccount(true);
    setAccountError("");
    try {
      await user.delete();
      window.location.replace("/");
    } catch {
      setAccountError(
        "Account deletion could not be confirmed. If you need to verify your identity, use Manage account and its security settings. Check your account before retrying.",
      );
      accountLock.current = false;
      setDeletingAccount(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-8">
      {/* HEADER */}

      <header className="flex items-center gap-3">
        <SettingsIcon className="size-7 text-zinc-400" />

        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Settings
          </h1>

          <p className="text-sm text-zinc-400">
            Personalise your productivity system.
          </p>
        </div>
      </header>

      {/* APPEARANCE */}

      <section className={section}>
        <h2 className={sectionHeader}>
          <Palette className="size-4" />
          Appearance
        </h2>

        {/* SECTION COLOURS */}

        <div className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Section colours</p>

              <p className="mt-1 text-xs text-zinc-400">
                Use distinct colours for workspace section headers.
              </p>
            </div>

            <Toggle
              label="Section colours"
              checked={current.colouredHeaders}
              disabled={disabled}
              onChange={(value) =>
                void update({
                  colouredHeaders: value,
                })
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              {
                title: "Today",
                background: "#23354b",
                foreground: "#bfdbfe",
              },
              {
                title: "Inbox",
                background: "#352b49",
                foreground: "#c4b5fd",
              },
              {
                title: "Incubator",
                background: "#403522",
                foreground: "#fcd34d",
              },
              {
                title: "Calendar",
                background: "#203c32",
                foreground: "#d1fae5",
              },
            ].map((item) => (
              <div
                key={item.title}
                style={{
                  backgroundColor: current.colouredHeaders
                    ? item.background
                    : "#282a2c",
                  color: current.colouredHeaders ? item.foreground : "#e4e4e7",
                }}
                className="rounded-lg border border-white/5 px-3 py-3 text-center text-xs font-medium transition-colors"
              >
                {item.title}
              </div>
            ))}
          </div>
        </div>

        {/* DISPLAY DENSITY */}

        <div className="space-y-4 border-t border-zinc-800 p-5">
          <div>
            <p className="text-sm font-medium">Display density</p>

            <p className="mt-1 text-xs text-zinc-400">
              Choose how much space tasks occupy in your workspace.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {(["comfortable", "compact"] as const).map((density) => {
              const selected = current.displayDensity === density;

              return (
                <button
                  key={density}
                  type="button"
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() =>
                    void update({
                      displayDensity: density,
                    })
                  }
                  className={`space-y-3 rounded-xl border p-3 text-left transition disabled:opacity-50 ${
                    selected
                      ? "border-zinc-400 bg-[#282a2c]"
                      : "border-zinc-700 bg-[#202123] hover:border-zinc-500"
                  }`}
                >
                  <DensityPreview compact={density === "compact"} />

                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium capitalize">
                      {density}
                    </span>

                    {selected && <Check className="size-4 text-zinc-200" />}
                  </div>

                  <p className="text-xs text-zinc-400">
                    {density === "comfortable"
                      ? "More breathing room between tasks."
                      : "More tasks in less space."}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* CALENDAR PREFERENCES */}

      <section className={section}>
        <h2 className={sectionHeader}>
          <CalendarDays className="size-4" />
          Calendar preferences
        </h2>

        {/* START OF WEEK */}

        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <label htmlFor="week-start" className="text-sm font-medium">
              Start of the week
            </label>

            <p className="mt-1 text-xs text-zinc-400">
              Choose which day your calendars start on.
            </p>
          </div>

          <select
            id="week-start"
            disabled={disabled}
            value={current.weekStartsOn}
            onChange={(e) =>
              void update({
                weekStartsOn: e.target.value as Settings["weekStartsOn"],
              })
            }
            className={selectStyle}
          >
            <option value="monday">Monday</option>
            <option value="sunday">Sunday</option>
          </select>
        </div>

        {/* VISIBLE TASKS */}

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 p-5">
          <div>
            <label htmlFor="visible-tasks" className="text-sm font-medium">
              Visible entries per day
            </label>

            <p className="mt-1 text-xs text-zinc-400">
              Choose how many entries appear before the +more button.
            </p>
          </div>

          <select
            id="visible-tasks"
            disabled={disabled}
            value={current.visibleTasksPerDay}
            onChange={(e) =>
              void update({
                visibleTasksPerDay: e.target
                  .value as Settings["visibleTasksPerDay"],
              })
            }
            className={selectStyle}
          >
            <option value="3">3 entries</option>
            <option value="5">5 entries</option>
            <option value="all">All entries</option>
          </select>
        </div>

        {/* COMPLETED TASKS */}

        <div className="flex items-center justify-between gap-4 border-t border-zinc-800 p-5">
          <div>
            <p className="text-sm font-medium">Show completed tasks</p>

            <p className="mt-1 text-xs text-zinc-400">
              Display completed tasks in your weekly and monthly calendars.
            </p>
          </div>

          <Toggle
            label="Show completed tasks"
            checked={current.showCompletedTasks}
            disabled={disabled}
            onChange={(value) =>
              void update({
                showCompletedTasks: value,
              })
            }
          />
        </div>

        {/* WEEK PREVIEW */}

        <div className="space-y-3 border-t border-zinc-800 p-5">
          <p className="text-xs font-medium text-zinc-400">
            Week layout preview
          </p>

          <div className="grid grid-cols-7 gap-1.5">
            {(current.weekStartsOn === "monday"
              ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
              : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
            ).map((day, index) => (
              <div
                key={day}
                className={`rounded-lg border px-1 py-3 text-center text-xs ${
                  index === 0
                    ? "border-zinc-500 bg-[#303236] text-zinc-100"
                    : "border-zinc-700 bg-[#222426] text-zinc-400"
                }`}
              >
                {day}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TASK PREFERENCES */}

      <section className={section}>
        <h2 className={sectionHeader}>
          <ListTodo className="size-4" />
          Task preferences
        </h2>

        {/* DEFAULT PRIORITY */}

        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <label htmlFor="priority" className="text-sm font-medium">
              Default priority
            </label>

            <p className="mt-1 text-xs text-zinc-400">
              Automatically assign a priority to newly created tasks.
            </p>
          </div>

          <select
            id="priority"
            disabled={disabled}
            value={current.defaultPriority}
            onChange={(e) =>
              void update({
                defaultPriority: e.target.value as Settings["defaultPriority"],
              })
            }
            className={selectStyle}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>

        {/* DEFAULT CAPTURE DESTINATION */}

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 p-5">
          <div>
            <label
              htmlFor="capture-destination"
              className="text-sm font-medium"
            >
              Default capture destination
            </label>

            <p className="mt-1 text-xs text-zinc-400">
              Choose where the Capture button and N shortcut open.
            </p>
          </div>

          <select
            id="capture-destination"
            disabled={disabled}
            value={current.captureDestination}
            onChange={(e) =>
              void update({
                captureDestination: e.target
                  .value as Settings["captureDestination"],
              })
            }
            className={selectStyle}
          >
            <option value="inbox">Inbox</option>
            <option value="today">Today</option>
            <option value="incubator">Incubator</option>
          </select>
        </div>

        {/* PRIORITY INDICATORS */}

        <div className="space-y-4 border-t border-zinc-800 p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Show priority indicators</p>

              <p className="mt-1 text-xs text-zinc-400">
                Display coloured priority dots alongside tasks.
              </p>
            </div>

            <Toggle
              label="Show priority indicators"
              checked={current.showPriorityIndicators}
              disabled={disabled}
              onChange={(value) =>
                void update({
                  showPriorityIndicators: value,
                })
              }
            />
          </div>

          <div className="space-y-2 rounded-xl border border-zinc-700/60 bg-[#111214] p-3">
            {[
              {
                title: "High priority task",
                colour: "bg-red-400",
              },
              {
                title: "Medium priority task",
                colour: "bg-amber-400",
              },
              {
                title: "Low priority task",
                colour: "bg-zinc-500",
              },
            ].map((task) => (
              <div
                key={task.title}
                className="flex items-center gap-3 rounded-lg border border-zinc-700/60 bg-[#282a2c] px-3 py-2.5"
              >
                <span className="size-4 shrink-0 rounded-full border border-zinc-500" />

                {current.showPriorityIndicators && (
                  <span
                    className={`size-2 shrink-0 rounded-full ${task.colour}`}
                  />
                )}

                <span className="text-xs text-zinc-300">{task.title}</span>
              </div>
            ))}
          </div>
        </div>

        {/* DELETE CONFIRMATION */}

        <div className="flex items-center justify-between gap-4 border-t border-zinc-800 p-5">
          <div>
            <p className="text-sm font-medium">Confirm before deleting</p>

            <p className="mt-1 text-xs text-zinc-400">
              Ask for confirmation before permanently deleting a task.
            </p>
          </div>

          <Toggle
            label="Confirm before deleting"
            checked={current.confirmTaskDeletion}
            disabled={disabled}
            onChange={(value) =>
              void update({
                confirmTaskDeletion: value,
              })
            }
          />
        </div>
      </section>

      {/* ACCOUNT */}

      <section className={section}>
        <h2 className={sectionHeader}>
          <UserRound className="size-4" />
          Account
        </h2>

        <div className="flex items-center gap-4 p-5">
          {user?.imageUrl ? (
            <img
              src={user.imageUrl}
              alt=""
              className="size-12 shrink-0 rounded-full border border-zinc-700 object-cover"
            />
          ) : (
            <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#303236]">
              <UserRound className="size-6" />
            </div>
          )}
          <div className="min-w-0">
            <p className="break-words text-sm font-medium">
              {user?.fullName || user?.username || "My account"}
            </p>
            <p className="break-all text-xs text-zinc-400">
              {user?.primaryEmailAddress?.emailAddress || "Signed in to MoGTD"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <p className="text-sm font-medium">Profile and security</p>

            <p className="mt-1 text-xs text-zinc-400">
              Manage your profile and security.
            </p>
          </div>

          <button
            type="button"
            className={button}
            onClick={() => clerk.openUserProfile()}
          >
            Manage account
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-zinc-800 p-5">
          <p className="text-sm">Sign out of MoGTD</p>

          <button
            type="button"
            className={button}
            onClick={() =>
              void clerk.signOut({
                redirectUrl: "/",
              })
            }
          >
            Sign out
          </button>
        </div>
      </section>

      {/* DATA MANAGEMENT */}
      <section className={section}>
        <h2 className={sectionHeader}>
          <Database className="size-4" /> Data management
        </h2>
        <div className="space-y-3 p-5">
          <p className="text-sm font-medium">Your workspace</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[
              {
                label: "Tasks",
                count: workspace?.tasks.length,
                Icon: ListTodo,
              },
              {
                label: "Projects",
                count: workspace?.projects.length,
                Icon: Folder,
              },
              {
                label: "Reminders",
                count: workspace?.reminders.length,
                Icon: CalendarClock,
              },
            ].map(({ label, count, Icon }) => (
              <div
                key={label}
                className="rounded-xl border border-zinc-700/60 bg-[#222426] p-4"
              >
                <Icon className="mb-2 size-4 text-zinc-400" />
                <p className="text-2xl font-semibold tabular-nums">
                  {count ?? "—"}
                </p>
                <p className="text-xs text-zinc-400">{label}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-zinc-400">
            Counts include completed tasks and dismissed reminders.
          </p>
        </div>
        {(
          [
            {
              format: "json",
              title: "Export workspace",
              description:
                "Download tasks, projects, reminders and preferences as JSON.",
            },
            {
              format: "csv",
              title: "Export tasks",
              description:
                "Download all tasks in a spreadsheet-compatible format.",
            },
          ] as const
        ).map(({ format, title, description }) => (
          <div
            key={format}
            className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 p-5"
          >
            <div>
              <p className="text-sm font-medium">{title}</p>
              <p className="mt-1 text-xs text-zinc-400">{description}</p>
            </div>
            <button
              type="button"
              className={button}
              disabled={!workspace}
              onClick={() => downloadData(format)}
            >
              <Download className="mr-2 inline size-4" />
              {format.toUpperCase()}
            </button>
          </div>
        ))}
        {exportError && (
          <p role="alert" className="px-5 pb-5 text-sm text-red-400">
            {exportError}
          </p>
        )}
      </section>

      {/* DANGER ZONE */}
      <section className="overflow-hidden rounded-2xl border border-red-900/70 bg-[#191a1c]">
        <h2 className="flex items-center gap-2 border-b border-red-900/50 bg-[#301e20] px-5 py-4 font-semibold text-red-300">
          <ShieldAlert className="size-4" /> Danger zone
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <p className="text-sm font-medium">Delete workspace data</p>
            <p className="mt-1 text-xs text-zinc-400">
              Permanently remove all tasks, projects and reminders. Your account
              and preferences will remain.
            </p>
          </div>
          <button
            type="button"
            className="rounded-lg border border-red-900 px-4 py-2 text-sm text-red-300 hover:bg-red-950/50 disabled:opacity-40"
            disabled={
              !hasData ||
              clearing ||
              clearOpen ||
              accountOpen ||
              deletingAccount
            }
            onClick={() => {
              setClearOpen(true);
              setConfirmation("");
              setClearError("");
              setClearNotice("");
            }}
          >
            Clear data
          </button>
        </div>
        {clearOpen && (
          <form
            className="space-y-4 border-t border-red-900/50 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              void confirmClear();
            }}
          >
            <p className="text-sm font-medium text-red-300">
              Delete workspace data?
            </p>
            <p className="text-sm text-zinc-400">
              This cannot be undone. Export your workspace first if you want to
              keep a copy. All workspace content at the time of deletion will be
              removed.
            </p>
            <button
              type="button"
              className={button}
              disabled={!workspace || clearing}
              onClick={() => downloadData("json")}
            >
              Export workspace first
            </button>
            {exportError && (
              <p role="alert" className="text-sm text-red-400">
                {exportError}
              </p>
            )}
            <label htmlFor="clear-confirmation" className="block text-sm">
              Type DELETE to confirm.
            </label>
            <input
              id="clear-confirmation"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={confirmation}
              disabled={clearing}
              onChange={(e) => setConfirmation(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-[#111214] px-3 py-2 text-sm"
              placeholder="DELETE"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className={button}
                disabled={clearing}
                onClick={() => {
                  setClearOpen(false);
                  setConfirmation("");
                  setClearError("");
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={confirmation !== "DELETE" || clearing || !hasData}
                className="rounded-lg bg-red-800 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-40"
              >
                {clearing ? "Deleting…" : "Delete workspace"}
              </button>
            </div>
            {clearError && (
              <p role="alert" className="text-sm text-red-400">
                {clearError}
              </p>
            )}
          </form>
        )}
        {clearNotice && (
          <p role="status" className="px-5 pb-5 text-sm text-zinc-300">
            {clearNotice}
          </p>
        )}
        {workspace && !hasData && (
          <p className="px-5 pb-5 text-xs text-zinc-400">
            Your workspace is empty.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-red-900/50 p-5">
          <div>
            <p className="text-sm font-medium">Delete account</p>
            <p className="mt-1 text-xs text-zinc-400">
              Permanently delete your account and associated workspace data.
            </p>
          </div>
          <button
            type="button"
            disabled={
              !user ||
              clearing ||
              clearOpen ||
              accountOpen ||
              busy ||
              deletingAccount
            }
            className="rounded-lg border border-red-900 px-4 py-2 text-sm text-red-300 hover:bg-red-950/50 disabled:opacity-40"
            onClick={() => {
              setAccountOpen(true);
              setAccountConfirmation("");
              setAccountError("");
            }}
          >
            Delete account
          </button>
        </div>
        {accountOpen && (
          <form
            className="space-y-4 border-t border-red-900/50 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              void confirmAccountDeletion();
            }}
          >
            <p className="text-sm font-medium text-red-300">
              Permanently delete your account?
            </p>
            <p className="text-sm text-zinc-400">
              Your account will be deleted and workspace cleanup will follow
              automatically. This cannot be undone.
            </p>
            <button
              type="button"
              className={button}
              disabled={!workspace || deletingAccount}
              onClick={() => downloadData("json")}
            >
              Export workspace first
            </button>
            {exportError && (
              <p role="alert" className="text-sm text-red-400">
                {exportError}
              </p>
            )}
            <label htmlFor="account-confirmation" className="block text-sm">
              Type DELETE MY ACCOUNT to confirm.
            </label>
            <input
              id="account-confirmation"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={accountConfirmation}
              disabled={deletingAccount}
              onChange={(e) => setAccountConfirmation(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-[#111214] px-3 py-2 text-sm"
              placeholder="DELETE MY ACCOUNT"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className={button}
                disabled={deletingAccount}
                onClick={() => {
                  setAccountOpen(false);
                  setAccountConfirmation("");
                  setAccountError("");
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  !user ||
                  accountConfirmation !== "DELETE MY ACCOUNT" ||
                  deletingAccount ||
                  busy ||
                  clearing
                }
                className="rounded-lg bg-red-800 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-40"
              >
                {deletingAccount ? "Deleting…" : "Delete permanently"}
              </button>
            </div>
            {accountError && (
              <p role="alert" className="text-sm text-red-400">
                {accountError}
              </p>
            )}
          </form>
        )}
      </section>

      {/* FOOTER */}

      <footer className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-xs text-zinc-400">
          {busy
            ? "Saving…"
            : error
              ? "Changes could not be saved"
              : settings
                ? "Preferences saved automatically"
                : "Loading preferences…"}
        </p>

        <button
          type="button"
          disabled={disabled}
          className={button}
          onClick={() => {
            if (window.confirm("Restore default preferences?")) {
              void update(DEFAULT_SETTINGS);
            }
          }}
        >
          <RotateCcw className="mr-2 inline size-4" />
          Restore defaults
        </button>
      </footer>

      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

// ==================== AUTHENTICATION ====================

export default function SettingsPage() {
  return (
    <>
      <AuthLoading>
        <p className="p-8 text-zinc-400">Loading settings…</p>
      </AuthLoading>

      <Unauthenticated>
        <div className="space-y-4 p-8">
          <h1 className="text-2xl font-semibold">Settings</h1>

          <p>Sign in to manage your preferences.</p>

          <SignInButton>
            <button type="button" className={button}>
              Sign in
            </button>
          </SignInButton>
        </div>
      </Unauthenticated>

      <Authenticated>
        <Preferences />
      </Authenticated>
    </>
  );
}
