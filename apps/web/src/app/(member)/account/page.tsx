import type { Metadata } from "next";
import { ProfileShowcase } from "@/components/account/profile-showcase";

export const metadata: Metadata = { title: "Profile" };

export default function AccountPage() {
  return <ProfileShowcase />;
}
