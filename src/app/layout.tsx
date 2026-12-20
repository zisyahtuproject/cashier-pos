import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegister } from "@/components/pos/ServiceWorkerRegister";
import "./globals.css";

export const metadata: Metadata = {
  title: "Zora App",
  description: "Zhisyahtu Order, Recipe, & Analytics",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#2563eb",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="flex h-full flex-col bg-white font-sans text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
