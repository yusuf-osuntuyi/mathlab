"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicLabState, Tutor, Visit, Weekday } from "@/lib/types";
import { COURSES, REASONS, WEEKDAYS, formatClock, formatDuration } from "@/lib/constants";
import TrafficChart from "./TrafficChart";

type AdminSubTab = "waitlist" | "roster";

const EMPTY_SCHEDULE: Record<Weekday, string> = {
  Mon: "9 AM – 1 PM",
  Tue: "9 AM – 1 PM",
  Wed: "9 AM – 1 PM",
  Thu: "9 AM – 1 PM",
  Fri: "Off",
};

export default function AdminPortal({
  embedded = false,
  onAuthChange,
}: {
  embedded?: boolean;
  onAuthChange?: () => void;
}) {
  const [labState, setLabState] = useState<PublicLabState | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>("waitlist");
  const [courseFilter, setCourseFilter] = useState<string>("All");

  // PIN Auth
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [unlocking, setUnlocking] = useState(false);

  // Staff Modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);

  // Tutor Editor Modal
  const [tutorModalOpen, setTutorModalOpen] = useState(false);
  const [editingTutor, setEditingTutor] = useState<{
    id?: number;
    name: string;
    role: "GA" | "SI Leader";
    specialty: string;
    onDuty: boolean;
    schedule: Record<Weekday, string>;
  }>({
    name: "",
    role: "GA",
    specialty: "",
    onDuty: true,
    schedule: { ...EMPTY_SCHEDULE },
  });
  const [tutorError, setTutorError] = useState("");
  const [savingTutor, setSavingTutor] = useState(false);

  // Edit Completed Visit Modal
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [editingVisit, setEditingVisit] = useState<{
    id: number;
    name: string;
    eNumber: string;
    course: string;
    reason: string;
    feedback: string;
  } | null>(null);
  const [visitError, setVisitError] = useState("");
  const [savingVisit, setSavingVisit] = useState(false);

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
      console.error("Failed to fetch admin state:", err);
    }
  }, []);

  useEffect(() => {
    fetchState();
    const pollId = setInterval(fetchState, 4000);
    return () => clearInterval(pollId);
  }, [fetchState]);

  useEffect(() => {
    const tickId = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tickId);
  }, []);

  async function handleUnlock(e: React.FormEvent) {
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
      showToast("Signed in to Admin & Tutor View", "success");
      await fetchState();
      onAuthChange?.();
    } catch {
      setPinError("Failed to verify passcode.");
    } finally {
      setUnlocking(false);
    }
  }

  async function handleLock() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    showToast("Signed out of Admin view", "info");
    await fetchState();
    onAuthChange?.();
  }

  async function handleAdminAction(
    payload:
      | { action: "claim" | "done" | "manual-checkout" | "delete-visit"; id: number }
      | { action: "adjust-staff"; role: "gas" | "si"; delta: number },
    toastMsg?: string
  ) {
    // Invalidate any in-flight background poll so stale state cannot overwrite this mutation
    fetchSeqRef.current += 1;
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
        showToast(toastMsg, payload.action === "done" ? "success" : "info");
      }
      await fetchState();
    } catch {
      showToast("Network error", "info");
    }
  }

  function openNewTutorModal() {
    setEditingTutor({
      name: "",
      role: "GA",
      specialty: "",
      onDuty: true,
      schedule: { ...EMPTY_SCHEDULE },
    });
    setTutorError("");
    setTutorModalOpen(true);
  }

  function openEditTutorModal(t: Tutor) {
    setEditingTutor({
      id: t.id,
      name: t.name,
      role: t.role,
      specialty: t.specialty,
      onDuty: t.onDuty,
      schedule: { ...t.schedule },
    });
    setTutorError("");
    setTutorModalOpen(true);
  }

  async function handleSaveTutor(e: React.FormEvent) {
    e.preventDefault();
    setTutorError("");
    if (!editingTutor.name.trim()) {
      setTutorError("Tutor name is required.");
      return;
    }
    if (!editingTutor.specialty.trim()) {
      setTutorError("Specialty is required.");
      return;
    }
    setSavingTutor(true);
    try {
      const res = await fetch("/api/admin/tutors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingTutor),
      });
      const data = await res.json();
      if (!res.ok) {
        setTutorError(data.error || "Failed to save tutor.");
        return;
      }
      setTutorModalOpen(false);
      showToast(`Saved ${data.tutor.name}`, "success");
      await fetchState();
    } catch {
      setTutorError("Network error.");
    } finally {
      setSavingTutor(false);
    }
  }

  async function toggleTutorOnDuty(t: Tutor) {
    await fetch("/api/admin/tutors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...t, onDuty: !t.onDuty }),
    });
    showToast(`${t.name} marked ${!t.onDuty ? "On Duty" : "Off Duty"}`, "info");
    await fetchState();
  }

  async function handleDeleteTutor(t: Tutor) {
    await fetch("/api/admin/tutors", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: t.id }),
    });
    showToast(`Removed ${t.name}`, "info");
    await fetchState();
  }

  function openEditVisitModal(v: Visit) {
    setEditingVisit({
      id: v.id,
      name: v.name,
      eNumber: v.eNumber,
      course: v.course,
      reason: v.reason,
      feedback: v.feedback || "",
    });
    setVisitError("");
    setVisitModalOpen(true);
  }

  async function handleSaveVisit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingVisit) return;
    setVisitError("");
    if (!editingVisit.name.trim()) {
      setVisitError("Student name is required.");
      return;
    }
    setSavingVisit(true);
    try {
      const res = await fetch("/api/admin/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "edit-visit", ...editingVisit }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVisitError(data.error || "Failed to update visit.");
        return;
      }
      setVisitModalOpen(false);
      showToast(`Updated visit for ${editingVisit.name}`, "success");
      await fetchState();
    } catch {
      setVisitError("Network error.");
    } finally {
      setSavingVisit(false);
    }
  }

  const occupancy = labState?.occupancy ?? 0;
  const maxCapacity = labState?.maxCapacity ?? 40;
  const waitingCount = labState?.waitingCount ?? 0;
  const raisedHandsCount = labState?.raisedHandsCount ?? 0;
  const inSessionCount = labState?.inSessionCount ?? 0;
  const avgWaitMins = labState?.avgWaitMins ?? 0;
  const staff = labState?.staff ?? { gas: 3, si: 1 };
  const staffStr = `${staff.gas} GA${staff.gas === 1 ? "" : "s"}, ${staff.si} SI`;
  const occPct = Math.round((occupancy / maxCapacity) * 100);
  const occColor =
    occPct >= 95 ? "bg-red-500" : occPct >= 80 ? "bg-amber-500" : "bg-emu-green";
  const dotColor =
    occPct >= 95
      ? "bg-red-500"
      : occPct >= 80
      ? "bg-amber-500"
      : "bg-emerald-500";

  const visits = labState?.visits ?? [];
  const tutors = labState?.tutors ?? [];
  const courseCounts = labState?.courseCounts ?? {};

  const waiting = visits.filter((v) => v.status === "Waiting");
  const inSession = visits.filter((v) => v.status === "In Session");
  const active = visits.filter((v) => v.status !== "Completed");
  const completed = visits
    .filter((v) => v.status === "Completed")
    .slice()
    .reverse();

  const waitlistFiltered = [...waiting, ...inSession].filter(
    (v) => courseFilter === "All" || v.course === courseFilter
  );

  return (
    <>
      {!embedded && (
        <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center text-white font-extrabold text-lg shadow-sm shrink-0">
                E
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  EMU Math Lab — Admin &amp; Tutor Portal
                </h1>
                <p className="text-xs text-slate-500 font-medium">
                  411 Pray-Harrold Hall • Coordinator &amp; Tutor Desk
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <a
                href="/"
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50"
              >
                Student Site ↗
              </a>
              {labState?.isAdmin && (
                <button
                  onClick={handleLock}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                >
                  Lock
                </button>
              )}
            </div>
          </div>
        </header>
      )}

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
                ✕
              </button>
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <div className="font-bold text-slate-900 text-sm">
                    Graduate Assistants (GAs)
                  </div>
                  <div className="text-xs text-slate-500">Drop-in desks</div>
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
                    className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-bold"
                  >
                    -
                  </button>
                  <span className="w-5 text-center font-extrabold">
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
                    className="w-8 h-8 rounded-lg bg-emu-green text-white font-bold"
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
                    className="w-8 h-8 rounded-lg bg-white border border-slate-300 font-bold"
                  >
                    -
                  </button>
                  <span className="w-5 text-center font-extrabold">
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
                    className="w-8 h-8 rounded-lg bg-emu-green text-white font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
            <button
              onClick={() => setStaffModalOpen(false)}
              className="mt-6 w-full py-2.5 rounded-xl bg-slate-900 text-white font-bold text-sm"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Tutor Add/Edit Modal */}
      {tutorModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-5 sm:p-6 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">
                {editingTutor.id ? "Edit Tutor" : "Add Tutor"}
              </h3>
              <button
                onClick={() => setTutorModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveTutor} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={editingTutor.name}
                  onChange={(e) =>
                    setEditingTutor({ ...editingTutor, name: e.target.value })
                  }
                  placeholder="e.g., Alex Rivera"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    Role
                  </label>
                  <select
                    value={editingTutor.role}
                    onChange={(e) =>
                      setEditingTutor({
                        ...editingTutor,
                        role: e.target.value === "SI Leader" ? "SI Leader" : "GA",
                      })
                    }
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50 outline-none"
                  >
                    <option value="GA">GA</option>
                    <option value="SI Leader">SI Leader</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 pb-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingTutor.onDuty}
                      onChange={(e) =>
                        setEditingTutor({
                          ...editingTutor,
                          onDuty: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-emu-green"
                    />
                    On Duty Now
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Specialty / Courses
                </label>
                <input
                  type="text"
                  value={editingTutor.specialty}
                  onChange={(e) =>
                    setEditingTutor({
                      ...editingTutor,
                      specialty: e.target.value,
                    })
                  }
                  placeholder="e.g., MATH 120, Calc II, Stats"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-2">
                  Weekly Schedule (Mon – Fri)
                </label>
                <div className="space-y-2">
                  {WEEKDAYS.map((day) => (
                    <div key={day} className="flex items-center gap-3">
                      <span className="w-10 text-xs font-bold text-slate-600">
                        {day}
                      </span>
                      <input
                        type="text"
                        value={editingTutor.schedule[day]}
                        onChange={(e) =>
                          setEditingTutor({
                            ...editingTutor,
                            schedule: {
                              ...editingTutor.schedule,
                              [day]: e.target.value,
                            },
                          })
                        }
                        placeholder="e.g., 10 AM – 2 PM or Off"
                        className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 bg-slate-50 focus:bg-white outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {tutorError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                  {tutorError}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTutorModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTutor}
                  className="flex-1 py-2.5 rounded-xl bg-emu-green hover:bg-emu-dark text-white font-bold text-sm"
                >
                  {savingTutor ? "Saving..." : "Save Tutor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Completed Visit Modal */}
      {visitModalOpen && editingVisit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-5 sm:p-6 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">
                Edit Completed Visit
              </h3>
              <button
                onClick={() => setVisitModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveVisit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    Student Name
                  </label>
                  <input
                    type="text"
                    value={editingVisit.name}
                    onChange={(e) =>
                      setEditingVisit({ ...editingVisit, name: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    E-Number
                  </label>
                  <input
                    type="text"
                    value={editingVisit.eNumber}
                    onChange={(e) =>
                      setEditingVisit({
                        ...editingVisit,
                        eNumber: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white outline-none uppercase"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    Course
                  </label>
                  <select
                    value={editingVisit.course}
                    onChange={(e) =>
                      setEditingVisit({
                        ...editingVisit,
                        course: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-slate-50 outline-none"
                  >
                    {COURSES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                    Reason
                  </label>
                  <select
                    value={editingVisit.reason}
                    onChange={(e) =>
                      setEditingVisit({
                        ...editingVisit,
                        reason: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-slate-50 outline-none"
                  >
                    {REASONS.map((r) => (
                      <option key={r.label} value={r.label}>
                        {r.label}
                      </option>
                    ))}
                    <option value="Hand Raised">Hand Raised</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Feedback / Note
                </label>
                <input
                  type="text"
                  value={editingVisit.feedback}
                  onChange={(e) =>
                    setEditingVisit({
                      ...editingVisit,
                      feedback: e.target.value,
                    })
                  }
                  placeholder="e.g., Helpful"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white outline-none"
                />
              </div>
              {visitError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                  {visitError}
                </div>
              )}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVisitModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingVisit}
                  className="flex-1 py-2.5 rounded-xl bg-emu-green hover:bg-emu-dark text-white font-bold text-sm"
                >
                  {savingVisit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <main className={embedded ? "space-y-6" : "flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8"}>
        {!labState?.isAdmin ? (
          <div className="max-w-sm mx-auto bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 text-center mt-8">
            <div className="w-12 h-12 rounded-2xl bg-emu-light text-emu-green flex items-center justify-center mx-auto mb-4 text-xl">
              🔒
            </div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Tutor &amp; Coordinator Sign-In
            </h2>
            <p className="text-xs text-slate-500 mt-1 mb-5">
              Enter the Math Lab passcode to view raised hands, manage the
              waitlist, and edit tutor schedules.
            </p>
            <form onSubmit={handleUnlock} className="space-y-3">
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError("");
                }}
                placeholder="Enter passcode"
                className="w-full px-4 py-3 text-center text-base sm:text-sm font-mono tracking-widest rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emu-green outline-none"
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
                {unlocking ? "Verifying..." : "Unlock Admin & Tutor View"}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {embedded && (
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500 font-medium">
                  Synced live with database • Auto-refreshes every 4s
                </p>
                <button
                  onClick={handleLock}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                >
                  Sign Out
                </button>
              </div>
            )}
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
                    Waiting / Hands Raised
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                    ✋ {raisedHandsCount} raised
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-slate-900">
                    {waitingCount}
                  </span>
                  <span className="text-sm font-medium text-slate-500">
                    waiting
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

            {/* Course Demand Summary */}
            {Object.keys(courseCounts).length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-5 py-3.5 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold uppercase tracking-wider text-slate-400 mr-1">
                  Today&apos;s Course Demand:
                </span>
                {Object.entries(courseCounts).map(([course, count]) => (
                  <span
                    key={course}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold"
                  >
                    {course}: <strong className="text-emu-green">{count}</strong>
                  </span>
                ))}
              </div>
            )}

            {/* Waitlist + Traffic Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                <div className="px-4 sm:px-5 pt-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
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
                        {waiting.length}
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
                        {active.length}
                      </span>
                    </button>
                  </div>

                  {adminSubTab === "waitlist" && (
                    <select
                      value={courseFilter}
                      onChange={(e) => setCourseFilter(e.target.value)}
                      className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 mb-1"
                    >
                      <option value="All">All Courses</option>
                      {COURSES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {adminSubTab === "waitlist" && (
                  <div className="divide-y divide-slate-100 flex-1">
                    {waitlistFiltered.length === 0 ? (
                      <div className="p-10 text-center text-sm text-slate-400">
                        No students waiting for this filter.
                      </div>
                    ) : (
                      waitlistFiltered.map((v, idx) => {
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
                              v.handRaised && isWaiting
                                ? "bg-amber-50/50"
                                : isWaiting
                                ? "hover:bg-slate-50"
                                : "bg-emerald-50/40"
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div
                                className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 ${
                                  v.handRaised && isWaiting
                                    ? "bg-amber-500 text-white"
                                    : isWaiting
                                    ? "bg-slate-100 text-slate-700"
                                    : "bg-emu-green text-white"
                                }`}
                              >
                                {v.handRaised && isWaiting
                                  ? "✋"
                                  : isWaiting
                                  ? `#${idx + 1}`
                                  : "✓"}
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-slate-900">
                                    {v.name}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emu-light text-emu-green">
                                    {v.course}
                                  </span>
                                  {v.handRaised && isWaiting && (
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
                                      Hand Raised
                                    </span>
                                  )}
                                  {v.seat && (
                                    <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-600">
                                      📍 {v.seat}
                                    </span>
                                  )}
                                  {!isWaiting && (
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                                      In Session
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-500 mt-1">
                                  {v.reason}
                                  {v.topic ? ` • "${v.topic}"` : ""} • In at{" "}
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
                    {active.length === 0 ? (
                      <div className="p-10 text-center text-sm text-slate-400">
                        No students currently checked in.
                      </div>
                    ) : (
                      active.map((v) => (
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
                              {v.seat && (
                                <span className="text-xs text-slate-500">
                                  📍 {v.seat}
                                </span>
                              )}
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
                            className="tappable px-3 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-900 hover:text-white text-slate-700 text-xs font-bold self-start sm:self-auto whitespace-nowrap"
                          >
                            Manual Check-Out
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Hourly Traffic Chart */}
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
              </div>
            </div>

            {/* Editable Tutor Roster & Weekly Calendar */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/70">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    Tutor Roster, Specialties &amp; Weekly Calendar
                  </h3>
                  <p className="text-xs text-slate-500">
                    Changes here immediately update the Student Tutors &amp;
                    Schedule tab.
                  </p>
                </div>
                <button
                  onClick={openNewTutorModal}
                  className="tappable px-4 py-2 rounded-xl bg-emu-green hover:bg-emu-dark text-white text-xs font-bold shadow-sm shrink-0"
                >
                  + Add Tutor
                </button>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-slate-100">
                {tutors.map((t) => (
                  <div key={t.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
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
                      <button
                        onClick={() => toggleTutorOnDuty(t)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                          t.onDuty
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {t.onDuty ? "On Duty" : "Off Duty"}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-xs">
                      {WEEKDAYS.map((d) => (
                        <div
                          key={d}
                          className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-100"
                        >
                          <span className="font-bold text-slate-500">{d}</span>
                          <span
                            className={
                              t.schedule[d] === "Off"
                                ? "text-slate-300"
                                : "text-slate-700"
                            }
                          >
                            {t.schedule[d]}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-end gap-4 pt-1">
                      <button
                        onClick={() => openEditTutorModal(t)}
                        className="text-xs font-bold text-emu-green hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDeleteTutor(t)}
                        className="text-xs font-bold text-red-600 hover:underline"
                      >
                        Remove
                      </button>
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
                      <th className="px-4 py-3 font-bold">Status</th>
                      {WEEKDAYS.map((d) => (
                        <th key={d} className="px-3 py-3 font-bold">
                          {d}
                        </th>
                      ))}
                      <th className="px-5 py-3 font-bold text-right">
                        Actions
                      </th>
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
                        <td className="px-4 py-3">
                          <button
                            onClick={() => toggleTutorOnDuty(t)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                              t.onDuty
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {t.onDuty ? "On Duty" : "Off Duty"}
                          </button>
                        </td>
                        {WEEKDAYS.map((d) => (
                          <td
                            key={d}
                            className={`px-3 py-3 text-xs whitespace-nowrap ${
                              t.schedule[d] === "Off"
                                ? "text-slate-300"
                                : "text-slate-700"
                            }`}
                          >
                            {t.schedule[d]}
                          </td>
                        ))}
                        <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                          <button
                            onClick={() => openEditTutorModal(t)}
                            className="text-xs font-bold text-emu-green hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeleteTutor(t)}
                            className="text-xs font-bold text-red-600 hover:underline"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Completed Visits Log + CSV Export */}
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
                  onClick={() => showToast("Downloading CSV report...", "success")}
                  className="tappable px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm shrink-0"
                >
                  Export CSV Report
                </a>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-slate-100">
                {completed.length === 0 ? (
                  <div className="p-6 text-center text-slate-400 text-xs">
                    No completed visits logged yet.
                  </div>
                ) : (
                  completed.slice(0, 20).map((v) => {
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
                      <div key={v.id} className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-slate-900 text-sm">
                              {v.name}
                            </span>
                            <span className="ml-1.5 text-xs text-slate-400">
                              {v.eNumber}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-emu-light text-emu-green text-xs font-bold">
                            {v.course}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600">
                          {v.reason} • {durMins}m total •{" "}
                          {v.reason === "Just Studying"
                            ? "No wait"
                            : `${waitMins}m wait`}{" "}
                          • {v.feedback || "—"}
                        </div>
                        <div className="flex justify-end gap-4 pt-1">
                          <button
                            onClick={() => openEditVisitModal(v)}
                            className="text-xs font-bold text-emu-green hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() =>
                              handleAdminAction(
                                { action: "delete-visit", id: v.id },
                                `Removed ${v.name}'s visit`
                              )
                            }
                            className="text-xs font-bold text-red-600 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Tablet / Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-5 py-3 font-bold">Student</th>
                      <th className="px-4 py-3 font-bold">Course</th>
                      <th className="px-4 py-3 font-bold">Reason</th>
                      <th className="px-4 py-3 font-bold">Duration</th>
                      <th className="px-4 py-3 font-bold">Wait Time</th>
                      <th className="px-4 py-3 font-bold">Feedback</th>
                      <th className="px-5 py-3 font-bold text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {completed.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-5 py-6 text-center text-slate-400 text-xs"
                        >
                          No completed visits logged yet.
                        </td>
                      </tr>
                    ) : (
                      completed.slice(0, 20).map((v) => {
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
                              <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                                {v.eNumber}
                              </span>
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
                            <td className="px-4 py-3 text-xs font-semibold text-slate-600">
                              {v.feedback || "—"}
                            </td>
                            <td className="px-5 py-3 text-right whitespace-nowrap space-x-2">
                              <button
                                onClick={() => openEditVisitModal(v)}
                                className="text-xs font-bold text-emu-green hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() =>
                                  handleAdminAction(
                                    { action: "delete-visit", id: v.id },
                                    `Removed ${v.name}'s visit`
                                  )
                                }
                                className="text-xs font-bold text-red-600 hover:underline"
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
