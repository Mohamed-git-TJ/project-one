import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { DEFAULT_SETTINGS } from "../lib/settings";
import { getActiveIdentity } from "./accountGuard";

export const getWorkspace = query({
  args: {},
  handler: async (ctx) => {
    const identity = await getActiveIdentity(ctx);
    if (!identity) throw new Error("Not authenticated");
    const userId = identity.subject;
    const [tasks, projects, reminders, row] = await Promise.all([
      ctx.db
        .query("tasks")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("projects")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("reminders")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("settings")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .unique(),
    ]);
    return {
      tasks: tasks.map(({ userId: _, ...task }) => task),
      projects: projects.map(({ userId: _, ...project }) => project),
      reminders: reminders.map(({ userId: _, ...reminder }) => reminder),
      preferences: {
        defaultPriority:
          row?.defaultPriority ?? DEFAULT_SETTINGS.defaultPriority,
        colouredHeaders:
          row?.colouredHeaders ?? DEFAULT_SETTINGS.colouredHeaders,
        displayDensity: row?.displayDensity ?? DEFAULT_SETTINGS.displayDensity,
        weekStartsOn: row?.weekStartsOn ?? DEFAULT_SETTINGS.weekStartsOn,
        visibleTasksPerDay:
          row?.visibleTasksPerDay ?? DEFAULT_SETTINGS.visibleTasksPerDay,
        showCompletedTasks:
          row?.showCompletedTasks ?? DEFAULT_SETTINGS.showCompletedTasks,
        captureDestination:
          row?.captureDestination ?? DEFAULT_SETTINGS.captureDestination,
        showPriorityIndicators:
          row?.showPriorityIndicators ??
          DEFAULT_SETTINGS.showPriorityIndicators,
        confirmTaskDeletion:
          row?.confirmTaskDeletion ?? DEFAULT_SETTINGS.confirmTaskDeletion,
      },
    };
  },
});

// Clear only the authenticated user's workspace, atomically.
export const clearWorkspace = mutation({
  args: { confirmation: v.literal("DELETE") },
  handler: async (ctx) => {
    const identity = await getActiveIdentity(ctx);
    if (!identity) throw new Error("Not authenticated");
    const userId = identity.subject;
    const [tasks, projects, reminders] = await Promise.all([
      ctx.db
        .query("tasks")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("projects")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
      ctx.db
        .query("reminders")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect(),
    ]);
    for (const task of tasks) await ctx.db.delete(task._id);
    for (const reminder of reminders) await ctx.db.delete(reminder._id);
    for (const project of projects) await ctx.db.delete(project._id);
    return {
      tasks: tasks.length,
      projects: projects.length,
      reminders: reminders.length,
    };
  },
});
