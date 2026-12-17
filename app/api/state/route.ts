import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";
import { getLabState } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const admin = isAdminRequest(request);
    const state = await getLabState(admin);
    return NextResponse.json(state, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("GET /api/state error:", err);
    return NextResponse.json(
      { error: "Failed to load lab state" },
      { status: 500 }
    );
  }
}
