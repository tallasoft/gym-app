"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action";

/**
 * Ejecuta una server action que devuelve ActionResult, mostrando toasts y
 * refrescando los datos de la página al terminar.
 */
export function useAction() {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  const exec = React.useCallback(
    <T,>(
      fn: () => Promise<ActionResult<T>>,
      opts: { success?: string | ((data: T) => string); onSuccess?: (data: T) => void; refresh?: boolean } = {},
    ) =>
      new Promise<T | undefined>((resolve) => {
        startTransition(async () => {
          const res = await fn();
          if (!res.ok) {
            toast.error(res.error);
            resolve(undefined);
            return;
          }
          if (opts.success) toast.success(typeof opts.success === "function" ? opts.success(res.data) : opts.success);
          opts.onSuccess?.(res.data);
          if (opts.refresh !== false) router.refresh();
          resolve(res.data);
        });
      }),
    [router],
  );

  return { pending, exec };
}
