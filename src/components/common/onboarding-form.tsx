"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui/primitives";
import { apiFetch, ClientApiError } from "@/lib/client/api";

export function OnboardingForm({ defaultName }: { defaultName: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError(null);
    const f = new FormData(e.currentTarget);
    try {
      await apiFetch("/api/workspaces", { method: "POST", json: {
        name: f.get("name"), timezone: f.get("timezone"), contact_email: f.get("email"), contact_phone: f.get("phone"),
        locations: String(f.get("locations") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
      } });
      router.replace("/overview"); router.refresh();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Could not create the workspace.");
      setBusy(false);
    }
  }
  return (
    <Card className="p-6">
      <form onSubmit={submit} className="space-y-4">
        <div><h2 className="text-lg font-semibold">Set up your workspace</h2><p className="text-sm text-slate-500">Welcome{defaultName ? `, ${defaultName}` : ""}. You can invite your team, import leads and tune automation afterwards.</p></div>
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Business name" htmlFor="name"><Input id="name" name="name" required minLength={2} placeholder="Sharma Property Consultants" /></Field>
        <Field label="Business email" htmlFor="email"><Input id="email" name="email" type="email" /></Field>
        <Field label="Business phone" htmlFor="phone"><Input id="phone" name="phone" type="tel" /></Field>
        <Field label="Locations you work in" htmlFor="locations" hint="Comma separated, e.g. Golf Course Road, Sohna Road, Sector 82">
          <Input id="locations" name="locations" placeholder="Golf Course Extension Road, Sohna Road, Faridabad" />
        </Field>
        <Field label="Time zone" htmlFor="timezone"><Select id="timezone" name="timezone" defaultValue="Asia/Kolkata"><option value="Asia/Kolkata">India (IST)</option><option value="Asia/Dubai">Dubai (GST)</option><option value="UTC">UTC</option></Select></Field>
        <Button type="submit" className="w-full" loading={busy}>Create workspace</Button>
      </form>
    </Card>
  );
}
