export type Settings = {
  defaultPriority: "low" | "medium" | "high";
  colouredHeaders: boolean;
  displayDensity: "comfortable" | "compact";
  weekStartsOn: "monday" | "sunday";
  visibleTasksPerDay: "3" | "5" | "all";
  showCompletedTasks: boolean;
  captureDestination: "inbox" | "today" | "incubator";
  showPriorityIndicators: boolean;
  confirmTaskDeletion: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  defaultPriority: "medium",
  colouredHeaders: true,
  displayDensity: "comfortable",
  weekStartsOn: "monday",
  visibleTasksPerDay: "3",
  showCompletedTasks: true,
  captureDestination: "inbox",
  showPriorityIndicators: true,
  confirmTaskDeletion: true,
};
