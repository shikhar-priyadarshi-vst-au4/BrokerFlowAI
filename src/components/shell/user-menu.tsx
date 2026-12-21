"use client";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { createBrowserSupabase } from "@/lib/supabase/browser";

export function UserMenu({ name, role }: { name: string; role: string }) {
  const router = useRouter();
  async function signOut() {
    await createBrowserSupabase().auth.signOut();
    router.replace("/login");
    router.refresh();
  }
  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block"><p className="text-sm font-medium leading-tight">{name}</p><p className="text-xs capitalize text-slate-500">{role}</p></div>
      <button onClick={signOut} className="rounded p-2 text-slate-600 hover:bg-slate-100" aria-label="Sign out" title="Sign out"><LogOut className="h-4 w-4" /></button>
    </div>
  );
}
