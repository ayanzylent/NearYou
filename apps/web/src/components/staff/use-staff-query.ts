"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, memberApi } from "@/lib/member-api";

export function useStaffQuery<T>(path: string | null, onApiError?: (problem: ApiError) => boolean) {
  const router = useRouter();
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt triggers a manual refetch and onApiError is caller-provided.
  useEffect(() => {
    if (!path) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(false);

    void memberApi<T>(path, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
          setLoading(false);
        }
      })
      .catch((problem: unknown) => {
        if (controller.signal.aborted) return;
        if (problem instanceof ApiError) {
          if (problem.status === 401 || problem.status === 403) {
            router.replace("/");
            return;
          }
          if (onApiError?.(problem)) {
            setLoading(false);
            return;
          }
        }
        setError(true);
        setLoading(false);
      });

    return () => controller.abort();
  }, [attempt, path, router]);

  return { data, loading, error, reload };
}
