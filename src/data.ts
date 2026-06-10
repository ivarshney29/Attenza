import { 
  User, UserRole, Branch, Section, Subject, TeacherProfile, 
  StudentProfile, TimetableSchedule, AttendanceSession, 
  StudentAttendance, SessionStatus, AttendanceStatus, 
  SubjectAttendanceSummary, LeaderboardEntry 
} from './types.ts';

// Noida Institute of Engineering and Technology (NIET) Center GPS Coordinates
export const NIET_GPS = {
  lat: 28.461800,
  lon: 77.499100,
  maxRadius: 150.0 // meters
};

// 1. Initial Seed Data
export const initialBranches: Branch[] = [
  { branchId: 'CSE', branchName: 'Computer Science & Engineering' },
  { branchId: 'ECE', branchName: 'Electronics & Communication Engineering' },
  { branchId: 'ME', branchName: 'Mechanical Engineering' },
  { branchId: 'IT', branchName: 'Information Technology' }
];

export const initialSections: Section[] = [
  { sectionId: 101, branchId: 'CSE', semester: 5, sectionName: 'CS-A', academicYear: '2025-2026' },
  { sectionId: 102, branchId: 'CSE', semester: 5, sectionName: 'CS-B', academicYear: '2025-2026' },
  { sectionId: 201, branchId: 'ECE', semester: 5, sectionName: 'ECE-A', academicYear: '2025-2026' }
];

export const initialSubjects: Subject[] = [
  { subjectCode: 'KCS-501', subjectName: 'Database Management Systems', credits: 4 },
  { subjectCode: 'KCS-502', subjectName: 'Design and Analysis of Algorithms', credits: 4 },
  { subjectCode: 'KCS-503', subjectName: 'Compiler Design', credits: 4 },
  { subjectCode: 'KCS-504', subjectName: 'Web Technology', credits: 3 }
];

export const initialUsers: User[] = [
  // Admin
  { 
    uid: 'admin_01', 
    email: 'admin@niet.co.in', 
    fullName: 'Dr. Vinod M. Kapse (Academics In-charge)', 
    role: UserRole.ADMIN, 
    passwordChangedOnce: true,
    createdAt: '2025-07-01T08:00:00Z'
  }
];

export const initialTeacherProfile: TeacherProfile = {
  teacherUid: 'teacher_01',
  employeeCode: 'EMP-NIET-1082',
  department: 'Computer Science & Engineering',
  isProfileConfirmed: false,
  assignedSubjects: []
};

export const initialStudentProfiles: StudentProfile[] = [];

export const initialSchedules: TimetableSchedule[] = [
  {
    scheduleId: 1001,
    sectionId: 101,
    subjectCode: 'KCS-501',
    teacherUid: 'teacher_01',
    dayOfWeek: 'MONDAY',
    startTime: '09:30:00',
    endTime: '11:30:00',
    classroomNo: '302'
  },
  {
    scheduleId: 1002,
    sectionId: 101,
    subjectCode: 'KCS-502',
    teacherUid: 'teacher_02',
    dayOfWeek: 'MONDAY',
    startTime: '13:35:00',
    endTime: '15:35:00',
    classroomNo: '302'
  },
  {
    scheduleId: 1003,
    sectionId: 101,
    subjectCode: 'KCS-503',
    teacherUid: 'teacher_02',
    dayOfWeek: 'TUESDAY',
    startTime: '09:30:00',
    endTime: '11:30:00',
    classroomNo: '302'
  },
  {
    scheduleId: 1004,
    sectionId: 101,
    subjectCode: 'KCS-504',
    teacherUid: 'teacher_01',
    dayOfWeek: 'TUESDAY',
    startTime: '13:35:00',
    endTime: '15:35:00',
    classroomNo: '302'
  },
  {
    scheduleId: 1005,
    sectionId: 101,
    subjectCode: 'KCS-501',
    teacherUid: 'teacher_01',
    dayOfWeek: 'WEDNESDAY',
    startTime: '09:30:00',
    endTime: '11:30:00',
    classroomNo: '302'
  },
  {
    scheduleId: 1006,
    sectionId: 101,
    subjectCode: 'KCS-502',
    teacherUid: 'teacher_02',
    dayOfWeek: 'WEDNESDAY',
    startTime: '13:35:00',
    endTime: '15:35:00',
    classroomNo: '302'
  },
  {
    scheduleId: 1007,
    sectionId: 101,
    subjectCode: 'KCS-503',
    teacherUid: 'teacher_02',
    dayOfWeek: 'THURSDAY',
    startTime: '09:30:00',
    endTime: '11:30:00',
    classroomNo: '302'
  },
  {
    scheduleId: 1008,
    sectionId: 101,
    subjectCode: 'KCS-504',
    teacherUid: 'teacher_01',
    dayOfWeek: 'THURSDAY',
    startTime: '13:35:00',
    endTime: '15:35:00',
    classroomNo: '302'
  },
  {
    scheduleId: 1009,
    sectionId: 101,
    subjectCode: 'KCS-501',
    teacherUid: 'teacher_01',
    dayOfWeek: 'FRIDAY',
    startTime: '09:30:00',
    endTime: '11:30:00',
    classroomNo: '302'
  },
  {
    scheduleId: 1010,
    sectionId: 101,
    subjectCode: 'KCS-502',
    teacherUid: 'teacher_02',
    dayOfWeek: 'FRIDAY',
    startTime: '13:35:00',
    endTime: '15:35:00',
    classroomNo: '302'
  },
  {
    scheduleId: 1011,
    sectionId: 101,
    subjectCode: 'KCS-503',
    teacherUid: 'teacher_02',
    dayOfWeek: 'SATURDAY',
    startTime: '10:00:00',
    endTime: '12:00:00',
    classroomNo: '302'
  }
];

