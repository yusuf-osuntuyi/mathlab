import fs from "fs";
import path from "path";
import { Pool } from "pg";
import type { PublicLabState, StaffState, Visit, VisitStatus } from "./types";

export const MAX_CAPACITY = 40;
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
  staff: StaffState;
  visits: Visit[];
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
      checkInTime: new Date(now - 58 * 60000).toISOString(),
      claimedAt: new Date(now - 53 * 60000).toISOString(),
      checkOutTime: new Date(now - 22 * 60000).toISOString(),
      feedback: "Helpful",
    },
  ];
}

// ==========================================
// LOCAL JSON FALLBACK (when DATABASE_URL is unset)
// ==========================================
const LOCAL_FILE = process.env.VERCEL
  ? path.join("/tmp", "mathlab.json")
  : path.join(process.cwd(), ".data", "mathlab.json");

function readLocalStore(): LocalStore {
  const dir = path.dirname(LOCAL_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(LOCAL_FILE)) {
    const initial: LocalStore = {
      nextId: 9,
      staff: { gas: 3, si: 1 },
      visits: createInitialSeedVisits(),
    };
    fs.writeFileSync(LOCAL_FILE, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
  const raw = fs.readFileSync(LOCAL_FILE, "utf8");
  return JSON.parse(raw) as LocalStore;
}

function writeLocalStore(store: LocalStore): void {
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
      check_in_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      claimed_at TIMESTAMPTZ,
      check_out_time TIMESTAMPTZ,
      feedback TEXT NOT NULL DEFAULT ''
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
        `INSERT INTO mathlab_visits (name, e_number, course, reason, status, check_in_time, claimed_at, check_out_time, feedback)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          v.name,
          v.eNumber,
          v.course,
          v.reason,
          v.status,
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
    checkInTime: new Date(String(row.check_in_time)).toISOString(),
    claimedAt: row.claimed_at ? new Date(String(row.claimed_at)).toISOString() : null,
    checkOutTime: row.check_out_time
      ? new Date(String(row.check_out_time)).toISOString()
      : null,
    feedback: String(row.feedback || ""),
  };
}

// ==========================================
// PUBLIC REPOSITORY API
// ==========================================
export async function getRawState(): Promise<{ visits: Visit[]; staff: StaffState }> {
  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    const [visitsRes, staffRes] = await Promise.all([
      db.query(`SELECT * FROM mathlab_visits ORDER BY id ASC`),
      db.query(`SELECT value FROM mathlab_settings WHERE key = 'staff'`),
    ]);
    const staff = (staffRes.rows[0]?.value as StaffState) || { gas: 3, si: 1 };
    return {
      visits: visitsRes.rows.map(mapPgRow),
      staff,
    };
  }

  const store = readLocalStore();
  return { visits: store.visits, staff: store.staff };
}

export function calcEstWait(queueLen: number, staff: StaffState): number {
  if (queueLen <= 0) return 0;
  const totalStaff = Math.max(1, staff.gas + staff.si);
  return Math.max(2, Math.round((queueLen * 7) / totalStaff));
}

export async function getLabState(isAdmin: boolean): Promise<PublicLabState> {
  const { visits, staff } = await getRawState();
  const nowMs = Date.now();
  const active = visits.filter((v) => v.status !== "Completed");
  const waiting = visits.filter((v) => v.status === "Waiting");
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
    inSessionCount: inSession.length,
    estWaitMins: calcEstWait(waiting.length, staff),
    avgWaitMins,
    staff,
    activeStudents: active.map((v) => ({
      id: v.id,
      name: v.name,
      eNumber: v.eNumber,
      course: v.course,
      reason: v.reason,
      status: v.status,
    })),
    isAdmin,
  };

  if (isAdmin) {
    const todayArrivals = [8, 17, 24, 29, 25, 19, 12, 9, 5];
    const todayDate = new Date().toDateString();
    for (const v of visits) {
      if (v.id > 8 && new Date(v.checkInTime).toDateString() === todayDate) {
        const hourIdx = new Date(v.checkInTime).getHours() - 9;
        if (hourIdx >= 0 && hourIdx < todayArrivals.length) {
          todayArrivals[hourIdx] += 1;
        }
      }
    }
    base.visits = visits;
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
}): Promise<{ visit: Visit; queuePosition: number; estWaitMins: number }> {
  const isStudy = input.reason === "Just Studying";
  const status: VisitStatus = isStudy ? "Studying" : "Waiting";
  const checkInTime = new Date().toISOString();

  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      `INSERT INTO mathlab_visits (name, e_number, course, reason, status, check_in_time)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [input.name, input.eNumber, input.course, input.reason, status, checkInTime]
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

  const store = readLocalStore();
  const visit: Visit = {
    id: store.nextId++,
    name: input.name,
    eNumber: input.eNumber,
    course: input.course,
    reason: input.reason,
    status,
    checkInTime,
    claimedAt: null,
    checkOutTime: null,
    feedback: "",
  };
  store.visits.push(visit);
  writeLocalStore(store);

  const waitingCount = store.visits.filter((v) => v.status === "Waiting").length;
  return {
    visit,
    queuePosition: isStudy ? 0 : waitingCount,
    estWaitMins: isStudy ? 0 : calcEstWait(waitingCount, store.staff),
  };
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
           check_out_time = $2,
           feedback = CASE WHEN feedback = '' THEN $3 ELSE feedback END
       WHERE id = $1
       RETURNING *`,
      [id, checkOutTime, feedback || "—"]
    );
    return res.rowCount ? mapPgRow(res.rows[0]) : null;
  }

  const store = readLocalStore();
  const visit = store.visits.find((v) => v.id === id);
  if (!visit) return null;
  visit.status = "Completed";
  visit.checkOutTime = checkOutTime;
  if (!visit.feedback && feedback) {
    visit.feedback = feedback;
  }
  writeLocalStore(store);
  return visit;
}

export async function claimStudent(id: number): Promise<Visit | null> {
  const claimedAt = new Date().toISOString();

  if (getConnectionString()) {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      `UPDATE mathlab_visits
       SET status = 'In Session', claimed_at = $2
       WHERE id = $1 AND status = 'Waiting'
       RETURNING *`,
      [id, claimedAt]
    );
    return res.rowCount ? mapPgRow(res.rows[0]) : null;
  }

  const store = readLocalStore();
  const visit = store.visits.find((v) => v.id === id);
  if (!visit || visit.status !== "Waiting") return null;
  visit.status = "In Session";
  visit.claimedAt = claimedAt;
  writeLocalStore(store);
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

  const store = readLocalStore();
  store.staff[role] = Math.max(0, store.staff[role] + delta);
  writeLocalStore(store);
  return store.staff;
}
