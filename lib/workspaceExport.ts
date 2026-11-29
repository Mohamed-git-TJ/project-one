import type { Settings } from "./settings";

type Workspace = {
  tasks: {
    _id: string;
    title: string;
    status: string;
    date?: string;
    completed?: boolean;
    completedAt?: number;
    notes?: string;
    priority?: string;
    contexts?: string[];
    projectId?: string;
    recurring?: boolean;
    recurrenceType?: string;
    recurrenceInterval?: number;
    recurrenceCount?: number;
    recurrenceDays?: string[];
    recurrenceEndDate?: string;
    createdAt: number;
  }[];
  projects: { _id: string; name: string }[];
  reminders: unknown[];
  preferences: Settings;
};

function download(content: string, extension: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `mogtd-${extension === "csv" ? "tasks" : "workspace"}-${new Date().toISOString().slice(0, 10)}.${extension}`;
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function exportWorkspace(workspace: Workspace) {
  download(
    JSON.stringify(
      { formatVersion: 1, exportedAt: new Date().toISOString(), ...workspace },
      null,
      2,
    ),
    "json",
    "application/json;charset=utf-8",
  );
}

function cell(value: unknown): string {
  let text = value == null ? "" : String(value);
  // Prevent spreadsheet formula injection from user-entered text.
  if (/^[\s\uFEFF]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text))
    text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function exportTasks(workspace: Workspace) {
  const names = new Map(workspace.projects.map((p) => [p._id, p.name]));
  const rows: unknown[][] = [
    [
      "ID",
      "Title",
      "Status",
      "Scheduled date",
      "Completed",
      "Completed at",
      "Priority",
      "Notes",
      "Contexts",
      "Project",
      "Recurring",
      "Recurrence type",
      "Interval",
      "Remaining repeats",
      "Repeat days",
      "End date",
      "Created at",
    ],
  ];
  for (const t of workspace.tasks)
    rows.push([
      t._id,
      t.title,
      t.status,
      t.date,
      t.completed ?? false,
      t.completedAt == null ? "" : new Date(t.completedAt).toISOString(),
      t.priority ?? "medium",
      t.notes,
      t.contexts?.join("; "),
      t.projectId ? names.get(t.projectId) : "",
      t.recurring ?? false,
      t.recurrenceType,
      t.recurrenceInterval,
      t.recurrenceCount,
      t.recurrenceDays?.join("; "),
      t.recurrenceEndDate,
      new Date(t.createdAt).toISOString(),
    ]);
  download(
    "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n"),
    "csv",
    "text/csv;charset=utf-8",
  );
}
