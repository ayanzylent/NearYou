import { redirect } from "next/navigation";
import { accountHome, requirePageSession } from "@/lib/auth-server";

export default async function StaffPage() {
  redirect(accountHome(await requirePageSession()));
}
