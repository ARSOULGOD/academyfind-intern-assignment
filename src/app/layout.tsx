import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "AcademyFind — Coaching Institute Discovery",
  description: "Find and compare coaching institutes across India.",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "https://academyfind.com/",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <header className="border-b border-amber-200/70 bg-white/80 backdrop-blur-sm">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
            <Link href="/" className="text-lg font-bold tracking-tight text-amber-700">
              AcademyFind
            </Link>
            <nav className="flex gap-5 text-sm font-medium text-stone-700">
              <Link href="/coaching/kota/jee" className="hover:text-amber-700">
                Kota JEE
              </Link>
              <Link href="/coaching/delhi/neet" className="hover:text-amber-700">
                Delhi NEET
              </Link>
              <Link href="/coaching/delhi/upsc" className="hover:text-amber-700">
                Delhi UPSC
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