// Historical Attendance Generation for analytical dashboards
export const generateHistoryData = () => {
  const sessions: AttendanceSession[] = [];
  const records: StudentAttendance[] = [];
  return { sessions, records };
};

// 2. Analytical Forecast Algorithm Calculations
export function calculateSubjectAnalytics(
  studentUid: string,
  subjectCode: string,
  subjectName: string,
  attendanceRecords: StudentAttendance[],
  sessions: AttendanceSession[],
  schedules: TimetableSchedule[]
): SubjectAttendanceSummary {
  
  // Filter sessions related to this subject code (based on schedules)
  const matchingSchedules = schedules.filter(s => s.subjectCode === subjectCode);
  const scheduleIds = matchingSchedules.map(s => s.scheduleId);
  
  const relevantSessions = sessions.filter(s => scheduleIds.includes(s.scheduleId));
  const relevantSessionIds = relevantSessions.map(s => s.sessionId);
  
  const studentRecords = attendanceRecords.filter(r => 
    r.studentUid === studentUid && 
    relevantSessionIds.includes(r.sessionId)
  );

  const conducted = relevantSessions.length;
  const attended = studentRecords.filter(r => r.status === AttendanceStatus.PRESENT).length;
  
  const percentage = conducted > 0 ? (attended / conducted) * 100 : 100;

  // Predictive Module calculations (Target mandatory threshold: 75% or 0.75)
  // Formula: target x conducted - attended / (1 - target)
  const target = 0.75;
  const targetConductedMinusAttended = (target * conducted) - attended;
  
  // x_req calculation
  let requiredFuture = 0;
  if (conducted > 0) {
    if (percentage < 75) {
      // Minimum consecutive sessions needed to cover deficit
      requiredFuture = Math.ceil(targetConductedMinusAttended / (1 - target));
      if (requiredFuture < 0) requiredFuture = 0;
    }
  }

  // Behavior Warning level based on last 4 sessions or maximum possible attendance
  // Look at sliding window of last 4 sessions
  const sortedSessions = [...relevantSessions].sort((a,b) => 
    new Date(b.sessionDate).getTime() - new Date(a.sessionDate).getTime()
  );
  const last4SessionIds = sortedSessions.slice(0, 4).map(s => s.sessionId);
  const last4Records = studentRecords.filter(r => last4SessionIds.includes(r.sessionId));
  const attendedLast4Count = last4Records.filter(r => r.status === AttendanceStatus.PRESENT).length;
  const conductionCount = last4Records.length;
  
  // Projected maximum possible attendance assuming student attends all remaining lectures
  // For standard NIET semester, let's assume total scheduled lectures in syllabus = 45.
  const TOTAL_SYLLABUS_LECTURES = 45;
  const remainingLectures = Math.max(0, TOTAL_SYLLABUS_LECTURES - conducted);
  const maxPossibleAttended = attended + remainingLectures;
  const maxPossiblePercentage = (maxPossibleAttended / TOTAL_SYLLABUS_LECTURES) * 100;

  let warningStatus: 'NORMAL' | 'WARNING' | 'CRITICAL' = 'NORMAL';
  let statusDescription = 'Status is compliance-stable. Student maintains proper threshold.';

  if (percentage < 75) {
    warningStatus = 'CRITICAL';
    statusDescription = `Shortage alert! Current percentage (${percentage.toFixed(1)}%) is below the mandatory 75% criteria.`;
  } else if (conductionCount >= 3 && attendedLast4Count <= 1) {
    // Absent for 3 out of last 4: high behavioral risk
    warningStatus = 'WARNING';
    statusDescription = 'Behavior warning: High absenteeism in recent lectures. Streak at risk of collapse.';
  } else if (maxPossiblePercentage < 75) {
    warningStatus = 'CRITICAL';
    statusDescription = `Mathematically critical. Even attending all remaining ${remainingLectures} lectures, max possible attendance is ${maxPossiblePercentage.toFixed(1)}%, falling short of 75%.`;
  } else if (percentage >= 75 && percentage < 78) {
    warningStatus = 'WARNING';
    statusDescription = 'Borderline compliance. Attendance is close to the mandatory 75% limit.';
  }

  return {
    subjectCode,
    subjectName,
    conductedLectures: conducted,
    attendedLectures: attended,
    percentage,
    requiredFutureConsecutive: requiredFuture,
    warningStatus,
    statusDescription
  };
}

