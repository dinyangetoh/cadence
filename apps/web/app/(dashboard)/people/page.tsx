import { Suspense } from "react";

import { PeoplePage } from "@/components/modules/people/PeoplePage";

export default function Page() {
  return (
    <Suspense fallback={<div className="p-8 text-[14px] text-[#6B7280]">Loading…</div>}>
      <PeoplePage />
    </Suspense>
  );
}
