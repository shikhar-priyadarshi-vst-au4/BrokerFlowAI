"use client";
import { Button, Card, ErrorState } from "@/components/ui/primitives";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <Card><ErrorState message={error.digest ? `Reference: ${error.digest}` : "An unexpected error occurred while loading this page."} retry={<Button onClick={reset}>Try again</Button>} /></Card>;
}
