"use client";
import { useEffect, useState } from "react";
import {
  Home,
  Search,
  Layers,
  Camera,
  ShoppingBag,
  Folder,
  History as Clock,
  Image as Photo,
  Coins,
  Receipt,
  Settings,
  HelpCircle,
  PanelLeft,
} from "lucide-react";
import Link from "next/link";
import {
  sendEmailVerification,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from "firebase/auth";
import { studios } from "@/lib/data";
import { api, client, message } from "@/lib/client";
import { Directory } from "./site";
import { logout } from "./auth";
import Assets, { Uploader, Preview } from "./assets";
type Row = {
  createdAt: number;
  title?: string;
  toolType?: string;
  generationStatus?: string;
  status?: string;
  action?: string;
  description?: string;
  amount?: number;
  currency?: string;
};
type Data = {
  name: string;
  email: string;
  photo: string;
  balance: number;
  verified: boolean;
  isAdmin: boolean;
  projects: number;
  generations: number;
  images: number;
  used: number;
  quota: number;
  max: number;
  activity: Row[];
  history: Row[];
  billing: Row[];
  saved: Row[];
  transactions: Row[];
};
function History({ rows }: { rows: Row[] }) {
  return rows.length ? (
    rows.map((r, i) => (
      <article key={i} className="panel">
        {[
          r.title,
          r.action,
          r.description,
          r.toolType,
          r.status,
          r.generationStatus,
          r.amount,
          r.currency,
        ]
          .filter((v) => v != null)
          .join(" · ")}{" "}
        · {new Date(r.createdAt).toLocaleString()}
      </article>
    ))
  ) : (
    <p>No records yet.</p>
  );
}
export default function Dashboard() {
  const [images, save] = useState<string[]>([]);
  const [open, set] = useState(true),
    [tab, select] = useState("Overview"),
    [d, show] = useState<Data>(),
    [msg, say] = useState("");
  function refresh() {
    api("dashboard")
      .then(show)
      .catch((e) => say(message(e)));
  }
  useEffect(() => {
    refresh();
    api("storage/assets")
      .then((r) =>
        save(r.items.slice(0, 3).map((a: { assetId: string }) => a.assetId)),
      )
      .catch((e) => say(message(e)));
    const page = new URLSearchParams(location.search).get("tab");
    if (page)
      queueMicrotask(() =>
        select(page === "saved" ? "Saved Images" : "Settings"),
      );
  }, []);
  async function perform(fn: () => Promise<unknown>, result: string) {
    try {
      await fn();
      say(result);
      refresh();
    } catch (e) {
      say(message(e));
    }
  }
  if (!d)
    return (
      <section className="wrap" role="status">
        {msg || "Loading account…"}
      </section>
    );
  return (
    <section className="wrap account">
      <div className="row my-6">
        <button aria-label="Toggle sidebar" onClick={() => set(!open)}>
          <PanelLeft />
        </button>
        <form action="/tools">
          <input name="q" type="search" placeholder="Search tools" />
        </form>
        <strong>{d.balance} credits</strong>
        <button onClick={() => select("Notifications")}>Notifications</button>
        <button onClick={() => select("Settings")}>{d.name}</button>
        <span>{d.email}</span>
        {d.isAdmin && <Link href="/admin">Admin</Link>}
        <button onClick={() => logout().catch((e) => say(message(e)))}>
          Logout
        </button>
      </div>
      {d.photo && (
        <div className="w-20">
          <Preview key={d.photo} id={d.photo} />
        </div>
      )}
      {!d.verified && (
        <div className="panel">
          Verify your email and sign in again for trial credits and uploads.
          <button
            onClick={() =>
              perform(async () => {
                const user = client().currentUser;
                if (!user) throw Error("Sign in again");
                await sendEmailVerification(user);
              }, "Verification sent")
            }
          >
            Resend verification
          </button>
        </div>
      )}
      <p role="status">{msg}</p>
      <div className="dash">
        {open && (
          <aside className="panel">
            {[
              "Overview",
              "Explore AI Tools",
              ...studios,
              "My Projects",
              "Generation History",
              "Saved Images",
              "Buy Credits",
              "Billing",
              "Settings",
              "Help and Support",
            ].map((t, i) => {
              const Icon = [
                Home,
                Search,
                Layers,
                Camera,
                ShoppingBag,
                Folder,
                Clock,
                Photo,
                Coins,
                Receipt,
                Settings,
                HelpCircle,
              ][i];
              return (
                <button
                  aria-pressed={tab === t}
                  key={t}
                  onClick={() => select(t)}
                >
                  <Icon size={17} />
                  {t}
                </button>
              );
            })}
          </aside>
        )}
        <div className="flex-1">
          <h1>{tab}</h1>
          {tab === "Overview" ? (
            <>
              <div className="grid3">
                {[
                  d.projects + " projects",
                  d.generations + " generations",
                  d.images + " images",
                ].map((s) => (
                  <strong key={s} className="panel">
                    {s}
                  </strong>
                ))}
              </div>
              <div className="panel my-4">
                <strong>{d.balance} available credits</strong>
                <progress
                  aria-label="Storage used"
                  max={d.quota}
                  value={d.used}
                />
                <p>
                  {(d.used / 1048576).toFixed(2)} / {d.quota / 1048576} MB
                  reserved
                </p>
              </div>
              <Directory popular />
              <h2>Recent generations</h2>
              <History rows={d.history.slice(0, 3)} />
              <h2>Recent projects</h2>
              <History rows={d.saved.slice(0, 3)} />
              <h2>Latest images</h2>
              {images.length ? (
                <div className="grid3">
                  {images.map((id) => (
                    <Preview key={id} id={id} />
                  ))}
                </div>
              ) : (
                <p>No images yet.</p>
              )}
              <h2>Recent activity</h2>
              <History rows={d.activity} />
            </>
          ) : tab === "Explore AI Tools" || studios.includes(tab) ? (
            <Directory key={tab} category={studios.indexOf(tab)} />
          ) : tab === "Help and Support" ? (
            <Link href="/faq">Read FAQs</Link>
          ) : tab === "Saved Images" ? (
            <Assets max={d.max} refresh={refresh} />
          ) : tab === "Settings" ? (
            <>
              <p>{d.email}</p>
              <Uploader avatar max={d.max} refresh={refresh} />
              <form
                className="panel"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fullName = new FormData(e.currentTarget).get(
                    "fullName",
                  );
                  perform(
                    () => api("profile", { fullName }),
                    "Profile updated",
                  );
                }}
              >
                <label>
                  Full name
                  <input
                    required
                    name="fullName"
                    defaultValue={d.name}
                    maxLength={80}
                  />
                </label>
                <button>Save profile</button>
              </form>
              <form
                className="panel"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  perform(async () => {
                    const u = client().currentUser;
                    if (!u || u.email !== d.email) throw Error("Sign in again");
                    await reauthenticateWithCredential(
                      u,
                      EmailAuthProvider.credential(
                        d.email,
                        String(f.get("old")),
                      ),
                    );
                    await updatePassword(u, String(f.get("next")));
                    await logout();
                  }, "Password updated");
                }}
              >
                <label>
                  Current password
                  <input required type="password" name="old" />
                </label>
                <label>
                  New password
                  <input required minLength={6} type="password" name="next" />
                </label>
                <button>Update password</button>
              </form>
              <button
                onClick={() => {
                  if (confirm("Request account deletion for review?"))
                    perform(
                      () => api("profile/delete", {}),
                      "Request submitted",
                    );
                }}
              >
                Request account deletion
              </button>
            </>
          ) : tab === "Buy Credits" ? (
            <p>Credit purchases are unavailable.</p>
          ) : tab === "Billing" ? (
            <>
              <h3>Payments (minor currency units)</h3>
              <History rows={d.billing} />
              <h3>Credit history</h3>
              <History rows={d.transactions} />
            </>
          ) : (
            <History
              rows={
                tab === "Notifications"
                  ? d.activity
                  : tab === "My Projects"
                    ? d.saved
                    : d.history
              }
            />
          )}
        </div>
      </div>
    </section>
  );
}
