import type { Metadata } from "next";
import { RequestsView } from "@/components/chat/requests-view";
import { requireMemberPage } from "@/lib/auth-server";

export const metadata: Metadata = { title: "Chat requests" };

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ direction?: string }>;
}) {
  await requireMemberPage();
  const direction = (await searchParams).direction === "outgoing" ? "outgoing" : "incoming";
  return <RequestsView key={direction} direction={direction} />;
}
