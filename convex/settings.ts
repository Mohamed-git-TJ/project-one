import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { DEFAULT_SETTINGS } from "../lib/settings";
import { getActiveIdentity } from "./accountGuard";

export const get = query({
  args: {},

  handler: async (ctx) => {
    const identity = await getActiveIdentity(ctx);

    if (!identity) {
      return DEFAULT_SETTINGS;
    }

    const row = await ctx.db
      .query("settings")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .unique();

    return {
      defaultPriority: row?.defaultPriority ?? DEFAULT_SETTINGS.defaultPriority,

      colouredHeaders: row?.colouredHeaders ?? DEFAULT_SETTINGS.colouredHeaders,

      displayDensity: row?.displayDensity ?? DEFAULT_SETTINGS.displayDensity,

      weekStartsOn: row?.weekStartsOn ?? DEFAULT_SETTINGS.weekStartsOn,

      visibleTasksPerDay:
        row?.visibleTasksPerDay ?? DEFAULT_SETTINGS.visibleTasksPerDay,

      showCompletedTasks:
        row?.showCompletedTasks ?? DEFAULT_SETTINGS.showCompletedTasks,

      captureDestination:
        row?.captureDestination ?? DEFAULT_SETTINGS.captureDestination,

      showPriorityIndicators:
        row?.showPriorityIndicators ?? DEFAULT_SETTINGS.showPriorityIndicators,

      confirmTaskDeletion:
        row?.confirmTaskDeletion ?? DEFAULT_SETTINGS.confirmTaskDeletion,
    };
  },
});

export const save = mutation({
  args: {
    defaultPriority: v.optional(
      v.union(v.literal("low"), v.literal("medium"), v.literal("high")),
    ),

    colouredHeaders: v.optional(v.boolean()),

    displayDensity: v.optional(
      v.union(v.literal("comfortable"), v.literal("compact")),
    ),

    weekStartsOn: v.optional(v.union(v.literal("monday"), v.literal("sunday"))),

    visibleTasksPerDay: v.optional(
      v.union(v.literal("3"), v.literal("5"), v.literal("all")),
    ),

    showCompletedTasks: v.optional(v.boolean()),

    captureDestination: v.optional(
      v.union(v.literal("inbox"), v.literal("today"), v.literal("incubator")),
    ),

    showPriorityIndicators: v.optional(v.boolean()),

    confirmTaskDeletion: v.optional(v.boolean()),
  },

  handler: async (ctx, args) => {
    const identity = await getActiveIdentity(ctx);

    if (!identity) {
      throw new Error("Not authenticated");
    }

    const row = await ctx.db
      .query("settings")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .unique();

    const changes = {
      ...(args.defaultPriority !== undefined
        ? { defaultPriority: args.defaultPriority }
        : {}),

      ...(args.colouredHeaders !== undefined
        ? { colouredHeaders: args.colouredHeaders }
        : {}),

      ...(args.displayDensity !== undefined
        ? { displayDensity: args.displayDensity }
        : {}),

      ...(args.weekStartsOn !== undefined
        ? { weekStartsOn: args.weekStartsOn }
        : {}),

      ...(args.visibleTasksPerDay !== undefined
        ? { visibleTasksPerDay: args.visibleTasksPerDay }
        : {}),

      ...(args.showCompletedTasks !== undefined
        ? { showCompletedTasks: args.showCompletedTasks }
        : {}),

      ...(args.captureDestination !== undefined
        ? { captureDestination: args.captureDestination }
        : {}),

      ...(args.showPriorityIndicators !== undefined
        ? { showPriorityIndicators: args.showPriorityIndicators }
        : {}),

      ...(args.confirmTaskDeletion !== undefined
        ? { confirmTaskDeletion: args.confirmTaskDeletion }
        : {}),
    };

    if (row) {
      await ctx.db.patch(row._id, changes);
    } else {
      await ctx.db.insert("settings", {
        userId: identity.subject,
        ...DEFAULT_SETTINGS,
        ...changes,
      });
    }
  },
});
