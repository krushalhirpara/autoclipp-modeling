"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import {
  Menu,
  X,
  ChevronDown,
  ArrowRight,
  Sparkles,
  Search,
  Layers,
  Camera,
  ShoppingBag,
} from "lucide-react";
import { motion } from "framer-motion";
import { tools, studios } from "@/lib/data";
import { Button } from "./ui/button";
export function Header() {
  const [member, show] = useState<{ name: string; balance: number } | null>(
    null,
  );
  useEffect(() => {
    fetch("/api/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((r) => show(r.data))
      .catch(() => show(null));
  }, []);
  const [open, set] = useState(false),
    [mega, toggle] = useState(false);
  return (
    <header
      onClick={(e) => {
        if ((e.target as Element).closest("a")) {
          toggle(false);
          set(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          set(false);
          toggle(false);
        }
      }}
    >
      <div className="wrap bar">
        <Link className="logo" href="/">
          <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden>
            <path
              fill="#7c3aed"
              d="M1 35 15 6Q20 -2 25 6L39 35H28L20 16 12 35Z"
            />
            <path
              fill="#a78bfa"
              d="M20 22 23 28 29 30 23 32 20 39 17 32 11 30 17 28Z"
            />
          </svg>
          AutoClipp <em>AI</em>
        </Link>
        <nav className={open ? "show" : ""}>
          <Link href="/">Home</Link>
          <button aria-expanded={mega} onClick={() => toggle(!mega)}>
            AI Tools <ChevronDown size={15} />
          </button>
          {mega && (
            <div className="mega panel">
              <Link href="/tools">All AI tools →</Link>
              <div className="grid3">
                {studios.map((s, i) => (
                  <div key={s}>
                    <strong>{s}</strong>
                    {tools
                      .filter((t) => t.i === i)
                      .map((t) => (
                        <Link key={t.slug} href={"/tools/" + t.slug}>
                          {t.name}
                        </Link>
                      ))}
                  </div>
                ))}
              </div>
            </div>
          )}
          <Link href="/tools?s=0">Textile Studio</Link>
          <Link href="/tools?s=1">Model Studio</Link>
          <Link href="/pricing">Pricing</Link>
          {!member && (
            <Link className="mobile" href="/login">
              Login
            </Link>
          )}
        </nav>
        {member ? (
          <details className="profile">
            <summary>{member.name}</summary>
            <div className="panel">
              <strong>{member.balance} credits</strong>
              <Link href="/dashboard">Dashboard</Link>
              <Link href="/dashboard?tab=saved">Saved images</Link>
              <Link href="/dashboard?tab=settings">Settings</Link>
              <button onClick={() => import("./auth").then((a) => a.logout())}>
                Sign out
              </button>
            </div>
          </details>
        ) : (
          <>
            <Link className="login" href="/login">
              Login
            </Link>
            <Button asChild>
              <Link href="/signup">
                Get Started <ArrowRight size={17} />
              </Link>
            </Button>
          </>
        )}
        <button
          className="mobile"
          aria-label="Navigation"
          aria-expanded={open}
          onClick={() => set(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
export function Example() {
  const [v, set] = useState(0);
  return (
    <motion.div
      initial={{ opacity: 0.85 }}
      animate={{ opacity: 1 }}
      className="example"
    >
      <Image
        priority
        width={621}
        height={621}
        src="/1.webp"
        alt="AI example of a model wearing a blue floral lehenga"
      />
      <Image
        width={621}
        height={621}
        style={{ clipPath: "inset(0 " + (100 - v) + "% 0 0)" }}
        src="/0.webp"
        alt="Original garment"
      />
      <span className="badge">
        <Sparkles size={16} /> AI Model
      </span>
      <div className="inset">
        <Image
          src="/0.webp"
          width={175}
          height={175}
          alt="Blue floral lehenga"
        />
        <b>Input garment</b>
      </div>
      <input
        aria-label="Compare garment and model"
        type="range"
        value={v}
        onChange={(e) => set(+e.target.value)}
      />
    </motion.div>
  );
}
export function Directory({ query = "", category = -1, popular = false }) {
  const [c, set] = useState(category),
    [q, search] = useState(query);
  const list = popular
    ? [tools[1], tools[15], tools[22]]
    : tools.filter(
        (t) =>
          (c === -1 || t.i === c) &&
          t.name.toLowerCase().includes(q.trim().toLowerCase()),
      );
  return (
    <>
      {!popular && (
        <>
          <label className="row">
            <Search />
            <input
              placeholder="Search AI tools"
              type="search"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="row my-6">
            {["All tools", ...studios].map((s, i) => (
              <Button
                key={s}
                variant={c === i - 1 ? "default" : "outline"}
                onClick={() => set(i - 1)}
              >
                {s}
              </Button>
            ))}
          </div>
        </>
      )}
      <div className="grid3">
        {list.map(({ name, i, slug }) => {
          const Icon = [Layers, Camera, ShoppingBag][i];
          return (
            <Link className="card" key={slug} href={"/tools/" + slug}>
              {popular && (
                <Image
                  src={"/" + [2, 1, 3][i] + ".webp"}
                  width={500}
                  height={300}
                  alt=""
                />
              )}
              <div className="row">
                <Icon />
                <strong>{name}</strong>
                <ArrowRight size={19} />
              </div>
            </Link>
          );
        })}
      </div>
      {!list.length && (
        <p>No matching tools. Try another category or search.</p>
      )}
    </>
  );
}

import Link from "next/link";
