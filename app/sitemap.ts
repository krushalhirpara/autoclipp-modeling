import { pages, tools, base } from "@/lib/data";
export default function sitemap() {
  return [
    "",
    ...Object.keys(pages),
    ...tools.map((t) => "tools/" + t.slug),
  ].map((path) => ({ url: base + "/" + path }));
}
