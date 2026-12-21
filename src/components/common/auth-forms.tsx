"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui/primitives";
import { createBrowserSupabase } from "@/lib/supabase/browser";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(params.get("error") === "workspace_disabled" ? "This workspace has been disabled. Contact support." : null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError(null);
    const f = new FormData(e.currentTarget);
    const { error } = await createBrowserSupabase().auth.signInWithPassword({ email: String(f.get("email")), password: String(f.get("password")) });
    if (error) { setError("Incorrect email or password."); setBusy(false); return; }
    router.replace("/overview"); router.refresh();
  }
  return (
    <Card className="p-6">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <h2 className="text-lg font-semibold">Sign in</h2>
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Password" htmlFor="password"><Input id="password" name="password" type="password" autoComplete="current-password" required /></Field>
        <Button type="submit" className="w-full" loading={busy}>Sign in</Button>
        <p className="text-center text-sm text-slate-500">New here? <Link className="text-brand-600 underline" href="/register">Create an account</Link></p>
      </form>
    </Card>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password"));
    if (password.length < 10) { setError("Use at least 10 characters for your password."); return; }
    setBusy(true); setError(null);
    const { data, error } = await createBrowserSupabase().auth.signUp({ email: String(f.get("email")), password, options: { data: { full_name: String(f.get("name")) } } });
    setBusy(false);
    if (error) { setError(error.message); return; }
    if (data.session) { router.replace("/onboarding"); router.refresh(); }
    else setNotice("Check your email to confirm your address, then sign in.");
  }
  return (
    <Card className="p-6">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <h2 className="text-lg font-semibold">Create your account</h2>
        <p className="text-sm text-slate-500">Invited by a colleague? Register with the email address they invited and you will join their workspace automatically.</p>
        {error && <Alert tone="error">{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
        <Field label="Full name" htmlFor="name"><Input id="name" name="name" autoComplete="name" required /></Field>
        <Field label="Email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
        <Field label="Password" htmlFor="password" hint="At least 10 characters"><Input id="password" name="password" type="password" autoComplete="new-password" required /></Field>
        <Button type="submit" className="w-full" loading={busy}>Create account</Button>
        <p className="text-center text-sm text-slate-500">Already registered? <Link className="text-brand-600 underline" href="/login">Sign in</Link></p>
      </form>
    </Card>
  );
}
