import "@fontsource-variable/manrope";
import "./globals.css";
import { Header } from "@/components/site";
import { pages, base } from "@/lib/data";
export const metadata = {
  metadataBase: new URL(base),
  title: {
    default: "AutoClipp AI | Textile, Fashion & Product Photography",
    template: "%s | AutoClipp AI",
  },
  description:
    "Explore AI tools for textile patterns, virtual fashion shoots and e-commerce catalogues.",
  openGraph: { siteName: "AutoClipp AI", images: ["/1.webp"] },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Header />
        <main>{children}</main>
        <footer>
          <div className="wrap row">
            <strong>© AutoClipp AI</strong>
            {Object.entries(pages)
              .slice(5)
              .map(([k, v]) => (
                <Link href={"/" + k} key={k}>
                  {v}
                </Link>
              ))}
          </div>
        </footer>
      </body>
    </html>
  );
}

import Link from "next/link";
