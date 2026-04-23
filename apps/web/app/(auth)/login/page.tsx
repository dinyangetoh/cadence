import { Suspense } from "react";

import { LoginPage } from "@/components/modules/auth/LoginPage";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-[14px] text-[#6B7280] shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
          Loading…
        </div>
      }
    >
      <LoginPage />
    </Suspense>
  );
}
