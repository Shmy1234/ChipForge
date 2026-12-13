import { db } from "../db";
import { eq } from "drizzle-orm";
import { usage } from "../db/schema";
import { demoId } from "../runs";
export const limit = (id: string) =>
  id === demoId ? Number(process.env.GUEST_DAILY_AI_LIMIT || 50) : 20;
export const key = (id: string) => "ai:" + id;
export async function remaining(id: string) {
  const [row] = await db
    .select()
    .from(usage)
    .where(eq(usage.id, key(id) + ":" + Math.floor(Date.now() / 86400000)));
  return Math.max(0, limit(id) - (row?.count || 0));
}
