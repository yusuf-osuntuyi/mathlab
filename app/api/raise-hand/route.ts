import { NextResponse } from "next/server";
import { lowerHand, raiseHandForHelp } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const id = body?.id ? Number(body.id) : undefined;
    const name = String(body?.name || "").trim();
    const course = String(body?.course || "").trim();
    const seat = String(body?.seat || "").trim();
    const topic = String(body?.topic || "").trim();

    if (!id && !name) {
      return NextResponse.json(
        { error: "Please enter your name or select yourself from the lab roster." },
        { status: 400 }
      );
    }
    if (!course) {
      return NextResponse.json(
        { error: "Please select the course you need help in." },
        { status: 400 }
      );
    }

    const result = await raiseHandForHelp({ id, name, course, seat, topic });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    console.error("POST /api/raise-hand error:", err);
    return NextResponse.json(
      { error: "Failed to raise hand" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json();
    const id = Number(body?.id);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid student id" }, { status: 400 });
    }
    const visit = await lowerHand(id);
    if (!visit) {
      return NextResponse.json(
        { error: "Student is not currently in the waitlist" },
        { status: 404 }
      );
    }
    return NextResponse.json({ visit });
  } catch (err) {
    console.error("DELETE /api/raise-hand error:", err);
    return NextResponse.json(
      { error: "Failed to lower hand" },
      { status: 500 }
    );
  }
}
