import type { ReactNode } from "react";
import { Brand } from "@/components/layout/brand";

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-svh place-items-center p-4">
      <div className="w-full max-w-sm">
        <Brand name="UrbanLink Networks" logoUrl={null} />
        <h1 className="mt-8 mb-5 text-2xl font-semibold">{title}</h1>
        {children}
      </div>
    </main>
  );
}
