import { Suspense } from "react";
import StudentPortal from "@/components/StudentPortal";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Loading EMU Math Lab...
        </div>
      }
    >
      <StudentPortal />
    </Suspense>
  );
}
