export type VisitStatus = "Waiting" | "In Session" | "Studying" | "Completed";

export interface Visit {
  id: number;
  name: string;
  eNumber: string;
  course: string;
  reason: string;
  status: VisitStatus;
  checkInTime: string;
  claimedAt: string | null;
  checkOutTime: string | null;
  feedback: string;
}

export interface StaffState {
  gas: number;
  si: number;
}

export interface PublicLabState {
  maxCapacity: number;
  occupancy: number;
  waitingCount: number;
  inSessionCount: number;
  estWaitMins: number;
  avgWaitMins: number;
  staff: StaffState;
  activeStudents: Array<{
    id: number;
    name: string;
    eNumber: string;
    course: string;
    reason: string;
    status: VisitStatus;
  }>;
  isAdmin: boolean;
  visits?: Visit[];
  hourlyLabels?: string[];
  todayArrivals?: number[];
  semesterAvg?: number[];
}
