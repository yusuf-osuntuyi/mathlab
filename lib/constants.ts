import type { Weekday } from "./types";

export const COURSES = [
  { code: "MATH 104", subtitle: "Interm. Algebra" },
  { code: "MATH 105", subtitle: "College Algebra" },
  { code: "MATH 110", subtitle: "Math Reasoning" },
  { code: "MATH 120", subtitle: "Calculus I" },
  { code: "STAT 285", subtitle: "Applied Stats" },
  { code: "Other Math", subtitle: "General / 200+" },
];

export const SEAT_ZONES = [
  "Front Tables",
  "Middle",
  "Window",
  "Back",
  "Quiet Corner",
];

export const REASONS = [
  { label: "Homework Question", icon: "📝", badge: "" },
  { label: "Exam Prep", icon: "🎯", badge: "" },
  { label: "Just Studying", icon: "📚", badge: "No Queue" },
];

export const FEEDBACK_OPTIONS = [
  { label: "Helpful", icon: "👍" },
  { label: "Okay", icon: "😐" },
  { label: "Still Stuck", icon: "😕" },
];

export const WEEKDAYS: Weekday[] = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

export function formatClock(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}
