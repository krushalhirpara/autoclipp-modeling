import Auth from "@/components/auth";
import { pages } from "@/lib/data";
import { Directory } from "@/components/site";
import { FAQ, Pricing } from "@/components/info";
import { notFound } from "next/navigation";
type Props = {
  params: Promise<{ page: string }>;
  searchParams: Promise<{
    s?: string;
    q?: string;
    mode?: string;
    oobCode?: string;
  }>;
};
export async function generateMetadata({ params }: Props) {
  return { title: pages[(await params).page] };
}
export default async function Page({ params, searchParams }: Props) {
  const { page: p } = await params;
  if (!Object.hasOwn(pages, p)) notFound();
  const c = Number((await searchParams).s);
  const { mode, oobCode } = await searchParams;
  if (["signup", "login", "forgot-password"].includes(p))
    return (
      <section className="wrap">
        <h1>
          {mode === "resetPassword"
            ? "Reset password"
            : mode === "verifyEmail"
              ? "Verify email"
              : pages[p]}
        </h1>
        <Auth page={p} mode={mode} code={oobCode} />
      </section>
    );
  const policy: Record<string, string> = {
    privacy:
      "Tool previews stay local. Dashboard uploads use private cloud storage. Retention and account data practices are pending review.",
    terms:
      "Use only images you have permission to use. Service and licensing terms are pending review.",
    refund:
      "Purchases are disabled. Refund eligibility and cancellation windows are pending review.",
  };
  return (
    <section className="wrap">
      <h1>{pages[p]}</h1>
      {p === "tools" ? (
        <Directory
          key={String(c) + (await searchParams).q}
          query={(await searchParams).q}
          category={[0, 1, 2].includes(c) ? c : -1}
        />
      ) : p === "pricing" ? (
        <Pricing />
      ) : p === "faq" ? (
        <FAQ />
      ) : p === "about" ? (
        <p>
          AutoClipp AI brings fabric design, fashion photography and product
          catalogue workflows together for designers and online shops.
        </p>
      ) : policy[p] ? (
        <>
          <strong>Draft · Pending business review</strong>
          <p>{policy[p]}</p>
        </>
      ) : (
        <div className="panel max-w-lg">
          <p>
            {p === "contact"
              ? "Support contact details and message delivery are pending configuration."
              : "Account access requires authentication setup."}
          </p>
          <fieldset disabled>
            <label>
              Email
              <input type="email" />
            </label>
            {p === "contact" ? (
              <label>
                Message
                <textarea />
              </label>
            ) : (
              p !== "forgot-password" && (
                <label>
                  Password
                  <input type="password" />
                </label>
              )
            )}
            <button className="btn primary">
              {p === "contact"
                ? "Send message"
                : p === "forgot-password"
                  ? "Send reset link"
                  : pages[p]}
            </button>
          </fieldset>
          <div className="row mt-5">
            {["login", "signup", "forgot-password"]
              .filter((k) => k !== p && p !== "contact")
              .map((k) => (
                <Link href={"/" + k} key={k}>
                  {pages[k]}
                </Link>
              ))}
          </div>
        </div>
      )}
    </section>
  );
}

import Link from "next/link";

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(pages).map((page) => ({ page }));
}
