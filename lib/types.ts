export type VisitStatus = "Waiting" | "In Session" | "Studying" | "Completed";

export type Weekday = "Mon" | "Tue" | "Wed" | "Thu" | "Fri";

export interface Visit {
  id: number;
  name: string;
  eNumber: string;
  course: string;
  reason: string;
  status: VisitStatus;
  handRaised: boolean;
  seat: string;
  topic: string;
  checkInTime: string;
  claimedAt: string | null;
  checkOutTime: string | null;
  feedback: string;
}

export interface StaffState {
  gas: number;
  si: number;
}

export interface Tutor {
  id: number;
  name: string;
  role: "GA" | "SI Leader";
  specialty: string;
  onDuty: boolean;
  schedule: Record<Weekday, string>;
}

export interface PublicLabState {
  maxCapacity: number;
  occupancy: number;
  waitingCount: number;
  raisedHandsCount: number;
  inSessionCount: number;
  estWaitMins: number;
  avgWaitMins: number;
  staff: StaffState;
  tutors: Tutor[];
  activeStudents: Array<{
    id: number;
    name: string;
    eNumber: string;
    course: string;
    reason: string;
    status: VisitStatus;
    handRaised: boolean;
    seat: string;
    topic: string;
  }>;
  isAdmin: boolean;
  visits?: Visit[];
  courseCounts?: Record<string, number>;
  hourlyLabels?: string[];
  todayArrivals?: number[];
  semesterAvg?: number[];
}
