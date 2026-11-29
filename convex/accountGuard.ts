import type { QueryCtx, MutationCtx } from "./_generated/server";

export async function getActiveIdentity(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const deleted = await ctx.db
    .query("deletedAccounts")
    .withIndex("by_user", (q) => q.eq("userId", identity.subject))
    .first();
  return deleted ? null : identity;
}
