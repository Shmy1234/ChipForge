"use client";
import Link from "next/link";
import { useState } from "react";
import { Folder, Star, Grid2X2, List, Clock } from "lucide-react";
import { type Item, title } from "@/grid";
export async function save(data: object) {
  const res = await fetch("/api/items", {
    method: "POST",
    body: JSON.stringify(data),
  });
  if (!res.ok) throw Error((await res.json()).error);
}
export function Library({
  items,
  folder,
  guest,
}: {
  items: Item[];
  folder: string | null;
  guest: boolean;
}) {
  const [all, set] = useState(items);
  const [list, toggle] = useState(false);
  const [recent, filter] = useState(false);
  const [error, say] = useState("");
  const [busy, wait] = useState(false);
  const [editing, edit] = useState("");
  const folders = all.filter((i) => !i.run);
  const path: Item[] = [];
  for (
    let f = folders.find((i) => i.id === folder);
    f;
    f = folders.find((i) => i.id === path[0].parent)
  )
    path.unshift(f);
  const visible = recent
    ? all.filter((i) => i.run).slice(0, 10)
    : all
        .filter((i) => i.parent === folder)
        .sort((a, b) => Number(b.star) - Number(a.star));
  async function change(data: Partial<Item>) {
    if (busy) return;
    const before = all;
    say("");
    wait(true);
    if (data.id)
      set(all.map((i) => (i.id === data.id ? { ...i, ...data } : i)));
    try {
      await save(data);
      if (!data.id) location.reload();
      edit("");
    } catch (e) {
      set(before);
      say(String(e));
    } finally {
      wait(false);
    }
  }
  function drop(parent: string | null) {
    return {
      onDragOver: (e: React.DragEvent) => e.preventDefault(),
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        if (!guest)
          void change({ parent, id: e.dataTransfer.getData("text/plain") });
      },
    };
  }
  return (
    <>
      <div className="row">
        <nav className="row">
          <Link prefetch={false} {...drop(null)} href="/app/library">
            Library
          </Link>
          {path.map((i) => (
            <Link
              prefetch={false}
              {...drop(i.id)}
              href={"/app/library/" + i.id}
              key={i.id}
            >
              / {i.name}
            </Link>
          ))}
        </nav>
        <button aria-pressed={recent} onClick={() => filter(!recent)}>
          <Clock size={16} />
          Recent
        </button>
        <button onClick={() => toggle(!list)}>
          {list ? <Grid2X2 /> : <List />}
          {list ? "Grid" : "List"}
        </button>
      </div>
      {!guest && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            void change({
              name: String(new FormData(e.currentTarget).get("name")),
              parent: folder,
            });
          }}
        >
          <input
            required
            name="name"
            placeholder="Folder name"
            aria-label="Folder name"
            maxLength={80}
          />
          <button disabled={busy}>New folder</button>
        </form>
      )}
      <p role="alert">{error}</p>
      <div className={list ? "files list" : "files"}>
        {visible.map((i) => (
          <article
            key={i.id}
            draggable={!guest}
            onDragStart={(e) => e.dataTransfer.setData("text/plain", i.id)}
            {...(!i.run ? drop(i.id) : {})}
          >
            <Link
              prefetch={false}
              className="file"
              href={"/app/" + (i.run ? "results" : "library") + "/" + i.id}
            >
              {i.run ? (
                <small>
                  {title(i.run)} · {i.run.cycles} simulated cycles
                </small>
              ) : (
                <Folder />
              )}
              {i.name}
            </Link>
            {guest ? (
              i.run && (
                <Link prefetch={false} href={"/sign-up?copy=" + i.run.id}>
                  Duplicate to my workspace
                </Link>
              )
            ) : (
              <div className="row">
                <button
                  aria-label={"Star " + i.name}
                  aria-pressed={i.star}
                  disabled={busy}
                  onClick={() => change({ id: i.id, star: !i.star })}
                >
                  <Star fill={i.star ? "currentColor" : "none"} size={17} />
                </button>
                <button onClick={() => edit(editing === i.id ? "" : i.id)}>
                  Rename or move
                </button>
              </div>
            )}
            {editing === i.id && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void change({
                    id: i.id,
                    name: String(f.get("name")),
                    parent: String(f.get("parent")) || null,
                  });
                }}
              >
                <label>
                  Name
                  <input
                    name="name"
                    defaultValue={i.name}
                    required
                    maxLength={80}
                  />
                </label>
                <label>
                  Move to
                  <select name="parent" defaultValue={i.parent || ""}>
                    <option value="">Library</option>
                    {folders
                      .filter((f) => f.id !== i.id)
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                  </select>
                </label>
                <button disabled={busy}>Save changes</button>
              </form>
            )}
          </article>
        ))}
      </div>
      {!visible.length && (
        <p>
          Nothing saved here yet.{" "}
          <Link prefetch={false} href="/app/workbench">
            Choose a design
          </Link>
        </p>
      )}
    </>
  );
}
