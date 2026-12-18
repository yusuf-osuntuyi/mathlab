import fs from "fs";
import path from "path";
import { get as blobGet, put as blobPut } from "@vercel/blob";
import { Pool } from "pg";
import type { PublicLabState, StaffState, Tutor, Visit, VisitStatus, Weekday } from "./types";

export const MAX_CAPACITY = 40;
export const WEEKDAYS: Weekday[] = ["Mon", "Tue", "Wed", "Thu", "Fri"];
export const HOURLY_LABELS = [
  "9 AM",
  "10 AM",
  "11 AM",
  "12 PM",
  "1 PM",
  "2 PM",
  "3 PM",
  "4 PM",
  "5 PM",
];
export const SEMESTER_AVG = [7, 14, 21, 23, 20, 16, 11, 8, 6];

interface LocalStore {
  nextId: number;
  nextTutorId: number;
  staff: StaffState;
  visits: Visit[];
  tutors: Tutor[];
}

function getConnectionString(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || undefined;
}

let pool: Pool | null = null;
let pgInitialized = false;

function getPool(): Pool {
  if (!pool) {
    const conn = getConnectionString();
    const isLocal = conn?.includes("localhost") || conn?.includes("127.0.0.1");
    pool = new Pool({
      connectionString: conn,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
  }
  return pool;
}

function createInitialSeedVisits(): Visit[] {
  const now = Date.now();
  return [
    {
      id: 1,
      name: "Maya",
      eNumber: "E01948211",
      course: "MATH 104",
      reason: "Homework Question",
      status: "Waiting",
      handRaised: true,
      seat: "Front Tables",
      topic: "Factoring quadratics",
      checkInTime: new Date(now - 8 * 60000 - 15000).toISOString(),
      claimedAt: null,
      checkOutTime: null,
      feedback: "",
    },
    {
      id: 2,
      name: "Liam",
      eNumber: "E02104439",
      course: "MATH 105",
      reason: "Exam Prep",
      status: "Waiting",
      handRaised: false,
      seat: "Middle",
      topic: "Logarithmic equations",
      checkInTime: new Date(now - 5 * 60000 - 40000).toISOString(),
      claimedAt: null,
      checkOutTime: null,
      feedback: "",
    },
    {
      id: 3,
      name: "Sophia",
      eNumber: "E01887205",
      course: "STAT 285",
      reason: "Homework Question",
      status: "Waiting",
      handRaised: true,
      seat: "Window",
      topic: "Confidence intervals",
      checkInTime: new Date(now - 4 * 60000 - 10000).toISOString(),
      claimedAt: null,
      checkOutTime: null,
      feedback: "",
    },
    {
      id: 4,
      name: "Noah",
      eNumber: "E02291003",
      course: "MATH 120",
      reason: "Exam Prep",
      status: "Waiting",
      handRaised: false,
      seat: "Back",
      topic: "Chain rule",
      checkInTime: new Date(now - 2 * 60000 - 25000).toISOString(),
      claimedAt: null,
      checkOutTime: null,
      feedback: "",
    },
    {
      id: 5,
      name: "Ethan",
      eNumber: "E01723091",
      course: "MATH 110",
      reason: "Just Studying",
      status: "Studying",
      handRaised: false,
      seat: "Quiet Corner",
      topic: "",
      checkInTime: new Date(now - 34 * 60000).toISOString(),
      claimedAt: null,
      checkOutTime: null,
      feedback: "",
    },
    {
      id: 6,
      name: "Ava",
      eNumber: "E02011842",
      course: "MATH 120",
      reason: "Homework Question",
      status: "In Session",
      handRaised: false,
      seat: "Front Tables",
      topic: "Related rates",
      checkInTime: new Date(now - 19 * 60000).toISOString(),
      claimedAt: new Date(now - 14 * 60000).toISOString(),
      checkOutTime: null,
      feedback: "",
    },
    {
      id: 7,
      name: "Chloe",
      eNumber: "E01655210",
      course: "MATH 105",
      reason: "Exam Prep",
      status: "Completed",
      handRaised: false,
      seat: "Middle",
      topic: "",
      checkInTime: new Date(now - 75 * 60000).toISOString(),
      claimedAt: new Date(now - 69 * 60000).toISOString(),
      checkOutTime: new Date(now - 32 * 60000).toISOString(),
      feedback: "Helpful",
    },
    {
      id: 8,
      name: "Lucas",
      eNumber: "E01900314",
      course: "STAT 285",
      reason: "Homework Question",
      status: "Completed",
      handRaised: false,
      seat: "Window",
      topic: "",
      checkInTime: new Date(now - 58 * 60000).toISOString(),
      claimedAt: new Date(now - 53 * 60000).toISOString(),
      checkOutTime: new Date(now - 22 * 60000).toISOString(),
      feedback: "Helpful",
    },
  ];
}

function createInitialSeedTutors(): Tutor[] {
  return [
    {
      id: 1,
      name: "Alex Rivera",
      role: "GA",
      specialty: "MATH 120, Calc II, Diff Eq",
      onDuty: true,
      schedule: {
        Mon: "9 AM – 1 PM",
        Tue: "11 AM – 3 PM",
        Wed: "9 AM – 1 PM",
        Thu: "11 AM – 3 PM",
        Fri: "10 AM – 1 PM",
      },
    },
    {
      id: 2,
      name: "Priya Patel",
      role: "GA",
      specialty: "STAT 285, Applied Stats, R",
      onDuty: true,
      schedule: {
        Mon: "12 PM – 5 PM",
        Tue: "9 AM – 1 PM",
        Wed: "12 PM – 5 PM",
        Thu: "9 AM – 1 PM",
        Fri: "Off",
      },
    },
    {
      id: 3,
      name: "Marcus Chen",
      role: "GA",
      specialty: "MATH 104, MATH 105, Algebra",
      onDuty: true,
      schedule: {
        Mon: "10 AM – 3 PM",
        Tue: "1 PM – 5 PM",
        Wed: "10 AM – 3 PM",
        Thu: "1 PM – 5 PM",
        Fri: "12 PM – 4 PM",
      },
    },
    {
      id: 4,
      name: "Hannah Brooks",
      role: "SI Leader",
      specialty: "MATH 105, MATH 110",
      onDuty: true,
      schedule: {
        Mon: "2 PM – 5 PM",
        Tue: "10 AM – 2 PM",
        Wed: "Off",
        Thu: "10 AM – 2 PM",
        Fri: "1 PM – 4 PM",
      },
    },
  ];
}

// ==========================================
// VERCEL BLOB / LOCAL JSON FALLBACK (when DATABASE_URL is unset)
// ==========================================
const BLOB_PATH = "mathlab-state.json";
const LOCAL_FILE = process.env.VERCEL
  ? path.join("/tmp", "mathlab.json")
  : path.join(process.cwd(), ".data", "mathlab.json");

function createInitialLocalStore(): LocalStore {
  return {
    nextId: 9,
    nextTutorId: 5,
    staff: { gas: 3, si: 1 },
    visits: createInitialSeedVisits(),
    tutors: createInitialSeedTutors(),
  };
}

function normalizeStore(parsed: Partial<LocalStore>): LocalStore {
  return {
    nextId: parsed.nextId ?? 9,
    nextTutorId: parsed.nextTutorId ?? 5,
    staff: parsed.staff ?? { gas: 3, si: 1 },
    visits: parsed.visits ?? [],
    tutors: parsed.tutors ?? createInitialSeedTutors(),
  };
}

async function readStore(): Promise<LocalStore> {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const res = await blobGet(BLOB_PATH, { access: "private", useCache: false });
      if (res && res.stream) {
        const parsed = (await new Response(res.stream).json()) as Partial<LocalStore>;
        return normalizeStore(parsed);
      }
    } catch (err) {
      console.error("Blob read error, initializing:", err);
    }
    const initial = createInitialLocalStore();
    await writeStore(initial);
    return initial;
  }

  const dir = path.dirname(LOCAL_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(LOCAL_FILE)) {
    const initial = createInitialLocalStore();
    fs.writeFileSync(LOCAL_FILE, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
  const raw = fs.readFileSync(LOCAL_FILE, "utf8");
  return normalizeStore(JSON.parse(raw) as Partial<LocalStore>);
}

async function writeStore(store: LocalStore): Promise<void> {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await blobPut(BLOB_PATH, JSON.stringify(store), {
      access: "private",
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType: "application/json",
    });
    return;
  }

  const dir = path.dirname(LOCAL_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(LOCAL_FILE, JSON.stringify(store, null, 2), "utf8");
}

// ==========================================
// POSTGRES INITIALIZATION
// ==========================================
async function ensurePgSchema(): Promise<void> {
  if (pgInitialized) return;
  const db = getPool();
  await db.query(`
    CREATE TABLE IF NOT EXISTS mathlab_visits (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      e_number TEXT NOT NULL DEFAULT 'N/A',
      course TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL,
      hand_raised BOOLEAN NOT NULL DEFAULT false,
      seat TEXT NOT NULL DEFAULT '',
      topic TEXT NOT NULL DEFAULT '',
      check_in_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      claimed_at TIMESTAMPTZ,
      check_out_time TIMESTAMPTZ,
      feedback TEXT NOT NULL DEFAULT ''
    );
  `);
  await db.query(`ALTER TABLE mathlab_visits ADD COLUMN IF NOT EXISTS hand_raised BOOLEAN NOT NULL DEFAULT false;`);
  await db.query(`ALTER TABLE mathlab_visits ADD COLUMN IF NOT EXISTS seat TEXT NOT NULL DEFAULT '';`);
  await db.query(`ALTER TABLE mathlab_visits ADD COLUMN IF NOT EXISTS topic TEXT NOT NULL DEFAULT '';`);

  await db.query(`
    CREATE TABLE IF NOT EXISTS mathlab_tutors (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      specialty TEXT NOT NULL,
      on_duty BOOLEAN NOT NULL DEFAULT true,
      schedule JSONB NOT NULL
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS mathlab_settings (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL
    );
  `);

  const staffRes = await db.query(
    `SELECT value FROM mathlab_settings WHERE key = 'staff'`
  );
  if (staffRes.rowCount === 0) {
    await db.query(
      `INSERT INTO mathlab_settings (key, value) VALUES ('staff', $1::jsonb) ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify({ gas: 3, si: 1 })]
    );
  }

  const seededRes = await db.query(
    `SELECT value FROM mathlab_settings WHERE key = 'seeded'`
  );
  if (seededRes.rowCount === 0) {
    const seeds = createInitialSeedVisits();
    for (const v of seeds) {
      await db.query(
        `INSERT INTO mathlab_visits (name, e_number, course, reason, status, hand_raised, seat, topic, check_in_time, claimed_at, check_out_time, feedback)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          v.name,
          v.eNumber,
          v.course,
          v.reason,
          v.status,
          v.handRaised,
          v.seat,
          v.topic,
          v.checkInTime,
          v.claimedAt,
          v.checkOutTime,
          v.feedback,
        ]
      );
    }
    await db.query(
      `INSERT INTO mathlab_settings (key, value) VALUES ('seeded', 'true'::jsonb) ON CONFLICT (key) DO NOTHING`
    );
  }

  const tutorsSeededRes = await db.query(
    `SELECT value FROM mathlab_settings WHERE key = 'tutors_seeded'`
  );
  if (tutorsSeededRes.rowCount === 0) {
    const tutorSeeds = createInitialSeedTutors();
    for (const t of tutorSeeds) {
      await db.query(
        `INSERT INTO mathlab_tutors (name, role, specialty, on_duty, schedule)
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [t.name, t.role, t.specialty, t.onDuty, JSON.stringify(t.schedule)]
      );
    }
    await db.query(
      `INSERT INTO mathlab_settings (key, value) VALUES ('tutors_seeded', 'true'::jsonb) ON CONFLICT (key) DO NOTHING`
    );
  }

  pgInitialized = true;
}

function mapPgRow(row: Record<string, unknown>): Visit {
  return {
    id: Number(row.id),
    name: String(row.name),
    eNumber: String(row.e_number || "N/A"),
    course: String(row.course),
    reason: String(row.reason),
    status: String(row.status) as VisitStatus,
    handRaised: Boolean(row.hand_raised),
    seat: String(row.seat || ""),
    topic: String(row.topic || ""),
    checkInTime: new Date(String(row.check_in_time)).toISOString(),
    claimedAt: row.claimed_at ? new Date(String(row.claimed_at)).toISOString() : null,
    checkOutTime: row.check_out_time
      ? new Date(String(row.check_out_time)).toISOString()
      : null,
    feedback: String(row.feedback || ""),
  };
}

function mapPgTutor(row: Record<string, unknown>): Tutor {
  return {
    id: Number(row.id),
    name: String(row.name),
    role: row.role === "SI Leader" ? "SI Leader" : "GA",
    specialty: String(row.specialty || ""),
    onDuty: Boolean(row.on_duty),
    schedule: (row.schedule as Record<Weekday, string>) || {
      Mon: "Off",
      Tue: "Off",
      Wed: "Off",
      Thu: "Off",
      Fri: "Off",
    },
  };
}

// ==========================================
// PUBLIC REPOSITORY API
// ==========================================
export async function getRawState(): Promise<{
  visits: Visit[];
  staff: StaffState;
  tutors: Tutor[];
}> {
  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    const [visitsRes, staffRes, tutorsRes] = await Promise.all([
      db.query(`SELECT * FROM mathlab_visits ORDER BY id ASC`),
      db.query(`SELECT value FROM mathlab_settings WHERE key = 'staff'`),
      db.query(`SELECT * FROM mathlab_tutors ORDER BY id ASC`),
    ]);
    const staff = (staffRes.rows[0]?.value as StaffState) || { gas: 3, si: 1 };
    return {
      visits: visitsRes.rows.map(mapPgRow),
      staff,
      tutors: tutorsRes.rows.map(mapPgTutor),
    };
  }

  const store = await readStore();
  return { visits: store.visits, staff: store.staff, tutors: store.tutors };
}

export function calcEstWait(queueLen: number, staff: StaffState): number {
  if (queueLen <= 0) return 0;
  const totalStaff = Math.max(1, staff.gas + staff.si);
  return Math.max(2, Math.round((queueLen * 7) / totalStaff));
}

export async function getLabState(isAdmin: boolean): Promise<PublicLabState> {
  const { visits, staff, tutors } = await getRawState();
  const nowMs = Date.now();
  const active = visits.filter((v) => v.status !== "Completed");
  const waiting = visits.filter((v) => v.status === "Waiting");
  const raisedHandsCount = waiting.filter((v) => v.handRaised).length;
  const inSession = visits.filter((v) => v.status === "In Session");

  const waitTracked = visits.filter((v) => v.reason !== "Just Studying");
  let avgWaitMins = 0;
  if (waitTracked.length > 0) {
    const sumMs = waitTracked.reduce((acc, v) => {
      const start = new Date(v.checkInTime).getTime();
      const end = v.claimedAt
        ? new Date(v.claimedAt).getTime()
        : v.checkOutTime
        ? new Date(v.checkOutTime).getTime()
        : nowMs;
      return acc + Math.max(0, end - start);
    }, 0);
    avgWaitMins = Number((sumMs / waitTracked.length / 60000).toFixed(1));
  }

  const base: PublicLabState = {
    maxCapacity: MAX_CAPACITY,
    occupancy: active.length,
    waitingCount: waiting.length,
    raisedHandsCount,
    inSessionCount: inSession.length,
    estWaitMins: calcEstWait(waiting.length, staff),
    avgWaitMins,
    staff,
    tutors,
    activeStudents: active.map((v) => ({
      id: v.id,
      name: v.name,
      eNumber: v.eNumber,
      course: v.course,
      reason: v.reason,
      status: v.status,
      handRaised: v.handRaised,
      seat: v.seat,
      topic: v.topic,
    })),
    isAdmin,
  };

  if (isAdmin) {
    const todayArrivals = [8, 17, 24, 29, 25, 19, 12, 9, 5];
    const todayDate = new Date().toDateString();
    const courseCounts: Record<string, number> = {};
    for (const v of visits) {
      courseCounts[v.course] = (courseCounts[v.course] || 0) + 1;
      if (v.id > 8 && new Date(v.checkInTime).toDateString() === todayDate) {
        const hourIdx = new Date(v.checkInTime).getHours() - 9;
        if (hourIdx >= 0 && hourIdx < todayArrivals.length) {
          todayArrivals[hourIdx] += 1;
        }
      }
    }
    base.visits = visits;
    base.courseCounts = courseCounts;
    base.hourlyLabels = HOURLY_LABELS;
    base.todayArrivals = todayArrivals;
    base.semesterAvg = SEMESTER_AVG;
  }

  return base;
}

export async function createCheckIn(input: {
  name: string;
  eNumber: string;
  course: string;
  reason: string;
  seat?: string;
  topic?: string;
}): Promise<{ visit: Visit; queuePosition: number; estWaitMins: number }> {
  const isStudy = input.reason === "Just Studying";
  const status: VisitStatus = isStudy ? "Studying" : "Waiting";
  const handRaised = !isStudy;
  const seat = (input.seat || "").trim();
  const topic = (input.topic || "").trim();
  const checkInTime = new Date().toISOString();

  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      `INSERT INTO mathlab_visits (name, e_number, course, reason, status, hand_raised, seat, topic, check_in_time)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [input.name, input.eNumber, input.course, input.reason, status, handRaised, seat, topic, checkInTime]
    );
    const visit = mapPgRow(res.rows[0]);
    const { visits, staff } = await getRawState();
    const waitingCount = visits.filter((v) => v.status === "Waiting").length;
    return {
      visit,
      queuePosition: isStudy ? 0 : waitingCount,
      estWaitMins: isStudy ? 0 : calcEstWait(waitingCount, staff),
    };
  }

  const store = await readStore();
  const visit: Visit = {
    id: store.nextId++,
    name: input.name,
    eNumber: input.eNumber,
    course: input.course,
    reason: input.reason,
    status,
    handRaised,
    seat,
    topic,
    checkInTime,
    claimedAt: null,
    checkOutTime: null,
    feedback: "",
  };
  store.visits.push(visit);
  await writeStore(store);

  const waitingCount = store.visits.filter((v) => v.status === "Waiting").length;
  return {
    visit,
    queuePosition: isStudy ? 0 : waitingCount,
    estWaitMins: isStudy ? 0 : calcEstWait(waitingCount, store.staff),
  };
}

export async function raiseHandForHelp(input: {
  id?: number;
  name?: string;
  course: string;
  seat?: string;
  topic?: string;
}): Promise<{ visit: Visit; queuePosition: number; estWaitMins: number }> {
  const seat = (input.seat || "").trim();
  const topic = (input.topic || "").trim();
  const nowIso = new Date().toISOString();

  if (input.id) {
    if (getConnectionString()) {
      await ensurePgSchema();
      const db = getPool();
      const res = await db.query(
        `UPDATE mathlab_visits
         SET status = 'Waiting',
             hand_raised = true,
             course = COALESCE(NULLIF($2, ''), course),
             seat = CASE WHEN $3 <> '' THEN $3 ELSE seat END,
             topic = CASE WHEN $4 <> '' THEN $4 ELSE topic END,
             check_in_time = CASE WHEN status = 'Studying' THEN $5 ELSE check_in_time END
         WHERE id = $1 AND status <> 'Completed'
         RETURNING *`,
        [input.id, input.course, seat, topic, nowIso]
      );
      if (res.rowCount) {
        const visit = mapPgRow(res.rows[0]);
        const { visits, staff } = await getRawState();
        const waitingCount = visits.filter((v) => v.status === "Waiting").length;
        return {
          visit,
          queuePosition: waitingCount,
          estWaitMins: calcEstWait(waitingCount, staff),
        };
      }
    } else {
      const store = await readStore();
      const visit = store.visits.find(
        (v) => v.id === input.id && v.status !== "Completed"
      );
      if (visit) {
        if (visit.status === "Studying") {
          visit.checkInTime = nowIso;
        }
        visit.status = "Waiting";
        visit.handRaised = true;
        if (input.course) visit.course = input.course;
        if (seat) visit.seat = seat;
        if (topic) visit.topic = topic;
        await writeStore(store);
        const waitingCount = store.visits.filter((v) => v.status === "Waiting").length;
        return {
          visit,
          queuePosition: waitingCount,
          estWaitMins: calcEstWait(waitingCount, store.staff),
        };
      }
    }
  }

  // Create a new Waiting visit with handRaised = true
  return createCheckIn({
    name: (input.name || "Student").trim(),
    eNumber: "N/A",
    course: input.course,
    reason: "Hand Raised",
    seat,
    topic,
  });
}

export async function lowerHand(id: number): Promise<Visit | null> {
  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      `UPDATE mathlab_visits
       SET hand_raised = false, status = 'Studying'
       WHERE id = $1 AND status = 'Waiting'
       RETURNING *`,
      [id]
    );
    return res.rowCount ? mapPgRow(res.rows[0]) : null;
  }

  const store = await readStore();
  const visit = store.visits.find((v) => v.id === id && v.status === "Waiting");
  if (!visit) return null;
  visit.handRaised = false;
  visit.status = "Studying";
  await writeStore(store);
  return visit;
}

