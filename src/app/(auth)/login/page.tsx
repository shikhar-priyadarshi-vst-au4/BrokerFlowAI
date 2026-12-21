import { Suspense } from "react";
import { LoginForm } from "@/components/common/auth-forms";
export const metadata = { title: "Sign in" };
export default function Page() { return <Suspense><LoginForm /></Suspense>; }
