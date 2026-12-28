import { identity } from "@/lib/server";
import { redirect } from "next/navigation";
import Panel from "@/components/admin";
export const metadata = { title: "admin", robots: { index: false } };
export default async function Page() {
  await identity(true).catch(() => redirect("/login"));
  return <Panel />;
}
