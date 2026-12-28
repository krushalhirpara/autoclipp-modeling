import { base } from "@/lib/data";
export default function robots() {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/dashboard" },
    sitemap: base + "/sitemap.xml",
  };
}
