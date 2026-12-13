import { current, fail, human, trusted } from "@/server/auth";
import { claim, ip } from "@/server/db";
import { demoId, library } from "@/server/runs";
import { key, limit } from "@/server/ai";
import { alternative, title, grid } from "@/grid";
import OpenAI from "openai";
export async function POST(req: Request) {
  const u = await current();
  if (!u || !trusted(req)) return fail("Sign in again.", 401);
  if (!(await claim("ask" + ip(req.headers), 12)))
    return fail("Try again in a minute.", 429);
  const { id, question, token } = await req.json();
  if (typeof question !== "string" || !question.trim() || question.length > 600)
    return fail("Ask a shorter question about this design.");
  const r =
    grid.find((p) => p.id === id) ||
    (await library(u.id)).find((p) => p.id === id)?.run;
  if (!r) return fail("Select another design.");
  if (u.id === demoId && !(await human(token)))
    return fail("Retry the human check.");
  if (!(await claim(key(u.id), limit(u.id), 86400)))
    return fail(
      "Daily limit reached. Explore Results or try again after midnight UTC.",
      429,
    );
  const other = alternative(r);
  const fallback = `Live answers are unavailable. Compare these simulated results. ${title(r)} takes ${r.cycles} cycles, including ${r.load_cycles} load cycles. Try ${title(other)} for ${other.cycles} cycles at ${other.energy_pj.toFixed(1)} modeled pJ.`;
  return new Response(
    new ReadableStream({
      async start(controller) {
        const send = (s: string) =>
          controller.enqueue(new TextEncoder().encode(s));
        try {
          if (!process.env.OPENAI_API_KEY) send(fallback);
          else {
            const stream = await new OpenAI().responses.create({
              model: process.env.OPENAI_MODEL || "gpt-5-nano",
              store: false,
              stream: true,
              max_output_tokens: 900,
              instructions:
                "Explain only ChipForge synthetic accelerator results. Use only these two records. Suggest only the supplied alternative. Distinguish simulation from estimated area and modeled energy. Plain text, under 100 words. Selected and alternative: " +
                JSON.stringify([r, other]),
              input: question,
            });
            for await (const event of stream)
              if (event.type === "response.output_text.delta")
                send(event.delta);
          }
        } catch {
          send(fallback);
        } finally {
          controller.close();
        }
      },
    }),
    {
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
        "X-Alternative": other.id,
      },
    },
  );
}
