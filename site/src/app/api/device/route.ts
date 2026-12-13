import { current, fail, trusted } from "@/server/auth";
import { db, digest, claim, ip } from "@/server/db";
import { devices, items, user } from "@/server/db/schema";
import { randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { demoId, item } from "@/server/runs";
import { grid } from "@/grid";
import { z } from "zod";
const shape = Object.fromEntries(
  Object.entries(grid[0]).map(([k, v]) => [
    k,
    Array.isArray(v)
      ? z.array(z.number().int().positive()).min(2).max(8)
      : typeof v === "number"
        ? z.number().nonnegative().max(1e12)
        : typeof v === "boolean"
          ? z.boolean()
          : z.string().max(48),
  ]),
);
export async function POST(req: Request) {
  if (!(await claim("device" + ip(req.headers), 20)))
    return fail("Try again in a minute.", 429);
  const body = await req.json();
  if (body.issue) {
    const u = await current();
    if (!trusted(req) || !u || u.id === demoId)
      return fail("Sign in to a personal workspace.", 403);
    const code = randomBytes(6).toString("hex").toUpperCase();
    await db.insert(devices).values({
      id: digest(code),
      owner: u.id,
      expires: new Date(Date.now() + 300000),
    });
    return Response.json({ code });
  }
  const pairing = typeof body.code === "string";
  const value = pairing ? body.code : body.token;
  if (typeof value !== "string") return fail("Missing device code.");
  const valid = and(
    eq(devices.id, digest(value)),
    eq(devices.paired, !pairing),
    gt(devices.expires, new Date()),
  );
  if (pairing) {
    const token = randomBytes(32).toString("hex");
    const [device] = await db
      .update(devices)
      .set({
        id: digest(token),
        paired: true,
        expires: new Date(Date.now() + 86400000),
      })
      .where(valid)
      .returning();
    if (!device) return fail("Expired code.", 403);
    const [account] = await db
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, device.owner));
    return Response.json({ token, email: account.email });
  }
  const [device] = await db.select().from(devices).where(valid);
  if (!device || device.owner === demoId) return fail("Pair again.", 403);
  const parsed = z.object(shape).strict().safeParse(body.run);
  if (
    !parsed.success ||
    !grid.some(
      (r) =>
        r.id === body.run.id &&
        r.rows === body.run.rows &&
        r.cols === body.run.cols &&
        r.bytes === body.run.bytes,
    )
  )
    return fail("Invalid design.");
  await db.insert(items).values(item(device.owner, body.run));
  return Response.json({ ok: true });
}
