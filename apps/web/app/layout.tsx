import type { Metadata } from "next";

import { Plus_Jakarta_Sans } from "next/font/google";

import { Providers } from "@/components/Providers";
import { StoreProvider } from "@/components/StoreProvider";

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
        <Providers>
          <StoreProvider>{children}</StoreProvider>
        </Providers>
      </body>
    </html>
  );
}
