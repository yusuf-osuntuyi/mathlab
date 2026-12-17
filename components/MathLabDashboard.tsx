"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { PublicLabState, Visit } from "@/lib/types";
import QrCodeBox from "./QrCodeBox";
import TrafficChart from "./TrafficChart";

type ViewTab = "qr" | "mobile" | "admin";
type MobileMode = "checkin" | "checkout";
type AdminSubTab = "waitlist" | "roster";

const COURSES = [
  { code: "MATH 104", subtitle: "Interm. Algebra" },
  { code: "MATH 105", subtitle: "College Algebra" },
  { code: "MATH 110", subtitle: "Math Reasoning" },
  { code: "MATH 120", subtitle: "Calculus I" },
  { code: "STAT 285", subtitle: "Applied Stats" },
  { code: "Other Math", subtitle: "General / 200+" },
];

const REASONS = [
  { label: "Homework Question", icon: "📝", badge: "" },
  { label: "Exam Prep", icon: "🎯", badge: "" },
  { label: "Just Studying", icon: "📚", badge: "No Queue" },
];

const FEEDBACK_OPTIONS = [
  { label: "Helpful", icon: "👍" },
  { label: "Okay", icon: "😐" },
  { label: "Still Stuck", icon: "😕" },
];

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

function formatClock(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function MathLabDashboard() {
  const searchParams = useSearchParams();

  const [view, setView] = useState<ViewTab>("qr");
  const [mobileMode, setMobileMode] = useState<MobileMode>("checkin");
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>("waitlist");
  const [labState, setLabState] = useState<PublicLabState | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Mobile Check-In Form State
  const [name, setName] = useState("");
  const [eNumber, setENumber] = useState("");
  const [selectedCourse, setSelectedCourse] = useState("");
  const [selectedReason, setSelectedReason] = useState("");
  const [checkInError, setCheckInError] = useState("");
  const [submittingIn, setSubmittingIn] = useState(false);

  // Digital Pass State
  const [passData, setPassData] = useState<{
    id: number;
    name: string;
    course: string;
    isStudy: boolean;
    queuePosition: number;
    estWaitMins: number;
  } | null>(null);

  // Mobile Check-Out State
  const [checkoutSearch, setCheckoutSearch] = useState("");
  const [selectedCheckoutId, setSelectedCheckoutId] = useState<number | null>(null);
  const [selectedFeedback, setSelectedFeedback] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutDoneMsg, setCheckoutDoneMsg] = useState("");
  const [submittingOut, setSubmittingOut] = useState(false);

  // Admin PIN & Modal State
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [staffModalOpen, setStaffModalOpen] = useState(false);

  // Toasts
  const [toasts, setToasts] = useState<
    Array<{ id: number; msg: string; type: "success" | "info" }>
  >([]);

  const showToast = useCallback((msg: string, type: "success" | "info" = "info") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, msg, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) return;
      const data: PublicLabState = await res.json();
      setLabState(data);
    } catch (err) {
      console.error("Failed to fetch lab state:", err);
    }
  }, []);

  // Handle QR Deep-link (?action=checkin or ?action=checkout)
  useEffect(() => {
    const action = searchParams.get("action");
    if (action === "checkin" || action === "checkout") {
      setView("mobile");
      setMobileMode(action);
      setPassData(null);
      setCheckoutDoneMsg("");
    }
  }, [searchParams]);

  // Initial load + 4s polling for cross-device real-time sync
  useEffect(() => {
    fetchState();
    const pollId = setInterval(fetchState, 4000);
    return () => clearInterval(pollId);
  }, [fetchState]);

  // 1s live timer tick for Admin Waitlist
  useEffect(() => {
    if (view !== "admin") return;
    const tickId = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tickId);
  }, [view]);

  function simulateScan(mode: MobileMode) {
    setView("mobile");
    switchMobileMode(mode);
    showToast(
      mode === "checkin"
        ? "Simulated Check-In QR scan"
        : "Simulated Check-Out QR scan",
      "info"
    );
  }

  function switchMobileMode(mode: MobileMode) {
    setMobileMode(mode);
    setPassData(null);
    setCheckoutDoneMsg("");
    if (mode === "checkout") {
      setSelectedCheckoutId(null);
      setSelectedFeedback("");
      setCheckoutError("");
      fetchState();
    }
  }

  async function handleMobileCheckIn(e: React.FormEvent) {
    e.preventDefault();
    setCheckInError("");
    if (!name.trim()) {
      setCheckInError("Please enter your first name.");
      return;
    }
    if (!selectedCourse) {
      setCheckInError("Please select your course.");
      return;
    }
    if (!selectedReason) {
      setCheckInError("Please select a reason for visiting.");
      return;
    }

    setSubmittingIn(true);
    try {
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          eNumber: eNumber.trim().toUpperCase() || "N/A",
          course: selectedCourse,
          reason: selectedReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckInError(data.error || "Check-in failed.");
        return;
      }

      setPassData({
        id: data.visit.id,
        name: data.visit.name,
        course: data.visit.course,
        isStudy: data.visit.reason === "Just Studying",
        queuePosition: data.queuePosition,
        estWaitMins: data.estWaitMins,
      });
      showToast(`${data.visit.name} checked in (${data.visit.course})`, "success");
      await fetchState();
    } catch {
      setCheckInError("Network error. Please try again.");
    } finally {
      setSubmittingIn(false);
    }
  }

  function resetMobileCheckIn() {
    setName("");
    setENumber("");
    setSelectedCourse("");
    setSelectedReason("");
    setCheckInError("");
    setPassData(null);
  }

  function quickCheckOutFromPass() {
    if (!passData) return;
    const id = passData.id;
    switchMobileMode("checkout");
    setSelectedCheckoutId(id);
  }

  async function confirmMobileCheckOut() {
    setCheckoutError("");
    if (!selectedCheckoutId) {
      setCheckoutError("Please select your name from the active list above.");
      return;
    }

    setSubmittingOut(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedCheckoutId,
          feedback: selectedFeedback || "—",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || "Check-out failed.");
        return;
      }

      const v: Visit = data.visit;
      const totalMins = Math.max(
        1,
        Math.round(
          (new Date(v.checkOutTime || Date.now()).getTime() -
            new Date(v.checkInTime).getTime()) /
            60000
        )
      );
      setCheckoutDoneMsg(
        `${v.name}, your ${totalMins}-minute visit for ${v.course} has been logged. See you next time!`
      );
      showToast(`${v.name} checked out`, "success");
      await fetchState();
    } catch {
      setCheckoutError("Network error. Please try again.");
    } finally {
      setSubmittingOut(false);
    }
  }

  async function handleAdminUnlock(e: React.FormEvent) {
    e.preventDefault();
    setPinError("");
    setUnlocking(true);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pinInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPinError(data.error || "Invalid passcode.");
        return;
      }
      setPinInput("");
      showToast("Admin & Tutor View unlocked", "success");
      await fetchState();
    } catch {
      setPinError("Failed to verify passcode.");
    } finally {
      setUnlocking(false);
    }
  }

  async function handleAdminLock() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    showToast("Admin view locked", "info");
    await fetchState();
  }

  async function handleAdminAction(
    payload:
      | { action: "claim" | "done" | "manual-checkout"; id: number }
      | { action: "adjust-staff"; role: "gas" | "si"; delta: number },
    toastMsg?: string
  ) {
    try {
      const res = await fetch("/api/admin/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        await fetchState();
        return;
      }
      if (!res.ok) {
        showToast("Action failed", "info");
        return;
      }
      if (toastMsg) {
        showToast(
          toastMsg,
          payload.action === "done" ? "success" : "info"
        );
      }
      await fetchState();
    } catch {
      showToast("Network error", "info");
    }
  }

  const occupancy = labState?.occupancy ?? 0;
  const maxCapacity = labState?.maxCapacity ?? 40;
  const waitingCount = labState?.waitingCount ?? 0;
  const inSessionCount = labState?.inSessionCount ?? 0;
  const estWaitMins = labState?.estWaitMins ?? 0;
  const avgWaitMins = labState?.avgWaitMins ?? 0;
  const staff = labState?.staff ?? { gas: 3, si: 1 };
  const staffStr = `${staff.gas} GA${staff.gas === 1 ? "" : "s"}, ${staff.si} SI`;
  const occPct = Math.round((occupancy / maxCapacity) * 100);

  const occColor =
    occPct >= 95
      ? "bg-red-500"
      : occPct >= 80
      ? "bg-amber-500"
      : "bg-emu-green";
  const dotColor =
    occPct >= 95
      ? "bg-red-500"
      : occPct >= 80
      ? "bg-amber-500"
      : "bg-emerald-500";

  const filteredActive = (labState?.activeStudents ?? []).filter((v) => {
    const q = checkoutSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      v.name.toLowerCase().includes(q) ||
      v.eNumber.toLowerCase().includes(q) ||
      v.course.toLowerCase().includes(q)
    );
  });

  const adminVisits = labState?.visits ?? [];
  const adminWaiting = adminVisits.filter((v) => v.status === "Waiting");
  const adminInSession = adminVisits.filter((v) => v.status === "In Session");
  const adminActive = adminVisits.filter((v) => v.status !== "Completed");
  const adminCompleted = adminVisits
    .filter((v) => v.status === "Completed")
    .slice()
    .reverse();

  return (
    <>
      {/* Top Navigation Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between py-3 gap-3">
            {/* EMU Branding */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emu-green flex items-center justify-center text-white font-extrabold text-lg shadow-sm shrink-0">
                E
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  EMU Math Lab Check-In &amp; Check-Out
                </h1>
                <p className="text-xs text-slate-500 font-medium">
                  College of Arts &amp; Sciences • 411 Pray-Harrold Hall
                </p>
              </div>
            </div>

            {/* 3 Top-Level Navigation Tabs */}
            <nav className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 w-full md:w-auto overflow-x-auto">
              <button
                onClick={() => setView("qr")}
                className={`flex-1 md:flex-none px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  view === "qr"
                    ? "bg-emu-green text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <svg
                  className="w-4 h-4 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm14 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z"
                  />
                </svg>
                QR Station
              </button>

              <button
                onClick={() => setView("mobile")}
                className={`flex-1 md:flex-none px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  view === "mobile"
                    ? "bg-emu-green text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <svg
                  className="w-4 h-4 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"
                  />
                </svg>
                Mobile Check-In/Out
              </button>

              <button
                onClick={() => setView("admin")}
                className={`flex-1 md:flex-none px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  view === "admin"
                    ? "bg-emu-green text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <svg
                  className="w-4 h-4 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                  />
                </svg>
                Admin &amp; Tutor View
                <span className="ml-0.5 px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 text-amber-800">
                  {waitingCount}
                </span>
              </button>
            </nav>
          </div>
        </div>
      </header>

      {/* Toast Notifications */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`${
              t.type === "success" ? "bg-emu-green" : "bg-slate-900"
            } text-white px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-semibold pointer-events-auto`}
          >
            {t.msg}
          </div>
        ))}
      </div>

      {/* Staff Adjustment Modal */}
      {staffModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-sm w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">
                Adjust On-Duty Staff
              </h3>
              <button
                onClick={() => setStaffModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-5">
              Update active tutors clocked in at 411 Pray-Harrold. Estimated wait
              times adjust automatically.
            </p>

            <div className="space-y-4">
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <div className="font-bold text-slate-900 text-sm">
                    Graduate Assistants (GAs)
                  </div>
                  <div className="text-xs text-slate-500">
                    Drop-in tutoring desks
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() =>
                      handleAdminAction({
                        action: "adjust-staff",
                        role: "gas",
                        delta: -1,
                      })
                    }
                    className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    -
                  </button>
                  <span className="w-5 text-center font-extrabold text-slate-900">
                    {staff.gas}
                  </span>
                  <button
                    onClick={() =>
                      handleAdminAction({
                        action: "adjust-staff",
                        role: "gas",
                        delta: 1,
                      })
                    }
                    className="w-8 h-8 rounded-lg bg-emu-green text-white font-bold hover:bg-emu-dark"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <div className="font-bold text-slate-900 text-sm">
                    SI Leaders
                  </div>
                  <div className="text-xs text-slate-500">
                    Supplemental Instruction
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() =>
                      handleAdminAction({
                        action: "adjust-staff",
                        role: "si",
                        delta: -1,
                      })
                    }
                    className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    -
                  </button>
                  <span className="w-5 text-center font-extrabold text-slate-900">
                    {staff.si}
                  </span>
                  <button
                    onClick={() =>
                      handleAdminAction({
                        action: "adjust-staff",
                        role: "si",
                        delta: 1,
                      })
                    }
                    className="w-8 h-8 rounded-lg bg-emu-green text-white font-bold hover:bg-emu-dark"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <button
              onClick={() => setStaffModalOpen(false)}
              className="mt-6 w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* TAB 1: QR CODE STATION */}
        {view === "qr" && (
          <section className="space-y-6">
            <div className="text-center max-w-2xl mx-auto">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emu-light text-emu-green text-xs font-bold uppercase tracking-wider mb-3">
                <span className="w-2 h-2 rounded-full bg-emu-green animate-pulse-soft" />
                Front Desk Display • 411 Pray-Harrold
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                Scan to Check In or Check Out
              </h2>
              <p className="text-sm sm:text-base text-slate-600 mt-2">
                Point your phone camera at the QR code below. No app download or
                login required.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
              {/* QR Card: CHECK-IN */}
              <div className="bg-white rounded-3xl border-2 border-emu-green/20 shadow-sm p-6 sm:p-8 flex flex-col items-center text-center">
                <div className="px-4 py-1.5 rounded-full bg-emu-green text-white text-xs font-bold uppercase tracking-wider mb-5">
                  Step 1: Arriving
                </div>
                <h3 className="text-2xl font-extrabold text-slate-900">
                  Check In
                </h3>
                <p className="text-sm text-slate-500 mt-1 mb-6">
                  Join the tutor waitlist or log a quiet study seat.
                </p>

                <QrCodeBox action="checkin" color="#006633" />

                <ol className="text-left text-xs sm:text-sm text-slate-600 space-y-2 mb-6 w-full max-w-xs bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <li className="flex gap-2">
                    <span className="font-bold text-emu-green">1.</span> Open
                    your phone camera &amp; scan
                  </li>
                  <li className="flex gap-2">
                    <span className="font-bold text-emu-green">2.</span> Tap
                    your course &amp; reason tag
                  </li>
                  <li className="flex gap-2">
                    <span className="font-bold text-emu-green">3.</span> View
                    your live wait position
                  </li>
                </ol>

                <button
                  onClick={() => simulateScan("checkin")}
                  className="tappable w-full py-3.5 px-5 rounded-2xl bg-emu-green hover:bg-emu-dark text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"
                    />
                  </svg>
                  Simulate Phone Scan (Check In)
                </button>
              </div>

              {/* QR Card: CHECK-OUT */}
              <div className="bg-white rounded-3xl border-2 border-slate-200 shadow-sm p-6 sm:p-8 flex flex-col items-center text-center">
                <div className="px-4 py-1.5 rounded-full bg-slate-900 text-white text-xs font-bold uppercase tracking-wider mb-5">
                  Step 2: Leaving
                </div>
                <h3 className="text-2xl font-extrabold text-slate-900">
                  Check Out
                </h3>
                <p className="text-sm text-slate-500 mt-1 mb-6">
                  Free up your seat &amp; share optional 1-tap feedback.
                </p>

                <QrCodeBox action="checkout" color="#0f172a" />

                <ol className="text-left text-xs sm:text-sm text-slate-600 space-y-2 mb-6 w-full max-w-xs bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <li className="flex gap-2">
                    <span className="font-bold text-slate-900">1.</span> Open
                    your phone camera &amp; scan
                  </li>
                  <li className="flex gap-2">
                    <span className="font-bold text-slate-900">2.</span> Select
                    your name or E-Number
                  </li>
                  <li className="flex gap-2">
                    <span className="font-bold text-slate-900">3.</span> Tap
                    feedback &amp; confirm exit
                  </li>
                </ol>

                <button
                  onClick={() => simulateScan("checkout")}
                  className="tappable w-full py-3.5 px-5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                    />
                  </svg>
                  Simulate Phone Scan (Check Out)
                </button>
              </div>
            </div>

            {/* Compact Live Status Bar */}
            <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
              <div className="flex items-center gap-2.5">
                <span className={`w-2.5 h-2.5 rounded-full ${dotColor}`} />
                <span className="text-slate-600">
                  Current Occupancy:{" "}
                  <strong className="text-slate-900">
                    {occupancy} / {maxCapacity} seats
                  </strong>
                </span>
              </div>
              <div className="hidden sm:block w-px h-5 bg-slate-200" />
              <div className="text-slate-600">
                Estimated Tutor Wait:{" "}
                <strong className="text-emu-green">
                  {estWaitMins === 0 ? "No wait" : `~${estWaitMins} mins`}
                </strong>
              </div>
              <div className="hidden sm:block w-px h-5 bg-slate-200" />
              <div className="text-slate-600">
                Active Staff:{" "}
                <strong className="text-slate-900">{staffStr}</strong>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: MOBILE CHECK-IN / CHECK-OUT */}
        {view === "mobile" && (
          <section>
            <div className="max-w-md mx-auto">
              <p className="text-center text-xs text-slate-400 font-medium mb-3">
                Mobile Web View (Student phone after scanning QR)
              </p>

              <div className="bg-white rounded-[2rem] phone-shell overflow-hidden border border-slate-200">
                {/* Phone Header */}
                <div className="bg-emu-green px-5 pt-5 pb-4 text-white">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center font-extrabold text-sm">
                        E
                      </div>
                      <span className="font-bold text-sm tracking-tight">
                        EMU Math Lab
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold bg-white/15 px-2.5 py-0.5 rounded-full">
                      411 Pray-Harrold
                    </span>
                  </div>

                  {/* Segmented Toggle */}
                  <div className="grid grid-cols-2 bg-emu-dark/60 p-1 rounded-xl">
                    <button
                      onClick={() => switchMobileMode("checkin")}
                      className={`py-2 rounded-lg text-xs font-bold transition ${
                        mobileMode === "checkin"
                          ? "bg-white text-emu-green shadow-sm"
                          : "text-emerald-100 hover:text-white"
                      }`}
                    >
                      Check In
                    </button>
                    <button
                      onClick={() => switchMobileMode("checkout")}
                      className={`py-2 rounded-lg text-xs font-bold transition ${
                        mobileMode === "checkout"
                          ? "bg-white text-emu-green shadow-sm"
                          : "text-emerald-100 hover:text-white"
                      }`}
                    >
                      Check Out
                    </button>
                  </div>
                </div>

                {/* CHECK-IN FORM */}
                {mobileMode === "checkin" && !passData && (
                  <div className="p-5 space-y-5">
                    <form onSubmit={handleMobileCheckIn} className="space-y-5">
                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor="m-name"
                            className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
                          >
                            First Name <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            id="m-name"
                            value={name}
                            onChange={(e) => {
                              setName(e.target.value);
                              setCheckInError("");
                            }}
                            placeholder="e.g., Jordan"
                            className="w-full px-3.5 py-3 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emu-green focus:ring-2 focus:ring-emu-green/20 outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="m-enum"
                            className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
                          >
                            E-Number{" "}
                            <span className="font-normal text-slate-400">
                              (Optional)
                            </span>
                          </label>
                          <input
                            type="text"
                            id="m-enum"
                            value={eNumber}
                            onChange={(e) => setENumber(e.target.value)}
                            placeholder="E01234567"
                            className="w-full px-3.5 py-3 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emu-green focus:ring-2 focus:ring-emu-green/20 outline-none uppercase"
                          />
                        </div>
                      </div>

                      {/* Course Grid */}
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                          Course <span className="text-red-500">*</span>
                        </label>
                        <div className="grid grid-cols-2 gap-2.5">
                          {COURSES.map((c) => (
                            <button
                              key={c.code}
                              type="button"
                              onClick={() => {
                                setSelectedCourse(c.code);
                                setCheckInError("");
                              }}
                              className={`tappable p-3 rounded-xl border-2 text-left ${
                                selectedCourse === c.code
                                  ? "border-emu-green bg-emu-light"
                                  : "border-slate-200 bg-white"
                              }`}
                            >
                              <div className="font-bold text-slate-900 text-sm">
                                {c.code}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {c.subtitle}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Reason Tag */}
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                          Reason <span className="text-red-500">*</span>
                        </label>
                        <div className="space-y-2">
                          {REASONS.map((r) => (
                            <button
                              key={r.label}
                              type="button"
                              onClick={() => {
                                setSelectedReason(r.label);
                                setCheckInError("");
                              }}
                              className={`tappable w-full px-3.5 py-2.5 rounded-xl border-2 text-sm font-semibold text-slate-800 flex items-center justify-between ${
                                selectedReason === r.label
                                  ? "border-emu-green bg-emu-light"
                                  : "border-slate-200 bg-white"
                              }`}
                            >
                              <span className="flex items-center gap-2.5">
                                <span>{r.icon}</span> {r.label}
                              </span>
                              {r.badge && (
                                <span className="text-[10px] font-bold uppercase bg-slate-100 text-slate-500 px-2 py-0.5 rounded">
                                  {r.badge}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>

                      {checkInError && (
                        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                          {checkInError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={submittingIn}
                        className="tappable w-full py-3.5 rounded-xl bg-emu-green hover:bg-emu-dark disabled:opacity-60 text-white font-bold text-sm shadow-md"
                      >
                        {submittingIn ? "Checking In..." : "Complete Check-In"}
                      </button>
                    </form>
                  </div>
                )}

                {/* DIGITAL PASS */}
                {mobileMode === "checkin" && passData && (
                  <div className="p-6 text-center space-y-5">
                    <div className="w-16 h-16 rounded-full bg-emu-light text-emu-green flex items-center justify-center mx-auto">
                      <svg
                        className="w-8 h-8"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2.5"
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emu-green bg-emu-light px-2.5 py-1 rounded-full">
                        Digital Pass Active
                      </span>
                      <h3 className="text-xl font-extrabold text-slate-900 mt-3">
                        {passData.isStudy
                          ? `Welcome, ${passData.name}!`
                          : `You're in line, ${passData.name}!`}
                      </h3>
                      <p className="text-sm text-slate-600 mt-1">
                        {passData.isStudy ? (
                          <>
                            Seat logged for{" "}
                            <strong>{passData.course}</strong> (Quiet Study).
                          </>
                        ) : (
                          <>
                            A tutor will call you for{" "}
                            <strong>{passData.course}</strong> shortly.
                          </>
                        )}
                      </p>
                    </div>

                    {!passData.isStudy && (
                      <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                        <div>
                          <div className="text-[11px] font-bold uppercase text-slate-400">
                            Queue Position
                          </div>
                          <div className="text-2xl font-extrabold text-emu-green mt-0.5">
                            #{passData.queuePosition}
                          </div>
                        </div>
                        <div className="border-l border-slate-200">
                          <div className="text-[11px] font-bold uppercase text-slate-400">
                            Est. Wait
                          </div>
                          <div className="text-2xl font-extrabold text-slate-900 mt-0.5">
                            ~{passData.estWaitMins} mins
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="pt-2 space-y-2.5">
                      <button
                        onClick={quickCheckOutFromPass}
                        className="tappable w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
                      >
                        Check Out Now
                      </button>
                      <button
                        onClick={resetMobileCheckIn}
                        className="tappable w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs"
                      >
                        Check In Another Student
                      </button>
                    </div>
                  </div>
                )}

                {/* CHECK-OUT FLOW */}
                {mobileMode === "checkout" && !checkoutDoneMsg && (
                  <div className="p-5 space-y-5">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">
                        Ready to head out?
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Search your E-Number/name or tap your name from the
                        active lab roster.
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="m-checkout-search"
                        className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
                      >
                        Search Active Roster
                      </label>
                      <input
                        type="text"
                        id="m-checkout-search"
                        value={checkoutSearch}
                        onChange={(e) => setCheckoutSearch(e.target.value)}
                        placeholder="Name or E-Number..."
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emu-green outline-none"
                      />
                    </div>

                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {filteredActive.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl">
                          No matching active students found.
                        </div>
                      ) : (
                        filteredActive.map((v) => {
                          const isSelected = selectedCheckoutId === v.id;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => {
                                setSelectedCheckoutId(v.id);
                                setCheckoutError("");
                              }}
                              className={`tappable w-full p-3 rounded-xl border-2 text-left flex items-center justify-between transition ${
                                isSelected
                                  ? "border-emu-green bg-emu-light"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                            >
                              <div>
                                <div className="font-bold text-slate-900 text-sm">
                                  {v.name}{" "}
                                  <span className="text-[11px] font-normal text-slate-400 ml-1">
                                    {v.eNumber}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {v.course} • {v.reason}
                                </div>
                              </div>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  v.status === "Waiting"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-emerald-100 text-emerald-800"
                                }`}
                              >
                                {v.status}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-100">
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                        How was your session?{" "}
                        <span className="font-normal text-slate-400">
                          (Optional)
                        </span>
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {FEEDBACK_OPTIONS.map((fb) => (
                          <button
                            key={fb.label}
                            type="button"
                            onClick={() => setSelectedFeedback(fb.label)}
                            className={`tappable py-2.5 px-2 rounded-xl border-2 text-xs font-bold flex flex-col items-center gap-1 ${
                              selectedFeedback === fb.label
                                ? "border-emu-green bg-emu-light text-emu-green"
                                : "border-slate-200 bg-white text-slate-700"
                            }`}
                          >
                            <span className="text-lg">{fb.icon}</span>{" "}
                            {fb.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {checkoutError && (
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                        {checkoutError}
                      </div>
                    )}

                    <button
                      onClick={confirmMobileCheckOut}
                      disabled={submittingOut}
                      className="tappable w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-sm shadow-md"
                    >
                      {submittingOut ? "Checking Out..." : "Confirm Check-Out"}
                    </button>
                  </div>
                )}

                {/* CHECK-OUT DONE */}
                {mobileMode === "checkout" && checkoutDoneMsg && (
                  <div className="p-6 text-center space-y-4">
                    <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-800 flex items-center justify-center mx-auto">
                      <svg
                        className="w-8 h-8"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2.5"
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                    </div>
                    <h3 className="text-xl font-extrabold text-slate-900">
                      Thanks for visiting!
                    </h3>
                    <p className="text-sm text-slate-600">{checkoutDoneMsg}</p>
                    <button
                      onClick={() => {
                        switchMobileMode("checkin");
                        resetMobileCheckIn();
                      }}
                      className="tappable w-full py-3 rounded-xl bg-emu-green text-white font-bold text-sm mt-2"
                    >
                      Done
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: ADMIN & TUTOR VIEW */}
        {view === "admin" && (
          <section className="space-y-6">
            {!labState?.isAdmin ? (
              <div className="max-w-sm mx-auto bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 text-center">
                <div className="w-12 h-12 rounded-2xl bg-emu-light text-emu-green flex items-center justify-center mx-auto mb-4">
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                    />
                  </svg>
                </div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Tutor &amp; Coordinator Access
                </h2>
                <p className="text-xs text-slate-500 mt-1 mb-5">
                  Enter the Math Lab passcode to manage the waitlist, staff
                  count, and CSV exports.
                </p>

                <form onSubmit={handleAdminUnlock} className="space-y-3">
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value);
                      setPinError("");
                    }}
                    placeholder="Enter passcode (default: 4110)"
                    className="w-full px-4 py-3 text-center text-sm font-mono tracking-widest rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emu-green outline-none"
                  />
                  {pinError && (
                    <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                      {pinError}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={unlocking}
                    className="tappable w-full py-3 rounded-xl bg-emu-green hover:bg-emu-dark text-white font-bold text-sm shadow-sm"
                  >
                    {unlocking ? "Verifying..." : "Unlock Admin View"}
                  </button>
                </form>
              </div>
            ) : (
              <>
                {/* Top Admin Action Bar */}
                <div className="flex items-center justify-between">
                  <p className="text-xs text-slate-500 font-medium">
                    Synced live with database • Auto-refreshes every 4s
                  </p>
                  <button
                    onClick={handleAdminLock}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                  >
                    Lock Admin View
                  </button>
                </div>

                {/* 4 Live Metric Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Currently in Lab
                      </span>
                      <span className={`w-3 h-3 rounded-full ${dotColor}`} />
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-slate-900">
                        {occupancy}
                      </span>
                      <span className="text-sm font-semibold text-slate-400">
                        / {maxCapacity} seats
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 mt-3 overflow-hidden">
                      <div
                        className={`${occColor} h-2 rounded-full transition-all duration-300`}
                        style={{ width: `${Math.min(100, occPct)}%` }}
                      />
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Waiting for Tutor
                      </span>
                      <span className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                          />
                        </svg>
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-slate-900">
                        {waitingCount}
                      </span>
                      <span className="text-sm font-medium text-slate-500">
                        students
                      </span>
                    </div>
                    <p className="text-xs font-medium text-emu-green mt-2.5">
                      {inSessionCount} currently in session
                    </p>
                  </div>

                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Avg Wait Time
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          avgWaitMins > 10
                            ? "bg-red-50 text-red-700"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {avgWaitMins > 10 ? "Above Target" : "On Target"}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-extrabold text-slate-900">
                        {avgWaitMins.toFixed(1)}
                      </span>
                      <span className="text-sm font-semibold text-slate-500">
                        mins
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-2.5">
                      Target threshold: &lt; 10.0 mins
                    </p>
                  </div>

                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        On-Duty Staff
                      </span>
                      <button
                        onClick={() => setStaffModalOpen(true)}
                        className="text-[11px] font-bold text-emu-green hover:underline"
                      >
                        Adjust +/-
                      </button>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-slate-900">
                        {staff.gas + staff.si}
                      </span>
                      <span className="text-sm font-medium text-slate-500">
                        active
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 font-medium mt-2.5">
                      {staffStr}
                    </p>
                  </div>
                </div>

                {/* Two-Column Main Layout */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Active Queue & Roster */}
                  <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                    <div className="px-4 sm:px-5 pt-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
                      <div className="flex gap-1">
                        <button
                          onClick={() => setAdminSubTab("waitlist")}
                          className={`px-3.5 py-2.5 text-xs sm:text-sm border-b-2 flex items-center gap-2 ${
                            adminSubTab === "waitlist"
                              ? "font-bold border-emu-green text-emu-green"
                              : "font-semibold border-transparent text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          Tutor Waitlist
                          <span className="px-1.5 py-0.5 rounded-full text-[11px] bg-amber-100 text-amber-800">
                            {adminWaiting.length}
                          </span>
                        </button>
                        <button
                          onClick={() => setAdminSubTab("roster")}
                          className={`px-3.5 py-2.5 text-xs sm:text-sm border-b-2 flex items-center gap-2 ${
                            adminSubTab === "roster"
                              ? "font-bold border-emu-green text-emu-green"
                              : "font-semibold border-transparent text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          Currently in Lab
                          <span className="px-1.5 py-0.5 rounded-full text-[11px] bg-slate-200 text-slate-700">
                            {adminActive.length}
                          </span>
                        </button>
                      </div>
                    </div>

                    {adminSubTab === "waitlist" && (
                      <div className="divide-y divide-slate-100 flex-1">
                        {[...adminWaiting, ...adminInSession].length === 0 ? (
                          <div className="p-10 text-center text-sm text-slate-400">
                            Queue is clear! No students waiting for a tutor.
                          </div>
                        ) : (
                          [...adminWaiting, ...adminInSession].map((v, idx) => {
                            const isWaiting = v.status === "Waiting";
                            const elapsedMs = isWaiting
                              ? nowMs - new Date(v.checkInTime).getTime()
                              : nowMs -
                                new Date(v.claimedAt || v.checkInTime).getTime();
                            const isLong = isWaiting && elapsedMs >= 10 * 60000;
                            return (
                              <div
                                key={v.id}
                                className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                  isWaiting
                                    ? "hover:bg-slate-50"
                                    : "bg-emerald-50/40"
                                }`}
                              >
                                <div className="flex items-start gap-3">
                                  <div
                                    className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 ${
                                      isWaiting
                                        ? "bg-slate-100 text-slate-700"
                                        : "bg-emu-green text-white"
                                    }`}
                                  >
                                    {isWaiting ? `#${idx + 1}` : "✓"}
                                  </div>
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-bold text-slate-900">
                                        {v.name}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emu-light text-emu-green">
                                        {v.course}
                                      </span>
                                      {!isWaiting && (
                                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                                          In Session
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-xs text-slate-500 mt-1">
                                      {v.reason} • In at{" "}
                                      {formatClock(v.checkInTime)}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center justify-between sm:justify-end gap-3 pl-11 sm:pl-0">
                                  <span
                                    className={`font-mono text-xs font-bold px-2.5 py-1 rounded-lg ${
                                      isLong
                                        ? "bg-red-50 text-red-700"
                                        : isWaiting
                                        ? "bg-amber-50 text-amber-700"
                                        : "bg-emerald-100 text-emerald-800"
                                    }`}
                                  >
                                    {formatDuration(elapsedMs)}
                                  </span>
                                  {isWaiting ? (
                                    <button
                                      onClick={() =>
                                        handleAdminAction(
                                          { action: "claim", id: v.id },
                                          `Claimed ${v.name} (${v.course})`
                                        )
                                      }
                                      className="tappable px-3.5 py-2 rounded-xl bg-emu-green hover:bg-emu-dark text-white text-xs font-bold shadow-sm whitespace-nowrap"
                                    >
                                      Claim Student
                                    </button>
                                  ) : (
                                    <button
                                      onClick={() =>
                                        handleAdminAction(
                                          { action: "done", id: v.id },
                                          `Completed session with ${v.name}`
                                        )
                                      }
                                      className="tappable px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm whitespace-nowrap"
                                    >
                                      Mark Done
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}

                    {adminSubTab === "roster" && (
                      <div className="divide-y divide-slate-100 flex-1">
                        {adminActive.length === 0 ? (
                          <div className="p-10 text-center text-sm text-slate-400">
                            No students currently checked in.
                          </div>
                        ) : (
                          adminActive.map((v) => (
                            <div
                              key={v.id}
                              className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50"
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-slate-900">
                                    {v.name}
                                  </span>
                                  <span className="text-xs text-slate-400">
                                    {v.eNumber}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700">
                                    {v.course}
                                  </span>
                                </div>
                                <div className="text-xs text-slate-500 mt-1">
                                  Checked in {formatClock(v.checkInTime)} •{" "}
                                  {v.reason} • <strong>{v.status}</strong>
                                </div>
                              </div>
                              <button
                                onClick={() =>
                                  handleAdminAction(
                                    { action: "manual-checkout", id: v.id },
                                    `Manually checked out ${v.name}`
                                  )
                                }
                                className="tappable px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-900 hover:text-white hover:border-slate-900 text-slate-700 text-xs font-bold self-start sm:self-auto whitespace-nowrap"
                              >
                                Manual Check-Out
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* Hourly Traffic Comparison Chart */}
                  <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col">
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <h3 className="font-bold text-slate-900">
                          Hourly Traffic Comparison
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Today&apos;s arrivals vs. semester avg (9 AM–5 PM)
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-slate-100 text-slate-600">
                        Live
                      </span>
                    </div>
                    <div className="relative w-full h-72 flex-1">
                      <TrafficChart
                        labels={labState.hourlyLabels ?? []}
                        todayArrivals={labState.todayArrivals ?? []}
                        semesterAvg={labState.semesterAvg ?? []}
                      />
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span>
                        Peak window:{" "}
                        <strong className="text-slate-800">11 AM – 1 PM</strong>
                      </span>
                      <span>
                        Capacity target:{" "}
                        <strong className="text-emu-green">40 seats</strong>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Recent Completed Visits Log & CSV Export */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/70">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">
                        Recent Completed Visits Log
                      </h3>
                      <p className="text-xs text-slate-500">
                        Automatically logged upon tutor completion or student QR
                        check-out.
                      </p>
                    </div>
                    <a
                      href="/api/admin/export"
                      onClick={() =>
                        showToast("Downloading CSV report...", "success")
                      }
                      className="tappable px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm flex items-center justify-center gap-2 shrink-0"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                        />
                      </svg>
                      Export CSV Report
                    </a>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="px-5 py-3 font-bold">Student</th>
                          <th className="px-4 py-3 font-bold">Course</th>
                          <th className="px-4 py-3 font-bold">Reason</th>
                          <th className="px-4 py-3 font-bold">Duration</th>
                          <th className="px-4 py-3 font-bold">Wait Time</th>
                          <th className="px-5 py-3 font-bold">Feedback</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {adminCompleted.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-5 py-6 text-center text-slate-400 text-xs"
                            >
                              No completed visits logged yet.
                            </td>
                          </tr>
                        ) : (
                          adminCompleted.slice(0, 12).map((v) => {
                            const durMins = v.checkOutTime
                              ? Math.max(
                                  1,
                                  Math.round(
                                    (new Date(v.checkOutTime).getTime() -
                                      new Date(v.checkInTime).getTime()) /
                                      60000
                                  )
                                )
                              : 0;
                            const waitMins =
                              v.reason === "Just Studying"
                                ? 0
                                : v.claimedAt
                                ? Math.round(
                                    (new Date(v.claimedAt).getTime() -
                                      new Date(v.checkInTime).getTime()) /
                                      60000
                                  )
                                : v.checkOutTime
                                ? Math.round(
                                    (new Date(v.checkOutTime).getTime() -
                                      new Date(v.checkInTime).getTime()) /
                                      60000
                                  )
                                : 0;
                            return (
                              <tr key={v.id} className="hover:bg-slate-50">
                                <td className="px-5 py-3 font-semibold text-slate-900">
                                  {v.name}
                                </td>
                                <td className="px-4 py-3">
                                  <span className="px-2 py-0.5 rounded bg-emu-light text-emu-green text-xs font-bold">
                                    {v.course}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-slate-600">
                                  {v.reason}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-700">
                                  {durMins}m
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-slate-700">
                                  {v.reason === "Just Studying"
                                    ? "—"
                                    : `${waitMins}m`}
                                </td>
                                <td className="px-5 py-3 text-xs font-semibold text-slate-600">
                                  {v.feedback || "—"}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </section>
        )}
      </main>

      <footer className="py-6 text-center text-xs text-slate-400">
        EMU College of Arts &amp; Sciences Math Lab • 411 Pray-Harrold Hall
      </footer>
    </>
  );
}
