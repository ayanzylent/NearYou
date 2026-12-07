import type { Metadata } from "next";
import { AccountEditView } from "@/components/account/account-edit-view";

export const metadata: Metadata = { title: "Edit profile" };

export default function EditAccountPage() {
  return <AccountEditView />;
}
