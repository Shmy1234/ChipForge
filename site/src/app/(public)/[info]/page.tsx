import Link from "next/link";
import { notFound } from "next/navigation";
const pages = {
  privacy: [
    "Privacy",
    "ChipForge stores your profile, sign-in sessions, saved simulations and usage counters in Postgres. Rate limits use a hash of the request address. Desktop results stay local unless you push them. No analytics are collected. Sign out on shared devices.",
  ],
  terms: [
    "Terms",
    "Use ChipForge to explore synthetic workloads. Cycle counts come from a Python simulator. Area and energy are uncalibrated estimates. Validate a design independently before relying on it.",
  ],
  ai: [
    "About Ask AI",
    "Ask sends your question, one selected synthetic design and a comparison from the grid to OpenAI when configured. Check its answers against the linked runs. Personal accounts have 20 requests per UTC day. The demo shares " +
      (process.env.GUEST_DAILY_AI_LIMIT || 50) +
      ". Without a key you get a local comparison.",
  ],
  download: [
    "Download ChipForge",
    "Run the Python simulator locally with a seed of your choice. Use Settings to pair your account, then Push to Library to save a design. Windows builds are unsigned and may trigger SmartScreen. Verify the source before opening.",
  ],
};
export default async function Info({
  params,
}: {
  params: Promise<{ info: string }>;
}) {
  const { info } = await params;
  if (!Object.hasOwn(pages, info)) notFound();
  const [heading, body] = pages[info as keyof typeof pages];
  return (
    <main className="article">
      <h1>{heading}</h1>
      <p>{body}</p>
      {info === "download" ? (
        <>
          <Link
            prefetch={false}
            className="primary"
            href="https://github.com/Shmy1234/ChipForge/releases"
          >
            View releases
          </Link>
          <h2>Desktop app</h2>
          <ul>
            <li>
              Windows x64 build with the Python simulator bundled, so every run
              is computed live on your machine.
            </li>
            <li>
              Choose any seed. The website only shows the pre-computed library
              for seed 1234.
            </li>
            <li>
              Pair with a code from Settings, then use Push to Library on a run.
              Nothing uploads automatically.
            </li>
          </ul>
          <h2>Command line</h2>
          <p>
            Clone the repository, install it with <code>pip install -e .</code>{" "}
            and run <code>python -m chipforge report</code> for the full sweep,
            or <code>python desktop/engine.py seed</code> to rebuild the site
            run library.
          </p>
          <Link prefetch={false} href="https://github.com/Shmy1234/ChipForge">
            Installation instructions
          </Link>
        </>
      ) : (
        <Link prefetch={false} href="/">
          Back to ChipForge
        </Link>
      )}
    </main>
  );
}
