"use client";

import Sidebar from "./Sidebar";

export default function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-surface-raised">
      <Sidebar />
      <main className="ml-sidebar">
        <div className="max-w-[1200px] mx-auto px-8 py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
