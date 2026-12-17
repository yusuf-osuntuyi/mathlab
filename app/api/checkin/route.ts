import { NextResponse } from "next/server";
import { createCheckIn } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body?.name || "").trim();
    const eNumber = String(body?.eNumber || "").trim().toUpperCase() || "N/A";
    const course = String(body?.course || "").trim();
    const reason = String(body?.reason || "").trim();
    const seat = String(body?.seat || "").trim();
    const topic = String(body?.topic || "").trim();

    if (!name) {
      return NextResponse.json(
        { error: "Please enter your first name." },
        { status: 400 }
      );
    }
    if (!course) {
      return NextResponse.json(
        { error: "Please select your course." },
        { status: 400 }
      );
    }
    if (!reason) {
      return NextResponse.json(
        { error: "Please select a reason for visiting." },
        { status: 400 }
      );
    }

    const result = await createCheckIn({
      name,
      eNumber,
      course,
      reason,
      seat,
      topic,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("POST /api/checkin error:", err);
    return NextResponse.json(
      { error: "Failed to complete check-in" },
      { status: 500 }
    );
  }
}
