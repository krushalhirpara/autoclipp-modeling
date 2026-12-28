import { redirect } from "next/navigation";
import Dashboard from "@/components/dashboard";
export const metadata = { title: "Dashboard", robots: { index: false } };
export default function Page() {
  if (process.env.NODE_ENV !== "development") redirect("/login");
  return <Dashboard />;
}
