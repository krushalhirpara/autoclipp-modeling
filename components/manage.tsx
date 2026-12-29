"use client";
import { providers, registry, type Provider } from "@/lib/registry";
import { api, message } from "@/lib/client";
import { useState, useEffect } from "react";
import { Button } from "./ui/button";
type Status = {
  tools: {
    slug: string;
    provider: Provider;
    model: string;
    enabled: boolean;
    cost: number;
    outputs: number;
    available: boolean;
  }[];
  keys: Record<Provider, boolean>;
  online: boolean;
  rules: { daily: number; budget: number; concurrent: number };
  usage: { estimatedMilliUSD?: number };
  history: {
    id: string;
    status: string;
    provider: string;
    cost: number;
    actual: number | null;
    error: string;
  }[];
};
export default function Manage() {
  const [data, set] = useState<Status>(),
    [slug, select] = useState(registry[0].slug),
    [msg, say] = useState(""),
    [failed, filter] = useState(false);
  function load() {
    api("ai/providers/status")
      .then(set)
      .catch((e) => say(message(e)));
  }
  useEffect(load, []);
  const tool = registry.find((t) => t.slug === slug)!,
    cfg = data?.tools.find((t) => t.slug === slug);
  return (
    <section>
      <h2>AI generation</h2>
      <p role="status">{msg}</p>
      {data && cfg && (
        <>
          <p>
            Worker {data.online ? "online" : "offline"} / Gemini key{" "}
            {data.keys.gemini ? "present" : "missing"} / OpenAI key{" "}
            {data.keys.openai ? "present" : "missing"} / Estimated spend today
            USD {(data.usage.estimatedMilliUSD ?? 0) / 1000}
          </p>
          <label>
            Tool
            <select value={slug} onChange={(e) => select(e.target.value)}>
              {registry.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          {tool.providers.length ? (
            <form
              key={slug}
              className="panel"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  provider = f.get("provider") as Provider;
                try {
                  await api("ai/manage", {
                    slug,
                    settings: {
                      provider,
                      model: providers[provider].model,
                      cost: Number(f.get("cost")),
                      outputs: Number(f.get("outputs")),
                      enabled: f.get("enabled") === "on",
                    },
                    rules: {
                      daily: Number(f.get("daily")),
                      budget: Number(f.get("budget")),
                      concurrent: Number(f.get("concurrent")),
                    },
                  });
                  say(
                    "Saved. Server activation and live checks are still required.",
                  );
                  load();
                } catch (e) {
                  say(message(e));
                }
              }}
            >
              <label>
                Provider and model
                <select name="provider" defaultValue={cfg.provider}>
                  {tool.providers.map((p) => (
                    <option key={p} value={p}>
                      {p} / {providers[p].model}
                    </option>
                  ))}
                </select>
              </label>
              <div className="split">
                <label>
                  Credits per image
                  <input
                    required
                    type="number"
                    min="1"
                    name="cost"
                    defaultValue={cfg.cost}
                  />
                </label>
                <label>
                  Outputs per job
                  <input
                    required
                    name="outputs"
                    min="1"
                    max="4"
                    type="number"
                    defaultValue={cfg.outputs}
                  />
                </label>
                <label>
                  Daily images per user
                  <input
                    required
                    name="daily"
                    min="0"
                    type="number"
                    defaultValue={data.rules.daily}
                  />
                </label>
                <label>
                  Daily platform estimate cap (USD)
                  <input
                    required
                    name="budget"
                    min="0"
                    step="0.001"
                    type="number"
                    defaultValue={data.rules.budget}
                  />
                </label>
                <label>
                  Concurrent jobs per user
                  <input
                    required
                    name="concurrent"
                    min="1"
                    max="10"
                    type="number"
                    defaultValue={data.rules.concurrent}
                  />
                </label>
              </div>
              <label>
                Enable tool
                <input
                  name="enabled"
                  type="checkbox"
                  defaultChecked={cfg.enabled}
                />
              </label>
              <Button>Save settings</Button>{" "}
              {cfg.available ? "Active" : "Unavailable"}
            </form>
          ) : (
            <p>Dedicated provider required.</p>
          )}
          <h3>Last 50 jobs</h3>
          <button onClick={() => filter(!failed)}>
            {failed ? "Show all" : "Errors only"}
          </button>
          {data.history
            .filter((j) => !failed || j.error)
            .map((j) => (
              <p key={j.id}>
                {j.provider} / {j.status} / estimate USD {j.cost} / actual USD{" "}
                {j.actual ?? "unknown"} / {j.error}
              </p>
            ))}
        </>
      )}
    </section>
  );
}
