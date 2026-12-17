import { NextResponse } from "next/server";
import { completeCheckOut } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const id = Number(body?.id);
    const feedback = String(body?.feedback || "").trim() || "—";

    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json(
        { error: "Please select your name from the active list." },
        { status: 400 }
      );
    }

    const visit = await completeCheckOut(id, feedback);
    if (!visit) {
      return NextResponse.json(
        { error: "Student record not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ visit });
  } catch (err) {
    console.error("POST /api/checkout error:", err);
    return NextResponse.json(
      { error: "Failed to complete check-out" },
      { status: 500 }
    );
  }
}
