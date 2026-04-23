import type { ReactNode } from "react";

import { AppShell } from "@/components/modules/shell/AppShell";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
