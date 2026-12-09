import type { Metadata } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "AEGIS-FLOW | Autonomous Emergency Supply Chain & Relief Command",
  description:
    "Multi-agent autonomous emergency relief logistics, dynamic hazard avoidance, and tactical supply chain coordination platform.",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased bg-[#090D16] text-slate-100 selection:bg-cyan-500/30">
        {children}
      </body>
    </html>
  );
}
