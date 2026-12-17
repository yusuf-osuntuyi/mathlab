import { Suspense } from "react";
import MathLabDashboard from "@/components/MathLabDashboard";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Loading EMU Math Lab Dashboard...
        </div>
      }
    >
      <MathLabDashboard />
    </Suspense>
  );
}
