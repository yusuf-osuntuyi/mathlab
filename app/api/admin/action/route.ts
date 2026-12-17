import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";
import {
  adjustStaffCount,
  claimStudent,
  completeCheckOut,
  deleteVisit,
  updateVisit,
} from "@/lib/db";

export async function POST(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const action = String(body?.action || "");

    if (action === "claim") {
      const id = Number(body?.id);
      const visit = await claimStudent(id);
      if (!visit) {
        return NextResponse.json(
          { error: "Student not waiting or not found" },
          { status: 404 }
        );
      }
      return NextResponse.json({ visit });
    }

    if (action === "done" || action === "manual-checkout") {
      const id = Number(body?.id);
      const feedback =
        action === "done" ? "Tutor Completed" : "Desk Check-Out";
      const visit = await completeCheckOut(id, feedback);
      if (!visit) {
        return NextResponse.json(
          { error: "Student not found" },
          { status: 404 }
        );
      }
      return NextResponse.json({ visit });
    }

    if (action === "adjust-staff") {
      const role = body?.role === "si" ? "si" : "gas";
      const delta = Number(body?.delta) || 0;
      const staff = await adjustStaffCount(role, delta);
      return NextResponse.json({ staff });
    }

    if (action === "edit-visit") {
      const id = Number(body?.id);
      const name = String(body?.name || "").trim();
      const eNumber = String(body?.eNumber || "").trim().toUpperCase() || "N/A";
      const course = String(body?.course || "").trim();
      const reason = String(body?.reason || "").trim();
      const feedback = String(body?.feedback || "").trim() || "—";
      if (!Number.isFinite(id) || id <= 0 || !name || !course) {
        return NextResponse.json(
          { error: "Valid visit id, name, and course are required." },
          { status: 400 }
        );
      }
      const visit = await updateVisit(id, {
        name,
        eNumber,
        course,
        reason: reason || "Homework Question",
        feedback,
      });
      if (!visit) {
        return NextResponse.json({ error: "Visit not found" }, { status: 404 });
      }
      return NextResponse.json({ visit });
    }

    if (action === "delete-visit") {
      const id = Number(body?.id);
      const ok = await deleteVisit(id);
      if (!ok) {
        return NextResponse.json({ error: "Visit not found" }, { status: 404 });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    console.error("POST /api/admin/action error:", err);
    return NextResponse.json(
      { error: "Failed to execute admin action" },
      { status: 500 }
    );
  }
}
