import type { Metadata } from "next";

import { StoreProvider } from "@/components/StoreProvider";
import { AppShell } from "@/components/modules/shell/AppShell";

import "./globals.css";

export const metadata: Metadata = {
  title: "Cadence",
  description: "Relationship copilot — stay present for the people who matter",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <StoreProvider>
          <AppShell>{children}</AppShell>
        </StoreProvider>
      </body>
    </html>
  );
}
