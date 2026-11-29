import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { Webhook } from "svix";

const http = httpRouter();

http.route({
  path: "/clerk-webhook",
  method: "POST",

  handler: httpAction(async (ctx, request) => {
    const secret = process.env.CLERK_WEBHOOK_SECRET;

    if (!secret) {
      console.error("Missing Clerk webhook signing secret");

      return new Response("Webhook configuration error", {
        status: 500,
      });
    }

    const svixId = request.headers.get("svix-id");
    const svixTimestamp = request.headers.get("svix-timestamp");
    const svixSignature = request.headers.get("svix-signature");

    if (!svixId || !svixTimestamp || !svixSignature) {
      return new Response("Missing webhook headers", {
        status: 400,
      });
    }

    const payload = await request.text();

    // VERIFY WEBHOOK SIGNATURE
    try {
      const webhook = new Webhook(secret);

      await webhook.verify(payload, {
        "svix-id": svixId,
        "svix-timestamp": svixTimestamp,
        "svix-signature": svixSignature,
      });
    } catch {
      console.error("Invalid Clerk webhook signature");

      return new Response("Invalid webhook signature", {
        status: 400,
      });
    }

    // PARSE VERIFIED PAYLOAD
    let event: {
      type?: unknown;
      data?: {
        id?: unknown;
      };
    };

    try {
      const parsed = JSON.parse(payload);

      if (!parsed || typeof parsed !== "object") {
        throw new Error("Invalid event");
      }

      event = parsed;
    } catch {
      return new Response("Invalid webhook payload", {
        status: 400,
      });
    }

    // IGNORE UNRELATED EVENTS
    if (event.type !== "user.deleted") {
      return new Response("Event ignored", {
        status: 200,
      });
    }

    const userId = event.data?.id;

    if (typeof userId !== "string" || !userId.trim()) {
      return new Response("Invalid user ID", {
        status: 400,
      });
    }

    // DELETE USER DATA
    try {
      await ctx.runMutation(internal.account.deleteUserData, {
        userId,
      });

      console.log("Deleted workspace data for removed account");

      return new Response("Webhook processed successfully", {
        status: 200,
      });
    } catch (error) {
      console.error("Account data cleanup failed", error);

      return new Response("Account cleanup failed", {
        status: 500,
      });
    }
  }),
});

export default http;
