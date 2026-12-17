import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";
import { getRawState } from "@/lib/db";

export const dynamic = "force-dynamic";

function formatClock(iso: string | null): string {
  if (!iso) return "Active";
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function GET(request: Request) {
  if (!isAdminRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { visits } = await getRawState();
    const nowMs = Date.now();
    const headers = [
      "Name",
      "E-Number",
      "Course",
      "Reason",
      "Check-In Time",
      "Check-Out Time",
      "Duration (mins)",
      "Wait Time (mins)",
      "Status",
      "Feedback",
    ];

    const rows = visits.map((v) => {
      const checkInMs = new Date(v.checkInTime).getTime();
      const endMs = v.checkOutTime ? new Date(v.checkOutTime).getTime() : nowMs;
      const durMins = ((endMs - checkInMs) / 60000).toFixed(1);
      const waitEndMs = v.claimedAt ? new Date(v.claimedAt).getTime() : endMs;
      const waitMins =
        v.reason === "Just Studying"
          ? "0.0"
          : ((waitEndMs - checkInMs) / 60000).toFixed(1);

      return [
        `"${v.name.replace(/"/g, '""')}"`,
        `"${v.eNumber}"`,
        `"${v.course}"`,
        `"${v.reason}"`,
        `"${formatClock(v.checkInTime)}"`,
        `"${v.checkOutTime ? formatClock(v.checkOutTime) : "Active"}"`,
        durMins,
        waitMins,
        `"${v.status}"`,
        `"${(v.feedback || "").replace(/"/g, '""')}"`,
      ].join(",");
    });

    const csvContent = [headers.join(","), ...rows].join("\n");
    const filename = `EMU_Math_Lab_Report_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("GET /api/admin/export error:", err);
    return NextResponse.json(
      { error: "Failed to export CSV" },
      { status: 500 }
    );
  }
}
