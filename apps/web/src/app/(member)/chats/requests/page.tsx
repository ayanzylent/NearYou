import type { Metadata } from "next";
import { RequestsView } from "@/components/chat/requests-view";

export const metadata: Metadata = { title: "Chat requests" };

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ direction?: string }>;
}) {
  const direction = (await searchParams).direction === "outgoing" ? "outgoing" : "incoming";
  return <RequestsView key={direction} direction={direction} />;
}
