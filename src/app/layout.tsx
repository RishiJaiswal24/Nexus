import type { Metadata } from "next";
import "./globals.css";
import Sidebar from "@/components/sidebar";
import Topbar from "@/components/topbar";

export const metadata: Metadata = {
  title: "Nexus | Project Intelligence Platform",
  description:
    "Unified document intelligence, compliance, schedule risk, supply chain, commissioning, and RFI platform for capital construction projects.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-paper text-text-primary font-body">
        <div className="flex min-h-screen items-start">
          <Sidebar />
          <div className="flex flex-1 flex-col min-w-0 min-h-screen">
            <Topbar />
            <main className="flex-1">{children}</main>
          </div>
        </div>
      </body>
    </html>
  );
}
