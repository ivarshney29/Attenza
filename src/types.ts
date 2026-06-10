/**
 * Types and interfaces for the Attenza Smart Attendance Management System
 */

export enum UserRole {
  STUDENT = 'STUDENT',
  TEACHER = 'TEACHER',
  ADMIN = 'ADMIN'
}

export interface User {
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  passwordChangedOnce: boolean;
  deviceFingerprint?: string;
  password?: string;
  createdAt: string;
}

export interface Branch {
  branchId: string; // e.g., 'CSE', 'ECE'
  branchName: string;
}

export interface Section {
  sectionId: number;
  branchId: string;
  semester: number;
  sectionName: string;
  academicYear: string;
}

export interface Subject {
  subjectCode: string; // e.g., 'KCS-501'
  subjectName: string;
  credits: number;
}

export interface TeacherProfile {
  teacherUid: string;
  employeeCode: string;
  department: string;
  isProfileConfirmed: boolean;
  assignedSubjects: string[]; // Subject codes
}

export interface StudentProfile {
  studentUid: string;
  rollNo: string;
  admissionNo: string;
  sectionId: number;
  enrollmentConfirmed: boolean;
}

export interface TimetableSchedule {
  scheduleId: number;
  sectionId: number;
  subjectCode: string;
  teacherUid: string;
  dayOfWeek: 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY';
  startTime: string; // "HH:MM:SS" or "HH:MM"
  endTime: string; // "HH:MM:SS" or "HH:MM"
  classroomNo: string;
  assignedDate?: string; // e.g. "YYYY-MM-DD"
}

export enum SessionStatus {
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
  EXPIRED = 'EXPIRED'
}

export interface AttendanceSession {
  sessionId: string;
  scheduleId: number;
  sessionDate: string; // "YYYY-MM-DD"
  totpSecret: string;
  status: SessionStatus;
  classroomPhoto1Url?: string; // Fill with students
  classroomPhoto2Url?: string; // blackboard theory
  createdAt: string;
}

export enum AttendanceStatus {
  PRESENT = 'PRESENT',
  ABSENT = 'ABSENT',
  FLAGGED_PROXY = 'FLAGGED_PROXY'
}

export interface StudentAttendance {
  attendanceId: number;
  sessionId: string;
  studentUid: string;
  status: AttendanceStatus;
  gpsLat: number;
  gpsLon: number;
  distanceFromCenterMeters: number;
  selfieUrl: string;
  classroomPhotoUrl?: string;
  deviceFingerprintScanned: string;
  recordedAt: string;
}

// Stats interfaces
export interface SubjectAttendanceSummary {
  subjectCode: string;
  subjectName: string;
  conductedLectures: number;
  attendedLectures: number;
  percentage: number;
  requiredFutureConsecutive: number;
  warningStatus: 'NORMAL' | 'WARNING' | 'CRITICAL';
  statusDescription: string;
}

export interface ShortageAlert {
  studentUid: string;
  studentName: string;
  rollNo: string;
  email: string;
  sectionName: string;
  subjectCode: string;
  subjectName: string;
  percentage: number;
  phoneDraft: string;
  emailDraft: string;
  smsSent: boolean;
  emailSent: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  studentName: string;
  rollNo: string;
  percentage: number;
  attended: number;
  total: number;
}
