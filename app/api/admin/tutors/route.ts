import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";
import { deleteTutor, saveTutor } from "@/lib/db";
import type { Weekday } from "@/lib/types";

export async function POST(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const id = body?.id ? Number(body.id) : undefined;
    const name = String(body?.name || "").trim();
    const role = body?.role === "SI Leader" ? "SI Leader" : "GA";
    const specialty = String(body?.specialty || "").trim();
    const onDuty = Boolean(body?.onDuty);
    const rawSched = (body?.schedule || {}) as Partial<Record<Weekday, string>>;

    if (!name) {
      return NextResponse.json(
        { error: "Tutor name is required." },
        { status: 400 }
      );
    }
    if (!specialty) {
      return NextResponse.json(
        { error: "Tutor specialty is required." },
        { status: 400 }
      );
    }

    const schedule: Record<Weekday, string> = {
      Mon: String(rawSched.Mon || "Off").trim() || "Off",
      Tue: String(rawSched.Tue || "Off").trim() || "Off",
      Wed: String(rawSched.Wed || "Off").trim() || "Off",
      Thu: String(rawSched.Thu || "Off").trim() || "Off",
      Fri: String(rawSched.Fri || "Off").trim() || "Off",
    };

    const tutor = await saveTutor({
      id,
      name,
      role,
      specialty,
      onDuty,
      schedule,
    });
    return NextResponse.json({ tutor });
  } catch (err) {
    console.error("POST /api/admin/tutors error:", err);
    return NextResponse.json(
      { error: "Failed to save tutor" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const id = Number(body?.id);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid tutor id" }, { status: 400 });
    }
    const ok = await deleteTutor(id);
    if (!ok) {
      return NextResponse.json({ error: "Tutor not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/tutors error:", err);
    return NextResponse.json(
      { error: "Failed to delete tutor" },
      { status: 500 }
    );
  }
}
