import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { BRAND } from "@/lib/brand";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: BRAND.appName,
  description: "Match a new prospect with the businesses already running Edusoft software nearby.",
  icons: { icon: BRAND.mark },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f5f5f7" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" style={{ ["--accent" as string]: BRAND.accent }}>
      <body className={`${geistSans.variable} antialiased`}>{children}</body>
    </html>
  );
}
