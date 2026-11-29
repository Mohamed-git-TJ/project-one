import { internalMutation } from "./_generated/server";
import { v } from "convex/values";

export const deleteUserData = internalMutation({
  args: {
    userId: v.string(),
  },

  handler: async (ctx, { userId }) => {
    if (!userId.trim()) {
      throw new Error("Invalid user ID");
    }

    // RECORD ACCOUNT DELETION

    const existing = await ctx.db
      .query("deletedAccounts")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    if (!existing) {
      await ctx.db.insert("deletedAccounts", {
        userId,
        deletedAt: Date.now(),
      });
    }

    // RETRIEVE USER DATA

    const tasks = await ctx.db
      .query("tasks")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    const projects = await ctx.db
      .query("projects")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    const reminders = await ctx.db
      .query("reminders")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    const settings = await ctx.db
      .query("settings")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    // DELETE USER DATA

    for (const task of tasks) {
      await ctx.db.delete(task._id);
    }

    for (const reminder of reminders) {
      await ctx.db.delete(reminder._id);
    }

    for (const project of projects) {
      await ctx.db.delete(project._id);
    }

    for (const preference of settings) {
      await ctx.db.delete(preference._id);
    }

    return {
      tasksDeleted: tasks.length,
      projectsDeleted: projects.length,
      remindersDeleted: reminders.length,
      settingsDeleted: settings.length,
    };
  },
});
