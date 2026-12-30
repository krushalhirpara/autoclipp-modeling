"use client";
import { registry, views } from "@/lib/registry";
import { api, message } from "@/lib/client";
import Link from "next/link";
import { useEffect, useCallback, useState, useRef } from "react";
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
  change: (ok: string) => void;
}) {
  const [chosen, choose] = useState<File>();
  const [src, set] = useState(""),
    [error, report] = useState(""),
    version = useRef(0);
  const [selection, mark] = useState(0);
  async function read(file?: File) {
    const n = ++version.current;
    choose(undefined);
    change("pending");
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
          mark(n);
          choose(file);
        }
      };
      reader.onerror = () => report("Cannot read file");
      reader.readAsDataURL(file);
    } catch {
      if (n === version.current) report("Invalid image");
    }
  }
  return (
    <div className="studio-input">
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
        <small>{chosen ? "Choose another" : "Drop or select an image"}</small>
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
          <button
            type="button"
            onClick={() => {
              version.current++;
              choose(undefined);
              set("");
              report("");
              change("");
            }}
          >
            Remove image
          </button>
          <Item
            compact
            onSaved={(id) => {
              if (version.current === selection) change(id);
            }}
            file={chosen}
            type={category}
            max={20971520}
            refresh={() => {}}
          />
        </>
      )}
    </div>
  );
}
type Job = {
  archiveSize?: number;
  generationId: string;
  toolId: string;
  status: string;
  safeErrorMessage?: string;
  outputAssetIds: string[];
  inputAssetIds: string[];
  actualResolution: string[];
  chargedCredits: number;
  errorCode?: string;
};
type Offer = {
  slug: string;
  cost: number;
  available: boolean;
  outputs: number;
  ratios: string[];
  sizes: string[];
  reason: string;
  maxInputs: number;
};
function Result({
  job,
  tile,
  catalog,
}: {
  job: Job;
  tile: boolean;
  catalog: boolean;
}) {
  const [urls, set] = useState<string[]>([]),
    [before, original] = useState(""),
    [error, say] = useState("");
  const ids = job.outputAssetIds.join(","),
    first = job.inputAssetIds[0];
  useEffect(() => {
    let active = true;
    if (!ids) return;
    Promise.all(
      ids
        .split(",")
        .map((id) => api("storage/assets/" + id).then((d) => d.url)),
    )
      .then((u) => {
        if (active) set(u);
      })
      .catch(() => say("An output is unavailable or deleted."));
    if (first)
      api("storage/assets/" + first)
        .then((d) => {
          if (active) original(d.url);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [ids, first]);
  async function download(index?: number) {
    try {
      if (index !== undefined) {
        location.assign(
          (
            await api(
              "storage/assets/" + job.outputAssetIds[index] + "/download",
            )
          ).url,
        );
        return;
      }
      if (job.archiveSize) {
        location.assign(
          (await api("ai/generations/" + job.generationId + "/archive")).url,
        );
        return;
      }
      const files: Record<string, Uint8Array> = {};
      for (const [i, id] of job.outputAssetIds.entries()) {
        const response = await fetch((await api("storage/assets/" + id)).url);
        if (!response.ok) throw Error();
        files["view-" + (i + 1) + ".png"] = new Uint8Array(
          await response.arrayBuffer(),
        );
      }
      const { zipSync } = await import("fflate");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([new Uint8Array(zipSync(files, { level: 0 }))], {
          type: "application/zip",
        }),
      );
      a.download = "catalogue.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      say("Could not download. Reopen the job to refresh links.");
    }
  }
  return (
    <>
      {urls.map((url, i) => (
        <div key={url}>
          <div className="split">
            {before && (
              <Image
                unoptimized
                width={450}
                height={450}
                src={before}
                alt="Before"
              />
            )}
            <Image
              unoptimized
              width={450}
              height={450}
              src={url}
              alt="Generated result"
            />
          </div>
          {tile && (
            <details>
              <summary>Inspect tile boundaries</summary>
              <div
                className="aspect-square"
                style={{
                  backgroundImage: "url(" + JSON.stringify(url) + ")",
                  backgroundSize: "33.333% 33.333%",
                }}
              />
            </details>
          )}
          <strong>{job.actualResolution[i]} px</strong>
          <div className="row my-4">
            <button
              type="button"
              onClick={(e) =>
                e.currentTarget.parentElement?.parentElement
                  ?.querySelectorAll("img")
                  [before ? 1 : 0]?.requestFullscreen()
              }
            >
              Fullscreen
            </button>
            <button onClick={() => download(i)}>Download</button>
            <Link href="/dashboard?tab=saved">Saved images</Link>
          </div>
        </div>
      ))}
      {catalog && urls.length > 1 && (
        <Button onClick={() => download()}>Download ZIP</Button>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export default function Workspace({ tool }: { tool: (typeof tools)[number] }) {
  const t = registry.find((x) => x.slug === tool.slug)!;
  const [copies, setCopies] = useState<
    { id: string; mode: string; text: string }[]
  >([]);
  const [copy, setCopy] = useState("");
  const [offer, setOffer] = useState<Offer>(),
    [balance, credits] = useState<number>(),
    [msg, say] = useState("Sign in to check generation access."),
    [history, list] = useState<Job[]>([]),
    [job, show] = useState<Job>(),
    [busy, wait] = useState(false),
    [key, reset] = useState(0),
    [inputs, select] = useState<Record<number, string>>({}),
    [prompt, write] = useState(""),
    [count, quantity] = useState(1),
    [consent, allow] = useState(false),
    [chosen, choose] = useState<string[]>(["Front"]);
  const request = useRef({ payload: "", key: "" }),
    lock = useRef(false);
  const active =
    job && ["queued", "processing", "uploading"].includes(job.status);
  const refresh = useCallback(async () => {
    try {
      const data = await api("ai/tools"),
        offer = data.tools.find((x: Offer) => x.slug === tool.slug);
      credits(data.balance);
      setOffer({ ...offer, available: !!offer?.available && data.verified });
      say(
        !data.verified
          ? "Verify your email and sign in again."
          : !offer?.available
            ? offer?.reason || "Generation unavailable."
            : "",
      );
      if (data.verified) {
        const all: Job[] = await api("ai/generations");
        const rows = all.filter((x) => x.toolId === tool.slug);
        list(rows);
        return rows;
      }
    } catch (e) {
      say(message(e));
    }
  }, [tool.slug, say, credits, list, setOffer]);
  useEffect(() => {
    let live = true;
    Promise.resolve()
      .then(refresh)
      .then((rows) => {
        if (live && rows?.length) show(rows[0]);
      });
    return () => {
      live = false;
    };
  }, [refresh]);
  useEffect(() => {
    if (!active || !job) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const next = await api("ai/generations/" + job.generationId);
        if (current) {
          show(next);
          if (!["queued", "processing", "uploading"].includes(next.status))
            await refresh();
        }
      } catch (e) {
        if (current) {
          say(message(e));
          show({ ...job });
        }
      }
    }, 3500);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [job, active, refresh]);
  const ids = Object.values(inputs).filter(Boolean),
    needed =
      t.catalog &&
      chosen.some((v) => ["Back", "Left side", "Right side"].includes(v))
        ? 2
        : t.required;
  const sizes = offer?.sizes ?? t.resolutions;
  const total = count * (offer?.cost ?? t.creditCost);
  const disabled =
    busy ||
    active ||
    !offer?.available ||
    !consent ||
    (balance ?? 0) < total ||
    ids.length < needed ||
    Object.values(inputs).includes("pending") ||
    (!!ids.length && !inputs[0]) ||
    (!ids.length && !prompt.trim()) ||
    (t.catalog && chosen.length !== count);
  async function submit(endpoint: string, body: Record<string, unknown>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    try {
      const payload = JSON.stringify([endpoint, body]);
      if (request.current.payload !== payload)
        request.current = { payload, key: crypto.randomUUID() };
      const { generationId } = await api(endpoint, {
        ...body,
        key: request.current.key,
      });
      show(await api("ai/generations/" + generationId));
      request.current.payload = "";
      await refresh();
    } catch (e) {
      say(message(e));
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  const max = offer?.outputs ?? 4;
  return (
    <section className="wrap studio">
      <Link href="/tools">All tools</Link>
      <h1>{tool.name}</h1>
      <p>
        {t.description}{" "}
        {t.emb
          ? "Visual concept only. No machine embroidery files."
          : t.catalog
            ? "Unseen surfaces may be invented. Supply photos of each requested side."
            : "Generated details may vary. Check fidelity before publishing."}
      </p>
      <div className="split">
        <form
          key={key}
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            if (disabled) return;
            const f = new FormData(e.currentTarget);
            void submit("ai/generate", {
              toolId: t.id,
              inputAssetIds: ids,
              prompt,
              options: Object.fromEntries(
                [...f.entries()].filter(([k]) => k !== "ratio" && k !== "size"),
              ),
              requestedOutputs: count,
              requestedResolution: f.get("size"),
              aspectRatio: f.get("ratio"),
              views: t.catalog ? chosen : [],
              unitCredits: offer?.cost,
              consent,
            });
          }}
        >
          <fieldset disabled={!!active || busy}>
            <small>
              JPG, PNG or WebP up to 20 MB. Verified uploads save privately.
              Removing a selection keeps the saved file.
            </small>
            <div className="studio-pair">
              {Array.from(
                {
                  length: Math.min(
                    offer?.maxInputs ?? 4,
                    1 + t.optionalReferences,
                  ),
                },
                (_, i) => (
                  <Upload
                    key={i}
                    category={
                      i
                        ? "uploads"
                        : ["textile-designs", "model-images", "catalogues"][t.i]
                    }
                    label={
                      (i
                        ? t.tryOn
                          ? "Reference model"
                          : t.catalog
                            ? "Product reference " + i
                            : "Reference image"
                        : t.i === 1
                          ? "Source garment"
                          : "Source image") +
                      (i < needed ? " (required)" : " (optional)")
                    }
                    change={(value) =>
                      select((old) => ({ ...old, [i]: value }))
                    }
                  />
                ),
              )}
            </div>
            {t.local ? (
              <p role="status">
                Local CPU ? {offer?.available ? "Ready" : "Unavailable"} ?{" "}
                {tool.slug === "image-upscaler"
                  ? "Maximum input 768 px per side. 2x uses a reduced 4x AI result."
                  : "Input processed up to 2048 px. Resize uses longest edge."}
              </p>
            ) : (
              <label>
                Creative direction
                <textarea
                  value={prompt}
                  onChange={(e) => write(e.target.value)}
                  maxLength={1200}
                  placeholder="Describe the look and details to preserve"
                />
              </label>
            )}
            <div className="split">
              {Object.entries(t.controls).map(([k, opts]) => (
                <label key={k}>
                  {k}
                  <select name={k}>
                    {opts.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              ))}
              {t.i === 0 && (
                <label>
                  {t.emb ? "Thread color" : "Palette"}
                  <input
                    maxLength={120}
                    name={t.emb ? "Thread color" : "Palette"}
                  />
                </label>
              )}
              <label>
                Aspect ratio
                <select name="ratio">
                  {(offer?.ratios ?? t.ratios).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Native resolution
                <select name="size" disabled={!sizes.length}>
                  {sizes.length ? (
                    sizes.map((v) => (
                      <option key={v} value={v}>
                        {v === "512" ? "512 px" : v}
                      </option>
                    ))
                  ) : (
                    <option>Unavailable</option>
                  )}
                </select>
              </label>
              <label>
                Outputs
                <select
                  value={count}
                  onChange={(e) => quantity(+e.target.value)}
                >
                  {Array.from({ length: max }, (_, i) => (
                    <option key={i}>{i + 1}</option>
                  ))}
                </select>
              </label>
            </div>
            {t.catalog && (
              <fieldset>
                <legend>Select {count} views</legend>
                {views.map((v) => (
                  <label key={v}>
                    <input
                      type="checkbox"
                      checked={chosen.includes(v)}
                      onChange={() =>
                        choose(
                          chosen.includes(v)
                            ? chosen.filter((x) => x !== v)
                            : [...chosen, v],
                        )
                      }
                    />
                    {v}
                  </label>
                ))}
              </fieldset>
            )}
            <label>
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => allow(e.target.checked)}
              />{" "}
              I have rights and adult model consent for these images and
              authorize sending these selections to the configured AI provider.
            </label>
            <div className="row">
              <strong>{total} credits estimated</strong>
              <span>{balance ?? "-"} available</span>
            </div>
            <div className="row my-4">
              <Button disabled={!!disabled}>Generate</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  reset(key + 1);
                  select({});
                  allow(false);
                  quantity(1);
                  write("");
                  choose(["Front"]);
                  show(undefined);
                }}
              >
                Reset
              </Button>
            </div>
          </fieldset>
          <div role="status">
            {msg ||
              (active
                ? "Generation in progress."
                : (balance ?? 0) < total
                  ? "Insufficient credits"
                  : Object.values(inputs).includes("pending")
                    ? "Finish or remove pending uploads."
                    : ids.length < needed
                      ? "Upload the required images."
                      : !ids.length && !prompt.trim()
                        ? "Enter a prompt or upload an image."
                        : !consent
                          ? "Confirm image rights and consent to continue."
                          : "")}
          </div>
        </form>
        <aside className="panel">
          <h3>Result preview</h3>
          <details className="my-4 rounded-xl border border-purple-200 p-3">
            <summary>Gemini writing assistant (free tier only)</summary>
            <form
              className="grid gap-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                setCopy("Checking free access...");
                try {
                  const res = await api("ai/copy", {
                    key: crypto.randomUUID(),
                    mode: form.get("mode"),
                    brief: form.get("brief"),
                    asset: form.has("photo") ? inputs[0] : undefined,
                    consent: true,
                  });
                  setCopy(res.text);
                  await refresh();
                } catch (e) {
                  setCopy(
                    e instanceof Error ? e.message : "Free tier unavailable",
                  );
                }
              }}
            >
              <select name="mode" aria-label="Writing task">
                {[
                  "Prompt",
                  "Product description",
                  "Image analysis",
                  "Garment description",
                  "Fashion recommendations",
                  "SEO content",
                  "Product title",
                  "Product tags",
                ].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <textarea
                name="brief"
                aria-label="Product brief"
                maxLength={1200}
                placeholder="Describe the product or idea"
              />
              {inputs[0] && inputs[0] !== "pending" && (
                <label>
                  <input type="checkbox" name="photo" />
                  Include the first photo
                </label>
              )}
              <label>
                <input type="checkbox" required />I consent to sending this
                brief and selected photo to Google for free-tier processing and
                product improvement.
              </label>
              <button disabled={copy === "Checking free access..."}>
                Request text (1 credit on success)
              </button>
              <p role="status" className="whitespace-pre-wrap break-words">
                {copy}
              </p>
              <button
                type="button"
                onClick={async () => {
                  try {
                    setCopies(await api("ai/copy"));
                  } catch {
                    setCopy("Sign in to view writing history.");
                  }
                }}
              >
                Recent writing history
              </button>
              {copies.map((c) => (
                <details key={c.id}>
                  <summary>{c.mode}</summary>
                  <p className="whitespace-pre-wrap break-words">{c.text}</p>
                </details>
              ))}
            </form>
          </details>
          {job ? (
            <>
              <p role="status">
                {job.status.replaceAll("_", " ")} / {job.chargedCredits} credits
                charged
              </p>
              {active && <progress aria-label="Generating" />}
              {job.status === "queued" && (
                <button
                  onClick={async () => {
                    try {
                      await api(
                        "ai/generations/" + job.generationId + "/cancel",
                        {},
                      );
                      show(await api("ai/generations/" + job.generationId));
                      await refresh();
                    } catch (e) {
                      say(message(e));
                    }
                  }}
                >
                  Cancel
                </button>
              )}
              {job.safeErrorMessage && <p>{job.safeErrorMessage}</p>}
              {job.errorCode === "INPUT" && (
                <Button
                  disabled={busy}
                  onClick={() =>
                    submit("ai/generations/" + job.generationId + "/retry", {})
                  }
                >
                  Retry with original settings
                </Button>
              )}
              <Result
                key={job.generationId}
                job={job}
                tile={t.i === 0}
                catalog={t.catalog}
              />
            </>
          ) : (
            <p>
              Verified outputs will appear here and save automatically to Saved
              Images.
            </p>
          )}
          <h3 className="mt-10">Generation history</h3>
          {history.length ? (
            history.map((j) => (
              <button
                disabled={!!active}
                key={j.generationId}
                className="panel my-2 w-full"
                onClick={() => show(j)}
              >
                {j.status} /{" "}
                {j.actualResolution.join(", ") || j.generationId.slice(0, 8)}
              </button>
            ))
          ) : (
            <p>No recent results.</p>
          )}
        </aside>
      </div>
    </section>
  );
}
