import type { Metadata } from "next";

import { Plus_Jakarta_Sans } from "next/font/google";

import { StoreProvider } from "@/components/StoreProvider";
import { AppShell } from "@/components/modules/shell/AppShell";

import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Cadence",
  description: "Relationship copilot — stay present for the people who matter",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={plusJakartaSans.variable}>
      <body className="font-sans antialiased">
        <StoreProvider>
          <AppShell>{children}</AppShell>
        </StoreProvider>
      </body>
    </html>
  );
}
