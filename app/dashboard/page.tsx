import { identity } from "@/lib/server";
import { redirect } from "next/navigation";
import Panel from "@/components/dashboard";
export const metadata = { title: "dashboard", robots: { index: false } };
export default async function Page() {
  await identity(false).catch(() => redirect("/login"));
  return <Panel />;
}
