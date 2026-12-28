"use client";
import { useState, useRef } from "react";
import { Item } from "./assets";
import Image from "next/image";
import { UploadCloud } from "lucide-react";
import { Button } from "./ui/button";
import type { tools } from "@/lib/data";
function Upload({
  label,
  category,
  change,
}: {
  label: string;
  category: string;
  change: (ok: boolean) => void;
}) {
  const [chosen, choose] = useState<File>();
  const [src, set] = useState(""),
    [error, report] = useState(""),
    version = useRef(0);
  async function read(file?: File) {
    const n = ++version.current;
    choose(undefined);
    change(false);
    set("");
    report("");
    if (
      !file ||
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      !file.size ||
      file.size > 20971520
    )
      return report("Select one JPEG, PNG or WebP up to 20 MB.");
    try {
      const url = URL.createObjectURL(file);
      const img = new window.Image();
      img.src = url;
      try {
        await img.decode();
      } finally {
        URL.revokeObjectURL(url);
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (version.current === n) {
          set(String(reader.result));
          choose(file);
          change(true);
        }
      };
      reader.onerror = () => report("Cannot read file");
      reader.readAsDataURL(file);
    } catch {
      if (n === version.current) report("Invalid image");
    }
  }
  return (
    <>
      <label
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          read(
            e.dataTransfer.files.length === 1
              ? e.dataTransfer.files[0]
              : undefined,
          );
        }}
      >
        <UploadCloud />
        {label}
        <small>
          Drop or choose JPG, PNG, WebP · 20 MB max. Signed-in, verified
          accounts automatically save images privately.
        </small>
        <input
          className="sr-only"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            read(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {src && (
          <Image
            unoptimized
            src={src}
            width={240}
            height={240}
            alt={label + " preview"}
          />
        )}
        <span role="alert">{error}</span>
      </label>
      {chosen && (
        <>
          <small>
            Remove image clears this selection only. Saved files stay in your
            dashboard.
          </small>
          <button
            type="button"
            onClick={() => {
              version.current++;
              choose(undefined);
              set("");
              report("");
              change(category === "uploads");
            }}
          >
            Remove image
          </button>
          <Item
            compact
            file={chosen}
            type={category}
            max={20971520}
            refresh={() => {}}
          />
        </>
      )}
    </>
  );
}
export default function Workspace({
  tool: t,
}: {
  tool: (typeof tools)[number];
}) {
  const [ready, set] = useState(false),
    [valid, refValid] = useState(true),
    [msg, say] = useState(""),
    [key, reset] = useState(0);
  return (
    <section className="wrap">
      <Link href="/tools">← All tools</Link>
      <h1>{t.name}</h1>
      <div className="split">
        <form
          key={key}
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            say(
              !ready || !valid
                ? "Check your image uploads."
                : "Configuration required. Connect an AI provider to generate results.",
            );
          }}
        >
          <Upload
            category={["textile-designs", "model-images", "catalogues"][t.i]}
            label="Source image"
            change={(ok) => {
              set(ok);
              say("");
            }}
          />
          {t.i !== 2 && (
            <Upload
              category="uploads"
              label="Reference image (optional)"
              change={refValid}
            />
          )}
          <label>
            Prompt
            <textarea
              maxLength={1200}
              placeholder="Describe the desired result"
            />
          </label>
          <div className="split">
            {[
              t.opts,
              ["Aspect ratio", "1:1", "4:5", "9:16", "16:9"],
              ["Resolution", "1K", "2K", "4K"],
              ["Outputs", "1", "2", "3", "4"],
            ].map(([l, ...options]) => (
              <label key={l}>
                {l}
                <select>
                  {options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="row mt-5">
            <Button>Generate</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                reset(key + 1);
                set(false);
                refValid(true);
                say("");
              }}
            >
              Reset
            </Button>
          </div>
          <p role="status">{msg}</p>
        </form>
        <aside className="panel">
          <h3>Result preview</h3>
          <p>
            AI configuration required. Uploads are saved in Dashboard under
            Saved Images.
          </p>
          <progress aria-label="Generation progress" value={0} max={100} />
          <div className="row">
            <Button disabled>Before / after</Button>
            <Button disabled>Download</Button>
          </div>
          <h3 className="mt-10">Generation history</h3>
          <p>No generations yet.</p>
        </aside>
      </div>
    </section>
  );
}

import Link from "next/link";
