import type { Metadata } from "next";
import { SignInView } from "@/components/auth/sign-in-view";

export const metadata: Metadata = {
  title: "Create your account",
};

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col min-[600px]:max-w-[388px] min-[1024px]:justify-center">
      <SignInView />
    </main>
  );
}
