import type { Metadata } from "next";
import { SignInGate } from "@/components/auth/sign-in-gate";

export const metadata: Metadata = {
  title: "Create your account",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ signInError?: string }>;
}) {
  const { signInError } = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col min-[600px]:max-w-[388px] min-[1024px]:justify-center">
      <SignInGate returnError={Boolean(signInError)} />
    </main>
  );
}
