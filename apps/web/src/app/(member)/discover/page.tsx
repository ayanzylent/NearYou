import type { Metadata } from "next";
import { DiscoverView } from "@/components/chat/discover-view";
import { requireMemberPage } from "@/lib/auth-server";

export const metadata: Metadata = { title: "Discover" };

export default async function DiscoverPage() {
  await requireMemberPage();
  return <DiscoverView />;
}
