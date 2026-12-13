import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "../db";
import * as schema from "../db/schema";
import { start, demoId } from "../runs";
import { headers, cookies } from "next/headers";
import { createHmac } from "node:crypto";
import { guest } from "../../grid";
const env = process.env;
export const providers = {
  ...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
    ? {
        github: {
          clientId: env.GITHUB_CLIENT_ID,
          clientSecret: env.GITHUB_CLIENT_SECRET,
        },
      }
    : {}),
  ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
        },
      }
    : {}),
};
export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true },
  socialProviders: providers,
  databaseHooks: { user: { create: { after: async (u) => start(u.id) } } },
  ...(env.RESEND_API_KEY
    ? {
        emailVerification: {
          sendOnSignUp: true,
          sendVerificationEmail: async ({ user, url }) => {
            await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: "Bearer " + env.RESEND_API_KEY,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                from: env.RESEND_FROM || "ChipForge <onboarding@resend.dev>",
                to: user.email,
                subject: "Verify your ChipForge account",
                text: "Verify your email at " + url,
              }),
            });
          },
        },
      }
    : {}),
});
export function signature() {
  return createHmac("sha256", env.BETTER_AUTH_SECRET!)
    .update(demoId)
    .digest("hex");
}
export async function current() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) return session.user;
  if ((await cookies()).get("demo")?.value === signature())
    return {
      id: demoId,
      name: "Demo workspace",
      email: guest,
      emailVerified: false,
    };
}
export const challenge =
  (env.TURNSTILE_SECRET_KEY && env.TURNSTILE_SITE_KEY) || "";
export async function human(token: string) {
  if (!challenge) return true;
  const response = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET_KEY!,
        response: token,
      }),
    },
  );
  return (await response.json()).success === true;
}
export const fail = (error: string, status = 400) =>
  Response.json({ error, message: error }, { status });
export function trusted(req: Request) {
  return (
    req.headers.get("origin") ===
    (env.BETTER_AUTH_URL
      ? new URL(env.BETTER_AUTH_URL).origin
      : new URL(req.url).origin)
  );
}
