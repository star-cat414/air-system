import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "AIR/SOC — Automated Incident Response",
    template: "%s | AIR/SOC",
  },
  description:
    "SOC management platform for network and web security monitoring, incident response and firewall control.",
  applicationName: "Automated Incident Response System",
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#05090d",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
