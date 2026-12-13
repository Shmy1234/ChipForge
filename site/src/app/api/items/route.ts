import { current, fail, trusted } from "@/server/auth";
import { db } from "@/server/db";
import { items } from "@/server/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { demoId, item } from "@/server/runs";
import { grid } from "@/grid";
import { z } from "zod";
const input = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(80).optional(),
  star: z.boolean().optional(),
  parent: z.string().uuid().nullable().optional(),
  run: z.string().optional(),
});
export async function POST(req: Request) {
  const u = await current();
  if (!u || u.id === demoId || !trusted(req))
    return fail("Use a personal workspace.", 403);
  const parsed = input.safeParse(await req.json());
  if (!parsed.success) return fail("Check the name and destination.");
  const { id, run, ...changes } = parsed.data;
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${u.id}))`);
    const mine = eq(items.owner, u.id);
    const all = await tx.select().from(items).where(mine);
    let parent = changes.parent;
    while (parent) {
      const folder = all.find((i) => i.id === parent);
      if (!folder || folder.run || folder.id === id)
        return fail("Choose another folder.");
      parent = folder.parent;
    }
    if (id) {
      if (!all.some((i) => i.id === id)) return fail("Refresh your library.");
      await tx
        .update(items)
        .set({ ...changes, updated: new Date() })
        .where(and(mine, eq(items.id, id)));
    } else {
      const design = grid.find((p) => p.id === run);
      if (!design && (!changes.name || run))
        return fail("Select a design or name your folder.");
      await tx.insert(items).values(
        design
          ? item(u.id, design, changes.parent)
          : {
              id: crypto.randomUUID(),
              owner: u.id,
              name: changes.name!,
              parent: changes.parent,
            },
      );
    }
    return Response.json({ ok: true });
  });
}
