"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState } from "react";

import { isDemoMode } from "@/lib/clientConfig";

function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
      <h2 className="m-0 text-[22px] font-bold tracking-tight text-[#0F1B3D]">{title}</h2>
      <p className="mt-1.5 text-[14px] text-[#6B7280]">{subtitle}</p>
      {children}
    </div>
  );
}

export function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl")?.startsWith("/") ? searchParams.get("callbackUrl")! : "/inbox";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const demo = isDemoMode();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await signIn("credentials", {
        email,
        password,
        redirect: false,
        callbackUrl,
      });
      if (res?.error) {
        setError("Invalid email or password.");
        return;
      }
      router.refresh();
      router.push(callbackUrl);
    } finally {
      setLoading(false);
    }
  }

  function onDemo() {
    if (!demo) {
      setError("Demo mode is off. Set NEXT_PUBLIC_DEMO_MODE=true in .env.local and restart the dev server.");
      return;
    }
    router.push("/inbox");
  }

  return (
    <AuthCard title="Welcome back" subtitle="Sign in to your Cadence dashboard">
      <form className="mt-6" onSubmit={(e) => void onSubmit(e)}>
        <label htmlFor="email" className="mb-1.5 block text-[12px] font-semibold text-[#374151]">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          placeholder="michael@adewealth.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mb-4 w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-3 text-[15px] text-[#111827] outline-none transition-[box-shadow,border-color] focus:border-[#2563EB] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.12)]"
        />
        <label htmlFor="password" className="mb-1.5 block text-[12px] font-semibold text-[#374151]">
          Password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mb-4 w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-3 text-[15px] text-[#111827] outline-none transition-[box-shadow,border-color] focus:border-[#2563EB] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.12)]"
        />
        {error ? <p className="mb-3 text-[13px] text-red-600">{error}</p> : null}
        <button
          type="submit"
          disabled={loading}
          className="w-full cursor-pointer rounded-xl border-none bg-[#2563EB] py-3.5 text-[15px] font-semibold text-white transition-opacity hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <div className="relative my-6 text-center text-[12px] text-[#9CA3AF] before:absolute before:inset-y-1/2 before:left-0 before:right-0 before:z-0 before:h-px before:bg-[#E5E7EB]">
        <span className="relative z-[1] bg-white px-3">or</span>
      </div>
      <button
        type="button"
        onClick={onDemo}
        className="w-full cursor-pointer rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] py-3.5 text-[14px] font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6]"
      >
        View demo — Michael Adeyemi
      </button>
      <p className="mt-6 text-center text-[14px] text-[#6B7280]">
        No account?{" "}
        <Link href="/signup" className="font-semibold text-[#2563EB] no-underline hover:underline">
          Create one
        </Link>
      </p>
    </AuthCard>
  );
}