export async function completeCheckOut(
  id: number,
  feedback: string
): Promise<Visit | null> {
  const checkOutTime = new Date().toISOString();

  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      `UPDATE mathlab_visits
       SET status = 'Completed',
           hand_raised = false,
           check_out_time = $2,
           feedback = CASE WHEN feedback = '' THEN $3 ELSE feedback END
       WHERE id = $1
       RETURNING *`,
      [id, checkOutTime, feedback || "—"]
    );
    return res.rowCount ? mapPgRow(res.rows[0]) : null;
  }

  const store = await readStore();
  const visit = store.visits.find((v) => v.id === id);
  if (!visit) return null;
  visit.status = "Completed";
  visit.handRaised = false;
  visit.checkOutTime = checkOutTime;
  if (!visit.feedback && feedback) {
    visit.feedback = feedback;
  }
  await writeStore(store);
  return visit;
}

export async function claimStudent(id: number): Promise<Visit | null> {
  const claimedAt = new Date().toISOString();

  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      `UPDATE mathlab_visits
       SET status = 'In Session', hand_raised = false, claimed_at = $2
       WHERE id = $1 AND status = 'Waiting'
       RETURNING *`,
      [id, claimedAt]
    );
    return res.rowCount ? mapPgRow(res.rows[0]) : null;
  }

  const store = await readStore();
  const visit = store.visits.find((v) => v.id === id);
  if (!visit || visit.status !== "Waiting") return null;
  visit.status = "In Session";
  visit.handRaised = false;
  visit.claimedAt = claimedAt;
  await writeStore(store);
  return visit;
}

