import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: { default: "BrokerFlow AI", template: "%s · BrokerFlow AI" }, description: "Lead management and follow-up automation for real estate brokers" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
