import { auth, fail, human } from "@/server/auth";
import { claim, ip } from "@/server/db";
import { toNextJsHandler } from "better-auth/next-js";
const handler = toNextJsHandler(auth);
export const GET = handler.GET;
export async function POST(req: Request) {
  const path = new URL(req.url).pathname;
  if (/sign-(in|up)/.test(path) && !(await claim("auth" + ip(req.headers), 20)))
    return fail("Try again in a minute.", 429);
  if (
    path.includes("sign-up") &&
    !(await human(req.headers.get("x-turnstile") || ""))
  )
    return fail("Please retry the human check.");
  return handler.POST(req);
}
