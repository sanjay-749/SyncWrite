import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/layout/AuthProvider";
import { Toaster } from "@/components/ui/Toaster";

export const metadata: Metadata = {
  title: "SyncWrite — Real-time Collaborative Markdown Editor",
  description:
    "Write, preview, and collaborate on Markdown documents in real time with Yjs CRDT synchronization, live cursors, and version history.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans min-h-screen bg-slate-50 text-slate-900">
        <AuthProvider>
          {children}
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}
