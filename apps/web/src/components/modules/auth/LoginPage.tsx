"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useLoginMutation } from "@/store/api/cadenceApi";

export function LoginPage() {
  const router = useRouter();
  const [login, { isLoading }] = useLoginMutation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await login({ email, password }).unwrap();
      router.push("/inbox");
    } catch {
      setError("Invalid email or password.");
    }
  }

  return (
    <div className="mx-auto mt-20 max-w-[380px] rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface px-8 py-9 shadow-[var(--shadow-cadence)]">
      <h1 className="mb-6 text-center">Log in</h1>
      <form onSubmit={(e) => void onSubmit(e)}>
        <div className="mb-4 flex flex-col gap-1.5">
          <label htmlFor="email" className="text-[0.82rem] font-semibold text-cadence-muted">
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            className="w-full rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface px-3 py-2.5 text-[0.9rem] text-cadence-text outline-none transition-[box-shadow,border-color] focus:border-cadence-accent focus:shadow-[0_0_0_3px_rgba(37,99,235,0.1)]"
          />
        </div>
        <div className="mb-4 flex flex-col gap-1.5">
          <label htmlFor="password" className="text-[0.82rem] font-semibold text-cadence-muted">
            Password
          </label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            className="w-full rounded-[var(--radius-cadence)] border border-cadence-border bg-cadence-surface px-3 py-2.5 text-[0.9rem] text-cadence-text outline-none transition-[box-shadow,border-color] focus:border-cadence-accent focus:shadow-[0_0_0_3px_rgba(37,99,235,0.1)]"
          />
        </div>
        {error ? <p className="mb-1 text-[0.8rem] text-red-600">{error}</p> : null}
        <button
          type="submit"
          disabled={isLoading}
          className="mt-2 inline-flex w-full items-center justify-center rounded-[var(--radius-cadence)] border border-cadence-accent bg-cadence-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:border-cadence-accent-hover hover:bg-cadence-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? "Signing in…" : "Continue"}
        </button>
      </form>
      <p className="mt-4 text-center text-[0.85rem] text-cadence-muted">
        No account? <Link href="/signup">Sign up</Link>
      </p>
    </div>
  );
}
