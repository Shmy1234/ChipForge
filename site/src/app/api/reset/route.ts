import { start, demoId } from "@/server/runs";
import { db } from "@/server/db";
import { usage, devices } from "@/server/db/schema";
import { lt } from "drizzle-orm";
export async function GET(req: Request) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return new Response(null, { status: 403 });
  await start(demoId, true);
  await db.delete(usage).where(lt(usage.expires, new Date()));
  await db.delete(devices).where(lt(devices.expires, new Date()));
  return Response.json({ ok: true });
}
