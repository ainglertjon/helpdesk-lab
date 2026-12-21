import { redirect } from "next/navigation";
import { publicDemo, safeNext } from "@/lib/session";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (publicDemo()) redirect(safeNext(next)); // nothing to sign in to
  return <LoginForm next={safeNext(next)} />;
}