// 3. Leaderboard calculations (ranking the top attendance scorers in section)
export function getLeaderboardData(
  sectionId: number,
  users: User[],
  studentProfiles: StudentProfile[],
  attendanceRecords: StudentAttendance[],
  sessions: AttendanceSession[]
): LeaderboardEntry[] {
  
  // Filter students in section
  const sectionStudents = studentProfiles.filter(sp => sp.sectionId === sectionId);
  const studentUids = sectionStudents.map(sp => sp.studentUid);

  const entries: LeaderboardEntry[] = sectionStudents.map(studentProfile => {
    const user = users.find(u => u.uid === studentProfile.studentUid);
    const fullName = user ? user.fullName : 'Student';
    
    // Attended records
    const studentRecords = attendanceRecords.filter(r => r.studentUid === studentProfile.studentUid);
    const attendedCount = studentRecords.filter(r => r.status === AttendanceStatus.PRESENT).length;
    const totalConducted = sessions.length; // Assumes all global historical sessions apply
    const percent = totalConducted > 0 ? (attendedCount / totalConducted) * 100 : 100;

    return {
      rank: 1, // Will resolve below
      studentName: fullName,
      rollNo: studentProfile.rollNo,
      percentage: Number(percent.toFixed(1)),
      attended: attendedCount,
      total: totalConducted
    };
  });

  // Sort and assign ranks
  const sorted = entries.sort((a,b) => b.percentage - a.percentage);
  let currentRank = 1;
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i].percentage < sorted[i-1].percentage) {
      currentRank = i + 1;
    }
    sorted[i].rank = currentRank;
  }

  return sorted;
}

// Helper: Distance calculation (Haversine Formula)
export function getHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
            Math.cos(phi1) * Math.cos(phi2) *
            Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
            
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // meters
}

// Helper: Generate a secure cryptographic canvas hash signature
export function simulateCanvasFingerprint(fullName: string): string {
  // Simulates canvas hash signature incorporating user name
  let hashStr = 0;
  const token = `NIET_PROXY_SECURE_Canvas_FontScale_RGBA_WebGL_renderer_2026_${fullName}`;
  for (let i = 0; i < token.length; i++) {
    const chr = token.charCodeAt(i);
    hashStr = ((hashStr << 5) - hashStr) + chr;
    hashStr |= 0; // Convert to 32bit integer
  }
  return Math.abs(hashStr).toString(16).padStart(8, '0') + "cb28a8d11e04db73e0a2d21ec8fa1e14";
}