export async function adjustStaffCount(
  role: "gas" | "si",
  delta: number
): Promise<StaffState> {
  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      `SELECT value FROM mathlab_settings WHERE key = 'staff'`
    );
    const staff: StaffState = (res.rows[0]?.value as StaffState) || { gas: 3, si: 1 };
    staff[role] = Math.max(0, staff[role] + delta);
    await db.query(
      `UPDATE mathlab_settings SET value = $1::jsonb WHERE key = 'staff'`,
      [JSON.stringify(staff)]
    );
    return staff;
  }

  const store = await readStore();
  store.staff[role] = Math.max(0, store.staff[role] + delta);
  await writeStore(store);
  return store.staff;
}

export async function saveTutor(
  input: Omit<Tutor, "id"> & { id?: number }
): Promise<Tutor> {
  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    if (input.id) {
      const res = await db.query(
        `UPDATE mathlab_tutors
         SET name = $2, role = $3, specialty = $4, on_duty = $5, schedule = $6::jsonb
         WHERE id = $1 RETURNING *`,
        [
          input.id,
          input.name,
          input.role,
          input.specialty,
          input.onDuty,
          JSON.stringify(input.schedule),
        ]
      );
      if (res.rowCount) return mapPgTutor(res.rows[0]);
    }
    const res = await db.query(
      `INSERT INTO mathlab_tutors (name, role, specialty, on_duty, schedule)
       VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING *`,
      [
        input.name,
        input.role,
        input.specialty,
        input.onDuty,
        JSON.stringify(input.schedule),
      ]
    );
    return mapPgTutor(res.rows[0]);
  }

  const store = await readStore();
  if (input.id) {
    const existing = store.tutors.find((t) => t.id === input.id);
    if (existing) {
      existing.name = input.name;
      existing.role = input.role;
      existing.specialty = input.specialty;
      existing.onDuty = input.onDuty;
      existing.schedule = input.schedule;
      await writeStore(store);
      return existing;
    }
  }
  const created: Tutor = {
    id: store.nextTutorId++,
    name: input.name,
    role: input.role,
    specialty: input.specialty,
    onDuty: input.onDuty,
    schedule: input.schedule,
  };
  store.tutors.push(created);
  await writeStore(store);
  return created;
}

