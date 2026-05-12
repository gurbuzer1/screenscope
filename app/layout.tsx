import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "screenscope — competitor screen analysis for vibe coders",
  description: "Capture, analyze, and gap-check competitor apps screen by screen.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <header className="border-b border-line">
          <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
            <a href="/" className="font-mono text-sm tracking-tight">
              <span className="text-accent">▮</span> screenscope
            </a>
            <span className="label">competitor screen analysis</span>
          </div>
        </header>
        <main className="max-w-6xl mx-auto px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
