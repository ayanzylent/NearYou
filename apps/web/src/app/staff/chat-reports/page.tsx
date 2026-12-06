import type { Metadata } from "next";
import { ChatReportsEntry } from "@/components/staff/staff-entries";

export const metadata: Metadata = { title: "Chat reports" };

export default function ChatReportsPage() {
  return <ChatReportsEntry />;
}
