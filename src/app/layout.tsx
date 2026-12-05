import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Smeta AI — sun'iy intellekt bilan qurilish smetasi",
  description: "Tender uchun tez va qurilish uchun to'liq smetani AI yordamida tuzing",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz">
      <body>{children}</body>
    </html>
  );
}