export async function deleteTutor(id: number): Promise<boolean> {
  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(`DELETE FROM mathlab_tutors WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  }

  const store = await readStore();
  const prevLen = store.tutors.length;
  store.tutors = store.tutors.filter((t) => t.id !== id);
  await writeStore(store);
  return store.tutors.length < prevLen;
}

export async function updateVisit(
  id: number,
  updates: {
    name: string;
    eNumber: string;
    course: string;
    reason: string;
    feedback: string;
  }
): Promise<Visit | null> {
  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      `UPDATE mathlab_visits
       SET name = $2, e_number = $3, course = $4, reason = $5, feedback = $6
       WHERE id = $1 RETURNING *`,
      [
        id,
        updates.name,
        updates.eNumber,
        updates.course,
        updates.reason,
        updates.feedback,
      ]
    );
    return res.rowCount ? mapPgRow(res.rows[0]) : null;
  }

  const store = await readStore();
  const visit = store.visits.find((v) => v.id === id);
  if (!visit) return null;
  visit.name = updates.name;
  visit.eNumber = updates.eNumber;
  visit.course = updates.course;
  visit.reason = updates.reason;
  visit.feedback = updates.feedback;
  await writeStore(store);
  return visit;
}

export async function deleteVisit(id: number): Promise<boolean> {
  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(`DELETE FROM mathlab_visits WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  }

  const store = await readStore();
  const prevLen = store.visits.length;
  store.visits = store.visits.filter((v) => v.id !== id);
  await writeStore(store);
  return store.visits.length < prevLen;
}
