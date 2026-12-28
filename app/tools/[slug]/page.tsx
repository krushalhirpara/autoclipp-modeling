import { tools } from "@/lib/data";
import { notFound } from "next/navigation";
import Workspace from "@/components/workspace";
type Props = { params: Promise<{ slug: string }> };
export function generateStaticParams() {
  return tools.map(({ slug }) => ({ slug }));
}
async function get({ params }: Props) {
  const { slug } = await params;
  return tools.find((t) => t.slug === slug) ?? notFound();
}
export async function generateMetadata(p: Props) {
  const t = await get(p);
  return {
    title: t.name,
    description:
      "Preview images and configure " + t.name + " in the AutoClipp AI studio.",
  };
}
export default async function Page(p: Props) {
  const t = await get(p);
  return <Workspace key={t.slug} tool={t} />;
}

export const dynamicParams = false;
