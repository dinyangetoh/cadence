import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "SocialOrbit",
  description: "Relationship copilot",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui", margin: 24 }}>{children}</body>
    </html>
  );
}
