"use client";

import { useEffect } from "react";
import { Button, EmptyState } from "@/components/ui/primitives";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="py-16">
      <EmptyState title="Something went wrong on this page" action={<Button variant="primary" onClick={reset}>Try again</Button>}>
        {error.message || "An unexpected error occurred."} Your data has not been changed. If this keeps happening, see docs/TROUBLESHOOTING.md.
      </EmptyState>
    </div>
  );
}
