"use client";
import Manage from "./manage";
import { api, message } from "@/lib/client";
import { useEffect, useState } from "react";
type Data = {
  users: number;
  projects: number;
  generations: number;
  storage: number;
  people: { uid: string; email: string; status: string }[];
  assets: { id: string; name: string; uid: string }[];
};
export default function Admin() {
  const [data, set] = useState<Data>(),
    [msg, say] = useState("Loading…");
  useEffect(() => {
    api("admin")
      .then((d) => {
        set(d);
        say("");
      })
      .catch((e) => say(message(e)));
  }, []);
  async function act(path: string, body?: unknown) {
    if (!confirm("Confirm administrator action?")) return;
    try {
      await api("admin/" + path, body, body ? "POST" : "DELETE");
      location.reload();
    } catch (e) {
      say(message(e));
    }
  }
  return (
    <section className="wrap">
      <h1>Administration</h1>
      <Manage />
      <p role="status">{msg}</p>
      {data && (
        <>
          <p>
            {data.users} users · {data.projects} projects · {data.generations}{" "}
            generations · {data.storage} bytes reserved
          </p>
          <h2>Users and credits</h2>
          {data.people.map((u) => (
            <article key={u.uid} className="panel">
              <strong>
                {u.email} · {u.uid}
              </strong>
              <button
                onClick={() =>
                  act("status", {
                    uid: u.uid,
                    status: u.status === "active" ? "disabled" : "active",
                  })
                }
              >
                {u.status === "active" ? "Disable" : "Enable"}
              </button>
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  act("credits", {
                    uid: u.uid,
                    type: f.get("type"),
                    amount: Number(f.get("amount")),
                    key: crypto.randomUUID(),
                  });
                }}
              >
                <select name="type" aria-label="Operation">
                  <option>add</option>
                  <option>deduct</option>
                </select>
                <input
                  name="amount"
                  aria-label="Credits"
                  type="number"
                  min={1}
                  required
                />
                <button>Apply credits</button>
              </form>
            </article>
          ))}
          <h2>Assets</h2>
          {data.assets.map((a) => (
            <button key={a.id} onClick={() => act("assets/" + a.id)}>
              Delete {a.name} · {a.uid}
            </button>
          ))}
        </>
      )}
    </section>
  );
}
