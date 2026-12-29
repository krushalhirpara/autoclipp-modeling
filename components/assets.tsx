"use client";
import { useEffectEvent, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { api, message } from "@/lib/client";
import { Button } from "./ui/button";
export function Preview({ id }: { id: string }) {
  const [url, set] = useState(""),
    [error, report] = useState(false);
  useEffect(() => {
    let active = true;
    api("storage/assets/" + id)
      .then((d) => {
        if (active) set(d.url);
      })
      .catch(() => report(true));
    return () => {
      active = false;
    };
  }, [id]);
  return error ? (
    <>Preview unavailable</>
  ) : url ? (
    <a href={url} target="_blank" rel="noreferrer">
      <Image
        unoptimized
        width={260}
        height={240}
        src={url}
        alt="Open original"
        onError={() => report(true)}
      />
    </a>
  ) : (
    <>Loading…</>
  );
}
export function Item({
  compact = false,
  onSaved,
  file,
  type,
  max,
  refresh,
}: {
  file: File;
  compact?: boolean;
  onSaved?: (id: string) => void;
  type: string;
  max: number;
  refresh: () => void;
}) {
  const [asset, save] = useState("");
  const [progress, set] = useState(0),
    [status, say] = useState(""),
    [src, show] = useState("");
  const control = useRef<AbortController | null>(null);
  useEffect(() => {
    if (compact) return () => control.current?.abort();
    const url = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => show(url);
    image.src = url;
    return () => {
      image.onload = null;
      URL.revokeObjectURL(url);
      control.current?.abort();
    };
  }, [file, compact]);

  const start = useEffectEvent(() => {
    void send();
  });
  useEffect(() => {
    if (!compact) return;
    const timer = setTimeout(() => start(), 0);
    return () => clearTimeout(timer);
  }, [compact, file]);
  async function send() {
    if (control.current) return;
    const c = new AbortController();
    control.current = c;
    let id = "";
    try {
      say("Uploading");
      set(0);
      if (
        !file.size ||
        file.size > max ||
        !["image/jpeg", "image/webp", "image/png"].includes(file.type)
      )
        throw Error("Unsupported type or size");
      const data = await api("storage/presign-upload", {
        assetType: type,
        originalFileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        requestId: crypto.randomUUID(),
      });
      id = data.assetId;
      c.signal.throwIfAborted();
      await new Promise<void>((resolve, reject) => {
        const x = new XMLHttpRequest();
        x.open("PUT", data.url);
        x.timeout = 120000;
        x.ontimeout = () =>
          reject(Error("Upload timed out. Check your connection and retry."));
        x.setRequestHeader("Content-Type", file.type);
        x.upload.onprogress = (e) =>
          set(Math.round((e.loaded / file.size) * 100));
        x.onload = () =>
          x.status >= 200 && x.status < 300
            ? resolve()
            : reject(
                Error(
                  "R2 rejected upload (HTTP " +
                    x.status +
                    "). Retry for a new link.",
                ),
              );
        x.onerror = () =>
          reject(
            Error("Network or CORS error. Check your connection and retry."),
          );
        x.onabort = () => reject(Error("Cancelled"));
        c.signal.addEventListener("abort", () => x.abort());
        x.send(file);
      });
      set(100);
      say("Checking");
      await api("storage/complete-upload", { assetId: id });
      save(id);
      onSaved?.(id);
      say("Saved");
      refresh();
    } catch (e) {
      if (
        id &&
        (c.signal.aborted ||
          (e instanceof Error && /R2 rejected|CORS|timed out/.test(e.message)))
      )
        await api("storage/assets/" + id, undefined, "DELETE").catch(() => {});
      say(c.signal.aborted ? "Cancelled" : message(e));
    } finally {
      control.current = null;
    }
  }
  return (
    <article className="panel break-words">
      {!compact && src && (
        <Image src={src} width={150} height={150} alt={file.name} unoptimized />
      )}
      {file.name}
      {asset && compact && (
        <>
          <div className="row">
            <button
              type="button"
              onClick={() =>
                api("storage/assets/" + asset + "/download")
                  .then((d) => location.assign(d.url))
                  .catch((e) => say(message(e)))
              }
            >
              Download original
            </button>
          </div>
        </>
      )}
      {status && !asset && (
        <progress aria-label="Upload progress" max={100} value={progress} />
      )}
      <div role="status">
        {asset
          ? "Upload successful. Available in Saved Images."
          : status === "Uploading"
            ? "Uploading " + progress + "%"
            : status === "Checking"
              ? "100% - Verifying image..."
              : status
                ? "Upload failed: " + status
                : compact
                  ? "Preparing upload..."
                  : ""}
      </div>
      {asset && status !== "Saved" && <div role="alert">{status}</div>}
      {status === "Uploading" ? (
        <button type="button" onClick={() => control.current?.abort()}>
          Cancel
        </button>
      ) : (
        !asset &&
        (!compact || !!status) &&
        !["Saved", "Checking"].includes(status) && (
          <Button type="button" onClick={send}>
            {status ? "Retry" : "Upload"}
          </Button>
        )
      )}
    </article>
  );
}
const types = ["uploads", "textile-designs", "model-images", "catalogues"];
const titles = [
  "My Uploads",
  "Textile Designs",
  "AI Model Photos",
  "Catalogue Images",
  "Generated Images",
  "Avatars",
];
export function Uploader({
  max,
  refresh,
  avatar = false,
}: {
  max: number;
  refresh: () => void;
  avatar?: boolean;
}) {
  const [files, set] = useState<File[]>([]),
    [type, choose] = useState(avatar ? "avatars" : "uploads");
  return (
    <>
      {!avatar && (
        <select
          aria-label="Upload category"
          onChange={(e) => choose(e.target.value)}
        >
          {types.map((v, i) => (
            <option key={v} value={v}>
              {titles[i]}
            </option>
          ))}
        </select>
      )}
      <label
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          set(Array.from(e.dataTransfer.files).slice(0, avatar ? 1 : 20));
        }}
      >
        Drop or select {avatar ? "a profile picture" : "images"} · JPEG, PNG,
        WebP up to {max / 1048576} MB
        <input
          className="sr-only"
          type="file"
          multiple={!avatar}
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => set(Array.from(e.target.files || []).slice(0, 20))}
        />
      </label>
      <div className="grid3">
        {files.map((file, i) => (
          <Item
            key={file.name + file.lastModified + i}
            file={file}
            type={type}
            max={max}
            refresh={refresh}
          />
        ))}
      </div>
    </>
  );
}
type Asset = {
  assetId: string;
  originalFileName: string;
  width: number;
  height: number;
  fileSize: number;
  createdAt: number;
};
export default function Assets({
  max,
  refresh,
}: {
  max: number;
  refresh: () => void;
}) {
  const [items, set] = useState<Asset[]>([]),
    [type, filter] = useState(""),
    [query, search] = useState(""),
    [cursor, next] = useState(""),
    [msg, say] = useState("Loading…"),
    [version, bump] = useState(0);
  function reload() {
    refresh();
    bump((v) => v + 1);
  }
  useEffect(() => {
    let active = true;
    api("storage/assets?type=" + type)
      .then((r) => {
        if (active) {
          set(r.items);
          next(r.cursor);
          say("");
        }
      })
      .catch((e) => say(message(e)));
    return () => {
      active = false;
    };
  }, [type, version]);
  const matches = items.filter((a) =>
    a.originalFileName.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <Uploader max={max} refresh={reload} />
      <input
        type="search"
        placeholder="Search loaded images"
        onChange={(e) => search(e.target.value)}
      />
      <select aria-label="Filter" onChange={(e) => filter(e.target.value)}>
        <option value="">All images</option>
        {[...types, "generations", "avatars"].map((t, i) => (
          <option key={t} value={t}>
            {titles[i]}
          </option>
        ))}
      </select>
      <p role="status">
        {msg || (!matches.length ? "No matching images" : "")}
      </p>
      <div className="grid3">
        {matches.map((a) => (
          <article className="panel" key={a.assetId}>
            <Preview id={a.assetId} />
            <strong>{a.originalFileName}</strong>
            <p>
              {a.width} × {a.height} · {Math.ceil(a.fileSize / 1024)} KB ·{" "}
              {new Date(a.createdAt).toLocaleDateString()}
            </p>
            <button
              onClick={() =>
                api("storage/assets/" + a.assetId + "/download")
                  .then((d) => location.assign(d.url))
                  .catch((e) => say(message(e)))
              }
            >
              Download
            </button>
            <button
              onClick={() => {
                if (confirm("Delete this image?"))
                  api("storage/assets/" + a.assetId, undefined, "DELETE")
                    .then(reload)
                    .catch((e) => say(message(e)));
              }}
            >
              Delete
            </button>
          </article>
        ))}
      </div>
      {cursor && (
        <Button
          onClick={() =>
            api("storage/assets?type=" + type + "&cursor=" + cursor)
              .then((d) => {
                set([...items, ...d.items]);
                next(d.cursor);
              })
              .catch((e) => say(message(e)))
          }
        >
          Load more
        </Button>
      )}
    </>
  );
}
