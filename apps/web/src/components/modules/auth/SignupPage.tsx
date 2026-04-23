"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState } from "react";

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

export function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await signIn("credentials", {
        email,
        password,
        mode: "signup",
        redirect: false,
        callbackUrl: "/inbox",
      });
      if (res?.error) {
        setError("Could not create account. The email may already be registered.");
        return;
      }
      router.refresh();
      router.push("/inbox");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard title="Create your account" subtitle="Start protecting your book of business — email and password only.">
      <form className="mt-6" onSubmit={(e) => void onSubmit(e)}>
        <label htmlFor="email" className="mb-1.5 block text-[12px] font-semibold text-[#374151]">
          Work email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@yourfirm.com"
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
          autoComplete="new-password"
          minLength={8}
          required
          placeholder="At least 8 characters"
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
          {loading ? "Creating…" : "Create account"}
        </button>
      </form>
      <p className="mt-6 text-center text-[14px] text-[#6B7280]">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-[#2563EB] no-underline hover:underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  );
}
