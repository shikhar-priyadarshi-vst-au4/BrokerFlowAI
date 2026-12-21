import { redirect } from "next/navigation";
import { OnboardingForm } from "@/components/common/onboarding-form";
import { getSessionUser } from "@/lib/auth/context";

export const metadata = { title: "Set up workspace" };

export default async function Page() {
  const { supabase, user } = await getSessionUser();
  if (!user) redirect("/login");
  await supabase.rpc("accept_my_invitations");
  const { data } = await supabase.from("workspace_members").select("id").eq("user_id", user.id).eq("status", "active").limit(1);
  if (data?.length) redirect("/overview");
  return <OnboardingForm defaultName={(user.user_metadata?.full_name as string | undefined) ?? ""} />;
}
