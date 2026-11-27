export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface LabLocation {
  id: string; // misal: "lab-d", "lab-c", "lab-b", "lab-ap"
  name: string; // harus cocok dengan field `room` di PracticalSession, misal: "Lab D"
  building: string; // misal: "Gedung E" atau "Gedung AP"
  courseName?: string; // Mata kuliah yang dikelola di lab ini
  latitude: number;
  longitude: number;
  radiusMeters: number; // Cakupan lokasi presensi (meter)
  gracePeriodMinutes?: number; // Batasan keterlambatan waktu (menit), dikonsumsi Bayu
  fineAmount?: number; // Nominal denda tetap per keterlambatan (IDR), dikonsumsi Bayu & Ferdy
  assignedStudentIds?: string[]; // Daftar praktikan di lab ini
  assignedAssistantIds?: string[]; // Daftar asprak di lab ini
  aslabId?: string; // UID Aslab penanggung jawab
  updatedBy?: string;
  updatedAt?: string;
}

export type LocationCheckStatus =
  | 'IDLE'
  | 'CHECKING'
  | 'INSIDE_RADIUS'
  | 'OUTSIDE_RADIUS'
  | 'PERMISSION_DENIED'
  | 'GPS_DISABLED'
  | 'UNAVAILABLE';

export interface LocationValidationResult {
  allowed: boolean;
  status: LocationCheckStatus;
  distanceMeters: number | null;
  maxRadiusMeters: number;
  userCoords?: Coordinates;
  message: string;
}
