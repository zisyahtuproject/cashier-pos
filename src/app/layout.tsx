import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Zora App",
  description: "Zhisyahtu Order, Recipe, & Analytics",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="flex h-full flex-col bg-white font-sans text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {children}
      </body>
    </html>
  );
}
