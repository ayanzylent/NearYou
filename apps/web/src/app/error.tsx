"use client";

import { Button } from "@/components/ui/button";

export default function AppError({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto grid min-h-[50vh] max-w-lg content-center justify-items-center gap-4 px-6 text-center">
      <h1 role="alert" className="text-xl font-semibold">
        This page is temporarily unavailable.
      </h1>
      <Button type="button" variant="outline" onClick={retry}>
        Try again
      </Button>
    </main>
  );
}
