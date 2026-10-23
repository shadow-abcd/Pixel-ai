import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { getAuthedUser } from "@/lib/auth";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your studio" };
export default async function DashboardPage() {
  const user = await getAuthedUser();
  if (!user) redirect("/login?next=%2Fdashboard");
  return <Workspace section="dashboard" initialUser={user} />;
}
