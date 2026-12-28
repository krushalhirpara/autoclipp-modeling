"use client";
import { useState } from "react";
import { PanelLeft } from "lucide-react";
import { studios } from "@/lib/data";
import { Directory } from "./site";
export default function Dashboard() {
  const [open, set] = useState(true),
    [tab, select] = useState("Overview");
  return (
    <section className="wrap">
      <strong>Development preview · No account connected</strong>
      <div className="row my-6">
        <button aria-label="Toggle sidebar" onClick={() => set(!open)}>
          <PanelLeft />
        </button>
        <form action="/tools">
          <input
            aria-label="Search tools"
            placeholder="Search tools"
            name="q"
            type="search"
          />
        </form>
        Credits —{" "}
        {["Notifications", "User profile"].map((k) => (
          <button key={k} onClick={() => select(k)}>
            {k}
          </button>
        ))}
      </div>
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
            ].map((k) => (
              <button key={k} onClick={() => select(k)}>
                {k}
              </button>
            ))}
          </aside>
        )}
        <div className="flex-1">
          <h1>{tab}</h1>
          {tab === "Overview" ? (
            <Directory popular />
          ) : tab === "Explore AI Tools" || studios.includes(tab) ? (
            <Directory key={tab} category={studios.indexOf(tab)} />
          ) : tab === "Help and Support" ? (
            <Link href="/faq">Read FAQs</Link>
          ) : (
            <p>Unavailable until account services are configured.</p>
          )}
        </div>
      </div>
    </section>
  );
}

import Link from "next/link";
