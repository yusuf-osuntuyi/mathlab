"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { PublicLabState, Visit } from "@/lib/types";
import {
  COURSES,
  FEEDBACK_OPTIONS,
  REASONS,
  SEAT_ZONES,
  WEEKDAYS,
} from "@/lib/constants";
import QrCodeBox from "./QrCodeBox";
import AdminPortal from "./AdminPortal";

type StudentTab = "qr" | "mobile" | "hand" | "tutors" | "admin";
type MobileMode = "checkin" | "checkout";

export default function StudentPortal() {
  const searchParams = useSearchParams();

  const [tab, setTab] = useState<StudentTab>("qr");
  const [mobileMode, setMobileMode] = useState<MobileMode>("checkin");
  const [labState, setLabState] = useState<PublicLabState | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [qrSlide, setQrSlide] = useState<MobileMode>("checkin");
  const qrCarouselRef = useRef<HTMLDivElement | null>(null);

  // Check-In Form State
  const [name, setName] = useState("");
  const [eNumber, setENumber] = useState("");
  const [selectedCourse, setSelectedCourse] = useState("");
  const [selectedReason, setSelectedReason] = useState("");
  const [selectedSeat, setSelectedSeat] = useState("");
  const [topic, setTopic] = useState("");
  const [checkInError, setCheckInError] = useState("");
  const [submittingIn, setSubmittingIn] = useState(false);

  // Digital Pass State
  const [passData, setPassData] = useState<{
    id: number;
    name: string;
    course: string;
    isStudy: boolean;
    handRaised: boolean;
    queuePosition: number;
    estWaitMins: number;
  } | null>(null);

  // Raise Hand Tab State
  const [handStudentId, setHandStudentId] = useState<number | null>(null);
  const [handName, setHandName] = useState("");
  const [handCourse, setHandCourse] = useState("");
  const [handSeat, setHandSeat] = useState("");
  const [handTopic, setHandTopic] = useState("");
  const [handError, setHandError] = useState("");
  const [submittingHand, setSubmittingHand] = useState(false);
  const [handPass, setHandPass] = useState<{
    id: number;
    name: string;
    course: string;
    queuePosition: number;
    estWaitMins: number;
  } | null>(null);

  // Check-Out State
  const [checkoutSearch, setCheckoutSearch] = useState("");
  const [selectedCheckoutId, setSelectedCheckoutId] = useState<number | null>(null);
  const [selectedFeedback, setSelectedFeedback] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutDoneMsg, setCheckoutDoneMsg] = useState("");
  const [submittingOut, setSubmittingOut] = useState(false);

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

  const fetchSeqRef = useRef(0);

  const fetchState = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) return;
      const data: PublicLabState = await res.json();
      if (seq === fetchSeqRef.current) {
        setLabState(data);
      }
    } catch (err) {
      console.error("Failed to fetch lab state:", err);
    }
  }, []);

  // Deep-link support (?action=checkin or ?action=checkout or ?action=help)
  useEffect(() => {
    const action = searchParams.get("action");
    if (action === "checkin" || action === "checkout") {
      setTab("mobile");
      setMobileMode(action);
      setPassData(null);
      setCheckoutDoneMsg("");
    } else if (action === "help") {
      setTab("hand");
    }
  }, [searchParams]);

  useEffect(() => {
    fetchState();
    if (!autoRefresh) return;
    const pollId = setInterval(fetchState, 4000);
    return () => clearInterval(pollId);
  }, [fetchState, autoRefresh]);

  async function handleSignOut() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setMenuOpen(false);
    showToast("Signed out of Admin view", "info");
    await fetchState();
  }

  async function copyLink(action: "checkin" | "checkout") {
    const url = `${window.location.origin}/?action=${action}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Copied ${action} link`, "success");
    } catch {
      showToast(url, "info");
    }
    setMenuOpen(false);
  }

  function handlePrintQr() {
    setTab("qr");
    setMenuOpen(false);
    setTimeout(() => window.print(), 150);
  }

  function slideToQr(mode: MobileMode) {
    setQrSlide(mode);
    const el = qrCarouselRef.current;
    if (!el) return;
    el.scrollTo({
      left: mode === "checkout" ? el.clientWidth : 0,
      behavior: "smooth",
    });
  }

  function handleQrScroll() {
    const el = qrCarouselRef.current;
    if (!el || el.clientWidth === 0) return;
    const isOut = el.scrollLeft / el.clientWidth >= 0.5;
    setQrSlide(isOut ? "checkout" : "checkin");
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

  async function handleCheckIn(e: React.FormEvent) {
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
          seat: selectedSeat,
          topic: topic.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckInError(data.error || "Check-in failed.");
        return;
      }

      const isStudy = data.visit.reason === "Just Studying";
      setPassData({
        id: data.visit.id,
        name: data.visit.name,
        course: data.visit.course,
        isStudy,
        handRaised: !isStudy,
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

  async function handleRaiseHandFromPass() {
    if (!passData) return;
    try {
      const res = await fetch("/api/raise-hand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: passData.id,
          course: passData.course,
          seat: selectedSeat,
          topic: topic.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not raise hand", "info");
        return;
      }
      setPassData({
        ...passData,
        isStudy: false,
        handRaised: true,
        queuePosition: data.queuePosition,
        estWaitMins: data.estWaitMins,
      });
      showToast("Hand raised! A tutor will be with you soon.", "success");
      await fetchState();
    } catch {
      showToast("Network error", "info");
    }
  }

  async function handleLowerHand(id: number, fromPass: boolean) {
    try {
      const res = await fetch("/api/raise-hand", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) return;
      if (fromPass && passData) {
        setPassData({ ...passData, isStudy: true, handRaised: false });
      } else {
        setHandPass(null);
      }
      showToast("Hand lowered — switched to Quiet Study", "info");
      await fetchState();
    } catch {
      showToast("Network error", "info");
    }
  }

  async function handleRaiseHandSubmit(e: React.FormEvent) {
    e.preventDefault();
    setHandError("");
    if (!handStudentId && !handName.trim()) {
      setHandError("Tap your name above or enter your first name.");
      return;
    }
    if (!handCourse) {
      setHandError("Please select the course you need help in.");
      return;
    }

    setSubmittingHand(true);
    try {
      const res = await fetch("/api/raise-hand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: handStudentId ?? undefined,
          name: handName.trim(),
          course: handCourse,
          seat: handSeat,
          topic: handTopic.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setHandError(data.error || "Could not raise hand.");
        return;
      }
      setHandPass({
        id: data.visit.id,
        name: data.visit.name,
        course: data.visit.course,
        queuePosition: data.queuePosition,
        estWaitMins: data.estWaitMins,
      });
      showToast(`Hand raised for ${data.visit.course}!`, "success");
      await fetchState();
    } catch {
      setHandError("Network error. Please try again.");
    } finally {
      setSubmittingHand(false);
    }
  }

  async function confirmCheckOut() {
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

  function resetCheckIn() {
    setName("");
    setENumber("");
    setSelectedCourse("");
    setSelectedReason("");
    setSelectedSeat("");
    setTopic("");
    setCheckInError("");
    setPassData(null);
  }

  const occupancy = labState?.occupancy ?? 0;
  const maxCapacity = labState?.maxCapacity ?? 40;
  const waitingCount = labState?.waitingCount ?? 0;
  const estWaitMins = labState?.estWaitMins ?? 0;
  const staff = labState?.staff ?? { gas: 3, si: 1 };
  const activeStudents = labState?.activeStudents ?? [];
  const tutors = labState?.tutors ?? [];
  const onDutyTutors = tutors.filter((t) => t.onDuty);

  const filteredActive = activeStudents.filter((v) => {
    const q = checkoutSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      v.name.toLowerCase().includes(q) ||
      v.eNumber.toLowerCase().includes(q) ||
      v.course.toLowerCase().includes(q)
    );
  });

  return (
    <>
      {/* Unified Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3">
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5 sm:gap-3">
            {/* Top Row: Brand + Mobile/Tablet Hamburger */}
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emu-green flex items-center justify-center text-white font-extrabold text-base sm:text-lg shadow-sm shrink-0">
                  E
                </div>
                <div className="min-w-0">
                  <h1 className="text-sm sm:text-lg font-bold text-slate-900 leading-tight truncate">
                    EMU Math Lab
                  </h1>
                  <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate">
                    411 Pray-Harrold • {occupancy}/{maxCapacity} seats •{" "}
                    {estWaitMins === 0 ? "No wait" : `~${estWaitMins}m wait`}
                  </p>
                </div>
              </div>

              {/* Mobile/Tablet Hamburger Button */}
              <div className="relative xl:hidden shrink-0">
                <button
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-label="Settings menu"
                  aria-expanded={menuOpen}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition"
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
                      d="M4 6h16M4 12h16M4 18h16"
                    />
                  </svg>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5 min-w-0">
              <nav
                role="tablist"
                aria-label="Math Lab Views"
                className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 w-full xl:w-auto overflow-x-auto no-scrollbar"
              >
                <button
                  role="tab"
                  aria-selected={tab === "qr"}
                  onClick={() => setTab("qr")}
                  className={`flex-1 xl:flex-none px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
                    tab === "qr"
                      ? "bg-emu-green text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  QR Station
                </button>
                <button
                  role="tab"
                  aria-selected={tab === "mobile"}
                  onClick={() => setTab("mobile")}
                  className={`flex-1 xl:flex-none px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
                    tab === "mobile"
                      ? "bg-emu-green text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Check In / Out
                </button>
                <button
                  role="tab"
                  aria-selected={tab === "hand"}
                  onClick={() => {
                    setTab("hand");
                    setHandPass(null);
                    setHandError("");
                  }}
                  className={`flex-1 xl:flex-none px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap flex items-center justify-center gap-1 ${
                    tab === "hand"
                      ? "bg-amber-500 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>✋</span> Raise Hand
                </button>
                <button
                  role="tab"
                  aria-selected={tab === "tutors"}
                  onClick={() => setTab("tutors")}
                  className={`flex-1 xl:flex-none px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
                    tab === "tutors"
                      ? "bg-emu-green text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Tutors &amp; Schedule
                </button>
                <button
                  role="tab"
                  aria-selected={tab === "admin"}
                  onClick={() => setTab("admin")}
                  className={`flex-1 xl:flex-none px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap flex items-center justify-center gap-1.5 ${
                    tab === "admin"
                      ? "bg-emu-green text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Admin &amp; Tutor View
                  <span className="px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 text-amber-800">
                    {waitingCount}
                  </span>
                </button>
              </nav>

              {/* Desktop Hamburger Button */}
              <div className="relative hidden xl:block shrink-0">
                <button
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-label="Settings menu"
                  aria-expanded={menuOpen}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition"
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
                      d="M4 6h16M4 12h16M4 18h16"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          {/* Settings Dropdown (positioned cleanly for all viewports) */}
          {menuOpen && (
            <div className="relative">
              <div
                className="fixed inset-0 z-40"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-[calc(100vw-1.5rem)] max-w-xs bg-white rounded-2xl shadow-xl border border-slate-200 p-4 z-50 space-y-4">
                    <div className="pb-3 border-b border-slate-100">
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Lab Info &amp; Hours
                      </div>
                      <div className="text-sm font-bold text-slate-900 mt-1">
                        411 Pray-Harrold Hall
                      </div>
                      <div className="text-xs text-slate-500">
                        Mon–Fri • 9:00 AM – 5:00 PM
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1.5">
                        Built by <span className="font-semibold text-slate-600">Yusuf Osuntuyi</span>
                      </div>
                    </div>

                    {/* Admin Session */}
                    <div className="pb-3 border-b border-slate-100 space-y-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Admin &amp; Tutor Session
                      </div>
                      {labState?.isAdmin ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
                            Signed In
                          </span>
                          <button
                            onClick={handleSignOut}
                            className="text-xs font-bold text-red-600 hover:underline"
                          >
                            Sign Out
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setTab("admin");
                            setMenuOpen(false);
                          }}
                          className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold text-center"
                        >
                          Admin Sign In
                        </button>
                      )}
                    </div>

                    {/* Preferences */}
                    <div className="pb-3 border-b border-slate-100">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-slate-800">
                            Live Auto-Refresh
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Sync every 4 seconds
                          </div>
                        </div>
                        <button
                          onClick={() => setAutoRefresh((v) => !v)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            autoRefresh
                              ? "bg-emu-light text-emu-green"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {autoRefresh ? "On" : "Off"}
                        </button>
                      </div>
                    </div>

                    {/* Quick Actions */}
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Quick Actions
                      </div>
                      <button
                        onClick={() => copyLink("checkin")}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        🔗 Copy Check-In Link
                      </button>
                      <button
                        onClick={() => copyLink("checkout")}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        🔗 Copy Check-Out Link
                      </button>
                      <button
                        onClick={handlePrintQr}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        🖨️ Print QR Station
                      </button>
                      {labState?.isAdmin && (
                        <a
                          href="/api/admin/export"
                          onClick={() => setMenuOpen(false)}
                          className="block w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 text-xs font-semibold text-emu-green"
                        >
                          📥 Export CSV Report
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}
        </div>
      </header>

      {/* Toasts */}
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

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8">
        {/* TAB 1: MOBILE CHECK-IN / CHECK-OUT */}
        {tab === "mobile" && (
          <div className="max-w-md mx-auto">
            <div className="bg-white rounded-[2rem] phone-shell overflow-hidden border border-slate-200">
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
                <form onSubmit={handleCheckIn} className="p-5 space-y-5">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        First Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          setCheckInError("");
                        }}
                        placeholder="e.g., Jordan"
                        className="w-full px-3.5 py-3 text-base sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emu-green outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        E-Number{" "}
                        <span className="font-normal text-slate-400">
                          (Optional)
                        </span>
                      </label>
                      <input
                        type="text"
                        value={eNumber}
                        onChange={(e) => setENumber(e.target.value)}
                        placeholder="E01234567"
                        className="w-full px-3.5 py-3 text-base sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emu-green outline-none uppercase"
                      />
                    </div>
                  </div>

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

                  {/* Optional Seat & Topic */}
                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Where are you sitting?{" "}
                        <span className="font-normal text-slate-400">
                          (Optional)
                        </span>
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {SEAT_ZONES.map((z) => (
                          <button
                            key={z}
                            type="button"
                            onClick={() =>
                              setSelectedSeat(selectedSeat === z ? "" : z)
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                              selectedSeat === z
                                ? "border-emu-green bg-emu-light text-emu-green"
                                : "border-slate-200 bg-slate-50 text-slate-600"
                            }`}
                          >
                            {z}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Topic / Question{" "}
                        <span className="font-normal text-slate-400">
                          (Optional)
                        </span>
                      </label>
                      <input
                        type="text"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder="e.g., Chain rule, Problem #4"
                        className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emu-green outline-none"
                      />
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
                      {passData.handRaised ? "✋ Hand Raised" : "Digital Pass Active"}
                    </span>
                    <h3 className="text-xl font-extrabold text-slate-900 mt-3">
                      {passData.isStudy
                        ? `Welcome, ${passData.name}!`
                        : `You're in line, ${passData.name}!`}
                    </h3>
                    <p className="text-sm text-slate-600 mt-1">
                      {passData.isStudy ? (
                        <>
                          Seat logged for <strong>{passData.course}</strong>{" "}
                          (Quiet Study).
                        </>
                      ) : (
                        <>
                          A tutor sees your request for{" "}
                          <strong>{passData.course}</strong>.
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
                    {passData.isStudy ? (
                      <button
                        onClick={handleRaiseHandFromPass}
                        className="tappable w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-sm"
                      >
                        ✋ Raise Hand for Help
                      </button>
                    ) : (
                      <button
                        onClick={() => handleLowerHand(passData.id, true)}
                        className="tappable w-full py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold text-xs border border-amber-200"
                      >
                        Lower Hand (Switch to Quiet Study)
                      </button>
                    )}

                    <button
                      onClick={() => {
                        const id = passData.id;
                        switchMobileMode("checkout");
                        setSelectedCheckoutId(id);
                      }}
                      className="tappable w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm"
                    >
                      Check Out Now
                    </button>
                    <button
                      onClick={resetCheckIn}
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
                      Search your E-Number/name or tap your name from the active
                      lab roster.
                    </p>
                  </div>

                  <div>
                    <input
                      type="text"
                      value={checkoutSearch}
                      onChange={(e) => setCheckoutSearch(e.target.value)}
                      placeholder="Search name, E-Number, or course..."
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emu-green outline-none"
                    />
                  </div>

                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {filteredActive.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl">
                        No matching active students found.
                      </div>
                    ) : (
                      filteredActive.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            setSelectedCheckoutId(v.id);
                            setCheckoutError("");
                          }}
                          className={`tappable w-full p-3 rounded-xl border-2 text-left flex items-center justify-between transition ${
                            selectedCheckoutId === v.id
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
                      ))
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
                          <span className="text-lg">{fb.icon}</span> {fb.label}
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
                    onClick={confirmCheckOut}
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
                      resetCheckIn();
                    }}
                    className="tappable w-full py-3 rounded-xl bg-emu-green text-white font-bold text-sm mt-2"
                  >
                    Done
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: RAISE HAND FOR HELP */}
        {tab === "hand" && (
          <div className="max-w-md mx-auto">
            <div className="bg-white rounded-[2rem] phone-shell overflow-hidden border border-slate-200">
              <div className="bg-amber-500 px-5 py-5 text-white">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider bg-white/20 px-2.5 py-1 rounded-full">
                    ✋ Live Tutor Help
                  </span>
                  <span className="text-xs font-semibold">
                    {onDutyTutors.length} tutors on duty
                  </span>
                </div>
                <h2 className="text-xl font-extrabold mt-3">
                  Raise Your Hand for Help
                </h2>
                <p className="text-xs text-amber-50 mt-1">
                  Already in the lab or just need a quick question answered? Let
                  a tutor know which class you need help with.
                </p>
              </div>

              {!handPass ? (
                <form onSubmit={handleRaiseHandSubmit} className="p-5 space-y-5">
                  {activeStudents.length > 0 && (
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Already Checked In? Tap Your Name
                      </label>
                      <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                        {activeStudents.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              if (handStudentId === s.id) {
                                setHandStudentId(null);
                              } else {
                                setHandStudentId(s.id);
                                setHandCourse(s.course);
                                setHandSeat(s.seat || "");
                                setHandError("");
                              }
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 transition ${
                              handStudentId === s.id
                                ? "border-amber-500 bg-amber-50 text-amber-900"
                                : "border-slate-200 bg-white text-slate-700"
                            }`}
                          >
                            {s.name} ({s.course})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {!handStudentId && (
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Or Enter Your First Name{" "}
                        <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={handName}
                        onChange={(e) => {
                          setHandName(e.target.value);
                          setHandError("");
                        }}
                        placeholder="e.g., Jordan"
                        className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-amber-500 outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Which Class Do You Need Help In?{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {COURSES.map((c) => (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => {
                            setHandCourse(c.code);
                            setHandError("");
                          }}
                          className={`tappable p-2.5 rounded-xl border-2 text-left ${
                            handCourse === c.code
                              ? "border-amber-500 bg-amber-50"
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

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Where Are You Sitting?{" "}
                      <span className="font-normal text-slate-400">
                        (Helps tutors find you)
                      </span>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {SEAT_ZONES.map((z) => (
                        <button
                          key={z}
                          type="button"
                          onClick={() => setHandSeat(handSeat === z ? "" : z)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                            handSeat === z
                              ? "border-amber-500 bg-amber-50 text-amber-900"
                              : "border-slate-200 bg-slate-50 text-slate-600"
                          }`}
                        >
                          {z}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      What Are You Stuck On?{" "}
                      <span className="font-normal text-slate-400">
                        (Optional)
                      </span>
                    </label>
                    <input
                      type="text"
                      value={handTopic}
                      onChange={(e) => setHandTopic(e.target.value)}
                      placeholder="e.g., Integration by parts, Problem 7"
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-amber-500 outline-none"
                    />
                  </div>

                  {handError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                      {handError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submittingHand}
                    className="tappable w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-white font-bold text-sm shadow-md"
                  >
                    {submittingHand
                      ? "Sending Request..."
                      : "✋ Raise Hand for Help"}
                  </button>
                </form>
              ) : (
                <div className="p-6 text-center space-y-5">
                  <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto text-3xl">
                    ✋
                  </div>
                  <div>
                    <h3 className="text-xl font-extrabold text-slate-900">
                      Your hand is raised, {handPass.name}!
                    </h3>
                    <p className="text-sm text-slate-600 mt-1">
                      Tutors have been notified that you need help with{" "}
                      <strong>{handPass.course}</strong>.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">
                        Queue Position
                      </div>
                      <div className="text-2xl font-extrabold text-amber-600 mt-0.5">
                        #{handPass.queuePosition}
                      </div>
                    </div>
                    <div className="border-l border-slate-200">
                      <div className="text-[11px] font-bold uppercase text-slate-400">
                        Est. Wait
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 mt-0.5">
                        ~{handPass.estWaitMins} mins
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    <button
                      onClick={() => handleLowerHand(handPass.id, false)}
                      className="tappable w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs"
                    >
                      Lower Hand (I figured it out)
                    </button>
                    <button
                      onClick={() => {
                        setHandPass(null);
                        setHandStudentId(null);
                        setHandName("");
                        setHandTopic("");
                      }}
                      className="tappable w-full py-2.5 rounded-xl bg-emu-green text-white font-bold text-xs"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: TUTORS & WEEKLY SCHEDULE (Read-only for students) */}
        {tab === "tutors" && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-2xl font-extrabold text-slate-900">
                  Math Lab Tutors &amp; Weekly Schedule
                </h2>
                <p className="text-sm text-slate-600">
                  See who is on duty today, their math specialties, and weekly
                  drop-in hours at 411 Pray-Harrold.
                </p>
              </div>
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emu-light text-emu-green text-xs font-bold self-start">
                <span className="w-2 h-2 rounded-full bg-emu-green animate-pulse-soft" />
                {onDutyTutors.length} On Duty Now
              </span>
            </div>

            {/* Tutor Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {tutors.map((t) => (
                <div
                  key={t.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700">
                        {t.role}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          t.onDuty
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {t.onDuty ? "On Duty" : "Off Duty"}
                      </span>
                    </div>
                    <h3 className="font-bold text-slate-900 text-base">
                      {t.name}
                    </h3>
                    <p className="text-xs text-emu-green font-semibold mt-1">
                      {t.specialty}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Weekly Calendar (Cards on mobile, Table on tablet/desktop) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70">
                <h3 className="font-bold text-slate-900 text-sm">
                  Weekly Tutoring Calendar (Mon – Fri)
                </h3>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-slate-100">
                {tutors.map((t) => (
                  <div key={t.id} className="p-4 space-y-2.5">
                    <div>
                      <div className="font-bold text-slate-900 text-sm">
                        {t.name}{" "}
                        <span className="text-xs font-normal text-slate-400">
                          ({t.role})
                        </span>
                      </div>
                      <div className="text-xs text-emu-green font-medium">
                        {t.specialty}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {WEEKDAYS.map((d) => (
                        <div
                          key={d}
                          className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100"
                        >
                          <span className="font-bold text-slate-500">{d}</span>
                          <span
                            className={
                              t.schedule[d] === "Off"
                                ? "text-slate-300"
                                : "text-slate-800 font-semibold"
                            }
                          >
                            {t.schedule[d]}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Tablet / Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-5 py-3 font-bold">Tutor</th>
                      <th className="px-4 py-3 font-bold">Specialty</th>
                      {WEEKDAYS.map((d) => (
                        <th key={d} className="px-4 py-3 font-bold">
                          {d}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tutors.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-semibold text-slate-900 whitespace-nowrap">
                          {t.name}
                          <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                            ({t.role})
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-emu-green font-medium">
                          {t.specialty}
                        </td>
                        {WEEKDAYS.map((d) => (
                          <td
                            key={d}
                            className={`px-4 py-3 text-xs whitespace-nowrap ${
                              t.schedule[d] === "Off"
                                ? "text-slate-300"
                                : "text-slate-700 font-medium"
                            }`}
                          >
                            {t.schedule[d]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: QR STATION */}
        {tab === "qr" && (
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

            {/* Mobile & Tablet (< lg): Single Swipeable QR Box */}
            <div className="lg:hidden max-w-md mx-auto bg-white rounded-3xl border-2 border-slate-200 shadow-sm overflow-hidden">
              {/* Sliding Segmented Toggle */}
              <div className="p-4 pb-0">
                <div className="relative grid grid-cols-2 bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <div
                    className={`absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-lg transition-transform duration-200 shadow-sm ${
                      qrSlide === "checkout"
                        ? "translate-x-full bg-slate-900"
                        : "translate-x-0 bg-emu-green"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => slideToQr("checkin")}
                    className={`relative z-10 py-2 rounded-lg text-xs font-bold transition-colors ${
                      qrSlide === "checkin" ? "text-white" : "text-slate-600"
                    }`}
                  >
                    Check In
                  </button>
                  <button
                    type="button"
                    onClick={() => slideToQr("checkout")}
                    className={`relative z-10 py-2 rounded-lg text-xs font-bold transition-colors ${
                      qrSlide === "checkout" ? "text-white" : "text-slate-600"
                    }`}
                  >
                    Check Out
                  </button>
                </div>
              </div>

              {/* Horizontal Scroll-Snap Carousel */}
              <div
                ref={qrCarouselRef}
                onScroll={handleQrScroll}
                className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar scroll-smooth"
              >
                {/* Slide 1: Check In (Default) */}
                <div className="w-full shrink-0 snap-center p-6 flex flex-col items-center text-center">
                  <div className="px-4 py-1.5 rounded-full bg-emu-green text-white text-xs font-bold uppercase tracking-wider mb-4">
                    Step 1: Arriving
                  </div>
                  <h3 className="text-2xl font-extrabold text-slate-900">
                    Check In
                  </h3>
                  <p className="text-sm text-slate-500 mt-1 mb-5">
                    Join the tutor waitlist or log a quiet study seat.
                  </p>

                  <QrCodeBox action="checkin" color="#006633" />

                  <button
                    onClick={() => {
                      setTab("mobile");
                      switchMobileMode("checkin");
                    }}
                    className="tappable w-full py-3.5 px-5 rounded-2xl bg-emu-green hover:bg-emu-dark text-white font-bold text-sm shadow-sm"
                  >
                    Open Check-In Form
                  </button>
                </div>

                {/* Slide 2: Check Out */}
                <div className="w-full shrink-0 snap-center p-6 flex flex-col items-center text-center">
                  <div className="px-4 py-1.5 rounded-full bg-slate-900 text-white text-xs font-bold uppercase tracking-wider mb-4">
                    Step 2: Leaving
                  </div>
                  <h3 className="text-2xl font-extrabold text-slate-900">
                    Check Out
                  </h3>
                  <p className="text-sm text-slate-500 mt-1 mb-5">
                    Free up your seat &amp; share optional 1-tap feedback.
                  </p>

                  <QrCodeBox action="checkout" color="#0f172a" />

                  <button
                    onClick={() => {
                      setTab("mobile");
                      switchMobileMode("checkout");
                    }}
                    className="tappable w-full py-3.5 px-5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow-sm"
                  >
                    Open Check-Out Form
                  </button>
                </div>
              </div>

              {/* Swipe Hint & Dots */}
              <div className="pb-4 px-6 flex items-center justify-between text-[11px] text-slate-400 font-medium">
                <span>
                  {qrSlide === "checkin"
                    ? "Slide right for Check Out →"
                    : "← Slide left for Check In"}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Check In QR"
                    onClick={() => slideToQr("checkin")}
                    className={`h-2 rounded-full transition-all ${
                      qrSlide === "checkin"
                        ? "w-5 bg-emu-green"
                        : "w-2 bg-slate-300"
                    }`}
                  />
                  <button
                    type="button"
                    aria-label="Check Out QR"
                    onClick={() => slideToQr("checkout")}
                    className={`h-2 rounded-full transition-all ${
                      qrSlide === "checkout"
                        ? "w-5 bg-slate-900"
                        : "w-2 bg-slate-300"
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* Desktop (lg+): Two Side-by-Side QR Boxes */}
            <div className="hidden lg:grid lg:grid-cols-2 gap-6 max-w-4xl mx-auto">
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

                <button
                  onClick={() => {
                    setTab("mobile");
                    switchMobileMode("checkin");
                  }}
                  className="tappable w-full py-3.5 px-5 rounded-2xl bg-emu-green hover:bg-emu-dark text-white font-bold text-sm shadow-sm"
                >
                  Open Check-In Form
                </button>
              </div>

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

                <button
                  onClick={() => {
                    setTab("mobile");
                    switchMobileMode("checkout");
                  }}
                  className="tappable w-full py-3.5 px-5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow-sm"
                >
                  Open Check-Out Form
                </button>
              </div>
            </div>

            <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
              <span className="text-slate-600">
                Occupancy:{" "}
                <strong className="text-slate-900">
                  {occupancy} / {maxCapacity} seats
                </strong>
              </span>
              <span className="text-slate-600">
                Est. Wait:{" "}
                <strong className="text-emu-green">
                  {estWaitMins === 0 ? "No wait" : `~${estWaitMins} mins`}
                </strong>
              </span>
              <span className="text-slate-600">
                Active Staff:{" "}
                <strong className="text-slate-900">
                  {staff.gas} GAs, {staff.si} SI
                </strong>
              </span>
            </div>
          </section>
        )}
        {/* TAB 5: ADMIN & TUTOR VIEW (Passcode Protected) */}
        {tab === "admin" && <AdminPortal embedded onAuthChange={fetchState} />}
      </main>

      <footer className="py-6 px-4 text-center text-xs text-slate-400 space-y-1">
        <div>EMU College of Arts &amp; Sciences Math Lab • 411 Pray-Harrold Hall</div>
        <div className="text-[11px] text-slate-400/90">
          Designed &amp; built by <span className="font-semibold text-slate-600">Yusuf Osuntuyi</span> • &copy; {new Date().getFullYear()}
        </div>
      </footer>
    </>
  );
}
