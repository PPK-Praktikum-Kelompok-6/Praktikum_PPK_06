import { Coordinates } from './lab';

export type SessionStatus = 'NOT_STARTED' | 'OPEN' | 'CLOSED';
export type UserRole = 'ADMIN' | 'ASLAB' | 'ASSISTANT' | 'STUDENT';
export type AttendancePunctuality = 'ON_TIME' | 'LATE' | 'EXCUSED_ABSENCE';
export type ApprovalStatus =
  | 'PENDING_ADMIN'
  | 'PENDING_ASSISTANT'
  | 'APPROVED'
  | 'REJECTED';

export interface UserProfile {
  id: string;
  name: string;
  role: UserRole;
  identifier: string; // NIM, Kode Asisten, atau Kode Admin ("AST-01", "24060124130102", "ADM-01")
  semester?: number;
  enrolledClasses?: string[];
  managedLabIds?: string[];
  managedLabs?: string[];
  approvalStatus?: ApprovalStatus;
  requestedClass?: string;
  email?: string;
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  studentNim: string;
  timestamp: string; // ISO string format
  notes?: string;
  distanceMeters?: number | null;
  userCoords?: Coordinates | null;
  verifiedLocation?: boolean;
  attendanceStatus?: AttendancePunctuality;
  lateMinutes?: number;
  fineId?: string | null;
}

export interface PracticalSession {
  id: string;
  classId?: string;
  courseName: string;
  classCode: string;
  room: string;
  timeSlot: string;
  date: string;
  status: SessionStatus;
  assistantId: string;
  assistantName: string;
  totalStudents: number;
  description?: string;
  createdAt?: string;
  openedAt?: string;
  deliveryMode?: 'OFFLINE' | 'ONLINE';
  meetingLink?: string;
  pendingChangeRequest?: 'DELETE' | 'RESCHEDULE';
  labId?: string;
  radiusMeters?: number;
  gracePeriodMinutes?: number;
  fineAmount?: number;
}

export interface CreateSessionInput {
  classId?: string;
  courseName: string;
  classCode?: string;
  room: string;
  startTime: string;
  endTime: string;
  date?: string;
  deliveryMode?: 'OFFLINE' | 'ONLINE';
  meetingLink?: string;
  description?: string;
  totalStudents?: number;
  labId?: string;
  radiusMeters?: number;
}

export interface SessionChangeRequest {
  id: string;
  sessionId: string;
  courseName: string;
  classCode: string;
  type: 'DELETE' | 'RESCHEDULE';
  requestedBy: string;
  requestedByName: string;
  reason: string;
  newTimeSlot?: string;
  newDate?: string;
  newRoom?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  adminNote?: string;
}

export interface PracticalClass {
  id: string;
  classCode: string; // 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'D1' | 'D2'
  courseName?: string;
  room?: string;
  assistantId: string;
  assistantName: string;
  assistantIds?: string[];
  assistantNames?: string[];
  studentJoinCode?: string; // Kode kelas untuk Praktikan (misal "BDA1-7K2")
  assistantInviteCode?: string; // Kode spesial undangan rekan Asprak (misal "ASP-BDA1-9X")
  studentIds: string[];
  isOpen?: boolean; // Dikendalikan oleh admin/asprak untuk membuka/menutup ketersediaan kelas
  createdAt?: string;
}
