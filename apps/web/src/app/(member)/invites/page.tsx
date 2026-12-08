import type { Metadata } from "next";
import { InvitesView } from "@/components/chat/invites-view";

export const metadata: Metadata = { title: "Invites" };

export default async function InvitesPage({
  searchParams,
}: {
  searchParams: Promise<{ direction?: string }>;
}) {
  const direction = (await searchParams).direction === "outgoing" ? "outgoing" : "incoming";
  return <InvitesView key={direction} direction={direction} />;
}
