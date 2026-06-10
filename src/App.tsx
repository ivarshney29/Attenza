import React, { useState, useEffect, useRef } from 'react';
import { 
  UserRole, User, Branch, Section, Subject, TeacherProfile, 
  StudentProfile, TimetableSchedule, AttendanceSession, 
  StudentAttendance, SessionStatus, AttendanceStatus, 
  SubjectAttendanceSummary, LeaderboardEntry, ShortageAlert
} from './types.ts';
import { 
  NIET_GPS, initialBranches, initialSections, initialSubjects, 
  initialUsers, initialTeacherProfile, initialStudentProfiles, 
  initialSchedules, generateHistoryData, calculateSubjectAnalytics, 
  getLeaderboardData, getHaversineDistance, simulateCanvasFingerprint 
} from './data.ts';
import { 
  ShieldAlert, UserCheck, Calendar, MapPin, Camera, QrCode, 
  BellRing, Filter, Search, PlusCircle, CheckCircle, AlertTriangle, 
  Users, Award, Smartphone, Database, Check, RefreshCw, LogIn, Lock, Mail, PhoneCall, Upload, Sparkles,
  LayoutGrid, List
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { WebcamCapture } from './WebcamCapture.tsx';

import QRCode from 'qrcode';

function DynamicQRCode({ token }: { token: string }) {
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(token, {
      margin: 1,
      width: 135,
      color: {
        dark: '#0f172a',  // deep slate/charcoal
        light: '#ffffff'
      }
    }, (err, url) => {
      if (!err && active) {
        setQrUrl(url);
      }
    });
    return () => {
      active = false;
    };
  }, [token]);

  if (!qrUrl) {
    return (
      <div className="w-[135px] h-[135px] rounded-lg bg-slate-50 border border-slate-200 flex flex-col items-center justify-center text-[9px] text-slate-400 font-mono animate-pulse">
        <RefreshCw size={14} className="animate-spin mb-1 text-slate-305" />
        Generating QR...
      </div>
    );
  }

  return (
    <img 
      src={qrUrl} 
      alt="Lecture Dynamic TOTP Board QR" 
      className="w-[135px] h-[135px] object-contain rounded-lg border border-slate-100 select-none shadow-sm transition-all duration-300"
      referrerPolicy="no-referrer"
    />
  );
}

export default function App() {
  // Synchronous database purge of previous default students/teachers so user can start fresh from scratch
  if (!localStorage.getItem('niet_db_purged_v2')) {
    localStorage.removeItem('niet_branches');
    localStorage.removeItem('niet_sections');
    localStorage.removeItem('niet_subjects');
    localStorage.removeItem('niet_users');
    localStorage.removeItem('niet_student_profiles');
    localStorage.removeItem('niet_teacher_profiles');
    localStorage.removeItem('niet_schedules');
    localStorage.removeItem('niet_sessions');
    localStorage.removeItem('niet_attendance_records');
    localStorage.removeItem('niet_scanned_students_list');
    localStorage.removeItem('niet_teacher_active_session');
    
    // De-authenticate any legacy student / teacher accounts that don't exist anymore
    const localUserStr = localStorage.getItem('niet_current_user');
    if (localUserStr) {
      try {
        const u = JSON.parse(localUserStr);
        if (u && u.role !== 'admin') {
          localStorage.removeItem('niet_is_authenticated');
          localStorage.removeItem('niet_current_user');
          localStorage.setItem('niet_auth_screen', 'gateway');
          localStorage.setItem('niet_active_role', 'admin');
          localStorage.setItem('niet_route_path', '/admin/dashboard');
        }
      } catch (e) {
        // ignore
      }
    }
    localStorage.setItem('niet_db_purged_v2', 'true');
  }

  // --- Global Application States ---
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const local = localStorage.getItem('niet_is_authenticated');
    return local ? JSON.parse(local) : true;
  });
  const [authScreen, setAuthScreen] = useState<'gateway' | 'login_student' | 'login_teacher' | 'login_admin'>(() => {
    return (localStorage.getItem('niet_auth_screen') as any) || 'gateway';
  });
  const [activeRole, setActiveRole] = useState<UserRole>(() => {
    return (localStorage.getItem('niet_active_role') as UserRole) || UserRole.ADMIN;
  });
  const [currentUser, setCurrentUser] = useState<User>(() => {
    const local = localStorage.getItem('niet_current_user');
    return local ? JSON.parse(local) : { 
      uid: 'admin_01', 
      email: 'admin@niet.co.in', 
      fullName: 'Dr. Vinod M. Kapse (Academics In-charge)', 
      role: UserRole.ADMIN, 
      passwordChangedOnce: true,
      createdAt: '2025-07-01T08:00:00Z'
    };
  });

  // --- Real-time Intranet Path-based Router States ---
  const [routePath, setRoutePath] = useState<string>(() => {
    return localStorage.getItem('niet_route_path') || '/admin/dashboard';
  });
  const [typedUrl, setTypedUrl] = useState<string>(() => {
    return localStorage.getItem('niet_route_path') || '/admin/dashboard';
  });
  const [violationCount, setViolationCount] = useState<number>(0);
  const [securityIncident, setSecurityIncident] = useState<{
    active: boolean;
    timestamp: string;
    attemptedPath: string;
    user: string;
    role: string;
    details: string;
  } | null>(null);

  const navigateTo = (path: string) => {
    window.history.pushState({}, '', path);
    setRoutePath(path);
  };

  useEffect(() => {
    const handlePopState = () => {
      setRoutePath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Sync Global Auth States to localStorage
  useEffect(() => {
    localStorage.setItem('niet_is_authenticated', JSON.stringify(isAuthenticated));
  }, [isAuthenticated]);
  useEffect(() => {
    localStorage.setItem('niet_auth_screen', authScreen);
  }, [authScreen]);
  useEffect(() => {
    localStorage.setItem('niet_active_role', activeRole);
  }, [activeRole]);
  useEffect(() => {
    localStorage.setItem('niet_current_user', JSON.stringify(currentUser));
  }, [currentUser]);
  useEffect(() => {
    localStorage.setItem('niet_route_path', routePath);
  }, [routePath]);
  
  // Login form states
  const [studentEmail, setStudentEmail] = useState<string>('');
  const [studentPassword, setStudentPassword] = useState<string>('');
  const [teacherEmail, setTeacherEmail] = useState<string>('');
  const [teacherPassword, setTeacherPassword] = useState<string>('');
  const [adminEmail, setAdminEmail] = useState<string>('admin@niet.co.in');
  const [adminPassword, setAdminPassword] = useState<string>('password');
  const [adminMfaToken, setAdminMfaToken] = useState<string>('');

  // Simulated DB Store starting with just the Admin user and NO preloaded student/teacher timetables
  const [branches, setBranches] = useState<Branch[]>(() => {
    const local = localStorage.getItem('niet_branches');
    return local ? JSON.parse(local) : initialBranches;
  });
  const [sections, setSections] = useState<Section[]>(() => {
    const local = localStorage.getItem('niet_sections');
    return local ? JSON.parse(local) : initialSections;
  });
  const [subjects, setSubjects] = useState<Subject[]>(() => {
    const local = localStorage.getItem('niet_subjects');
    return local ? JSON.parse(local) : initialSubjects;
  });
  const [users, setUsers] = useState<User[]>(() => {
    const local = localStorage.getItem('niet_users');
    return local ? JSON.parse(local) : initialUsers;
  });
  const [studentProfiles, setStudentProfiles] = useState<StudentProfile[]>(() => {
    const local = localStorage.getItem('niet_student_profiles');
    return local ? JSON.parse(local) : initialStudentProfiles;
  });
  const [teacherProfiles, setTeacherProfiles] = useState<TeacherProfile[]>(() => {
    const local = localStorage.getItem('niet_teacher_profiles');
    return local ? JSON.parse(local) : [initialTeacherProfile];
  });
  const [schedules, setSchedules] = useState<TimetableSchedule[]>(() => {
    const local = localStorage.getItem('niet_schedules');
    return local ? JSON.parse(local) : initialSchedules;
  });

  // Sync Registry state pools
  useEffect(() => {
    localStorage.setItem('niet_branches', JSON.stringify(branches));
  }, [branches]);
  useEffect(() => {
    localStorage.setItem('niet_sections', JSON.stringify(sections));
  }, [sections]);
  useEffect(() => {
    localStorage.setItem('niet_subjects', JSON.stringify(subjects));
  }, [subjects]);
  useEffect(() => {
    localStorage.setItem('niet_users', JSON.stringify(users));
  }, [users]);
  useEffect(() => {
    localStorage.setItem('niet_student_profiles', JSON.stringify(studentProfiles));
  }, [studentProfiles]);
  useEffect(() => {
    localStorage.setItem('niet_teacher_profiles', JSON.stringify(teacherProfiles));
  }, [teacherProfiles]);
  useEffect(() => {
    localStorage.setItem('niet_schedules', JSON.stringify(schedules));
  }, [schedules]);

  // Weekly timetable layout view states
  const [studentSchView, setStudentSchView] = useState<'list' | 'grid'>('grid');
  const [teacherSchView, setTeacherSchView] = useState<'list' | 'grid'>('grid');

  const DAYS_OF_WEEK = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

  const getSubjectColorStyles = (subjectCode: string) => {
    switch (subjectCode) {
      case 'KCS-501': // DBMS
        return {
          bg: 'bg-blue-50/70 hover:bg-blue-55 transition-colors duration-150',
          border: 'border-blue-200 border-l-4 border-l-blue-600',
          text: 'text-blue-900',
          badgeBg: 'bg-blue-100 text-blue-700',
        };
      case 'KCS-502': // DAA
        return {
          bg: 'bg-emerald-50/70 hover:bg-emerald-55 transition-colors duration-150',
          border: 'border-emerald-200 border-l-4 border-l-emerald-600',
          text: 'text-emerald-900',
          badgeBg: 'bg-emerald-100 text-emerald-700',
        };
      case 'KCS-503': // CD
        return {
          bg: 'bg-amber-50/70 hover:bg-amber-55 transition-colors duration-150',
          border: 'border-amber-200 border-l-4 border-l-amber-600',
          text: 'text-amber-900',
          badgeBg: 'bg-amber-100 text-amber-750',
        };
      case 'KCS-504': // WT
        return {
          bg: 'bg-purple-50/70 hover:bg-purple-55 transition-colors duration-150',
          border: 'border-purple-200 border-l-4 border-l-purple-600',
          text: 'text-purple-900',
          badgeBg: 'bg-purple-100 text-purple-700',
        };
      default:
        return {
          bg: 'bg-slate-50 hover:bg-slate-100 transition-colors duration-150',
          border: 'border-slate-200 border-l-4 border-l-slate-400',
          text: 'text-slate-900',
          badgeBg: 'bg-slate-100 text-slate-600',
        };
    }
  };

  // Student self-onboarding form states
  const [studentOnboardingForm, setStudentOnboardingForm] = useState({
    branchId: 'CSE',
    sectionId: '101',
    rollNo: '',
    admissionNo: '',
  });

  // Admin Account Creation Form state
  const [newUserForm, setNewUserForm] = useState({
    fullName: '',
    email: '',
    password: '',
    customUid: '',
    role: UserRole.STUDENT,
    rollNo: '',
    admissionNo: '',
    sectionId: '101',
    employeeCode: '',
    department: 'Computer Science & Engineering',
    assignedSubjects: [] as string[]
  });

  const [generatedUserPopup, setGeneratedUserPopup] = useState<{ name: string; email: string; pass: string; role: string } | null>(null);

  const [facultyRegistrationPopup, setFacultyRegistrationPopup] = useState<{ name: string; email: string; employeeCode: string; department: string } | null>(null);
  const [lectureDeplPopup, setLectureDeplPopup] = useState<{ subjectCode: string; sectionId: string; classroomNo: string } | null>(null);
  const [passwordSavedPopup, setPasswordSavedPopup] = useState<boolean>(false);
  const [sectionUploadedPopup, setSectionUploadedPopup] = useState<{ sectionId: number; sectionName: string; branchId: string; semester: number; academicYear: string } | null>(null);
  const [adminActionSuccessPopup, setAdminActionSuccessPopup] = useState<{
    title: string;
    subtitle: string;
    details: Array<{ label: string; value: string }>;
    message: string;
  } | null>(null);
  const [showProxyAlertsModal, setShowProxyAlertsModal] = useState<boolean>(false);

  // Admin New Section Scheme addition form state
  const [newSectionForm, setNewSectionForm] = useState({
    sectionId: '',
    sectionName: '',
    semester: '5',
    branchId: 'CSE',
    academicYear: '2025-2026'
  });

  // Section mapping interactive modes
  const [sectionMappingMode, setSectionMappingMode] = useState<'write' | 'upload'>('write');
  const [manualSection, setManualSection] = useState({
    sectionId: '',
    sectionName: '',
    branchId: 'CSE',
    semester: '5',
    academicYear: '2025-2026'
  });

  const [uploadTemplates, setUploadTemplates] = useState<Array<{ id: string; label: string; data: Section }>>([
    { id: 'SchemeA', label: 'Scheme Option 1: CSE CS-C (ID 104 • Semester 5)', data: { sectionId: 104, sectionName: 'CS-C', branchId: 'CSE', semester: 5, academicYear: '2025-2026' } },
    { id: 'SchemeB', label: 'Scheme Option 2: IT IT-A (ID 105 • Semester 5)', data: { sectionId: 105, sectionName: 'IT-A', branchId: 'IT', semester: 5, academicYear: '2025-2026' } },
    { id: 'SchemeC', label: 'Scheme Option 3: ECE ECE-B (ID 106 • Semester 7)', data: { sectionId: 106, sectionName: 'ECE-B', branchId: 'ECE', semester: 7, academicYear: '2025-2026' } }
  ]);

  const [pastedJsonDetails, setPastedJsonDetails] = useState<string>(
    JSON.stringify({ sectionId: 104, sectionName: 'CS-C', branchId: 'CSE', semester: 5, academicYear: '2025-2026' }, null, 2)
  );
  const [selectedUploadTemplate, setSelectedUploadTemplate] = useState('SchemeA');
  const [mockFileName, setMockFileName] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Global search in Admin Portal state
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [selectedProfileUser, setSelectedProfileUser] = useState<User | null>(null);
  const [mgtNewPassword, setMgtNewPassword] = useState('');
  const [highlightedUserUid, setHighlightedUserUid] = useState<string | null>(null);

  // States for inline and dedicated teacher subject additions
  const [inlineSubjCode, setInlineSubjCode] = useState('');
  const [inlineSubjName, setInlineSubjName] = useState('');
  const [mapperTeacherUid, setMapperTeacherUid] = useState('');
  const [mapperSubjCode, setMapperSubjCode] = useState('');
  const [mapperSubjName, setMapperSubjName] = useState('');

  // Admin New Schedule Form state
  const [newScheduleForm, setNewScheduleForm] = useState({
    sectionId: '101',
    subjectCode: 'KCS-501',
    teacherUid: '',
    dayOfWeek: 'MONDAY' as any,
    startTime: '09:00',
    endTime: '09:55',
    classroomNo: 'LH-102',
    assignedDate: ''
  });
  
  // Historical + active session logs starting completely empty
  const [sessions, setSessions] = useState<AttendanceSession[]>(() => {
    const local = localStorage.getItem('niet_sessions');
    return local ? JSON.parse(local) : [];
  });
  const [attendanceRecords, setAttendanceRecords] = useState<StudentAttendance[]>(() => {
    const local = localStorage.getItem('niet_attendance_records');
    return local ? JSON.parse(local) : [];
  });
  const [history, setHistory] = useState({ sessions: [] as AttendanceSession[], records: [] as StudentAttendance[] });

  useEffect(() => {
    localStorage.setItem('niet_sessions', JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    localStorage.setItem('niet_attendance_records', JSON.stringify(attendanceRecords));
  }, [attendanceRecords]);

  // Quick Global Toast UI helper
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'warning' | 'error' } | null>(null);
  const showToast = (message: string, type: 'success' | 'info' | 'warning' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // State sync and backup transfer strings
  const [syncCodeInput, setSyncCodeInput] = useState('');
  const [createdSyncCode, setCreatedSyncCode] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [showSyncGatewayPanel, setShowSyncGatewayPanel] = useState(false);

  const exportDatabaseToServer = async () => {
    setIsExporting(true);
    try {
      const stateObj = {
        branches,
        sections,
        subjects,
        users,
        studentProfiles,
        teacherProfiles,
        schedules,
        sessions,
        attendanceRecords
      };
      
      const response = await fetch('/api/sync/store', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ payload: stateObj })
      });

      if (!response.ok) {
        throw new Error('Server returned an error.');
      }

      const data = await response.json();
      if (data.success && data.code) {
        setCreatedSyncCode(data.code);
        navigator.clipboard.writeText(data.code);
        showToast(`Sync Code Generated: ${data.code}! Copied to clipboard.`, 'success');
        return data.code;
      } else {
        throw new Error('Response received does not contain code.');
      }
    } catch (e: any) {
      console.error(e);
      showToast('Sync generation failed. Node server might be booting up or offline.', 'error');
      return '';
    } finally {
      setIsExporting(false);
    }
  };

  const importDatabaseFromServer = async (code: string) => {
    const cleanCode = (code || '').trim().toUpperCase();
    if (!cleanCode || cleanCode.length !== 4) {
      showToast('Validation Block: Sync code must be exactly 4 letters.', 'error');
      return false;
    }

    setIsImporting(true);
    try {
      const response = await fetch(`/api/sync/retrieve/${cleanCode}`);
      if (!response.ok) {
        const errObj = await response.json().catch(() => ({}));
        throw new Error(errObj.error || 'Sync code not found or expired.');
      }

      const data = await response.json();
      if (data.success && data.payload) {
        const parsed = data.payload;
        if (parsed.users && parsed.schedules && parsed.sections) {
          if (parsed.branches) setBranches(parsed.branches);
          if (parsed.sections) setSections(parsed.sections);
          if (parsed.subjects) setSubjects(parsed.subjects);
          if (parsed.users) setUsers(parsed.users);
          if (parsed.studentProfiles) setStudentProfiles(parsed.studentProfiles);
          if (parsed.teacherProfiles) setTeacherProfiles(parsed.teacherProfiles);
          if (parsed.schedules) setSchedules(parsed.schedules);
          if (parsed.sessions) setSessions(parsed.sessions);
          if (parsed.attendanceRecords) setAttendanceRecords(parsed.attendanceRecords);
          
          // Save immediately to local storage
          localStorage.setItem('niet_branches', JSON.stringify(parsed.branches || []));
          localStorage.setItem('niet_sections', JSON.stringify(parsed.sections || []));
          localStorage.setItem('niet_subjects', JSON.stringify(parsed.subjects || []));
          localStorage.setItem('niet_users', JSON.stringify(parsed.users || []));
          localStorage.setItem('niet_student_profiles', JSON.stringify(parsed.studentProfiles || []));
          localStorage.setItem('niet_teacher_profiles', JSON.stringify(parsed.teacherProfiles || []));
          localStorage.setItem('niet_schedules', JSON.stringify(parsed.schedules || []));
          localStorage.setItem('niet_sessions', JSON.stringify(parsed.sessions || []));
          localStorage.setItem('niet_attendance_records', JSON.stringify(parsed.attendanceRecords || []));
          
          showToast(`Noida Enterprise state synchronized using Code: ${cleanCode}!`, 'success');
          return true;
        } else {
          throw new Error('Payload structure invalid.');
        }
      } else {
        throw new Error('Invalid response structure received.');
      }
    } catch (e: any) {
      console.error(e);
      showToast(e.message || 'Synchronization failed.', 'error');
      return false;
    } finally {
      setIsImporting(false);
    }
  };

  const resetDatabaseToDefaults = () => {
    localStorage.removeItem('niet_branches');
    localStorage.removeItem('niet_sections');
    localStorage.removeItem('niet_subjects');
    localStorage.removeItem('niet_users');
    localStorage.removeItem('niet_student_profiles');
    localStorage.removeItem('niet_teacher_profiles');
    localStorage.removeItem('niet_schedules');
    localStorage.removeItem('niet_sessions');
    localStorage.removeItem('niet_attendance_records');
    localStorage.removeItem('niet_scanned_students_list');
    localStorage.removeItem('niet_teacher_active_session');

    setBranches(initialBranches);
    setSections(initialSections);
    setSubjects(initialSubjects);
    setUsers(initialUsers);
    setStudentProfiles(initialStudentProfiles);
    setTeacherProfiles([initialTeacherProfile]);
    setSchedules(initialSchedules);
    setSessions([]);
    setAttendanceRecords([]);
    setScannedStudentsList([]);
    setTeacherActiveSession(null);

    showToast('Database reset to NIET campus defaults.', 'warning');
  };

  const activeTeacherProfile = teacherProfiles.find(tp => tp.teacherUid === currentUser.uid) || {
    teacherUid: currentUser.uid,
    employeeCode: 'EMP-NIET-' + (currentUser.uid.split('_')[1] ? currentUser.uid.split('_')[1].substring(0, 4).toUpperCase() : 'NEW'),
    department: 'Computer Science & Engineering',
    isProfileConfirmed: false,
    assignedSubjects: ['KCS-501']
  };

  // Handle student password configuration (exactly once rule)
  const [passwordForm, setPasswordForm] = useState({ oldPass: '', newPass: '', confirmPass: '' });
  const handlePasswordChange = (uid: string) => {
    if (passwordForm.newPass.length < 8) {
      showToast('Password must be at least 8 alphanumeric characters.', 'error');
      return;
    }
    if (passwordForm.newPass !== passwordForm.confirmPass) {
      showToast('Passwords do not match.', 'error');
      return;
    }

    setUsers(prev => prev.map(u => {
      if (u.uid === uid) {
        return { ...u, password: passwordForm.newPass, passwordChangedOnce: true };
      }
      return u;
    }));
    
    // Also update current active user state representation 
    setCurrentUser(u => ({ ...u, password: passwordForm.newPass, passwordChangedOnce: true }));
    showToast('Credentials updated successfully. System self-service reset has been permanently locked.', 'success');
    setPasswordSavedPopup(true);
  };

  // Core Attendance QR Scanner Animation + Simulation states 
  const [totpCountdown, setTotpCountdown] = useState(60);
  const [currentTotpToken, setCurrentTotpToken] = useState('N-492-CS');

  // Multi-factor checking flags
  const [scanState, setScanState] = useState<'idle' | 'scanning' | 'passed' | 'failed'>('idle');
  const [qrValidationError, setQrValidationError] = useState<{ type: 'wrong_qr' | 'selfie_detected'; codeScanned: string } | null>(null);
  const [geoState, setGeoState] = useState<'idle' | 'fetching' | 'passed' | 'failed'>('idle');
  const [selfieState, setSelfieState] = useState<'idle' | 'camera_request' | 'streaming' | 'preview' | 'passed'>('idle');
  const [classPicState, setClassPicState] = useState<'idle' | 'camera_request' | 'streaming' | 'preview' | 'passed'>('idle');
  
  // Real Captured Location Values
  const [capturedLocation, setCapturedLocation] = useState<{ lat: number; lon: number; distance: number } | null>(null);
  const [selfiePhotoPath, setSelfiePhotoPath] = useState<string | null>(null);
  const [classPicPhotoPath, setClassPicPhotoPath] = useState<string | null>(null);
  
  // Proxy tampering simulator flags 
  const [simulateProxyCheat, setSimulateProxyCheat] = useState(false);
  const [simulateFingerprintClash, setSimulateFingerprintClash] = useState(false);

  // Teacher Panel Active Session Creator States
  const [teacherActiveSession, setTeacherActiveSession] = useState<AttendanceSession | null>(() => {
    const local = localStorage.getItem('niet_teacher_active_session');
    return local ? JSON.parse(local) : null;
  });
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [sessionLectureTime, setSessionLectureTime] = useState<number>(50); // duration in mins
  const [sessionClassSize, setSessionClassSize] = useState<number>(70); // 70 students assigned
  const [attachedPhotos, setAttachedPhotos] = useState<{ classroom: string | null; board: string | null }>({ classroom: null, board: null });
  const [teacherCameraActive, setTeacherCameraActive] = useState<'classroom' | 'board' | null>(null);
  const [scannedStudentsList, setScannedStudentsList] = useState<{ uid: string; rName: string; rNo: string; scannedAt: string }[]>(() => {
    const local = localStorage.getItem('niet_scanned_students_list');
    return local ? JSON.parse(local) : [];
  });

  useEffect(() => {
    localStorage.setItem('niet_teacher_active_session', JSON.stringify(teacherActiveSession));
  }, [teacherActiveSession]);

  useEffect(() => {
    localStorage.setItem('niet_scanned_students_list', JSON.stringify(scannedStudentsList));
  }, [scannedStudentsList]);

  // Student Predictive Slider State
  const [predictedFutureRate, setPredictedFutureRate] = useState<number>(85);

  // Simulation step: Countdown timer for TOTP shifting
  useEffect(() => {
    const timer = setInterval(() => {
      setTotpCountdown(prev => {
        if (prev <= 1) {
          // Regenerate dynamic shifting token
          const tokens = ['N-492-CS', 'N-105-DB', 'N-882-AL', 'N-301-WC', 'N-771-KB'];
          const randToken = tokens[Math.floor(Math.random() * tokens.length)];
          setCurrentTotpToken(randToken);
          return 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const isAlreadyCheckedIn = !!teacherActiveSession && attendanceRecords.some(
    r => r.sessionId === teacherActiveSession.sessionId && r.studentUid === currentUser.uid
  );

  // Sequential Gate Chain with Manual QR Scan Initiation
  useEffect(() => {
    if (!isAuthenticated || currentUser.role !== UserRole.STUDENT || !teacherActiveSession || teacherActiveSession.status !== SessionStatus.ACTIVE) {
      return;
    }

    // Stop chain if user is already recorded/checked in for this session
    if (isAlreadyCheckedIn) {
      return;
    }

    // Gate 1: Proximity QR is manually checked in the webcam capture container, so we do not auto-advance here.

    // Gate 2: Geofence Verification
    if (scanState === 'passed' && geoState === 'idle') {
      setGeoState('fetching');
      showToast('Advancing seamlessly to Gate 2: Requesting Device GPS Geolocation...', 'info');
      return;
    }

    if (geoState === 'fetching') {
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            const userLat = position.coords.latitude;
            const userLon = position.coords.longitude;
            const distance = getHaversineDistance(userLat, userLon, NIET_GPS.lat, NIET_GPS.lon);
            setCapturedLocation({ lat: userLat, lon: userLon, distance });
            
            showToast(`Real Geolocation Acquired: Lat ${userLat.toFixed(4)}, Lon ${userLon.toFixed(4)}`, 'info');
            
            // Allow proximity bypass or standard validation boundaries
            const verifiedDist = simulateProxyCheat ? 12 : distance;
            
            if (verifiedDist <= NIET_GPS.maxRadius) {
              setGeoState('passed');
              showToast(`Gate 2 OK: Device validated inside NIET perimeter (${verifiedDist.toFixed(1)}m)`, 'success');
            } else {
              setGeoState('failed');
              showToast(`GEOFENCE FAULT: Device reports ${verifiedDist.toFixed(0)}m outside NIET limits. Toggle Sandbox cheat below to bypass if testing from home.`, 'error');
            }
          },
          (error) => {
            // Log/inform issues, fallback gracefully to telemetry simulation
            showToast(`GPS Access: ${error.message}. Activating smart simulated telemetry fallback...`, 'warning');
            const userLat = simulateProxyCheat ? 28.512200 : 28.461820; 
            const userLon = simulateProxyCheat ? 77.521100 : 77.499110;
            const distance = getHaversineDistance(userLat, userLon, NIET_GPS.lat, NIET_GPS.lon);
            setCapturedLocation({ lat: userLat, lon: userLon, distance });
            
            // Let the student succeed in simulator
            setGeoState('passed');
            showToast(`Gate 2 OK: Simulated telemetry validated inside NIET perimeter (${distance.toFixed(1)}m)`, 'success');
          },
          { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
        );
      } else {
        // Fallback directly
        const userLat = simulateProxyCheat ? 28.512200 : 28.461820; 
        const userLon = simulateProxyCheat ? 77.521100 : 77.499110;
        const distance = getHaversineDistance(userLat, userLon, NIET_GPS.lat, NIET_GPS.lon);
        setCapturedLocation({ lat: userLat, lon: userLon, distance });
        setGeoState('passed');
        showToast('Telemetry Fallback: GPS validated.', 'success');
      }
    }

    // Gate 3: Face Detection selfie capture
    if (scanState === 'passed' && geoState === 'passed' && selfieState === 'idle') {
      setSelfieState('camera_request');
      showToast('Advancing to Gate 3: Unlocked Face Scanner. Pls click Take Frame to capture selfie.', 'info');
      return;
    }

    // Gate 4: Classroom back camera picture
    if (scanState === 'passed' && geoState === 'passed' && selfieState === 'passed' && classPicState === 'idle') {
      setClassPicState('camera_request');
      showToast('Advancing to Gate 4: Unlocked Classroom Validator. Please enable back camera access.', 'info');
      return;
    }

    // Auto Commit once all four gates are passed
    if (scanState === 'passed' && geoState === 'passed' && selfieState === 'passed' && classPicState === 'passed') {
      const commitTimer = setTimeout(() => {
        // Biometric hardware canvas fingerprint duplication audit check (anti-proxy protection)
        const sameFingerprintLogs = attendanceRecords.filter(r => 
          r.sessionId === teacherActiveSession.sessionId && 
          r.deviceFingerprintScanned === simulateCanvasFingerprint(currentUser.fullName)
        );

        if (sameFingerprintLogs.length > 0 || simulateFingerprintClash) {
          showToast('Biometric Fingerprint Match DUPLICATE! Transmitting Proxy Tamper Warning...', 'error');
          const flaggedRecord: StudentAttendance = {
            attendanceId: Math.floor(Math.random() * 1000000),
            sessionId: teacherActiveSession.sessionId,
            studentUid: currentUser.uid,
            status: AttendanceStatus.FLAGGED_PROXY,
            gpsLat: capturedLocation?.lat || 0,
            gpsLon: capturedLocation?.lon || 0,
            distanceFromCenterMeters: capturedLocation?.distance || 0,
            selfieUrl: selfiePhotoPath || 'TAMPER_ALERT_SELFIE_PATH',
            classroomPhotoUrl: classPicPhotoPath || 'TAMPER_ALERT_CLASS_PATH',
            deviceFingerprintScanned: simulateCanvasFingerprint(currentUser.fullName) + (simulateFingerprintClash ? '_CLASH' : ''),
            recordedAt: new Date().toISOString()
          };
          setAttendanceRecords(prev => [...prev, flaggedRecord]);
        } else {
          const successRecord: StudentAttendance = {
            attendanceId: Math.floor(Math.random() * 1000000),
            sessionId: teacherActiveSession.sessionId,
            studentUid: currentUser.uid,
            status: AttendanceStatus.PRESENT,
            gpsLat: capturedLocation?.lat || 28.461801,
            gpsLon: capturedLocation?.lon || 77.499101,
            distanceFromCenterMeters: capturedLocation?.distance || 1.4,
            selfieUrl: selfiePhotoPath || 'LEGIT_VERIFIED_SELFIE',
            classroomPhotoUrl: classPicPhotoPath || 'LEGIT_VERIFIED_CLASS',
            deviceFingerprintScanned: simulateCanvasFingerprint(currentUser.fullName),
            recordedAt: new Date().toISOString()
          };
          setAttendanceRecords(prev => [...prev, successRecord]);
          
          // Push to active teacher's list if present in real time
          setScannedStudentsList(prev => {
            const exists = prev.some(item => item.uid === currentUser.uid);
            if (!exists) {
              return [
                ...prev,
                {
                  uid: currentUser.uid,
                  rName: currentUser.fullName,
                  rNo: studentProfiles.find(p => p.studentUid === currentUser.uid)?.rollNo || '2200540100084',
                  scannedAt: new Date().toLocaleTimeString()
                }
              ];
            }
            return prev;
          });

          showToast(`Presence logged! Verified successfully in Noida Campus records with Selfie & Class captures.`, 'success');
        }

        // Return components back to idle
        setScanState('idle');
        setGeoState('idle');
        setSelfieState('idle');
        setClassPicState('idle');
      }, 1500);
      return () => clearTimeout(commitTimer);
    }

  }, [
    isAuthenticated, 
    currentUser, 
    teacherActiveSession, 
    scanState, 
    geoState, 
    selfieState, 
    classPicState,
    selfiePhotoPath,
    classPicPhotoPath,
    simulateProxyCheat, 
    simulateFingerprintClash,
    currentTotpToken,
    isAlreadyCheckedIn
  ]);

  // Dynamic Synchronizer for Router and Auth States (Security Middleware)
  useEffect(() => {
    // If not authenticated and trying to access dashboard paths:
    if (!isAuthenticated) {
      if (routePath === '/student/dashboard' || routePath === '/teacher/dashboard' || routePath === '/admin/dashboard') {
        navigateTo('/');
        setAuthScreen('gateway');
        showToast('Please select your identity gateway to initiate secure session authentication.', 'info');
      }
      return;
    }

    // Authenticated role validation middleware
    const userRole = currentUser.role;
    
    // Check for role vs path mismatch
    if (userRole === UserRole.STUDENT) {
      if (routePath.includes('/teacher') || routePath.includes('/admin')) {
        // Strict boundary infraction!
        setSecurityIncident({
          active: true,
          timestamp: new Date().toLocaleTimeString(),
          attemptedPath: routePath,
          user: currentUser.fullName,
          role: 'STUDENT',
          details: 'Attempted URL directory traversal to restricted Staff console.'
        });
        navigateTo('/student/dashboard');
        showToast('SECURITY BLOCK: Student cannot access Teacher or Admin portals.', 'error');
        
        setViolationCount(prev => {
          const nextCount = prev + 1;
          if (nextCount >= 2) {
            showToast('CRITICAL VIOLATION: Excessive boundary infractions. Revoking session.', 'error');
            setTimeout(() => {
              setIsAuthenticated(false);
              setAuthScreen('gateway');
              setSecurityIncident(null);
            }, 3005);
            return 0;
          }
          return nextCount;
        });
      } else {
        // Lock activeRole to matching student state
        if (activeRole !== UserRole.STUDENT) {
          setActiveRole(UserRole.STUDENT);
        }
      }
    } 
    else if (userRole === UserRole.TEACHER) {
      if (routePath.includes('/student') || routePath.includes('/admin')) {
        setSecurityIncident({
          active: true,
          timestamp: new Date().toLocaleTimeString(),
          attemptedPath: routePath,
          user: currentUser.fullName,
          role: 'TEACHER',
          details: 'Staff credentials restricted from Admin center and Student check-in clients.'
        });
        navigateTo('/teacher/dashboard');
        showToast('SECURITY BLOCK: Route restricted.', 'error');
      } else {
        if (activeRole !== UserRole.TEACHER) {
          setActiveRole(UserRole.TEACHER);
        }
      }
    }
    else if (userRole === UserRole.ADMIN) {
      if (routePath.includes('/student') || routePath.includes('/teacher')) {
        setSecurityIncident({
          active: true,
          timestamp: new Date().toLocaleTimeString(),
          attemptedPath: routePath,
          user: currentUser.fullName,
          role: 'ADMIN',
          details: 'Enterprise Dean Admin role isolated from student hardware beacons.'
        });
        navigateTo('/admin/dashboard');
        showToast('SECURITY BLOCK: View restricted.', 'error');
      } else {
        if (activeRole !== UserRole.ADMIN) {
          setActiveRole(UserRole.ADMIN);
        }
      }
    }
  }, [routePath, isAuthenticated, currentUser]);

  const handleManualUrlType = (path: string) => {
    let cleaned = path.trim();
    if (!cleaned.startsWith('/')) {
      cleaned = '/' + cleaned;
    }
    
    // Attempt navigation
    navigateTo(cleaned);
  };

  // Simulating teacher scanning students. Removed automatic simulation to meet user request.
  useEffect(() => {
    // Only student scan. Real-time checklist population is handled manually or via student dashboard.
  }, [teacherActiveSession]);

  // Admin Shortage Alerts Draft & Sent Logs
  const [shortageRoster, setShortageRoster] = useState<ShortageAlert[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('ALL');

  // Compile full shortage records by checking math statistics against 75%
  useEffect(() => {
    const rawRoster: ShortageAlert[] = [];
    const activeSectionId = 101; 
    const stds = studentProfiles.filter(sp => sp.sectionId === activeSectionId);
    
    stds.forEach(sp => {
      const u = users.find(usr => usr.uid === sp.studentUid);
      if (!u) return;

      subjects.forEach(sub => {
        const stats = calculateSubjectAnalytics(sp.studentUid, sub.subjectCode, sub.subjectName, attendanceRecords, sessions, schedules);
        if (stats.percentage < 75) {
          rawRoster.push({
            studentUid: sp.studentUid,
            studentName: u.fullName,
            rollNo: sp.rollNo,
            email: u.email,
            sectionName: 'CS-A',
            subjectCode: sub.subjectCode,
            subjectName: sub.subjectName,
            percentage: Number(stats.percentage.toFixed(1)),
            phoneDraft: `ALERT: Dear Parent, attendance of your ward ${u.fullName} (Roll: ${sp.rollNo}) in NIET ${sub.subjectCode} is currently at critical ${stats.percentage.toFixed(1)}%. Min required is 75%. Ward may be deferred from final examination.`,
            emailDraft: `Subject: Mandatory Attendance Shortage Warning - NIET Department Academics\n\nDear Parent/Student,\nThis is an official system aviso from the Noida Institute of Engineering and Technology (NIET). Roll No ${sp.rollNo}, name ${u.fullName}, is currently reporting an attendance volume of ${stats.percentage.toFixed(1)}% in reference subject "${sub.subjectName} (${sub.subjectCode})". This fails the institutional minimum standard criteria (75%). Please ensure full attendance in remaining lectures.\n\nRegard,\nDean Academics, NIET.`,
            smsSent: false,
            emailSent: false
          });
        }
      });
    });
    setShortageRoster(rawRoster);
  }, [attendanceRecords, sessions, studentProfiles, users, subjects]);

  // --- Student Real-Time & Predictive Calculations ---
  const activeStudentUid = currentUser.role === UserRole.STUDENT ? currentUser.uid : 'student_rahul';
  
  // Only display subjects allocated to the active student's class section/branch in the schedule
  const activeStudentProfileCurrent = studentProfiles.find(sp => sp.studentUid === activeStudentUid);
  const activeStudentSectionIdCurrent = activeStudentProfileCurrent?.sectionId || 101;

  const assignedSubjectCodes = schedules
    .filter(slot => slot.sectionId === activeStudentSectionIdCurrent)
    .map(slot => slot.subjectCode);

  const studentAssignedSubjects = subjects.filter(sub => 
    assignedSubjectCodes.includes(sub.subjectCode)
  );

  const studentSummaries = (studentAssignedSubjects.length > 0 ? studentAssignedSubjects : subjects).map(sub => 
    calculateSubjectAnalytics(activeStudentUid, sub.subjectCode, sub.subjectName, attendanceRecords, sessions, schedules)
  );

  // Real-time teacher active session proxy flagged records
  const activeSessionFlaggedRecords = attendanceRecords.filter(r => 
    teacherActiveSession && 
    r.sessionId === teacherActiveSession.sessionId && 
    r.status === AttendanceStatus.FLAGGED_PROXY
  );

  const totalConducted = studentSummaries.reduce((sum, s) => sum + s.conductedLectures, 0);
  const totalAttended = studentSummaries.reduce((sum, s) => sum + s.attendedLectures, 0);
  const dynamicOverallPercentage = totalConducted > 0 ? (totalAttended / totalConducted) * 100 : 0;

  // Predictive Syllabus Model (e.g. 45 Standard Lectures)
  const TOTAL_SYLLABUS_LECTURES = 45;
  const predictedSubjects = studentSummaries.map(s => {
    const remaining = Math.max(0, TOTAL_SYLLABUS_LECTURES - s.conductedLectures);
    const predictedAttendedFuture = Math.round(remaining * (predictedFutureRate / 100));
    const totalPredictedAttended = s.attendedLectures + predictedAttendedFuture;
    const finalPercentage = (totalPredictedAttended / TOTAL_SYLLABUS_LECTURES) * 100;
    const isEligible = finalPercentage >= 75.0;

    const neededToHit75 = Math.ceil(0.75 * TOTAL_SYLLABUS_LECTURES);
    const deficitInAttended = Math.max(0, neededToHit75 - s.attendedLectures);
    const requiredFutureAttendanceRate = remaining > 0 ? Math.min(100, Math.max(0, Math.ceil((deficitInAttended / remaining) * 100))) : 0;

    return {
      ...s,
      remaining,
      predictedAttendedFuture,
      totalPredictedAttended,
      finalPercentage,
      isEligible,
      deficitInAttended,
      requiredFutureAttendanceRate
    };
  });

  const totalProjAttended = predictedSubjects.reduce((sum, s) => sum + s.totalPredictedAttended, 0);
  const totalProjClasses = subjects.length * TOTAL_SYLLABUS_LECTURES; // 180 (4 * 45)
  const projOverallPercentage = (totalProjAttended / totalProjClasses) * 100;

  // Permit probability calculator
  let permitProbability = 0;
  if (projOverallPercentage >= 75) {
    permitProbability = Math.round(Math.min(100, 75 + (projOverallPercentage - 75) * 5));
  } else {
    permitProbability = Math.round(Math.max(0, ((projOverallPercentage - 60) / 15) * 75));
  }

  // Dynamic statistics calculations for Admins and Management Portal
  const totalRegisteredStudents = studentProfiles.length;

  let dynamicCumulativeAverage = 0;
  let totalConductedLecturesAll = 0;
  let totalAttendedLecturesAll = 0;

  studentProfiles.forEach(sp => {
    subjects.forEach(sub => {
      const stats = calculateSubjectAnalytics(sp.studentUid, sub.subjectCode, sub.subjectName, attendanceRecords, sessions, schedules);
      totalConductedLecturesAll += stats.conductedLectures;
      totalAttendedLecturesAll += stats.attendedLectures;
    });
  });

  if (totalConductedLecturesAll > 0) {
    dynamicCumulativeAverage = (totalAttendedLecturesAll / totalConductedLecturesAll) * 100;
  }

  // Render Simulation context banner and core portals
  return (
    <div className="min-h-screen bg-slate-100 flex flex-col relative pb-12">
      {/* --- NOTIFICATION TOAST --- */}
      <AnimatePresence>
        {toast && (
          <motion.div 
            initial={{ opacity: 0, y: -40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -40 }}
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded shadow-md flex items-center gap-3 border ${
              toast.type === 'success' ? 'bg-emerald-550 text-white border-emerald-600 bg-emerald-650' :
              toast.type === 'error' ? 'bg-rose-600 text-white border-rose-700' :
              toast.type === 'warning' ? 'bg-amber-500 text-slate-900 border-amber-650' : 'bg-brand-blue text-white border-blue-700 bg-sky-950'
            }`}
          >
            {toast.type === 'success' && <CheckCircle size={18} />}
            {toast.type === 'error' && <ShieldAlert size={18} />}
            {toast.type === 'warning' && <AlertTriangle size={18} />}
            <span className="text-sm font-medium">{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* --- HIGH INTEGRITY ROUTE GUARD INCIDENT OVERLAY --- */}
      <AnimatePresence>
        {securityIncident && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4 font-sans"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white border-2 border-red-200 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden"
            >
              <div className="bg-red-700 text-white p-6 flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-red-800 flex items-center justify-center text-red-100 animate-pulse">
                  <ShieldAlert size={28} />
                </div>
                <div>
                  <h3 className="text-base font-bold tracking-tight uppercase font-mono">403 Forbidden: Security Breach</h3>
                  <p className="text-[10px] text-red-200 font-mono">INTRANET ROUTE GUARD PROTOCOL ACTIVE</p>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div className="bg-red-50 border border-red-100 rounded-lg p-4 text-xs text-red-950 leading-relaxed font-mono">
                  <span className="block font-bold text-red-850 text-xs mb-1">🚨 ROUTE TAMPERING INTERCEPTED</span>
                  Our advanced Security Middleware has blocked an unauthorized folder traversal or manual URL directory change from your standard session context.
                </div>

                <div className="grid grid-cols-3 gap-2 bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs font-mono">
                  <div className="col-span-1 text-slate-500">Attempted Path:</div>
                  <div className="col-span-2 text-slate-900 font-bold break-all text-red-800">{securityIncident.attemptedPath}</div>

                  <div className="col-span-1 text-slate-500">Active User:</div>
                  <div className="col-span-2 text-slate-900 font-semibold">{securityIncident.user}</div>

                  <div className="col-span-1 text-slate-500">Assigned Role:</div>
                  <div className="col-span-2 text-slate-900 font-bold uppercase text-red-800">
                    {securityIncident.role}
                  </div>

                  <div className="col-span-1 text-slate-500 text-[10px]">Breach Count:</div>
                  <div className="col-span-2 text-slate-600 text-[10px]">{violationCount} / 2 (Log out at 2)</div>
                </div>

                <p className="text-xs text-slate-500 leading-normal font-sans">
                  In compliance with Noida Institute of Engineering and Technology (NIET) Security Directive CS-2026, standard student nodes are fully isolated from departmental operations. All incidents are logged automatically.
                </p>

                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => {
                      setSecurityIncident(null);
                      if (currentUser.role === UserRole.STUDENT) {
                        navigateTo('/student/dashboard');
                      } else if (currentUser.role === UserRole.TEACHER) {
                        navigateTo('/teacher/dashboard');
                      } else {
                        navigateTo('/admin/dashboard');
                      }
                    }}
                    className="flex-1 bg-[#1e3a8a] text-white font-bold py-2 px-4 rounded text-xs hover:bg-blue-900 transition text-center cursor-pointer shadow-sm"
                  >
                    Return to Safe Dashboard Context
                  </button>
                  <button
                    onClick={() => {
                      setIsAuthenticated(false);
                      setAuthScreen('gateway');
                      setSecurityIncident(null);
                      setViolationCount(0);
                      showToast('Unresolved security token destroyed. Session revoked.', 'error');
                    }}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-750 font-bold rounded text-xs transition cursor-pointer"
                    title="Simulate manual safety override by resetting cookies and revoking active user context tokens"
                  >
                    Revoke Token
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>



      {isAuthenticated && (
        <>
          {/* --- MAIN NAVIGATION BAR (White and Royal Blue Palette) --- */}
          <header id="main-header" className="bg-white border-b border-slate-200 shadow-sm sticky top-0 z-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded bg-[#1e3a8a] flex items-center justify-center text-white font-bold text-lg shadow-sm">
                  Att
                </div>
                <div>
                  <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
                    Attenza
                    <span className="text-xs bg-[#eff6ff] text-[#1e3a8a] font-semibold px-2 py-0.5 rounded border border-blue-200">
                      College Ecosystem
                    </span>
                  </h1>
                  <p className="text-[10px] text-slate-500 font-mono tracking-wider">OFFICIAL SYSTEM OF NIET NOIDA</p>
                </div>
              </div>

              {/* ADMIN CENTRAL GLOBAL SEARCH BAR */}
              {activeRole === UserRole.ADMIN && (
                <div id="admin-global-search-container" className="flex-1 max-w-sm mx-4 relative hidden md:block z-50">
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search name, roll no, or teacher code..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-full pl-9 pr-8 py-1.5 text-xs focus:bg-white focus:border-[#1e3a8a] focus:ring-1 focus:ring-[#1e3a8a] focus:outline-none transition font-sans text-slate-800 placeholder:text-slate-400"
                      value={globalSearchQuery}
                      onChange={(e) => setGlobalSearchQuery(e.target.value)}
                    />
                    {globalSearchQuery && (
                      <button 
                        onClick={() => setGlobalSearchQuery('')} 
                        className="absolute right-3 top-2 text-slate-400 hover:text-slate-600 font-bold font-mono text-[10px]"
                        title="Clear search query"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Search Autocomplete Dropdown List */}
                  {globalSearchQuery.trim().length > 0 && (
                    <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-[999] max-h-80 overflow-y-auto">
                      <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-100 flex justify-between items-center text-[8.5px] font-mono font-bold text-slate-400">
                        <span>SEARCH MATCHES FOR "{globalSearchQuery.toUpperCase()}"</span>
                        <span>{
                          users.filter(u => {
                            if (u.role === UserRole.ADMIN) return false;
                            const query = globalSearchQuery.toLowerCase();
                            const matchesName = u.fullName.toLowerCase().includes(query);
                            const matchesEmail = u.email.toLowerCase().includes(query);
                            const recordMatchesRoll = u.role === UserRole.STUDENT && studentProfiles.some(sp => 
                              sp.studentUid === u.uid && (
                                sp.rollNo.toLowerCase().includes(query) ||
                                sp.admissionNo.toLowerCase().includes(query)
                              )
                            );
                            const recordMatchesEmp = u.role === UserRole.TEACHER && teacherProfiles.some(tp => 
                              tp.teacherUid === u.uid && (
                                tp.employeeCode.toLowerCase().includes(query) ||
                                tp.department.toLowerCase().includes(query)
                              )
                            );
                            return matchesName || matchesEmail || recordMatchesRoll || recordMatchesEmp;
                          }).length
                        } FOUND</span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {users
                          .filter(u => {
                            if (u.role === UserRole.ADMIN) return false;
                            const query = globalSearchQuery.toLowerCase();
                            const matchesName = u.fullName.toLowerCase().includes(query);
                            const matchesEmail = u.email.toLowerCase().includes(query);
                            const recordMatchesRoll = u.role === UserRole.STUDENT && studentProfiles.some(sp => 
                              sp.studentUid === u.uid && (
                                sp.rollNo.toLowerCase().includes(query) ||
                                sp.admissionNo.toLowerCase().includes(query)
                              )
                            );
                            const recordMatchesEmp = u.role === UserRole.TEACHER && teacherProfiles.some(tp => 
                              tp.teacherUid === u.uid && (
                                tp.employeeCode.toLowerCase().includes(query) ||
                                tp.department.toLowerCase().includes(query)
                              )
                            );
                            return matchesName || matchesEmail || recordMatchesRoll || recordMatchesEmp;
                          })
                          .slice(0, 7)
                          .map(u => {
                            const isStudent = u.role === UserRole.STUDENT;
                            const rollInfo = isStudent 
                              ? studentProfiles.find(sp => sp.studentUid === u.uid)?.rollNo 
                              : teacherProfiles.find(tp => tp.teacherUid === u.uid)?.employeeCode;
                            
                            return (
                              <div
                                key={u.uid}
                                onClick={() => {
                                  // Open details dossier in overlay popup modal
                                  setSelectedProfileUser(u);
                                  // Highlight table row in the directory list
                                  setHighlightedUserUid(u.uid);
                                  // Clear input query
                                  setGlobalSearchQuery('');
                                  showToast(`Retrieved academic record: ${u.fullName}`, 'success');

                                  // Scroll seamlessly to record row
                                  setTimeout(() => {
                                    const rowEl = document.getElementById(`user-row-${u.uid}`);
                                    if (rowEl) {
                                      rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                    } else {
                                      const directoryEl = document.getElementById('academic-directory-lookup-section');
                                      if (directoryEl) {
                                        directoryEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                      }
                                    }
                                  }, 150);

                                  // Clear dynamic temporary highlight after 3.5 seconds
                                  setTimeout(() => {
                                    setHighlightedUserUid(null);
                                  }, 3500);
                                }}
                                className="p-2.5 hover:bg-slate-50 cursor-pointer transition flex items-center justify-between text-left"
                              >
                                <div>
                                  <span className="font-bold text-slate-800 block text-xs">{u.fullName}</span>
                                  <span className="text-[10px] text-slate-500 block font-mono">{u.email}</span>
                                </div>
                                <div className="text-right flex flex-col items-end gap-1">
                                  <span className={`px-1.5 py-0.5 rounded text-[8.5px] font-bold font-mono tracking-wider ${
                                    isStudent ? 'bg-indigo-100 text-indigo-800' : 'bg-blue-100 text-[#1e3a8a]'
                                  }`}>
                                    {u.role}
                                  </span>
                                  {rollInfo && (
                                    <span className="text-[9px] font-mono text-slate-400 font-semibold tracking-wide">
                                      {isStudent ? `Roll: ${rollInfo}` : `ID: ${rollInfo}`}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        {users.filter(u => {
                          if (u.role === UserRole.ADMIN) return false;
                          const query = globalSearchQuery.toLowerCase();
                          const matchesName = u.fullName.toLowerCase().includes(query);
                          const matchesEmail = u.email.toLowerCase().includes(query);
                          const recordMatchesRoll = u.role === UserRole.STUDENT && studentProfiles.some(sp => 
                            sp.studentUid === u.uid && (
                              sp.rollNo.toLowerCase().includes(query) ||
                              sp.admissionNo.toLowerCase().includes(query)
                            )
                          );
                          const recordMatchesEmp = u.role === UserRole.TEACHER && teacherProfiles.some(tp => 
                            tp.teacherUid === u.uid && (
                              tp.employeeCode.toLowerCase().includes(query) ||
                              tp.department.toLowerCase().includes(query)
                            )
                          );
                          return matchesName || matchesEmail || recordMatchesRoll || recordMatchesEmp;
                        }).length === 0 && (
                          <div className="p-4 text-center text-slate-400 font-mono text-xs">
                            No match found for "{globalSearchQuery}"
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-4">
                {/* User details badge */}
                <div className="text-right hidden sm:block">
                  <p className="text-sm font-semibold text-slate-900">{currentUser.fullName}</p>
                  <p className="text-xs text-slate-500 font-mono">{currentUser.email}</p>
                </div>
                <div className="w-9 h-9 rounded-full bg-blue-100 border border-blue-300 text-brand-blue flex items-center justify-center font-bold text-sm">
                  {currentUser.fullName.split(' ').map(n=>n[0]).join('')}
                </div>
                <button
                  onClick={() => {
                    setIsAuthenticated(false);
                    setAuthScreen('gateway');
                    navigateTo('/');
                    setTypedUrl('/');
                    showToast('Logged out of system workspace.', 'info');
                  }}
                  title="Disconnect and return to identity gateway"
                  className="px-2.5 py-1 text-xs border border-slate-200 rounded text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition flex items-center gap-1 font-sans cursor-pointer h-9 shadow-sm"
                >
                  <LogIn size={14} className="rotate-185" />
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          </header>
        </>
      )}

      {!isAuthenticated ? (
        <div id="identity-gateway" className="flex-grow flex items-center justify-center px-4 py-8 md:py-16 bg-slate-50 relative overflow-hidden">
          {/* Decorative background grid pattern */}
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f0_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-30 pointer-events-none"></div>
          
          <div className="max-w-4xl w-full relative z-10 transition-all duration-300">
            {/* LOGO AND BRAND TITLE */}
            <div className="text-center mb-10">
              <div className="w-14 h-14 rounded-2xl bg-[#1e3a8a] flex items-center justify-center text-white font-extrabold text-2xl shadow-md mx-auto mb-4 tracking-tight">
                Att
              </div>
              <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">
                Attenza
              </h2>
              <p className="text-xs text-slate-500 font-mono tracking-widest mt-1.5 uppercase">
                Smart Attendance Management Ecosystem &middot; NIET Noida
              </p>
            </div>

            <AnimatePresence mode="wait">
              {authScreen === 'gateway' && (
                <motion.div
                  key="gateway"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-8"
                >
                  <div className="text-center">
                    <h3 className="text-lg font-bold text-slate-700 tracking-tight">
                      Identify Your Workspace Role
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 uppercase tracking-wide font-mono">
                      Please select your authorization credential tier below to access the college network.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* STUDENT CARD */}
                    <div 
                      id="role-card-student"
                      onClick={() => {
                        setActiveRole(UserRole.STUDENT);
                        setAuthScreen('login_student');
                        navigateTo('/student/login');
                        setTypedUrl('/student/login');
                      }}
                      className="bg-white border-2 border-slate-200 hover:border-[#1e3a8a] rounded-2xl shadow-sm hover:shadow-md transition-all p-6 text-center cursor-pointer group flex flex-col justify-between h-72"
                    >
                      <div className="pt-4">
                        <div className="w-14 h-14 bg-blue-50 text-[#1e3a8a] group-hover:bg-[#1e3a8a] group-hover:text-white transition-all rounded-full flex items-center justify-center mx-auto mb-4">
                          <Smartphone size={26} />
                        </div>
                        <h4 className="text-lg font-bold text-slate-800 group-hover:text-[#1e3a8a] transition-all">
                          Student Portal
                        </h4>
                        <p className="text-xs text-slate-505 mt-2 leading-relaxed">
                          Transmit presence signatures, view cumulative analytics tracker, and review compliance criteria logs.
                        </p>
                      </div>
                      <div className="pb-2">
                        <span className="text-xs font-semibold text-[#1e3a8a] inline-flex items-center gap-1 group-hover:underline">
                          Enter Student Gate &rarr;
                        </span>
                      </div>
                    </div>

                    {/* TEACHER CARD */}
                    <div 
                      id="role-card-teacher"
                      onClick={() => {
                        setActiveRole(UserRole.TEACHER);
                        setAuthScreen('login_teacher');
                        navigateTo('/teacher/login');
                        setTypedUrl('/teacher/login');
                      }}
                      className="bg-white border-2 border-slate-200 hover:border-[#1e3a8a] rounded-2xl shadow-sm hover:shadow-md transition-all p-6 text-center cursor-pointer group flex flex-col justify-between h-72"
                    >
                      <div className="pt-4">
                        <div className="w-14 h-14 bg-blue-50 text-[#1e3a8a] group-hover:bg-[#1e3a8a] group-hover:text-white transition-all rounded-full flex items-center justify-center mx-auto mb-4">
                          <Users size={26} />
                        </div>
                        <h4 className="text-lg font-bold text-slate-800 group-hover:text-[#1e3a8a] transition-all">
                          Faculty Console
                        </h4>
                        <p className="text-xs text-slate-505 mt-2 leading-relaxed">
                          Initiate live lecture QR series, capture audit snapshots, and commit attendance entries with relational constraints.
                        </p>
                      </div>
                      <div className="pb-2">
                        <span className="text-xs font-semibold text-[#1e3a8a] inline-flex items-center gap-1 group-hover:underline">
                          Enter Faculty Console &rarr;
                        </span>
                      </div>
                    </div>

                    {/* ADMIN CARD */}
                    <div 
                      id="role-card-admin"
                      onClick={() => {
                        setActiveRole(UserRole.ADMIN);
                        setAuthScreen('login_admin');
                        navigateTo('/admin/login');
                        setTypedUrl('/admin/login');
                      }}
                      className="bg-white border-2 border-slate-200 hover:border-[#1e3a8a] rounded-2xl shadow-sm hover:shadow-md transition-all p-6 text-center cursor-pointer group flex flex-col justify-between h-72"
                    >
                      <div className="pt-4">
                        <div className="w-14 h-14 bg-blue-50 text-[#1e3a8a] group-hover:bg-[#1e3a8a] group-hover:text-white transition-all rounded-full flex items-center justify-center mx-auto mb-4">
                          <ShieldAlert size={26} />
                        </div>
                        <h4 className="text-lg font-bold text-slate-800 group-hover:text-[#1e3a8a] transition-all">
                          Control Operations
                        </h4>
                        <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                          Monitor shortage rosters under 75%, trigger automated parental aviso alerts (SMS/Email), and manage curriculum files.
                        </p>
                      </div>
                      <div className="pb-2">
                        <span className="text-xs font-semibold text-[#1e3a8a] inline-flex items-center gap-1 group-hover:underline">
                          Enter Operations &rarr;
                        </span>
                      </div>
                    </div>


                  </div>
                </motion.div>
              )}

              {authScreen === 'login_student' && (
                <motion.div
                  key="login_student"
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.2 }}
                  className="max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-8 shadow-sm"
                >
                  <button 
                    onClick={() => {
                      setAuthScreen('gateway');
                      navigateTo('/');
                      setTypedUrl('/');
                    }}
                    className="text-xs text-slate-400 hover:text-slate-600 mb-6 flex items-center gap-1 font-mono transition"
                  >
                    &larr; Back to Role Gateway
                  </button>

                  <h3 className="text-2xl font-bold text-slate-900 tracking-tight">Student Login Interface</h3>
                  <p className="text-xs text-slate-500 font-mono mt-1 mb-6">STUDENT AUTHENTICATION LEVEL &middot; GATED COMPLIANCE</p>

                  <div className="space-y-4">
                    {/* Dynamic login message */}
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded text-xs text-slate-700 leading-normal">
                      <strong>Dual Auth Protocol:</strong> Please enter the official institutional email (ending with <span className="font-mono bg-white px-1 py-0.5 rounded border">@niet.co.in</span>) and password provisioned for you by the Admin.
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-mono">Student Email Address</label>
                      <input 
                        type="email"
                        required
                        placeholder="e.g. rahul@niet.co.in"
                        value={studentEmail}
                        onChange={(e) => setStudentEmail(e.target.value)}
                        className="w-full bg-white text-slate-800 border border-slate-200 rounded px-3 py-2 text-sm focus:border-[#1e3a8a] focus:outline-none font-mono"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-mono">Portal Access Password</label>
                      <input 
                        type="password"
                        required
                        placeholder="••••••••••••"
                        value={studentPassword}
                        onChange={(e) => setStudentPassword(e.target.value)}
                        className="w-full bg-white text-slate-800 border border-slate-200 rounded px-3 py-2 text-sm focus:border-[#1e3a8a] focus:outline-none font-mono"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (!studentEmail || !studentPassword) {
                          showToast('Validation Block: Please enter both email and password.', 'error');
                          return;
                        }
                        const targetUser = users.find(u => u.email.toLowerCase() === studentEmail.toLowerCase() && u.role === UserRole.STUDENT);
                        if (!targetUser) {
                          showToast('Access Blocked: No registered student account found with this email. Ask Admin to provision it first.', 'error');
                          return;
                        }
                        const matchPass = targetUser.password || 'password';
                        if (studentPassword !== matchPass) {
                          showToast('Authentication Block: Incorrect credentials entered.', 'error');
                          return;
                        }

                        // Authenticate
                        setActiveRole(UserRole.STUDENT);
                        setCurrentUser(targetUser);
                        setIsAuthenticated(true);
                        navigateTo('/student/dashboard');
                        setTypedUrl('/student/dashboard');
                        showToast(`Successfully logged in as Student: ${targetUser.fullName}`, 'success');
                      }}
                      className="w-full bg-[#1e3a8a] hover:bg-blue-900 text-white font-bold tracking-wide py-2.5 rounded shadow text-sm transition mt-2 cursor-pointer text-center"
                    >
                      Secure Student Verify & Enter
                    </button>
                  </div>
                </motion.div>
              )}

              {authScreen === 'login_teacher' && (
                <motion.div
                  key="login_teacher"
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.2 }}
                  className="max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-8 shadow-sm"
                >
                  <button 
                    onClick={() => {
                      setAuthScreen('gateway');
                      navigateTo('/');
                      setTypedUrl('/');
                    }}
                    className="text-xs text-slate-400 hover:text-slate-600 mb-6 flex items-center gap-1 font-mono transition"
                  >
                    &larr; Back to Role Gateway
                  </button>

                  <h3 className="text-2xl font-bold text-slate-900 tracking-tight">Faculty Credentials Entrance</h3>
                  <p className="text-xs text-slate-500 font-mono mt-1 mb-6">SECURE DIRECT DEPARTMENT INTAKE VERIFICATION</p>

                  <div className="space-y-4">
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded text-xs text-slate-700 leading-normal">
                      <strong>Institutional Faculty Auth:</strong> Please enter the official institutional email (ending with <span className="font-mono bg-white px-1 py-0.5 rounded border">@niet.co.in</span>) and password provisioned for you by the Admin.
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-mono">Assigned institutional Email</label>
                      <input 
                        type="email"
                        placeholder="teacher@niet.co.in"
                        value={teacherEmail}
                        onChange={(e)=>setTeacherEmail(e.target.value)}
                        className="w-full bg-white text-slate-800 border border-slate-200 rounded px-3 py-2 text-sm focus:border-[#1e3a8a] focus:outline-none font-mono"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-mono">Faculty Access Password</label>
                      <input 
                        type="password"
                        placeholder="••••••••••••"
                        value={teacherPassword}
                        onChange={(e)=>setTeacherPassword(e.target.value)}
                        className="w-full bg-white text-slate-800 border border-slate-200 rounded px-3 py-2 text-sm focus:border-[#1e3a8a] focus:outline-none font-mono"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (!teacherEmail || !teacherPassword) {
                          showToast('Validation Block: Please enter both email and password.', 'error');
                          return;
                        }
                        const targetUser = users.find(u => u.email.toLowerCase() === teacherEmail.toLowerCase() && u.role === UserRole.TEACHER);
                        if (!targetUser) {
                          showToast('Access Blocked: No registered faculty account found with this email. Ask Admin to provision it first.', 'error');
                          return;
                        }
                        const matchPass = targetUser.password || 'password';
                        if (teacherPassword !== matchPass) {
                          showToast('Authentication Block: Incorrect credentials entered.', 'error');
                          return;
                        }
                        
                        setActiveRole(UserRole.TEACHER);
                        setCurrentUser(targetUser);
                        setIsAuthenticated(true);
                        navigateTo('/teacher/dashboard');
                        setTypedUrl('/teacher/dashboard');
                        showToast(`Staff Verify Complete: Entering ${targetUser.fullName}'s Departmental workspace.`, 'success');
                      }}
                      className="w-full bg-[#1e3a8a] hover:bg-blue-900 text-white font-bold tracking-wide py-2.5 rounded shadow text-sm transition mt-2 cursor-pointer text-center"
                    >
                      Authenticate Faculty Workspace
                    </button>
                  </div>
                </motion.div>
              )}

              {authScreen === 'login_admin' && (
                <motion.div
                  key="login_admin"
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.2 }}
                  className="max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-8 shadow-sm focus-within:ring-1 focus-within:ring-red-300"
                >
                  <button 
                    onClick={() => {
                      setAuthScreen('gateway');
                      navigateTo('/');
                      setTypedUrl('/');
                    }}
                    className="text-xs text-slate-400 hover:text-slate-600 mb-6 flex items-center gap-1 font-mono transition"
                  >
                    &larr; Back to Role Gateway
                  </button>

                  <div className="flex items-center gap-2 mb-2">
                    <Lock className="text-[#1e3a8a]" size={20} />
                    <h3 className="text-2xl font-bold text-slate-900 tracking-tight font-sans">Admin & Management Core</h3>
                  </div>
                  <p className="text-xs text-slate-500 font-mono mt-1 mb-6">SECURE MANAGEMENT ACCESS GATEWAY</p>

                  <div className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-mono">Dean Admin Email Address</label>
                      <input 
                        type="email"
                        value={adminEmail}
                        onChange={(e)=>setAdminEmail(e.target.value)}
                        className="w-full bg-white text-slate-800 border border-slate-200 rounded px-3 py-2 text-sm focus:border-blue-500 focus:outline-none font-mono"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-mono">Management Password</label>
                      <input 
                        type="password"
                        value={adminPassword}
                        onChange={(e)=>setAdminPassword(e.target.value)}
                        className="w-full bg-white text-slate-800 border border-slate-200 rounded px-3 py-2 text-sm focus:border-blue-500 focus:outline-none font-mono"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const targetUser = users.find(u => u.uid === 'admin_01');
                        if (!targetUser) {
                          showToast('Admin data lookup error.', 'error');
                          return;
                        }
                        if (adminEmail !== 'admin@niet.co.in') {
                          showToast('Invalid enterprise credentials.', 'error');
                          return;
                        }
                        
                        setActiveRole(UserRole.ADMIN);
                        setCurrentUser(targetUser);
                        setIsAuthenticated(true);
                        navigateTo('/admin/dashboard');
                        setTypedUrl('/admin/dashboard');
                        showToast('Login successful', 'success');
                      }}
                      className="w-full bg-[#1e3a8a] hover:bg-blue-900 text-white font-bold tracking-wide py-2.5 rounded shadow text-sm transition mt-2 cursor-pointer"
                    >
                      Authorize Access
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      ) : (
        <>
          {/* --- PASSWORDS SECURITY WARNING BANNER (For unconfirmed / unassigned users) --- */}
      {activeRole === UserRole.STUDENT && !currentUser.passwordChangedOnce && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-800 px-4 py-3 text-sm">
          <div className="max-w-7xl mx-auto flex items-center justify-between flex-wrap gap-2">
            <span className="flex items-center gap-2">
              <Lock size={16} />
              <span><strong>MANDATORY ACTION:</strong> Initial password setup required. Self-reset locks permanently after this action!</span>
            </span>
            <div className="flex items-center gap-2">
              <input 
                type="password" 
                placeholder="New Alphanumeric Password (min 8)" 
                id="initial-new-pass"
                onChange={(e) => setPasswordForm(p => ({ ...p, newPass: e.target.value, confirmPass: e.target.value }))}
                className="bg-white border border-amber-300 rounded text-xs px-2 py-1 focus:outline-none"
              />
              <button 
                onClick={() => handlePasswordChange(currentUser.uid)}
                className="bg-amber-600 hover:bg-amber-700 text-white rounded text-xs font-semibold px-3 py-1"
              >
                Set & Lock Password
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- PORTAL CONTENTS --- */}
      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        
        {/* ==================== 1. STUDENT PORTAL ==================== */}
        {activeRole === UserRole.STUDENT && (
          <div className="space-y-6">
            
            {/* STU FIRST LOGIN BRANCH CONFIRMATION REDIRECT */}
            {!studentProfiles.find(sp => sp.studentUid === currentUser.uid)?.enrollmentConfirmed ? (
              <div id="enrollment-confirmation-card" className="bg-white border border-blue-200 rounded shadow-sm p-6 max-w-2xl mx-auto space-y-4">
                <div className="border-b border-slate-100 pb-3 flex items-center gap-3">
                  <ShieldAlert className="text-[#1e3a8a]" size={24} />
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Enrolled Student Profile Verification</h3>
                    <p className="text-xs text-slate-500 font-mono">STEP 2 OF INITIAL ONBOARDING GATE</p>
                  </div>
                </div>
                <p className="text-sm text-slate-600">
                  Welcome, <strong>{currentUser.fullName}</strong>. Administration requires you to verify your enrollment parameters before continuing. If discrepancies exist, instantly contact the Management Roster.
                </p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#eff6ff] p-4 rounded border border-blue-100 text-xs">
                  <div className="space-y-1">
                    <label className="block text-slate-600 font-sans font-bold">BRANCH SELECTION:</label>
                    <select 
                      className="w-full bg-white text-slate-800 border border-slate-200 rounded px-2.5 py-1.5 focus:border-[#1e3a8a] focus:outline-none font-mono text-xs"
                      value={studentOnboardingForm.branchId}
                      onChange={(e) => setStudentOnboardingForm(prev => ({ ...prev, branchId: e.target.value }))}
                    >
                      <option value="CSE">Computer Science & Engineering (CSE)</option>
                      <option value="IT">Information Technology (IT)</option>
                      <option value="ECE">Electronics & Communication (ECE)</option>
                      <option value="ME">Mechanical Engineering (ME)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-slate-600 font-sans font-bold">SECTION SCHEME-MAPPING:</label>
                    <select 
                      className="w-full bg-white text-slate-800 border border-slate-200 rounded px-2.5 py-1.5 focus:border-[#1e3a8a] focus:outline-none font-mono text-xs"
                      value={studentOnboardingForm.sectionId}
                      onChange={(e) => setStudentOnboardingForm(prev => ({ ...prev, sectionId: e.target.value }))}
                    >
                      {sections.map(sec => (
                        <option key={sec.sectionId} value={sec.sectionId.toString()}>
                          {sec.sectionName} (Semester {sec.semester} &bull; {sec.branchId})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-slate-600 font-sans font-bold">UNIVERSITY ROLL NUMBER:</label>
                    <input 
                      type="text"
                      className="w-full bg-white text-slate-800 border border-slate-200 rounded px-2.5 py-1.5 focus:border-[#1e3a8a] focus:outline-none font-mono font-bold text-xs"
                      placeholder="e.g. 2200540100101"
                      required
                      value={studentOnboardingForm.rollNo}
                      onChange={(e) => setStudentOnboardingForm(prev => ({ ...prev, rollNo: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-slate-600 font-sans font-bold">CAMPUS ADMISSION NUMBER:</label>
                    <input 
                      type="text"
                      className="w-full bg-white text-slate-800 border border-slate-200 rounded px-2.5 py-1.5 focus:border-[#1e3a8a] focus:outline-none font-mono font-bold text-xs"
                      placeholder="e.g. 22B-CS-A43"
                      required
                      value={studentOnboardingForm.admissionNo}
                      onChange={(e) => setStudentOnboardingForm(prev => ({ ...prev, admissionNo: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 text-sm">
                  <button 
                    onClick={() => {
                      if (!studentOnboardingForm.rollNo || !studentOnboardingForm.admissionNo) {
                        showToast('Validation Error: Pls fill Roll Number and Admission Number details.', 'error');
                        return;
                      }
                      
                      const newProfile: StudentProfile = {
                        studentUid: currentUser.uid,
                        rollNo: studentOnboardingForm.rollNo,
                        admissionNo: studentOnboardingForm.admissionNo,
                        sectionId: parseInt(studentOnboardingForm.sectionId),
                        enrollmentConfirmed: true
                      };

                      // Update student profiles db store in state
                      setStudentProfiles(prev => {
                        const filtered = prev.filter(sp => sp.studentUid !== currentUser.uid);
                        return [...filtered, newProfile];
                      });

                      showToast('Enrollment profile initialized & saved successfully!', 'success');
                    }}
                    className="btn-primary"
                  >
                    Save & Confirm My Enrollment Details
                  </button>
                </div>
              </div>
            ) : (
              // FULL STUDENT ACTIVE PORTAL VIEWS
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* LEFT 2 COLS: CHECK-IN AND ANALYTICS */}
                <div className="lg:col-span-2 space-y-6">
                  
                  {/* Noida Campus Live Lecture Radar */}
                  <div id="campus-live-lecture-radar" className="bg-gradient-to-br from-[#1e3a8a] to-[#0f172a] text-white rounded-xl shadow-md p-5 relative overflow-hidden transition-all hover:shadow-lg border border-blue-900/30">
                    {/* Background decoration representing live grid radar */}
                    <div className="absolute inset-0 bg-[radial-gradient(#ffffff08_1px,transparent_1px)] [background-size:16px_16px]"></div>
                    <div className="absolute top-2.5 right-2 flex items-center gap-1.5 bg-[#001845]/90 border border-blue-500/30 px-2 py-0.5 rounded-full z-10 text-[8px] font-mono font-bold tracking-widest text-[#10b981]">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-550 animate-ping"></span>
                      CAMPUS RADAR SYSTEM
                    </div>

                    <div className="relative z-10 space-y-4">
                      <div>
                        <h3 className="text-sm font-black uppercase tracking-widest text-blue-200 font-mono">Noida Campus Live Lecture Radar</h3>
                        <p className="text-[10px] text-blue-100 font-sans opacity-90">Real-time status of current and scheduled lectures for your section</p>
                      </div>

                      {/* We find what class session is currently active for this section */}
                      {(() => {
                        const myProfile = studentProfiles.find(sp => sp.studentUid === currentUser.uid);
                        const mySectionId = myProfile?.sectionId || 101;
                        const mySection = sections.find(s => s.sectionId === mySectionId);
                        const mySectName = mySection ? mySection.sectionName : 'CS-A';

                        // Check if teacher has initiated an active session
                        const isSessionActive = teacherActiveSession && teacherActiveSession.status === SessionStatus.ACTIVE;
                        const sSlot = isSessionActive ? schedules.find(s => s.scheduleId === teacherActiveSession.scheduleId) : null;
                        const isMyOngoingClass = sSlot && sSlot.sectionId === mySectionId;

                        if (isSessionActive && sSlot && isMyOngoingClass) {
                          const subjectObj = subjects.find(s => s.subjectCode === sSlot.subjectCode);
                          const profObj = users.find(u => u.uid === sSlot.teacherUid);
                          const isSectionMatched = sSlot.sectionId === mySectionId;

                          return (
                            <div 
                              onClick={() => {
                                const el = document.getElementById('checkin-panel');
                                if (el) {
                                  el.scrollIntoView({ behavior: 'smooth' });
                                }
                                if (isSectionMatched) {
                                  if (scanState === 'idle') {
                                    setScanState('scanning');
                                    showToast('Radar shortcut triggered! Initiating QR camera stream... Align QR Code in frame.', 'info');
                                  } else {
                                    showToast('Navigated to active Multi-Factor Check-In steps.', 'info');
                                  }
                                } else {
                                  showToast('This ongoing lecture is for another section. Your section is Section CS-' + mySectName + '.', 'warning');
                                }
                              }}
                              className={`p-4 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group transition-all duration-200 hover:shadow-md ${
                                isSectionMatched
                                  ? 'bg-[#0f2a70] hover:bg-[#13358c] border-emerald-550/60 hover:border-emerald-450 text-white shadow-inner'
                                  : 'bg-[#1b2b5c] hover:bg-[#213572] border-amber-500/30 text-slate-300'
                              }`}
                              title={isSectionMatched ? "Click to instantly check-in and open scanner" : "Lecture in progress for other section"}
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className={`px-2 py-0.5 rounded text-[8.5px] font-mono font-black ${
                                    isSectionMatched 
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  }`}>
                                    {isSectionMatched ? 'ONGOING CLASS ● LIVE NOW' : 'LIVE CLASS IN PROGRESS'}
                                  </span>
                                  <span className="text-[10px] text-blue-300 font-mono">Rm {sSlot.classroomNo}</span>
                                </div>
                                <h4 className="text-base font-bold text-white tracking-tight group-hover:text-amber-100 transition-colors">
                                  {subjectObj ? subjectObj.subjectName : sSlot.subjectCode} ({sSlot.subjectCode})
                                </h4>
                                <div className="flex flex-col gap-0.5">
                                  <p className="text-xs text-blue-200">
                                    Instructed by <strong className="text-white font-semibold">{profObj ? profObj.fullName : 'Faculty'}</strong> &bull; Section CS-{sections.find(s => s.sectionId === sSlot.sectionId)?.sectionName || sSlot.sectionId}
                                  </p>
                                  {isSectionMatched && (
                                    <span className="text-[9.5px] text-emerald-300 font-mono font-bold animate-pulse mt-0.5 block">
                                      ⚡ Click this card to instantly activate attendance scanner & GPS checks
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="sm:text-right flex flex-col sm:items-end justify-center min-w-[120px] pt-2 sm:pt-0 border-t sm:border-t-0 sm:border-l border-blue-500/20 sm:pl-4">
                                <span className="text-[11px] font-mono font-bold text-blue-200 mb-1">Time Assigned:</span>
                                <span className="text-xs font-bold font-mono text-emerald-400 bg-slate-950/85 px-2 py-1 rounded border border-emerald-500/20 group-hover:border-emerald-400 transition-colors">
                                  🕒 {sSlot.startTime.substring(0, 5)} - {sSlot.endTime.substring(0, 5)}
                                </span>
                              </div>
                            </div>
                          );
                        }

                        // If no active session, show default status
                        return (
                          <div className="p-4 bg-[#0f205c]/95 border border-blue-800/40 rounded-lg text-xs leading-normal text-blue-200 space-y-2">
                            <div className="flex items-center gap-1.5 text-blue-300 font-mono text-[10px] font-bold">
                              <span className="w-2 h-2 rounded-full bg-slate-405"></span>
                              NO LECTURE PORTAL CURRENTLY ACTIVE
                            </div>
                            <p>
                              There is no live checkout gateway active for your section (<strong>CS-{mySectName}</strong>) at this moment. 
                              Please consult your weekly timetable schedule below. Once your instructor initiates the check-in panel, the proximity scanner will unlock.
                            </p>
                          </div>
                        );
                      })()}

                      {/* Display current weekday's assigned lectures list for high fidelity timetable integration */}
                      <div className="pt-2 border-t border-blue-500/20 mt-1">
                        <div className="flex items-center justify-between text-[11px] text-blue-300 font-semibold mb-2">
                          <span className="uppercase font-mono">Schedules Allocated Today</span>
                          <span className="font-mono text-xs text-white opacity-80">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</span>
                        </div>
                        
                        {(() => {
                          const myProfile = studentProfiles.find(sp => sp.studentUid === currentUser.uid);
                          const mySectionId = myProfile?.sectionId || 101;
                          
                          // Get current day of week
                          const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
                          const currentDayName = days[new Date().getDay()] || 'MONDAY';
                          
                          const todaySchedules = schedules.filter(
                            slot => slot.sectionId === mySectionId && slot.dayOfWeek.toUpperCase() === currentDayName.toUpperCase()
                          ).sort((a,b) => a.startTime.localeCompare(b.startTime));

                          if (todaySchedules.length > 0) {
                            return (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {todaySchedules.map(slot => {
                                  const sub = subjects.find(s => s.subjectCode === slot.subjectCode);
                                  const teach = users.find(u => u.uid === slot.teacherUid);
                                  
                                  // Check if this slot matches active session
                                  const isLive = teacherActiveSession && teacherActiveSession.status === SessionStatus.ACTIVE && teacherActiveSession.scheduleId === slot.scheduleId;
                                  
                                  return (
                                    <div 
                                      key={slot.scheduleId} 
                                      onClick={() => {
                                        const el = document.getElementById('checkin-panel');
                                        if (el) {
                                          el.scrollIntoView({ behavior: 'smooth' });
                                        }
                                        if (isLive) {
                                          if (scanState === 'idle') {
                                            setScanState('scanning');
                                            showToast('Radar shortcut triggered! Initiating QR camera stream... Align QR Code in frame.', 'info');
                                          } else {
                                            showToast('Navigated to active Multi-Factor Check-In steps.', 'info');
                                          }
                                        } else {
                                          showToast(`This class is not active yet. Timetable schedules unlock automatically when Dr. Amitabh Roy starts the gateway.`, 'warning');
                                        }
                                      }}
                                      className={`p-2.5 rounded border text-left flex flex-col justify-between cursor-pointer transition-all duration-200 hover:scale-[1.01] ${
                                        isLive 
                                          ? 'bg-[#102a45] hover:bg-[#153457] border-emerald-450 hover:border-emerald-400 text-white ring-1 ring-emerald-450' 
                                          : 'bg-slate-900/40 border-blue-900/60 text-blue-100 hover:bg-slate-900/65'
                                      }`}
                                      title={isLive ? 'Ongoing Class! Click to instantly check-in and open scanner.' : 'No active session currently registered for this slot.'}
                                    >
                                      <div>
                                        <div className="flex items-center justify-between gap-1">
                                          <span className="text-[9.5px] font-bold font-mono tracking-tight text-white">{sub?.subjectName || slot.subjectCode}</span>
                                          {isLive && (
                                            <span className="px-1 bg-emerald-500 text-white rounded text-[7px] font-mono font-bold animate-pulse">LIVE GOING ON</span>
                                          )}
                                        </div>
                                        <span className="text-[8.5px] text-blue-300 font-mono block mt-0.5">RM {slot.classroomNo} &bull; {teach?.fullName.split(' ')[0]} {teach?.fullName.split(' ')[1] || ''}</span>
                                      </div>
                                      <span className="text-[9px] font-mono font-semibold text-emerald-300 mt-1.5">🕒 {slot.startTime.substring(0, 5)} - {slot.endTime.substring(0, 5)}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          } else {
                            return (
                              <div className="text-center p-4 bg-slate-900/20 border border-blue-900/35 rounded text-[10px] text-blue-300">
                                No lectures assigned to your class (Section ID {mySectionId}) for {currentDayName}. Consult the full Calendar Grid below.
                              </div>
                            );
                          }
                        })()}
                      </div>

                    </div>
                  </div>

                  {/* MULTI-FACTOR ACTIVE ATTENDANCE GAPPING CARD */}
                  <div id="checkin-panel" className="bg-white border border-slate-200 rounded shadow-sm p-6 relative overflow-hidden">
                    {/* Corner anti-proxy stamp */}
                    <div className="absolute top-0 right-0 p-2 bg-[#eff6ff] border-l border-b border-blue-200 text-[#1e3a8a] font-mono text-[10px] rounded-bl">
                      ANTI-PROXY GUARD ENABLED
                    </div>

                    <div className="border-b border-slate-100 pb-3 mb-4">
                      <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                        <Smartphone size={18} className="text-[#1e3a8a]" />
                        Active Classroom Attendance Verification Gate
                      </h3>
                      <p className="text-xs text-slate-500 font-mono">SECURE REAL-TIME MULTI-FACTOR ACCESSIBILITY CHECK-IN</p>
                    </div>

                    {/* Active Check-in flow rendering */}
                    <div className="space-y-6">
                      
                      {/* Interactive selection of check-in session based on Teacher having activated one */}
                      <div className="p-4 bg-slate-50 rounded border border-slate-200">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div>
                            <span className="text-xs text-[#1e3a8a] uppercase font-bold tracking-wider font-mono">Live Lecture Session Status:</span>
                            <h4 className="text-sm font-semibold text-slate-800">
                              {teacherActiveSession ? 'KCS-501: DBMS (Dr. Amitabh Roy) is accepting logs' : 'No Active Scanning Session Initiated by Teacher'}
                            </h4>
                            <p className="text-xs text-slate-500 font-mono">Location: Room LH-102 | NIET Campus Core</p>
                          </div>
                          {!teacherActiveSession && (
                            <button
                              onClick={() => {
                                // Simulate teacher starting session instantly
                                setTeacherActiveSession({
                                  sessionId: 'session-dbms-live-01',
                                  scheduleId: 1,
                                  sessionDate: '2026-06-09',
                                  totpSecret: 'HMCKS501SECRETSECTORSECURE02468',
                                  status: SessionStatus.ACTIVE,
                                  createdAt: new Date().toISOString()
                                });
                                showToast('Simulated: Teacher Amitabh Roy initiated lecture check-in QR', 'success');
                              }}
                              className="px-3 py-1.5 bg-sky-850 hover:bg-[#002855] text-white font-semibold rounded text-xs transition"
                            >
                              Simulate Teacher Initializing QR
                            </button>
                          )}
                        </div>
                      </div>

                      {teacherActiveSession && (
                        isAlreadyCheckedIn ? (
                          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6 text-center space-y-4">
                            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
                              <CheckCircle size={36} />
                            </div>
                            <div>
                              <h4 className="text-lg font-bold text-slate-900 font-sans tracking-tight">LOG SECURED & APPROVED</h4>
                              <p className="text-xs text-slate-500 font-mono mt-1 uppercase">PRESENCE CERTIFICATE COMMITTED &bull; NOIDA CAMPUS REGISTRY</p>
                            </div>
                            
                            <div className="max-w-md mx-auto grid grid-cols-1 sm:grid-cols-2 gap-3 text-left font-mono text-xs bg-white border border-slate-200 p-4 rounded-lg shadow-sm">
                              <div className="border-b sm:border-b-0 border-slate-100 sm:border-r border-slate-100 pb-1.5 sm:pb-0 pr-2">
                                <span className="text-slate-400 block text-[9px] uppercase font-sans font-bold">STATE:</span>
                                <span className="text-emerald-700 font-bold">✓ PRESENT RECORDED</span>
                              </div>
                              <div className="border-b sm:border-b-0 border-slate-100 pb-1.5 sm:pb-0 pl-0 sm:pl-2">
                                <span className="text-slate-400 block text-[9px] uppercase font-sans font-bold">LECTURE SLOT:</span>
                                <span className="text-slate-800 font-bold">KCS-501 (DBMS)</span>
                              </div>
                              <div className="border-t border-slate-100 pt-1.5 sm:border-r border-slate-100 pr-2">
                                <span className="text-slate-400 block text-[9px] uppercase font-sans font-bold">CANVAS HASH:</span>
                                <span className="text-slate-500 truncate block max-w-[150px]" title={simulateCanvasFingerprint(currentUser.fullName)}>
                                  {simulateCanvasFingerprint(currentUser.fullName).substring(0, 16)}...
                                </span>
                              </div>
                              <div className="border-t border-slate-100 pt-1.5 pl-0 sm:pl-2">
                                <span className="text-slate-400 block text-[9px] uppercase font-sans font-bold">TIMESTAMP:</span>
                                <span className="text-slate-800">Just Now (Validated)</span>
                              </div>
                            </div>
                            <p className="text-[10px] text-slate-400 font-mono">Your attendance is secured in the Noida Institute database using verified TOTP, GPS, and facial snapshot parameters.</p>
                          </div>
                        ) : (
                          <div className="space-y-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                              {/* GATE 1: DYNAMIC TOTP SCAN */}
                              <div className={`p-4 rounded border text-center transition-all flex flex-col justify-between ${
                                scanState === 'passed' ? 'bg-emerald-50 border-emerald-200' :
                                scanState === 'scanning' ? 'bg-blue-50 border-blue-200 shadow-sm' : 'bg-slate-50 border-slate-100 opacity-60'
                              }`}>
                                <div>
                                  <div className="font-bold text-[10.5px] uppercase tracking-wider text-[#1e3a8a] font-mono mb-2">Gate 1: Proximity TOTP QR</div>
                                  <div className="flex flex-col items-center justify-center p-2 relative min-h-[140px]">
                                    {scanState === 'passed' ? (
                                      <div className="space-y-1">
                                        <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 mx-auto">
                                          <Check size={24} />
                                        </div>
                                        <p className="text-xs font-semibold text-emerald-800 font-mono mt-2">Verified Token {currentTotpToken}</p>
                                      </div>
                                    ) : scanState === 'scanning' ? (
                                      <div className="space-y-3 w-full">
                                        {qrValidationError && (
                                          <div className="p-3 bg-red-50 border border-red-200 rounded text-left space-y-2 mb-2">
                                            <div className="flex items-center gap-1.5 text-red-600 font-bold text-[11px]">
                                              <ShieldAlert size={14} />
                                              <span>VERIFICATION FAILURE: INVALID TARGET</span>
                                            </div>
                                            <p className="text-[10px] text-red-800 leading-normal">
                                              {qrValidationError.type === 'wrong_qr' ? (
                                                <>Scanned token <span className="font-mono font-bold">"{qrValidationError.codeScanned}"</span> does not match the active dynamic TOTP QR code.</>
                                              ) : (
                                                <>Portrait selfie/face image detected instead of the official dynamic board QR code. Point your viewfinder at the teacher's screen!</>
                                              )}
                                            </p>
                                            <button
                                              onClick={() => {
                                                setQrValidationError(null);
                                              }}
                                              className="text-[9px] text-red-700 bg-red-100 hover:bg-red-200 px-2 py-0.5 rounded font-mono font-bold"
                                            >
                                              Dismiss & Try Again
                                            </button>
                                          </div>
                                        )}

                                        <WebcamCapture
                                          facingMode="environment"
                                          label="Scan QR Code Scanner"
                                          onCapture={(img) => {
                                            const myProfile = studentProfiles.find(sp => sp.studentUid === currentUser.uid);
                                            const activeSlot = teacherActiveSession ? schedules.find(s => s.scheduleId === teacherActiveSession.scheduleId) : null;
                                            
                                            if (!myProfile) {
                                              setScanState('failed');
                                              showToast(`SCANNING ERROR: Active Student Profile not registered by Director/Manager in database.`, 'error');
                                              return;
                                            }

                                            if (activeSlot && myProfile.sectionId !== activeSlot.sectionId) {
                                              const expectedSect = sections.find(s => s.sectionId === activeSlot.sectionId)?.sectionName || activeSlot.sectionId;
                                              const studentSect = sections.find(s => s.sectionId === myProfile.sectionId)?.sectionName || myProfile.sectionId;
                                              setScanState('failed');
                                              showToast(`ACCESS RESTRICTED: You are in Section CS-${studentSect}. This lecture is registered only for Section CS-${expectedSect}.`, 'error');
                                              return;
                                            }

                                            // Enforce physical class size limit of 70 students
                                            const maxCapacity = teacherActiveSession?.expectedSize || 70;
                                            if (scannedStudentsList.length >= maxCapacity) {
                                              setScanState('failed');
                                              showToast(`TRANSMISSION SHUTDOWN: Class size limit of ${maxCapacity} assigned students has been fully reached.`, 'error');
                                              return;
                                            }

                                            // Process and validate custom mock signals or Unsplash portrait URLs
                                            const isCorrectQR = img.startsWith('DATA:QR_CODE:') && img.substring('DATA:QR_CODE:'.length) === currentTotpToken;
                                            const isWrongQR = img.startsWith('DATA:QR_CODE:') && img.substring('DATA:QR_CODE:'.length) !== currentTotpToken;
                                            const isSelfie = img.startsWith('http') || !img.includes('QR_CODE');

                                            if (isCorrectQR) {
                                              setScanState('passed');
                                              setQrValidationError(null);
                                              showToast('Decoded secured TOTP QR token successfully!', 'success');
                                            } else if (isWrongQR) {
                                              setScanState('failed');
                                              const decodedVal = img.replace('DATA:QR_CODE:', '');
                                              setQrValidationError({ type: 'wrong_qr', codeScanned: decodedVal });
                                              alert(`❌ WRONG QR CODE PASSED:\n\nThe scanned QR token "${decodedVal}" is wrong/expired compared to the active classroom QR "${currentTotpToken}". Please scan the correct board QR.`);
                                              showToast('Scanning failed: Outdated/Wrong QR code.', 'error');
                                            } else {
                                              setScanState('failed');
                                              setQrValidationError({ type: 'selfie_detected', codeScanned: 'Face/Portrait Image' });
                                              alert(`❌ ERROR: WRONG SCAN OBJECT IN GATE 1\n\nYou targeted a person's selfie / portrait image instead of the lecture board QR code. Please align the camera with the actual dynamic QR projected on Dr. Amitabh Roy's screen.`);
                                              showToast('Verification rejected: Scan the QR code, not your face.', 'error');
                                            }
                                          }}
                                          onCancel={() => {
                                            setScanState('idle');
                                            setQrValidationError(null);
                                          }}
                                        />

                                        {/* Sandbox Interactive Options for Simulation */}
                                        <div className="bg-[#0f172a] rounded-lg p-3 text-left border border-slate-800 space-y-2 mt-2">
                                          <div className="text-[9.5px] uppercase tracking-wider text-sky-400 font-bold font-mono">
                                            📡 Lens Target Simulator (Noida Preview)
                                          </div>
                                          <p className="text-[10px] text-slate-300 leading-normal">
                                            Choose which physical target to point your camera viewfinder at:
                                          </p>
                                          
                                          <div className="grid grid-cols-1 gap-1.5 pt-1">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const correctCodeStr = 'DATA:QR_CODE:' + currentTotpToken;
                                                // Trigger scan onCapture directly
                                                const myProfile = studentProfiles.find(sp => sp.studentUid === currentUser.uid);
                                                const activeSlot = teacherActiveSession ? schedules.find(s => s.scheduleId === teacherActiveSession.scheduleId) : null;
                                                
                                                if (!myProfile) {
                                                  setScanState('failed');
                                                  showToast(`SCANNING ERROR: Profile not found.`, 'error');
                                                  return;
                                                }
                                                if (activeSlot && myProfile.sectionId !== activeSlot.sectionId) {
                                                  const expectedSect = sections.find(s => s.sectionId === activeSlot.sectionId)?.sectionName || activeSlot.sectionId;
                                                  const studentSect = sections.find(s => s.sectionId === myProfile.sectionId)?.sectionName || myProfile.sectionId;
                                                  setScanState('failed');
                                                  showToast(`ACCESS RESTRICTED: Section Section CS-${expectedSect} only.`, 'error');
                                                  return;
                                                }

                                                setScanState('passed');
                                                setQrValidationError(null);
                                                showToast('Decoded secured TOTP QR token successfully!', 'success');
                                              }}
                                              className="w-full text-left px-2.5 py-1.5 rounded bg-emerald-950/40 border border-emerald-800 hover:bg-emerald-900/40 text-emerald-300 font-semibold text-[10px] transition flex items-center justify-between cursor-pointer"
                                            >
                                              <span className="flex items-center gap-1.5">
                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                                                <span>Target Classroom Board QR Code</span>
                                              </span>
                                              <span className="font-mono text-[9px] bg-emerald-900/60 px-1 py-0.2 rounded text-emerald-450">{currentTotpToken}</span>
                                            </button>

                                            <button
                                              type="button"
                                              onClick={() => {
                                                setScanState('failed');
                                                setQrValidationError({ type: 'wrong_qr', codeScanned: 'N-999-WRONG' });
                                                alert(`❌ WRONG QR CODE PASSED:\n\nThe scanned QR token "N-999-WRONG" is wrong/expired compared to the active classroom QR "${currentTotpToken}". Please scan the correct board QR.`);
                                                showToast('Scanning failed: Outdated/Wrong QR code.', 'error');
                                              }}
                                              className="w-full text-left px-2.5 py-1.5 rounded bg-red-950/30 border border-red-900 hover:bg-red-900/30 text-red-300 font-semibold text-[10px] transition flex items-center justify-between cursor-pointer"
                                            >
                                              <span>Target Expired/Wrong QR Code</span>
                                              <span className="font-mono text-[9px] bg-red-900/60 px-1 py-0.2 rounded">N-999-WRONG</span>
                                            </button>

                                            <button
                                              type="button"
                                              onClick={() => {
                                                setScanState('failed');
                                                setQrValidationError({ type: 'selfie_detected', codeScanned: 'Face Snapshot' });
                                                alert(`❌ ERROR: WRONG SCAN OBJECT IN GATE 1\n\nYou targeted a person's selfie / portrait image instead of the lecture board QR code. Please align the camera with the actual dynamic QR projected on Dr. Amitabh Roy's screen.`);
                                                showToast('Verification rejected: Scan the QR code, not your face.', 'error');
                                              }}
                                              className="w-full text-left px-2.5 py-1.5 rounded bg-amber-950/30 border border-amber-900 hover:bg-amber-900/30 text-amber-300 font-semibold text-[10px] transition flex items-between items-center justify-between cursor-pointer"
                                            >
                                              <span>Target Selfie Portrait / Face Image</span>
                                              <span className="text-[9px] bg-amber-900/60 px-1 py-0.2 rounded">Face camera</span>
                                            </button>
                                          </div>

                                          <div className="pt-2 border-t border-slate-800 flex items-center gap-1.5">
                                            <span className="text-[9px] font-mono text-slate-400">Manual verification bypass:</span>
                                            <input
                                              type="text"
                                              placeholder="Enter token..."
                                              id="manual-qr-text-field"
                                              className="bg-slate-950 border border-slate-750 text-[10px] px-1.5 py-1 rounded text-white font-mono tracking-wider focus:outline-none focus:ring-1 focus:ring-blue-500 w-24 uppercase"
                                              onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                  const val = (e.currentTarget as HTMLInputElement).value.trim().toUpperCase();
                                                  if (val === currentTotpToken) {
                                                    setScanState('passed');
                                                    setQrValidationError(null);
                                                    showToast('Token verified successfully via secure text entry!', 'success');
                                                  } else {
                                                    setScanState('failed');
                                                    setQrValidationError({ type: 'wrong_qr', codeScanned: val || 'None' });
                                                    alert(`❌ WRONG KEYWORD ENTERED:\nThe keyword "${val}" is wrong compared to the active classroom QR "${currentTotpToken}".`);
                                                  }
                                                }
                                              }}
                                            />
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const el = document.getElementById('manual-qr-text-field') as HTMLInputElement;
                                                const val = el ? el.value.trim().toUpperCase() : '';
                                                if (val === currentTotpToken) {
                                                  setScanState('passed');
                                                  setQrValidationError(null);
                                                  showToast('Token verified successfully via secure text entry!', 'success');
                                                } else {
                                                  setScanState('failed');
                                                  setQrValidationError({ type: 'wrong_qr', codeScanned: val || 'None' });
                                                  alert(`❌ WRONG KEYWORD ENTERED:\nThe keyword "${val}" is wrong compared to the active classroom QR "${currentTotpToken}".`);
                                                }
                                              }}
                                              className="px-2 py-1 bg-sky-700 hover:bg-sky-600 text-white rounded text-[9.5px] font-bold cursor-pointer transition"
                                            >
                                              Verify
                                            </button>
                                          </div>
                                        </div>

                                        <button
                                          type="button"
                                          onClick={() => {
                                            setScanState('passed');
                                            setQrValidationError(null);
                                            showToast('Sandbox Bypass: Scan bypassed successfully.', 'success');
                                          }}
                                          className="text-[9px] text-[#1e3a8a] bg-blue-50 hover:bg-blue-105 rounded px-2 py-0.5 mt-1 block mx-auto underline font-sans font-semibold cursor-pointer"
                                        >
                                          Developer Bypass (Sandbox)
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="space-y-2 text-center">
                                        <QrCode size={28} className="mx-auto text-slate-400" />
                                        <button
                                          id="btn-trigger-qr-scan"
                                          onClick={() => {
                                            setScanState('scanning');
                                            showToast('Initiating camera stream... Align QR Code in frame.', 'info');
                                          }}
                                          className={`mt-2 px-3 py-1.5 bg-gradient-to-r from-blue-600 to-[#1e3a8a] hover:from-[#1e3a8a] hover:to-[#0f172a] hover:scale-105 active:scale-95 text-white rounded text-[10px] font-bold font-sans transition-all duration-200 flex items-center justify-center gap-1.5 mx-auto cursor-pointer shadow-md hover:shadow-lg border border-blue-500/30 ${
                                            teacherActiveSession && teacherActiveSession.status === SessionStatus.ACTIVE ? 'animate-pulse ring-2 ring-blue-400/50 ring-offset-2 ring-offset-blue-50' : ''
                                          }`}
                                        >
                                          <QrCode size={11} />
                                          Scan QR
                                        </button>
                                        <p className="text-[9px] text-slate-400 font-mono">Click to begin verification</p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* GATE 2: GEOLOCATION BOUNDARY */}
                              <div className={`p-4 rounded border text-center transition-all flex flex-col justify-between ${
                                geoState === 'passed' ? 'bg-emerald-50 border-emerald-200' :
                                geoState === 'failed' ? 'bg-rose-50 border-rose-200' :
                                geoState === 'fetching' ? 'bg-blue-50 border-blue-200 shadow-sm' : 'bg-slate-50 border-slate-100 opacity-60'
                              }`}>
                                <div>
                                  <div className="font-bold text-[10.5px] uppercase tracking-wider text-[#1e3a8a] font-mono mb-2">Gate 2: GPS Boundary</div>
                                  <div className="flex flex-col items-center justify-center p-2 relative min-h-[140px]">
                                    {geoState === 'passed' && capturedLocation ? (
                                      <div className="space-y-1">
                                        <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 mx-auto font-bold text-xs">
                                          {capturedLocation.distance.toFixed(1)}m
                                        </div>
                                        <p className="text-[11px] text-emerald-800 font-sans mt-2">Verified: Inside Campus Bounds.</p>
                                      </div>
                                    ) : geoState === 'failed' ? (
                                      <div className="space-y-2 w-full">
                                        <MapPin size={24} className="mx-auto text-rose-600 animate-bounce" />
                                        <p className="text-[10px] text-rose-750 font-semibold leading-tight">Geofence Out Of Bounds: {capturedLocation?.distance.toFixed(0)}m outside</p>
                                        <button
                                          onClick={() => {
                                            setScanState('idle');
                                            setGeoState('idle');
                                            setSelfieState('idle');
                                            setClassPicState('idle');
                                            setCapturedLocation(null);
                                          }}
                                          className="mt-2 px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded text-[10px] transition"
                                        >
                                          Restart Scan
                                        </button>
                                      </div>
                                    ) : geoState === 'fetching' ? (
                                      <div className="space-y-2 w-full">
                                        <div className="w-8 h-8 rounded-full border-2 border-brand-blue border-r-transparent animate-spin mx-auto" />
                                        <p className="text-[10px] text-brand-blue font-mono animate-pulse">Contacting GPS satellites...</p>
                                      </div>
                                    ) : (
                                      <div className="space-y-2">
                                        <MapPin size={24} className="mx-auto text-slate-400" />
                                        <p className="text-[10px] text-slate-400 font-mono">Awaiting Geofence check</p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* GATE 3: BIOMETRIC FACE SELFIE */}
                              <div className={`p-4 rounded border text-center transition-all flex flex-col justify-between ${
                                selfieState === 'passed' ? 'bg-emerald-50 border-emerald-200' :
                                (selfieState === 'streaming' || selfieState === 'preview') ? 'bg-blue-50 border-blue-200 shadow-sm ring-1 ring-blue-300' :
                                selfieState === 'camera_request' ? 'bg-amber-50 border-amber-200 shadow-sm animate-pulse' :
                                'bg-slate-50 border-slate-100 opacity-60'
                              }`}>
                                <div>
                                  <div className="font-bold text-[10.5px] uppercase tracking-wider text-[#1e3a8a] font-mono mb-2">Gate 3: Personal Selfie</div>
                                  <div className="flex flex-col items-center justify-center p-2 relative min-h-[140px]">
                                    {selfieState === 'passed' ? (
                                      <div className="space-y-2 w-full">
                                        <div className="w-14 h-14 rounded-full overflow-hidden mx-auto border-2 border-emerald-400 bg-slate-900 flex items-center justify-center relative">
                                          {selfiePhotoPath ? (
                                            <img src={selfiePhotoPath} alt="Captured Selfie" className="w-full h-full object-cover scale-x-[-1]" />
                                          ) : (
                                            <UserCheck size={26} className="text-emerald-400 animate-pulse" />
                                          )}
                                        </div>
                                        <div>
                                          <p className="text-[11px] font-bold text-emerald-800 font-sans">Selfie Captured Successfully</p>
                                          <button
                                            onClick={() => {
                                              setSelfieState('camera_request');
                                              setSelfiePhotoPath(null);
                                              setClassPicState('idle');
                                              setClassPicPhotoPath(null);
                                            }}
                                            className="mt-1 px-1.5 py-0.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[9px] font-semibold rounded font-sans"
                                          >
                                            Retake Selfie
                                          </button>
                                        </div>
                                      </div>
                                    ) : selfieState === 'camera_request' ? (
                                      <div className="space-y-2 w-full">
                                        <div className="mx-auto w-10 h-10 bg-amber-100 text-[#1e3a8a] rounded-full flex items-center justify-center">
                                          <Camera size={18} />
                                        </div>
                                        <p className="text-[10.5px] text-slate-600 font-sans leading-relaxed">
                                          Biometric face detection unlocked. Click "Take Frame" below to open the camera stream and capture.
                                        </p>
                                        <button
                                          onClick={() => {
                                            setSelfieState('streaming');
                                            showToast('Front camera channel enabled. Click "Capture Frame" below.', 'success');
                                          }}
                                          className="w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10px] font-bold font-sans transition shadow hover:shadow-md cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 uppercase"
                                        >
                                          <Camera size={12} />
                                          Take Frame
                                        </button>
                                      </div>
                                    ) : selfieState === 'streaming' ? (
                                      <div className="w-full">
                                        <WebcamCapture
                                          facingMode="user"
                                          label="Biometric Facial Camera"
                                          onCapture={(img) => {
                                            setSelfieState('preview');
                                            setSelfiePhotoPath(img);
                                            showToast('Selfie frame captured! Review snapshot.', 'success');
                                          }}
                                          onCancel={() => {
                                            setSelfieState('camera_request');
                                            setSelfiePhotoPath(null);
                                          }}
                                        />
                                      </div>
                                    ) : selfieState === 'preview' ? (
                                      <div className="space-y-2 w-full">
                                        <div className="w-full h-24 rounded border border-emerald-400 bg-slate-900 flex flex-col items-center justify-center relative overflow-hidden">
                                          {selfiePhotoPath ? (
                                            <img src={selfiePhotoPath} alt="Captured Selfie" className="w-full h-full object-cover scale-x-[-1]" />
                                          ) : (
                                            <>
                                              <div className="absolute inset-0 bg-emerald-900/10"></div>
                                              <UserCheck size={20} className="text-emerald-500 mb-1 z-10" />
                                            </>
                                          )}
                                          <div className="absolute top-1 right-2 text-[7px] font-mono text-emerald-500 bg-slate-950/80 px-1 rounded font-bold">● PREVIEW</div>
                                          <span className="absolute bottom-1 left-2 text-[8px] font-mono text-emerald-450 tracking-tight z-10 font-bold bg-slate-950/70 px-1 rounded">PHOTO CLICKED</span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-1.5 w-full">
                                          <button
                                            onClick={() => {
                                              setSelfieState('streaming');
                                              setSelfiePhotoPath(null);
                                            }}
                                            className="py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-[9px] font-bold font-sans transition cursor-pointer"
                                          >
                                            Retake Click
                                          </button>
                                          <button
                                            onClick={() => {
                                              setSelfieState('passed');
                                              showToast('Verification selfie submitted successfully. Proceed to Gate 4.', 'success');
                                            }}
                                            className="py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[9px] font-bold font-sans transition cursor-pointer active:scale-95"
                                          >
                                            Submit Photo
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="space-y-2 text-slate-400">
                                        <Lock size={20} className="mx-auto text-slate-300" />
                                        <p className="text-[9.5px] font-sans leading-tight">Unlocked after Gate 2 verification</p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* GATE 4: CLASSROOM GROUP PICTURE */}
                              <div className={`p-4 rounded border text-center transition-all flex flex-col justify-between ${
                                classPicState === 'passed' ? 'bg-emerald-50 border-emerald-200' :
                                (classPicState === 'streaming' || classPicState === 'preview') ? 'bg-indigo-50 border-indigo-200 shadow-sm ring-1 ring-indigo-300' :
                                classPicState === 'camera_request' ? 'bg-amber-50 border-amber-200 shadow-sm animate-pulse' :
                                'bg-slate-50 border-slate-100 opacity-60'
                              }`}>
                                <div>
                                  <div className="font-bold text-[10.5px] uppercase tracking-wider text-[#1e3a8a] font-mono mb-2">Gate 4: Classroom Group</div>
                                  <div className="flex flex-col items-center justify-center p-2 relative min-h-[140px]">
                                    {classPicState === 'passed' ? (
                                      <div className="space-y-2 w-full">
                                        <div className="w-14 h-14 rounded-lg overflow-hidden mx-auto border-2 border-emerald-400 bg-slate-900 flex items-center justify-center relative">
                                          {/* Class scenario thumbnail */}
                                          <div className="absolute inset-0 bg-neutral-900/40"></div>
                                          {classPicPhotoPath ? <img src={classPicPhotoPath} alt="Classroom" className="w-full h-full object-cover" /> : <Users size={24} className="text-teal-400 animate-pulse" />}
                                          <div className="absolute bottom-0 inset-0 flex items-end justify-center">
                                            <span className="text-[7px] text-white bg-emerald-700 px-1 py-0.2 rounded-t font-mono block">0.5x BACK</span>
                                          </div>
                                        </div>
                                        <div>
                                          <p className="text-[11px] font-bold text-emerald-800 font-sans">Classroom Logged Successfully</p>
                                          <button
                                            onClick={() => {
                                              setClassPicState('camera_request');
                                              setClassPicPhotoPath(null);
                                            }}
                                            className="mt-1 px-1.5 py-0.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[9px] font-semibold rounded font-sans"
                                          >
                                            Retake Class Frame
                                          </button>
                                        </div>
                                      </div>
                                    ) : classPicState === 'camera_request' ? (
                                      <div className="space-y-2 w-full">
                                        <div className="mx-auto w-10 h-10 bg-amber-100 text-[#1e3a8a] rounded-full flex items-center justify-center">
                                          <Camera size={18} />
                                        </div>
                                        <p className="text-[10.5px] text-slate-600 font-sans leading-relaxed">
                                          Classroom validation unlocked. Click "Take Frame" below to align the environmental photography.
                                        </p>
                                        <button
                                          onClick={() => {
                                            setClassPicState('streaming');
                                            showToast('Rear dual-camera viewport alignment interface initialized.', 'success');
                                          }}
                                          className="w-full py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[10px] font-bold font-sans transition shadow hover:shadow-md cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 uppercase"
                                        >
                                          <Camera size={12} />
                                          Take Frame
                                        </button>
                                      </div>
                                    ) : classPicState === 'streaming' ? (<div className="w-full"><WebcamCapture facingMode="environment" label="Classroom Environmental Camera" onCapture={(img) => { setClassPicState('preview'); setClassPicPhotoPath(img); showToast('Classroom scenario grid snap taken! Review snapshot.', 'success'); }} onCancel={() => { setClassPicState('camera_request'); setClassPicPhotoPath(null); }} /></div>) : false ? (
                                      <div className="space-y-2 w-full">
                                        <div className="w-full h-24 rounded border border-indigo-200 bg-slate-950 flex flex-col items-center justify-center relative overflow-hidden">
                                          {/* Back Camera grid overlay */}
                                          <div className="absolute inset-0 bg-[radial-gradient(#ffffff08_1px,transparent_1px)] [background-size:12px_12px]"></div>
                                          <div className="absolute top-1 left-2 text-[7px] font-mono text-cyan-400">● REAR_CAM_0.5X</div>
                                          {/* Classroom simulator frames around student faces */}
                                          <div className="absolute top-4 left-6 w-5 h-5 border border-yellow-400/40 animate-pulse rounded"></div>
                                          <div className="absolute top-8 right-6 w-6 h-6 border border-yellow-400/40 animate-pulse rounded"></div>
                                          <div className="absolute bottom-5 left-12 w-4 h-4 border border-yellow-400/40 animate-pulse rounded"></div>
                                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                                            <Sparkles size={16} className="text-indigo-400 mb-1 z-10 animate-bounce" />
                                            <span className="text-[7.5px] font-mono text-indigo-300 tracking-tight z-10 uppercase px-1 bg-slate-900/80 rounded">Center Teacher & Desk</span>
                                          </div>
                                        </div>
                                        <button
                                          id="btn-capture-classroom"
                                          onClick={() => {
                                            setClassPicState('preview');
                                            setClassPicPhotoPath('STUDENT_VERIFICATION_CLASSROOM_REAR_ENVIRONMENT_DUAL_STREAM');
                                            showToast('Classroom scenario grid snap taken! Review before final submit.', 'success');
                                          }}
                                          className="w-full py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[10px] font-bold font-sans transition hover:shadow-md cursor-pointer active:scale-95 flex items-center justify-center gap-1 uppercase"
                                        >
                                          <Camera size={11} />
                                          Click Photo
                                        </button>
                                      </div>
                                    ) : classPicState === 'preview' ? (
                                      <div className="space-y-2 w-full">
                                        <div className="w-full h-24 rounded border border-indigo-400 bg-slate-900 flex flex-col items-center justify-center relative overflow-hidden">
                                          {/* Capturing representation */}
                                          <div className="absolute inset-0 bg-indigo-900/10"></div>
                                          <div className="absolute top-1 right-2 text-[7px] font-mono text-indigo-500 font-bold">● PREVIEW</div>
                                          {classPicPhotoPath ? <img src={classPicPhotoPath} alt="Classroom Snap" className="w-full h-full object-cover" /> : <Users size={20} className="text-indigo-500 mb-1 z-10" />}
                                          <span className="text-[8px] font-mono text-indigo-400 tracking-tight z-10 font-bold">SCENARIO CLICKED</span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-1.5 w-full">
                                          <button
                                            onClick={() => {
                                              setClassPicState('streaming');
                                              setClassPicPhotoPath(null);
                                            }}
                                            className="py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-[9px] font-bold font-sans transition cursor-pointer"
                                          >
                                            Retake Click
                                          </button>
                                          <button
                                            onClick={() => {
                                              setClassPicState('passed');
                                              showToast('Class photo submitted successfully! Logging attendance...', 'success');
                                            }}
                                            className="py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[9px] font-bold font-sans transition cursor-pointer active:scale-95"
                                          >
                                            Submit Photo
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="space-y-2 text-slate-400">
                                        <Lock size={20} className="mx-auto text-slate-300" />
                                        <p className="text-[9.5px] font-sans leading-tight">Unlocked after Gate 3 selfie check</p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Simulation settings controls */}
                            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs text-slate-705 flex-wrap gap-2">
                              <span className="font-medium text-slate-700">Sandbox Proximity parameters:</span>
                              <div className="flex items-center gap-3">
                                <label className="text-[11px] text-slate-600 flex items-center gap-1 cursor-pointer hover:text-slate-800 select-none">
                                  <input 
                                    type="checkbox" 
                                    checked={simulateProxyCheat} 
                                    onChange={(e) => {
                                      setSimulateProxyCheat(e.target.checked);
                                      if (e.target.checked) {
                                        setSimulateFingerprintClash(false);
                                      }
                                      setScanState('idle');
                                      setGeoState('idle');
                                      setSelfieState('idle');
                                      setClassPicState('idle');
                                      setCapturedLocation(null);
                                    }}
                                  />
                                  Simulate outer location (Proxy Cheat)
                                </label>

                                <label className="text-[11px] text-slate-600 flex items-center gap-1 cursor-pointer hover:text-slate-800 select-none">
                                  <input 
                                    type="checkbox" 
                                    checked={simulateFingerprintClash} 
                                    onChange={(e) => {
                                      setSimulateFingerprintClash(e.target.checked);
                                      if (e.target.checked) {
                                        setSimulateProxyCheat(false);
                                      }
                                      setScanState('idle');
                                      setGeoState('idle');
                                      setSelfieState('idle');
                                      setClassPicState('idle');
                                      setCapturedLocation(null);
                                    }}
                                  />
                                  Simulate Biometric Clash (Proxy Alert)
                                </label>
                                
                                <button
                                  onClick={() => {
                                    setScanState('idle');
                                    setGeoState('idle');
                                    setSelfieState('idle');
                                    setClassPicState('idle');
                                    setCapturedLocation(null);
                                    setSelfiePhotoPath(null);
                                    setClassPicPhotoPath(null);
                                    showToast('Compliance checker reset. Click Scan QR to begin.', 'info');
                                  }}
                                  className="py-0.5 px-2 bg-white text-[#1e3a8a] border border-[#1e3a8a]/20 hover:bg-slate-55 rounded text-[10px] font-bold font-sans transition"
                                >
                                  Restart Chain
                                </button>
                              </div>
                            </div>

                            {/* Biometric campus canvas fingerprint (traditional device hashing check) */}
                            <div className="bg-slate-50 border border-slate-100 p-2 text-center rounded text-[10px] font-mono text-slate-500">
                              Canvas device fingerprint ID: <strong className="text-slate-700">{simulateCanvasFingerprint(currentUser.fullName).substring(0, 32)}</strong>
                            </div>
                          </div>
                        )
                      )}

                      {!teacherActiveSession && (
                        <div className="text-center py-6 text-slate-500 text-sm">
                          Lecture is currently inactive. Awaiting the teacher to activate the session and display the TOTP QR on the classroom chalkboard/board project screen.
                        </div>
                      )}

                    </div>
                  </div>

                  {/* CUMULATIVE PROGRESS & SUBJECT-WISE ATTENDANCE */}
                  <div className="space-y-6">
                    
                    {/* OVERALL PROGRESS CONTAINER */}
                    <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 md:p-6 transition-all hover:shadow-md">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                        <div>
                          <h3 className="text-base font-bold text-slate-900 font-sans tracking-tight">Cumulative Attendance Tracker</h3>
                          <p className="text-[10px] text-slate-400 font-mono uppercase">INSTITUTIONAL CRITERIA: 75% MINIMUM</p>
                        </div>
                        <span className="px-2 py-1 rounded-full text-[10px] font-bold font-mono bg-blue-50 text-brand-blue uppercase tracking-wider">
                          LIVE ACADEMIC SYNC
                        </span>
                      </div>

                      <div className="flex flex-col md:flex-row items-center gap-6 justify-between">
                        {/* Radial Gauge Container */}
                        <div className="flex flex-col items-center bg-slate-50 border border-slate-100 rounded-xl p-4 w-full md:w-auto md:px-8 self-stretch justify-center">
                          <span className="text-[10px] text-slate-400 font-mono tracking-widest block mb-1.5 uppercase">Your Cumulative %</span>
                          <div className="relative inline-flex items-center justify-center">
                            {/* Radial SVG Gauge */}
                            <svg className="w-28 h-28 transform -rotate-90">
                              <circle cx="56" cy="56" r="48" stroke="#E5E7EB" strokeWidth="8" fill="transparent" />
                              <circle cx="56" cy="56" r="48" stroke={dynamicOverallPercentage >= 75 ? '#10B981' : '#EF4444'} strokeWidth="8" fill="transparent"
                                strokeDasharray={`${2 * Math.PI * 48}`}
                                strokeDashoffset={`${2 * Math.PI * 48 * (1 - Math.min(100, dynamicOverallPercentage) / 100)}`}
                                className="transition-all duration-500 ease-out"
                              />
                            </svg>
                            <div className="absolute text-center">
                              <span className="text-2xl font-extrabold text-slate-900 font-sans block">{dynamicOverallPercentage.toFixed(1)}%</span>
                              <span className="text-[9px] text-slate-400 font-mono uppercase tracking-tight block">Overall</span>
                            </div>
                          </div>
                          
                          {/* Status Badge */}
                          <div className="mt-3">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              dynamicOverallPercentage >= 75 
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}>
                              {dynamicOverallPercentage >= 75 ? (
                                <><CheckCircle size={10} /> Compliant</>
                              ) : (
                                <><AlertTriangle size={10} /> Shortage Warning</>
                              )}
                            </span>
                          </div>
                        </div>

                        {/* Quick Analytics Stats Cluster */}
                        <div className="flex-1 grid grid-cols-2 gap-4 w-full">
                          <div className="p-3 bg-slate-50 border border-slate-100 rounded-lg text-center md:text-left">
                            <span className="text-[10px] text-slate-400 font-mono uppercase block">Total Attended</span>
                            <span className="text-xl font-bold text-slate-900 font-mono block mt-1">{totalAttended} lectures</span>
                            <span className="text-[10px] text-slate-500 block leading-tight">Classes logged in database</span>
                          </div>

                          <div className="p-3 bg-slate-50 border border-slate-100 rounded-lg text-center md:text-left">
                            <span className="text-[10px] text-slate-400 font-mono uppercase block">Total Conducted</span>
                            <span className="text-xl font-bold text-slate-900 font-mono block mt-1">{totalConducted} lectures</span>
                            <span className="text-[10px] text-slate-500 block leading-tight">Total on-campus classes</span>
                          </div>

                          <div className="col-span-2 p-3 bg-blue-50 border border-blue-100 rounded-lg">
                            <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                              <Calendar size={13} className="text-[#1e3a8a]" />
                              Portal Advisory:
                            </h4>
                            <p className="text-xs text-slate-700 mt-1 leading-normal">
                              {dynamicOverallPercentage >= 75 ? (
                                <span>Congratulations! Your attendance exceeds the required threshold. Maintain this habit to keep high performance.</span>
                              ) : (
                                <span>You need a few more consecutive attendances to clear the shortfall. Use the <strong>Predictive Module</strong> below to estimate exact targets.</span>
                              )}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* SUBJECT-WISE ATTENDANCE SECTION */}
                    <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 md:p-6 transition-all hover:shadow-md">
                      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-100 pb-3 mb-4 gap-2">
                        <div>
                          <h3 className="text-base font-bold text-slate-900">Course-By-Course Attendance Status</h3>
                          <p className="text-[10px] text-slate-500 font-mono">DESKTOP TABLE WITH COMPACT LIST CARDS FOR MOBILE SCREEN</p>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono text-left md:text-right">
                          Estimated syllabus lectures = 45 per course
                        </span>
                      </div>

                      {/* RESPONSIVE LAYOUT 1: SCREEN TABLE (Hidden on mobile browsers, visible on md+) */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full table-dense">
                          <thead>
                            <tr className="bg-slate-50">
                              <th className="rounded-l-lg">Course Code & Name</th>
                              <th className="text-center">Conducted</th>
                              <th className="text-center">Attended</th>
                              <th className="text-center">Percentage</th>
                              <th className="text-center">Minimum Action Required</th>
                              <th className="rounded-r-lg">Academic Clearance Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {studentSummaries.map(sub => (
                              <tr key={sub.subjectCode} className="hover:bg-slate-50/70 transition-colors">
                                <td className="py-3">
                                  <div className="font-semibold text-slate-900">{sub.subjectName}</div>
                                  <div className="text-[10px] text-slate-500 font-mono tracking-wider">{sub.subjectCode}</div>
                                </td>
                                <td className="text-center font-mono text-xs">{sub.conductedLectures}</td>
                                <td className="text-center font-mono text-xs font-semibold">{sub.attendedLectures}</td>
                                <td className="text-center">
                                  <span className={`font-mono font-bold text-sm ${sub.percentage >= 75 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                    {sub.percentage.toFixed(1)}%
                                  </span>
                                </td>
                                <td className="text-center">
                                  {sub.requiredFutureConsecutive > 0 ? (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-rose-50 text-rose-700 font-bold font-mono border border-rose-100">
                                      +{sub.requiredFutureConsecutive} classes consecutive
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-emerald-50 text-emerald-800 font-semibold font-mono border border-emerald-100">
                                      ✓ Compliant
                                    </span>
                                  )}
                                </td>
                                <td className="py-3">
                                  <div className="flex items-start gap-1.5 max-w-xs">
                                    {sub.warningStatus === 'CRITICAL' && <AlertTriangle size={14} className="text-rose-500 flex-shrink-0 mt-0.5" />}
                                    {sub.warningStatus === 'WARNING' && <AlertTriangle size={14} className="text-amber-500 flex-shrink-0 mt-0.5" />}
                                    {sub.warningStatus === 'NORMAL' && <CheckCircle size={14} className="text-emerald-500 flex-shrink-0 mt-0.5" />}
                                    <span className="text-[11px] text-slate-600 leading-tight">
                                      {sub.statusDescription}
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* RESPONSIVE LAYOUT 2: MOBILE LIST CARDS (Hidden on tablets/desktops, optimized for touchscreens) */}
                      <div className="block md:hidden space-y-3">
                        {studentSummaries.map(sub => (
                          <div key={sub.subjectCode} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                            <div className="flex items-start justify-between">
                              <div>
                                <h4 className="text-sm font-bold text-slate-900 leading-tight">{sub.subjectName}</h4>
                                <span className="text-[10px] text-[#1e3a8a] font-mono tracking-wider">{sub.subjectCode}</span>
                              </div>
                              <span className={`font-mono text-base font-extrabold ${sub.percentage >= 75 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                {sub.percentage.toFixed(1)}%
                              </span>
                            </div>

                            {/* Linear Mobile Progress Bar */}
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                                <span>ATTENDANCE RATIO: {sub.attendedLectures} / {sub.conductedLectures} classes</span>
                                <span>{sub.percentage.toFixed(0)}%</span>
                              </div>
                              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full rounded-full transition-all duration-300 ${sub.percentage >= 75 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                                  style={{ width: `${Math.min(100, sub.percentage)}%` }}
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-2 text-[11px] text-slate-600">
                              <div className="flex items-center gap-1">
                                {sub.warningStatus === 'CRITICAL' && <AlertTriangle size={13} className="text-rose-500" />}
                                {sub.warningStatus === 'WARNING' && <AlertTriangle size={13} className="text-amber-500" />}
                                {sub.warningStatus === 'NORMAL' && <CheckCircle size={13} className="text-emerald-600" />}
                                <span className="font-semibold uppercase text-[10px] tracking-wide text-slate-500">
                                  {sub.warningStatus} Status
                                </span>
                              </div>

                              <div>
                                {sub.requiredFutureConsecutive > 0 ? (
                                  <span className="p-1 px-2 rounded-md bg-rose-50 text-rose-700 font-bold text-[10px] uppercase font-mono border border-rose-100">
                                    Need +{sub.requiredFutureConsecutive} classes consecutively
                                  </span>
                                ) : (
                                  <span className="p-1 px-2 rounded-md bg-emerald-50 text-emerald-800 font-bold text-[10px] uppercase font-mono border border-emerald-100">
                                    Permitted (Compliant)
                                  </span>
                                )}
                              </div>
                            </div>
                            
                            <p className="text-[11px] text-slate-500 leading-normal bg-white/70 p-2 rounded-md border border-slate-100 font-sans">
                              {sub.statusDescription}
                            </p>
                          </div>
                        ))}
                      </div>

                    </div>

                    {/* PREDICTIVE PROBABILITY MODULE */}
                    <div className="bg-gradient-to-br from-slate-900 to-sky-950 text-white rounded-2xl shadow-md p-5 md:p-6 transition-all border border-blue-900">
                      <div className="flex items-center justify-between border-b border-blue-900/60 pb-3 mb-4">
                        <div className="flex items-center gap-2">
                          <Database className="text-sky-400 rotate-12" size={18} />
                          <div>
                            <h3 className="text-base font-bold text-sky-100 font-sans tracking-tight">Predictive Probability Simulator</h3>
                            <p className="text-[10px] text-slate-400 font-mono">GEMINI PROGNOSIS &amp; PROBABILITY ALGORITHMS</p>
                          </div>
                        </div>
                        <span className="text-[10px] bg-sky-900/50 text-sky-300 font-semibold px-2 py-0.5 rounded-full border border-sky-800">
                          SMART ESTIMATOR
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 mb-5 leading-relaxed font-sans">
                        As a student, you are in control. Drag the prognostic rate slider below to test your proposed lecture attendance over the remaining curriculum, and instantly calculate your <strong>Final Permit Clearance Probability</strong>.
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                        {/* Interactive Slider Area */}
                        <div className="md:col-span-7 bg-slate-955 p-4 border border-blue-950 rounded-xl space-y-4">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-sky-200">Simulate Proposed Future Attendance Rate:</span>
                            <span className="text-lg font-extrabold text-white bg-[#1e3a8a] px-2 py-0.5 rounded font-mono">
                              {predictedFutureRate}%
                            </span>
                          </div>

                          <div className="space-y-4">
                            <input 
                              type="range" 
                              min="0" 
                              max="100" 
                              value={predictedFutureRate} 
                              onChange={(e) => setPredictedFutureRate(Number(e.target.value))}
                              className="w-full accent-[#1e3a8a] h-2 bg-slate-800 rounded-lg cursor-pointer"
                            />
                            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                              <span>0% (Skip)</span>
                              <span>50%</span>
                              <span>75% (Min Criteria)</span>
                              <span>100% (Perfect)</span>
                            </div>
                          </div>

                          <div className="text-[11px] text-slate-300 space-y-2 border-t border-blue-950/60 pt-3">
                            <span className="block font-bold text-sky-200">Dynamic Prediction Outcomes:</span>
                            <div className="grid grid-cols-2 gap-2 text-[10px] font-mono select-none">
                              <span className="bg-slate-900/80 p-1.5 rounded text-left">
                                Conducted: <strong className="text-white">{totalConducted}</strong>
                              </span>
                              <span className="bg-slate-900/80 p-1.5 rounded text-left">
                                Remaining: <strong className="text-white">{TOTAL_SYLLABUS_LECTURES * subjects.length - totalConducted}</strong>
                              </span>
                              <span className="bg-slate-900/80 p-1.5 rounded text-left">
                                Proj. Attended: <strong className="text-white">{totalProjAttended}</strong>
                              </span>
                              <span className="bg-slate-900/80 p-1.5 rounded text-left">
                                Proj. Overall: <strong className="text-sky-300">{projOverallPercentage.toFixed(1)}%</strong>
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Permit Clearance Probability display */}
                        <div className="md:col-span-5 text-center flex flex-col items-center justify-center p-4 bg-slate-950 border border-sky-900/30 rounded-xl self-stretch">
                          <span className="text-[10px] text-slate-400 font-mono tracking-wider block uppercase mb-1">Permit Probability Score</span>
                          
                          <div className="relative inline-flex items-center justify-center mb-3">
                            {/* Simple circular loop */}
                            <svg className="w-24 h-24 transform -rotate-90">
                              <circle cx="48" cy="48" r="40" stroke="#1E293B" strokeWidth="8" fill="transparent" />
                              <circle cx="48" cy="48" r="40" stroke={permitProbability >= 75 ? '#10B981' : permitProbability >= 40 ? '#F59E0B' : '#EF4444'} strokeWidth="8" fill="transparent"
                                strokeDasharray={`${2 * Math.PI * 40}`}
                                strokeDashoffset={`${2 * Math.PI * 40 * (1 - permitProbability / 100)}`}
                                className="transition-all duration-300"
                              />
                            </svg>
                            <span className="absolute text-xl font-extrabold text-white font-mono">{permitProbability}%</span>
                          </div>

                          <div className="text-center space-y-1">
                            <span className={`inline-block px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              permitProbability >= 75 ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                              permitProbability >= 40 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            }`}>
                              {permitProbability >= 90 ? 'Safe - Permitted' : 
                               permitProbability >= 75 ? 'Likely Allowed' :
                               permitProbability >= 40 ? 'Slight Risk' : 'High Deficit - Deferred'}
                            </span>
                            <p className="text-[10px] text-slate-300 italic leading-snug px-2">
                              {permitProbability >= 75 
                                ? 'Highly compliant. Keep selected rate to assure board clearance.' 
                                : 'Forecast fails clearance standards. Elevate attendance.'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Course Prediction Breakdown */}
                      <div className="mt-4 pt-3 border-t border-sky-900 flex flex-col gap-2">
                        <span className="text-[10px] font-mono text-sky-200 uppercase">Individual Class Simulated Projections &amp; Targets:</span>
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                          {predictedSubjects.map(sub => (
                            <div key={sub.subjectCode} className="p-2.5 bg-slate-900 border border-blue-950 rounded-lg text-[11px] flex flex-col justify-between">
                              <div>
                                <span className="block font-bold text-white truncate text-[11.5px]">{sub.subjectName}</span>
                                <span className="text-[9px] text-slate-400 font-mono block">{sub.subjectCode}</span>
                              </div>
                              <div className="mt-2 pt-1.5 border-t border-slate-800 flex items-center justify-between">
                                <span className="text-[10px] font-mono text-slate-450">Projected:</span>
                                <strong className={`font-mono ${sub.isEligible ? 'text-emerald-400' : 'text-rose-400'}`}>
                                  {sub.finalPercentage.toFixed(1)}%
                                </strong>
                              </div>
                              <div className="text-[9px] text-slate-400 mt-1 flex justify-between select-none">
                                <span>Goal future:</span>
                                <strong className="text-sky-300 font-mono">{sub.requiredFutureAttendanceRate}%</strong>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* WEEKLY ACADEMIC SCHEDULE */}
                    <div id="student-schedule-panel" className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 md:p-6 transition-all hover:shadow-md">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-200/60 pb-3 mb-4 gap-2">
                        <div>
                          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                            <Calendar className="text-[#1e3a8a]" size={18} />
                            Your Weekly Class Timetable Schedule
                          </h3>
                          <p className="text-[10px] text-slate-500 font-mono uppercase tracking-wide">Pre-Approved Institutional Timeslots &amp; Faculty Assignments</p>
                        </div>
                        
                        {/* Interactive Toggle Pill Button */}
                        <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 self-start sm:self-auto">
                          <button
                            type="button"
                            onClick={() => setStudentSchView('grid')}
                            className={`px-3 py-1 text-xs font-semibold rounded-md flex items-center gap-1.5 transition-all cursor-pointer ${
                              studentSchView === 'grid'
                                ? 'bg-[#1e3a8a] text-white shadow-sm font-bold'
                                : 'text-slate-600 hover:text-slate-955 font-medium'
                            }`}
                          >
                            <LayoutGrid size={14} />
                            <span>Calendar Grid</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setStudentSchView('list')}
                            className={`px-3 py-1 text-xs font-semibold rounded-md flex items-center gap-1.5 transition-all cursor-pointer ${
                              studentSchView === 'list'
                                ? 'bg-[#1e3a8a] text-white shadow-sm font-bold'
                                : 'text-slate-600 hover:text-slate-955 font-medium'
                            }`}
                          >
                            <List size={14} />
                            <span>Timeline List</span>
                          </button>
                        </div>
                      </div>

                      {/* Schedule Data Display Container */}
                      <AnimatePresence mode="wait">
                        {studentSchView === 'grid' ? (
                          <motion.div
                            key="grid"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.2 }}
                            className="space-y-4"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
                              {DAYS_OF_WEEK.map(day => {
                                const activeStudentProfile = studentProfiles.find(sp => sp.studentUid === currentUser.uid);
                                const activeStudentSectionId = activeStudentProfile?.sectionId || 101;
                                const daySlots = schedules.filter(slot => slot.sectionId === activeStudentSectionId && slot.dayOfWeek === day)
                                  .sort((a, b) => a.startTime.localeCompare(b.startTime));
                                
                                return (
                                  <div key={day} className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex flex-col min-h-[160px] hover:border-slate-300 hover:shadow-xs transition-all duration-200 select-none">
                                    <div className="flex items-center justify-between border-b border-slate-200/60 pb-1.5 mb-2">
                                      <span className="text-[11px] font-bold text-slate-800 tracking-wide uppercase font-mono">{day.substring(0, 3)}</span>
                                      <span className={`px-1.5 py-0.5 rounded text-[8.5px] font-mono font-bold ${
                                        daySlots.length > 0 ? 'bg-blue-50 text-[#1e3a8a] border border-blue-100' : 'bg-slate-200 text-slate-400 border border-slate-200/60'
                                      }`}>
                                        {daySlots.length} {daySlots.length === 1 ? 'Class' : 'Classes'}
                                      </span>
                                    </div>

                                    <div className="space-y-2 flex-grow">
                                      {daySlots.length > 0 ? (
                                        daySlots.map(slot => {
                                          const sub = subjects.find(s => s.subjectCode === slot.subjectCode);
                                          const teach = users.find(u => u.uid === slot.teacherUid);
                                          const styles = getSubjectColorStyles(slot.subjectCode);
                                          const isLive = teacherActiveSession && teacherActiveSession.status === SessionStatus.ACTIVE && teacherActiveSession.scheduleId === slot.scheduleId;
                                          return (
                                            <div 
                                              key={slot.scheduleId} 
                                              onClick={() => {
                                                const el = document.getElementById('checkin-panel');
                                                if (el) {
                                                  el.scrollIntoView({ behavior: 'smooth' });
                                                }
                                                if (isLive) {
                                                  if (scanState === 'idle') {
                                                    setScanState('scanning');
                                                    showToast('Radar shortcut triggered! Initiating QR camera stream... Align QR Code in frame.', 'info');
                                                  } else {
                                                    showToast('Navigated to active Multi-Factor Check-In steps.', 'info');
                                                  }
                                                } else {
                                                  showToast(`This class is not active yet. Timetable schedules unlock automatically when your professor starts the gateway.`, 'warning');
                                                }
                                              }}
                                              className={`p-2 rounded border hover:scale-[1.02] transition-all duration-150 relative group cursor-pointer ${
                                                isLive 
                                                  ? 'ring-2 ring-emerald-500 ring-offset-1 bg-emerald-50 border-emerald-300 text-emerald-900 shadow-sm animate-pulse-subtle' 
                                                  : `${styles.bg} ${styles.border} ${styles.text}`
                                              }`}
                                              title={isLive ? `${sub?.subjectName || slot.subjectCode} inside room ${slot.classroomNo} (LIVE NOW - Click to check-in!)` : `${sub?.subjectName || slot.subjectCode} inside room ${slot.classroomNo}`}
                                            >
                                              <div className="font-bold text-[11px] truncate leading-tight flex items-center justify-between gap-1">
                                                <span>{sub?.subjectName || slot.subjectCode}</span>
                                                {isLive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse flex-shrink-0"></span>}
                                              </div>
                                              <div className="text-[9px] opacity-75 font-mono tracking-wider truncate mt-0.5">{slot.subjectCode} &bull; Rm {slot.classroomNo}</div>
                                              <div className="text-[9px] font-bold font-mono tracking-tighter mt-1 opacity-90 truncate">🕒 {slot.startTime.substring(0,5)} - {slot.endTime.substring(0,5)}</div>
                                              {teach && (
                                                <div className="text-[8px] italic opacity-75 mt-0.5 truncate border-t border-dashed border-current/25 pt-0.5">Faculty: {teach.fullName.split(' ').slice(0, 2).join(' ')}</div>
                                              )}
                                            </div>
                                          );
                                        })
                                      ) : (
                                        <div className="flex-grow flex flex-col items-center justify-center border border-dashed border-slate-200 rounded p-4 text-center mt-1">
                                          <span className="text-[9px] font-semibold text-slate-400 uppercase font-mono tracking-wider">No Classes</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </motion.div>
                        ) : (
                          <motion.div
                            key="list"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.2 }}
                            className="space-y-3"
                          >
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                              {(() => {
                                const activeStudentProfile = studentProfiles.find(sp => sp.studentUid === currentUser.uid);
                                const activeStudentSectionId = activeStudentProfile?.sectionId || 101;
                                const studentSchedules = schedules.filter(slot => slot.sectionId === activeStudentSectionId)
                                  .sort((a,b) => {
                                    const dayDiff = DAYS_OF_WEEK.indexOf(a.dayOfWeek) - DAYS_OF_WEEK.indexOf(b.dayOfWeek);
                                    if (dayDiff !== 0) return dayDiff;
                                    return a.startTime.localeCompare(b.startTime);
                                  });

                                return studentSchedules.length > 0 ? (
                                  studentSchedules.map(slot => {
                                    const sub = subjects.find(s => s.subjectCode === slot.subjectCode);
                                    const teach = users.find(u => u.uid === slot.teacherUid);
                                    const styles = getSubjectColorStyles(slot.subjectCode);
                                    const isLive = teacherActiveSession && teacherActiveSession.status === SessionStatus.ACTIVE && teacherActiveSession.scheduleId === slot.scheduleId;
                                    return (
                                      <div 
                                        key={slot.scheduleId} 
                                        onClick={() => {
                                          const el = document.getElementById('checkin-panel');
                                          if (el) {
                                            el.scrollIntoView({ behavior: 'smooth' });
                                          }
                                          if (isLive) {
                                            if (scanState === 'idle') {
                                              setScanState('scanning');
                                              showToast('Radar shortcut triggered! Initiating QR camera stream... Align QR Code in frame.', 'info');
                                            } else {
                                              showToast('Navigated to active Multi-Factor Check-In steps.', 'info');
                                            }
                                          } else {
                                            showToast(`This class is not active yet. Timetable schedules unlock automatically when your professor starts the gateway.`, 'warning');
                                          }
                                        }}
                                        className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all duration-150 hover:scale-[1.01] ${
                                          isLive 
                                            ? 'ring-2 ring-emerald-500 ring-offset-1 bg-emerald-50 border-emerald-300 text-emerald-900 shadow-sm animate-pulse-subtle' 
                                            : `${styles.bg} ${styles.border} ${styles.text}`
                                        }`}
                                        title={isLive ? `${sub?.subjectName || slot.subjectCode} (LIVE NOW - Click to check-in!)` : `${sub?.subjectName || slot.subjectCode}`}
                                      >
                                        <div>
                                          <span className={`px-2 py-0.5 text-[8.5px] font-black font-mono tracking-widest rounded uppercase ${styles.badgeBg}`}>
                                            {slot.dayOfWeek}
                                          </span>
                                          <h4 className="font-bold text-slate-900 mt-1.5 leading-tight">{sub?.subjectName || slot.subjectCode}</h4>
                                          <div className="text-[10px] text-slate-500 font-mono tracking-wider mt-1">Code: {slot.subjectCode} | Classroom: {slot.classroomNo}</div>
                                        </div>
                                        
                                        <div className="text-right flex flex-col items-end gap-1.5 border-l border-slate-350/45 pl-4 flex-shrink-0">
                                          <span className="text-[10.5px] font-bold font-mono text-slate-755 leading-none">🕒 {slot.startTime.substring(0, 5)} - {slot.endTime.substring(0, 5)}</span>
                                          {teach && (
                                            <div className="text-[9.5px] text-slate-500 font-medium font-sans">Prof. {teach.fullName}</div>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })
                                ) : (
                                  <div className="col-span-2 p-8 text-center border-2 border-dashed border-slate-200 rounded-xl">
                                    <Calendar className="text-slate-300 mx-auto mb-2" size={28} />
                                    <p className="text-xs text-slate-500 font-bold font-mono">NO WEEKLY TIMETABLE PREPARED FOR SEC-{activeStudentSectionId}</p>
                                    <p className="text-[10px] text-slate-400 font-sans mt-1">Academics In-charge has not committed slots. Ask Admin to map database rosters.</p>
                                  </div>
                                );
                              })()}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                  </div>

                </div>

                {/* RIGHT 1 COL: TRADITIONAL LEADERBOARD */}
                <div className="space-y-6 font-sans">
                  
                  {/* SECURITY PROFILE & CREDENTIAL LOCK POLICY STATUS */}
                  <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 md:p-6 transition-all hover:shadow-md">
                    <div className="border-b border-slate-100 pb-3 mb-3 flex items-center gap-2">
                      <Lock className="text-[#1e3a8a] flex-shrink-0" size={18} />
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 font-sans tracking-tight">Security Credentials Portal Policy</h3>
                        <p className="text-[9px] text-slate-400 font-mono uppercase tracking-wider">OFFICIAL SYSTEM ACCOUNT POLICY</p>
                      </div>
                    </div>

                    {currentUser.passwordChangedOnce ? (
                      <div className="space-y-3">
                        <div className="p-3 bg-[#f0fdf4] border border-green-200 rounded-lg flex items-start gap-2.5">
                          <span className="text-green-600 text-xs mt-0.5 font-bold">✔</span>
                          <div className="text-[11px] leading-normal text-slate-600">
                            <strong>Self-Change Complete:</strong> Your credentials have been personalized once. Subsequent changes are locked for safety & authenticity compliance.
                          </div>
                        </div>
                        <div className="p-3 bg-[#eff6ff] border border-blue-100 rounded-lg text-xs leading-relaxed text-blue-800">
                          ℹ <strong>Need subsequent adjustments?</strong> If you forgot your password or want to change it for any XYZ reason, you must contact <strong>NIET Department Management office / Dean Admin</strong>. They can manually preset or unlock your profile credentials if required.
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg flex items-start gap-2.5">
                          <span className="text-amber-600 text-xs mt-0.5 font-bold">⚠</span>
                          <div className="text-[11px] leading-normal text-amber-800">
                            <strong>Operating on Initial Admin Password:</strong> You are currently using the default security string assigned by college management.
                          </div>
                        </div>
                        <div className="p-3 bg-[#eff6ff] border border-blue-100 rounded-lg text-xs leading-relaxed text-blue-800">
                          💡 Please configure your personalized password using the notification bar on top. Note: You can only customize it exactly <strong>once</strong>. Afterwards, any credential resets require dean-level administration access!
                        </div>
                      </div>
                    )}
                  </div>

                  {/* TRADITIONAL LEADERBOARD */}
                  <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 md:p-6 transition-all hover:shadow-md">
                    <div className="border-b border-slate-100 pb-3 mb-4 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Award className="text-[#1e3a8a] flex-shrink-0" size={20} />
                        <div>
                          <h3 className="text-base font-bold text-slate-900 font-sans tracking-tight">Section Leaderboard</h3>
                          <p className="text-[10px] text-slate-500 font-mono">SEMESTER 5: CS-A ROLL-CALL MAESTROS</p>
                        </div>
                      </div>
                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-yellow-50 text-yellow-700 border border-yellow-200 font-bold font-mono">
                        TOP MEMBERS
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 mb-4 leading-relaxed font-sans">
                      Competitive traditional score system ranking students who maintain the highest physical lecture presence in section CS-A.
                    </p>

                    <div className="space-y-2.5">
                      {getLeaderboardData(101, users, studentProfiles, attendanceRecords, sessions).map(item => {
                        const isSelf = users.find(u => u.fullName === item.studentName)?.uid === currentUser.uid;
                        return (
                          <div 
                            key={item.rollNo}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                              isSelf 
                                ? 'border-[#1e3a8a] bg-[#eff6ff] shadow-sm animate-pulse-subtle' 
                                : 'border-slate-100 bg-slate-50 hover:bg-slate-100/70'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {/* Medal rank placement */}
                              <div className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-xs flex-shrink-0 shadow-sm ${
                                item.rank === 1 ? 'bg-gradient-to-br from-yellow-300 to-amber-500 text-yellow-950' :
                                item.rank === 2 ? 'bg-gradient-to-br from-slate-200 to-slate-400 text-slate-900' :
                                item.rank === 3 ? 'bg-gradient-to-br from-amber-600 to-amber-850 bg-amber-700 text-amber-50' :
                                'bg-slate-200 text-slate-500'
                              }`}>
                                {item.rank}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 leading-tight truncate flex items-center gap-1.5">
                                  {item.studentName}
                                  {isSelf && (
                                    <span className="text-[8px] bg-[#1e3a8a] text-white px-1.5 py-0.5 rounded-full font-bold uppercase select-none">
                                      YOU
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-400 font-mono tracking-wider truncate">ROLL: {item.rollNo}</div>
                              </div>
                            </div>

                            <div className="text-right flex-shrink-0">
                              <span className={`text-xs font-bold font-mono tracking-tight ${item.percentage >= 75 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                {item.percentage}%
                              </span>
                              <div className="text-[9px] text-slate-400 font-mono">({item.attended}/{item.total} classes)</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Fun mobile on-campus indicator */}
                    <div className="mt-4 p-3 bg-slate-50 border border-slate-100 rounded-lg text-center text-[11px] text-slate-500 italic">
                      💡 Pro-Tip: Ensure dynamic TOTP scans are within 74 meters to earn perfect presence values.
                    </div>

                  </div>

                </div>

              </div>
            )}

          </div>
        )}

        {/* ==================== 2. TEACHER PORTAL ==================== */}
        {activeRole === UserRole.TEACHER && (
          <div className="space-y-6">
            
            {/* profile verification gate for newly assigned teachers */}
            {!activeTeacherProfile.isProfileConfirmed ? (
              <div id="teacher-profile-confirmation-card" className="bg-white border border-slate-200 rounded shadow-sm p-6 max-w-2xl mx-auto space-y-4">
                <div className="border-b border-slate-100 pb-3 flex items-center gap-3">
                  <Database className="text-[#1e3a8a]" size={24} />
                  <div>
                    <h3 className="text-lg font-bold text-slate-950">Academics Profile Details Onboarding</h3>
                    <p className="text-xs text-slate-500 font-mono">VERIFY TIMETABLE AND COURSES FOR THE ACTIVE SEMESTER</p>
                  </div>
                </div>
                <p className="text-sm text-slate-600 leading-normal">
                  Hello, <strong>{currentUser.fullName}</strong>. To construct attendance sessions accurately, please sign off on your pre-loaded departmental parameters.
                </p>

                <div className="space-y-2 bg-[#eff6ff] p-4 rounded border border-blue-105 text-xs font-mono">
                  <div>Employee ID Code: <strong className="text-slate-800 text-sm">{activeTeacherProfile.employeeCode}</strong></div>
                  <div>Faculty Department: <strong className="text-slate-800 text-sm">{activeTeacherProfile.department}</strong></div>
                  <div>Lectures Covered: <strong className="text-slate-800 text-sm">{activeTeacherProfile.assignedSubjects.join(', ')}</strong></div>
                </div>

                <div className="flex justify-end gap-2 text-sm">
                  <button 
                    onClick={() => {
                      setTeacherProfiles(prev => {
                        const exist = prev.some(tp => tp.teacherUid === currentUser.uid);
                        if (exist) {
                          return prev.map(tp => tp.teacherUid === currentUser.uid ? { ...tp, isProfileConfirmed: true } : tp);
                        } else {
                          return [
                            ...prev,
                            {
                              teacherUid: currentUser.uid,
                              employeeCode: activeTeacherProfile.employeeCode,
                              department: activeTeacherProfile.department,
                              isProfileConfirmed: true,
                              assignedSubjects: activeTeacherProfile.assignedSubjects
                            }
                          ];
                        }
                      });
                      showToast('Onboarding profile verified. Classroom dashboards loaded!', 'success');
                    }}
                    className="btn-primary"
                  >
                    I Confirm Profile Parameters
                  </button>
                </div>
              </div>
            ) : (
              // ACTIVE TEACHER CONSOLE
              <div className="space-y-6">
                
                {/* Dynamic Roster Radar: Next Lecture Coming Soon */}
                {(() => {
                  const getUpcomingTeacherLecture = () => {
                    const mySchedules = schedules.filter(s => s.teacherUid === currentUser.uid);
                    if (mySchedules.length === 0) return null;

                    const daysOrder = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
                    const now = new Date();
                    const todayStr = daysOrder[now.getDay()];
                    
                    const parseTime = (t: string) => {
                      const parts = t.split(':');
                      return parseInt(parts[0] || '0') * 60 + parseInt(parts[1] || '0');
                    };
                    const currentMins = now.getHours() * 60 + now.getMinutes();

                    // 1. Calendar/assignedDate is today or future:
                    const specificUpcoming = mySchedules
                      .filter(s => s.assignedDate && s.assignedDate >= now.toISOString().split('T')[0])
                      .sort((a, b) => {
                        if (a.assignedDate! !== b.assignedDate!) {
                          return a.assignedDate!.localeCompare(b.assignedDate!);
                        }
                        return parseTime(a.startTime) - parseTime(b.startTime);
                      });

                    if (specificUpcoming.length > 0) {
                      const first = specificUpcoming[0];
                      const subj = subjects.find(s => s.subjectCode === first.subjectCode);
                      const isToday = first.assignedDate === now.toISOString().split('T')[0];
                      return {
                        ...first,
                        subjectName: subj ? subj.subjectName : 'Course Lecture',
                        flag: isToday ? 'TODAY (📅 Calendar Assigned)' : 'UPCOMING (📅 Calendar Assigned)',
                        displayDate: `Date: ${first.assignedDate} (${first.dayOfWeek})`
                      };
                    }

                    // 2. Weekly recurring matching today starting soon:
                    const todayUpcoming = mySchedules
                      .filter(s => !s.assignedDate && s.dayOfWeek === todayStr && parseTime(s.startTime) > currentMins)
                      .sort((a, b) => parseTime(a.startTime) - parseTime(b.startTime));

                    if (todayUpcoming.length > 0) {
                      const first = todayUpcoming[0];
                      const subj = subjects.find(s => s.subjectCode === first.subjectCode);
                      return {
                        ...first,
                        subjectName: subj ? subj.subjectName : 'Course Lecture',
                        flag: 'TODAY',
                        displayDate: `Today (Recurring ${first.dayOfWeek})`
                      };
                    }

                    // 3. Weekly recurring future weekdays:
                    const currentDayIdx = now.getDay();
                    const sortedRecurring = [...mySchedules]
                      .filter(s => !s.assignedDate)
                      .sort((a, b) => {
                        const idxA = daysOrder.indexOf(a.dayOfWeek);
                        const idxB = daysOrder.indexOf(b.dayOfWeek);
                        let distA = idxA - currentDayIdx;
                        if (distA <= 0) distA += 7;
                        let distB = idxB - currentDayIdx;
                        if (distB <= 0) distB += 7;
                        if (distA !== distB) return distA - distB;
                        return parseTime(a.startTime) - parseTime(b.startTime);
                      });

                    if (sortedRecurring.length > 0) {
                      const first = sortedRecurring[0];
                      const subj = subjects.find(s => s.subjectCode === first.subjectCode);
                      return {
                        ...first,
                        subjectName: subj ? subj.subjectName : 'Course Lecture',
                        flag: first.dayOfWeek,
                        displayDate: `Recurring ${first.dayOfWeek}`
                      };
                    }

                    return null;
                  };

                  const nextLct = getUpcomingTeacherLecture();
                  if (!nextLct) return null;

                  return (
                    <motion.div 
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      id="next-lecture-coming-soon-card" 
                      className="bg-gradient-to-r from-blue-50/80 to-indigo-50/80 border border-blue-200 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="bg-[#1e3a8a] text-white p-3 rounded-lg flex flex-col items-center justify-center min-w-[70px] shadow-sm">
                          <Calendar size={18} />
                          <span className="text-[10px] font-extrabold font-mono mt-0.5 tracking-wider uppercase">{nextLct.dayOfWeek.substring(0, 3)}</span>
                        </div>
                        <div>
                          <span className="py-0.5 px-2 bg-indigo-100 text-[#1e3a8a] text-[9.5px] font-bold uppercase tracking-wider font-mono rounded">
                            🔔 TIMETABLE RADAR: NEXT LECTURE COMING SOON ({nextLct.flag})
                          </span>
                          <h4 className="text-base font-extrabold text-slate-950 mt-1">
                            {nextLct.subjectCode}: {nextLct.subjectName}
                          </h4>
                          <p className="text-xs text-slate-650 mt-0.5 font-medium">
                            Allocated Room: <strong className="font-extrabold text-[#1a56db]">Room {nextLct.classroomNo}</strong> &bull; {nextLct.displayDate} &bull; Timings: <strong className="font-mono text-indigo-700">{nextLct.startTime.substring(0, 5)} - {nextLct.endTime.substring(0, 5)}</strong>
                          </p>
                        </div>
                      </div>
                      <div className="text-right text-[11px] text-slate-450 font-mono hidden md:block">
                        <div className="font-bold text-slate-700">Noida Campus Portal</div>
                        <div className="text-[10px] text-emerald-600 font-extrabold uppercase tracking-wide animate-pulse mt-0.5">● Monitoring active roster</div>
                      </div>
                    </motion.div>
                  );
                })()}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* LEFT 2 COLS: ACTIVE SESSION AND ACTIVE SCANNED LIST */}
                <div className="lg:col-span-2 space-y-6">
                  
                  {/* INITIATOR CARD */}
                  <div className="bg-white border border-slate-200 rounded shadow-sm p-6 relative">
                    <div className="border-b border-slate-100 pb-3 mb-4 flex items-center justify-between">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                          <QrCode className="text-[#1e3a8a]" size={18} />
                          Active Check-In Transmission Console
                        </h3>
                        <p className="text-xs text-slate-500 font-mono">SECURE TIME-SYNCHRONIZED TOTP ATTENDANCE DISPERSION</p>
                      </div>
                      
                      {/* REAL-TIME NOTIFICATION BADGE / COUNTER */}
                      {teacherActiveSession && (
                        <div className="relative">
                          <button
                            id="proxy-alerts-icon-badge"
                            onClick={() => setShowProxyAlertsModal(true)}
                            className={`p-2 rounded-full border transition-all relative cursor-pointer ${
                              activeSessionFlaggedRecords.length > 0
                                ? 'bg-rose-50 border-rose-300 text-rose-600 animate-bounce-subtle'
                                : 'bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-600'
                            }`}
                            title={`${activeSessionFlaggedRecords.length} proxy alerts pending`}
                          >
                            <ShieldAlert size={18} />
                            {activeSessionFlaggedRecords.length > 0 && (
                              <span className="absolute -top-1 px-1.5 py-0.5 -right-1.5 bg-rose-600 text-white text-[9px] font-extrabold rounded-full border border-white animate-pulse">
                                {activeSessionFlaggedRecords.length}
                              </span>
                            )}
                          </button>
                        </div>
                      )}
                    </div>

                    {!teacherActiveSession ? (
                      <div className="space-y-4 py-4 text-left">
                        <div className="p-3 bg-[#f8fafc] border border-slate-200 rounded text-xs text-slate-650 leading-relaxed">
                          <strong>Session Configurator Console:</strong> Select a scheduled syllabus assignment node from your timetable or set up a real-time customized session parameters.
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-bold text-slate-500 uppercase tracking-wider font-mono">1. Select Lecture Slot Assignment:</label>
                            <select
                              className="w-full bg-white text-slate-800 border border-slate-200 rounded px-2.5 py-1.5 focus:border-[#1e3a8a] focus:outline-none font-medium text-xs"
                              value={selectedScheduleId}
                              onChange={(e) => setSelectedScheduleId(e.target.value)}
                            >
                              <option value="">-- Custom / On-the-fly DBMS (KCS-501) --</option>
                              {schedules.filter(s => s.teacherUid === currentUser.uid).map(s => {
                                const subj = subjects.find(sub => sub.subjectCode === s.subjectCode);
                                const sect = sections.find(sec => sec.sectionId === s.sectionId);
                                const sectName = sect ? sect.sectionName : s.sectionId;
                                return (
                                  <option key={s.scheduleId} value={s.scheduleId}>
                                    {s.subjectCode} ({subj ? subj.subjectName.substring(0, 18) : 'Lecture'}): Sec CS-{sectName} @ {s.classroomNo} ({s.dayOfWeek} {s.startTime.substring(0, 5)}){s.assignedDate ? ` [📅 ${s.assignedDate}]` : ''}
                                  </option>
                                );
                              })}
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10.5px] font-bold text-slate-500 uppercase tracking-wider font-mono">2. Lecture Duration (Minutes):</label>
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min={10}
                                max={180}
                                className="w-20 bg-white text-slate-800 border border-slate-200 rounded px-2.5 py-1.5 focus:border-[#1e3a8a] focus:outline-none font-mono text-center text-xs"
                                value={sessionLectureTime}
                                onChange={(e) => setSessionLectureTime(parseInt(e.target.value) || 50)}
                              />
                              <input
                                type="range"
                                min={20}
                                max={120}
                                step={5}
                                className="flex-grow accent-[#1e3a8a] h-1 bg-slate-200 rounded-lg cursor-pointer"
                                value={sessionLectureTime}
                                onChange={(e) => setSessionLectureTime(parseInt(e.target.value) || 50)}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-bold text-slate-500 uppercase tracking-wider font-mono">3. Assigned Class Size Quota (Students):</label>
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min={1}
                                max={200}
                                className="w-24 bg-white text-slate-800 border border-slate-200 rounded px-2.5 py-1.5 focus:border-[#1e3a8a] focus:outline-none font-mono font-bold text-center text-xs text-brand-blue"
                                value={sessionClassSize}
                                onChange={(e) => setSessionClassSize(parseInt(e.target.value) || 70)}
                              />
                              <span className="text-[11px] text-slate-400 font-mono italic">
                                * Standard class capability (default 70 students assigned)
                              </span>
                            </div>
                          </div>

                          <div className="flex items-end justify-end pb-1">
                            <button
                              onClick={() => {
                                // Find slot info
                                const teacherSlots = schedules.filter(s => s.teacherUid === currentUser.uid);
                                const selectedSlot = schedules.find(s => s.scheduleId === parseInt(selectedScheduleId)) || teacherSlots[0];
                                
                                const sessId = `session-live-${Math.floor(Math.random() * 100000)}`;
                                const schedId = selectedSlot ? selectedSlot.scheduleId : 1;
                                const subCode = selectedSlot ? selectedSlot.subjectCode : 'KCS-501';
                                const roomNo = selectedSlot ? selectedSlot.classroomNo : 'LH-102';
                                const activeSect = selectedSlot ? (sections.find(s => s.sectionId === selectedSlot.sectionId)?.sectionName || 'CS-A') : 'CS-A';

                                setTeacherActiveSession({
                                  sessionId: sessId,
                                  scheduleId: schedId,
                                  sessionDate: new Date().toISOString().split('T')[0],
                                  totpSecret: 'HMCKS501SECRETSECTORSECURE' + Math.floor(Math.random() * 99999),
                                  status: SessionStatus.ACTIVE,
                                  createdAt: new Date().toISOString(),
                                  lectureDuration: sessionLectureTime,
                                  expectedSize: sessionClassSize
                                });

                                // START CLEAN - ONLY STUDENTS WHO SCAN QR AND REGISTER ARE VISIBLE
                                setScannedStudentsList([]);

                                setLectureDeplPopup({
                                  subjectCode: subCode,
                                  sectionId: activeSect,
                                  classroomNo: roomNo
                                });

                                showToast(`Attendance Session activated! Displaying QR code screen. Capturing student scans in Section CS-${activeSect}. Size set to ${sessionClassSize} students assigned.`, 'success');
                              }}
                              className="btn-primary w-full md:w-auto flex items-center justify-center gap-2 py-2 px-6"
                            >
                              <RefreshCw size={14} className="animate-spin-slow" />
                              Generate Active Lecture Check-in Session
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      // ACTIVE QR DEPLOYED STATE
                      <div className="space-y-6">
                        
                        {/* REAL-TIME PROXY WARNING ALERTS BANNER AND NOTIFICATION CENTER */}
                        {activeSessionFlaggedRecords.length > 0 && (
                          <div id="teacher-proxy-alerts-banner" className="bg-rose-50 border border-rose-200 rounded-lg p-4 flex items-center justify-between text-xs animate-pulse-subtle">
                            <div className="flex items-center gap-3">
                              <div className="p-2.5 bg-rose-100 rounded-full text-rose-600 self-start mt-0.5">
                                <ShieldAlert size={18} />
                              </div>
                              <div>
                                <h4 className="font-extrabold text-rose-950 text-sm flex items-center gap-2">
                                  Real-Time Proxy Suspicion Alerts Checked
                                  <span className="bg-rose-600 text-white font-extrabold text-[9px] px-1.5 py-0.5 rounded-full animate-pulse">
                                    {activeSessionFlaggedRecords.length} THREATS
                                  </span>
                                </h4>
                                <p className="text-rose-700 mt-0.5 leading-relaxed">
                                  Anti-proxy protection matched duplicate hardware fingerprints or spoof GPS regions checking in simultaneously.
                                </p>
                              </div>
                            </div>
                            <button
                              onClick={() => setShowProxyAlertsModal(true)}
                              className="bg-rose-600 hover:bg-rose-700 text-white font-bold py-1.5 px-3 rounded shadow transition cursor-pointer flex-shrink-0"
                            >
                              Show Alerts ({activeSessionFlaggedRecords.length})
                            </button>
                          </div>
                        )}
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                          
                          {/* DYNAMIC SHIFTING QR PANEL */}
                          <div className="p-4 bg-slate-50 rounded border border-slate-200 text-center flex flex-col items-center">
                            <span className="text-xs text-slate-500 font-mono block mb-2 uppercase hover:tracking-wider">Board Display Projection (Scan Target)</span>
                            
                            {/* Real Dynamic Generated QR Code Display */}
                            <div className="w-48 h-48 bg-white p-3 border-2 border-[#0a66c2] rounded-xl flex flex-col items-center justify-center shadow-md relative select-none">
                              <DynamicQRCode token={currentTotpToken} />
                              
                              <div className="absolute top-2 right-2 text-[10px] text-slate-550 font-mono bg-slate-50 border border-slate-100 rounded-full px-2 py-0.5 flex items-center gap-1.5 shadow-xs">
                                <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                                {totpCountdown}s
                              </div>

                              <div className="absolute bottom-2 text-[9px] text-[#0a66c2] font-mono font-bold tracking-widest bg-blue-50 border border-blue-105 rounded px-2">
                                GATEPIN: {currentTotpToken}
                              </div>
                            </div>
                            <span className="text-[10px] mt-2 text-slate-400 font-mono">TOTP Sync Secret: Hash(HMCKS501...)</span>
                          </div>

                          {/* INLINE AUDITING PHOTO VERIFICATION GATES */}
                          <div id="inline-audits" className="space-y-4">
                            <h4 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-1.5">Classroom Board Validation</h4>
                            <p className="text-xs text-slate-500 leading-snug">
                              To prevent proxy logins, two live campus snapshots must be taken from your desktop/device console to commit logs.
                            </p>

                            {teacherCameraActive === 'classroom' ? (
                              <div className="bg-slate-950 p-2 rounded-lg border border-slate-850 animate-fadeIn">
                                <WebcamCapture 
                                  facingMode="environment" 
                                  label="Photo 1 Snapshot: Classroom Filling" 
                                  onCapture={(img) => {
                                    setAttachedPhotos(prev => ({ ...prev, classroom: img }));
                                    showToast('Photo 1: Classroom snapshot taken successfully!', 'success');
                                    setTeacherCameraActive(null);
                                  }} 
                                  onCancel={() => setTeacherCameraActive(null)} 
                                />
                              </div>
                            ) : teacherCameraActive === 'board' ? (
                              <div className="bg-slate-950 p-2 rounded-lg border border-slate-850 animate-fadeIn">
                                <WebcamCapture 
                                  facingMode="environment" 
                                  label="Photo 2 Snapshot: Chalkboard Theory" 
                                  onCapture={(img) => {
                                    setAttachedPhotos(prev => ({ ...prev, board: img }));
                                    showToast('Photo 2: Chalkboard snapshot taken successfully!', 'success');
                                    setTeacherCameraActive(null);
                                  }} 
                                  onCancel={() => setTeacherCameraActive(null)} 
                                />
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 gap-3">
                                
                                {/* Snapshot 1: Classroom */}
                                <div className={`p-3 rounded border text-center transition-all ${attachedPhotos.classroom ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-100'}`}>
                                  {attachedPhotos.classroom ? (
                                    <div className="space-y-1.5">
                                      <div className="w-full h-24 rounded border border-emerald-300 bg-slate-900 overflow-hidden relative">
                                        <img src={attachedPhotos.classroom} alt="Classroom Frame" className="w-full h-full object-cover" />
                                        <div className="absolute top-1 right-2 text-[7px] font-mono text-emerald-500 bg-slate-950/85 px-1 rounded font-bold">● CAPTURED</div>
                                      </div>
                                      <span className="block text-[10px] font-semibold text-emerald-800 select-none">Photo 1: Classroom Filling</span>
                                      <button 
                                        onClick={() => {
                                          setAttachedPhotos(prev => ({ ...prev, classroom: null }));
                                          setTeacherCameraActive('classroom');
                                        }}
                                        className="mt-1 text-[9px] text-slate-600 bg-slate-200 hover:bg-slate-300 rounded font-bold px-2 py-0.5 select-none hover:shadow active:scale-95 transition cursor-pointer"
                                      >
                                        Retake Frame
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="space-y-1">
                                      <Camera size={18} className="mx-auto text-slate-500 mb-1" />
                                      <span className="block text-[10px] font-semibold text-slate-800">Photo 1: Classroom Filling</span>
                                      <button 
                                        onClick={() => setTeacherCameraActive('classroom')}
                                        className="mt-2 text-[10px] text-white bg-slate-800 hover:bg-slate-900 rounded font-bold px-2 py-1 select-none active:scale-95 transition cursor-pointer"
                                      >
                                        Take Frame
                                      </button>
                                    </div>
                                  )}
                                </div>

                                {/* Snapshot 2: Blackboard */}
                                <div className={`p-3 rounded border text-center transition-all ${attachedPhotos.board ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-100'}`}>
                                  {attachedPhotos.board ? (
                                    <div className="space-y-1.5">
                                      <div className="w-full h-24 rounded border border-emerald-300 bg-slate-900 overflow-hidden relative">
                                        <img src={attachedPhotos.board} alt="Chalkboard Frame" className="w-full h-full object-cover" />
                                        <div className="absolute top-1 right-2 text-[7px] font-mono text-emerald-500 bg-slate-950/85 px-1 rounded font-bold">● CAPTURED</div>
                                      </div>
                                      <span className="block text-[10px] font-semibold text-emerald-800 select-none">Photo 2: Chalkboard Theory</span>
                                      <button 
                                        onClick={() => {
                                          setAttachedPhotos(prev => ({ ...prev, board: null }));
                                          setTeacherCameraActive('board');
                                        }}
                                        className="mt-1 text-[9px] text-slate-600 bg-slate-200 hover:bg-slate-300 rounded font-bold px-2 py-0.5 select-none hover:shadow active:scale-95 transition cursor-pointer"
                                      >
                                        Retake Frame
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="space-y-1">
                                      <Camera size={18} className="mx-auto text-slate-500 mb-1" />
                                      <span className="block text-[10px] font-semibold text-slate-800">Photo 2: Chalkboard Theory</span>
                                      <button 
                                        onClick={() => setTeacherCameraActive('board')}
                                        className="mt-2 text-[10px] text-white bg-slate-800 hover:bg-slate-900 rounded font-bold px-2 py-1 select-none active:scale-95 transition cursor-pointer"
                                      >
                                        Take Frame
                                      </button>
                                    </div>
                                  )}
                                </div>

                              </div>
                            )}

                          </div>

                        </div>



                        {/* DISCREPANCY TABLE CHECKLIST BEFORE COMMIT */}
                        <div className="mt-6 border-t border-slate-100 pt-4">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-bold text-slate-900 flex items-center gap-1">
                              <UserCheck size={16} className="text-[#1e3a8a]" />
                              Roll-Call Checklist Scans: {scannedStudentsList.length} Checked
                            </span>
                            <span className="text-xs text-slate-400 font-mono">Allocated Lecture: Remaining 35m</span>
                          </div>

                          <div className="bg-slate-50 p-4 rounded border border-slate-200 max-h-52 overflow-y-auto">
                            <table className="w-full text-xs text-left">
                              <thead>
                                <tr className="border-b border-slate-200 text-slate-500 font-mono uppercase text-[10px]">
                                  <th className="pb-1">Roll No</th>
                                  <th className="pb-1">Student Name</th>
                                  <th className="pb-1">GPS Logging Status</th>
                                  <th className="pb-1 text-right">Time Logged</th>
                                </tr>
                              </thead>
                              <tbody>
                                {scannedStudentsList.map(s => (
                                  <tr key={s.uid} className="border-b border-slate-100 py-1.5 last:border-none">
                                    <td className="font-semibold text-slate-800 font-mono py-1">{s.rNo}</td>
                                    <td>{s.rName}</td>
                                    <td className="text-emerald-600 font-mono">Verified GPS (Radius &lt;74m)</td>
                                    <td className="text-right text-slate-400 font-mono">{s.scannedAt}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {/* SUBMIT COMPOSER LOGS BUTTON */}
                        <div className="flex justify-end gap-3 mt-4">
                          <button
                            onClick={() => {
                              // Reset active lecture
                              setTeacherActiveSession(null);
                              setAttachedPhotos({ classroom: null, board: null });
                              setScannedStudentsList([]);
                              showToast('Active check-in session cancelled and closed.', 'info');
                            }}
                            className="btn-secondary"
                          >
                            Cancel Lecture Session
                          </button>
                          
                          <button
                            onClick={() => {
                              // Force the teacher to attach both audit images
                              if (!attachedPhotos.classroom || !attachedPhotos.board) {
                                showToast('REGISTRATION GAPPED: Take both classroom and chalkboard audit snaps before committing database transaction.', 'error');
                                return;
                              }

                              // Commit current live scans to primary database history arrays (simulated SQL commit)
                              const committedSessions: AttendanceSession = {
                                ...teacherActiveSession,
                                status: SessionStatus.COMPLETED,
                                classroomPhoto1Url: 'AUDIT_CLASSROOM_SNAPSHOT',
                                classroomPhoto2Url: 'AUDIT_BLACKBOARD_SNAPSHOT',
                                createdAt: new Date().toISOString()
                              };

                              // Map registered students as PRESENT, remaining section as ABSENT
                              const activeSlot = schedules.find(s => s.scheduleId === teacherActiveSession?.scheduleId);
                              const activeSecId = activeSlot ? activeSlot.sectionId : 101;
                              const sectionStudents = studentProfiles.filter(sp => sp.sectionId === activeSecId);
                              
                              const newRecords: StudentAttendance[] = sectionStudents.map(sp => {
                                const visited = scannedStudentsList.find(s => s.uid === sp.studentUid);
                                return {
                                  attendanceId: Math.floor(Math.random() * 1000000),
                                  sessionId: teacherActiveSession.sessionId,
                                  studentUid: sp.studentUid,
                                  status: visited ? AttendanceStatus.PRESENT : AttendanceStatus.ABSENT,
                                  gpsLat: visited ? 28.461821 : 0,
                                  gpsLon: visited ? 77.499115 : 0,
                                  distanceFromCenterMeters: visited ? 6.2 : 0,
                                  selfieUrl: visited ? 'SELFIE_COMMIT' : '',
                                  deviceFingerprintScanned: visited ? 'FINGERPRINT_MATCH_' + sp.studentUid : 'NONE',
                                  recordedAt: visited ? new Date().toISOString() : ''
                                };
                              });

                              setSessions(prev => [...prev.filter(s => s.sessionId !== teacherActiveSession.sessionId), committedSessions]);
                              setAttendanceRecords(prev => [...prev, ...newRecords]);
                              
                              // close
                              setTeacherActiveSession(null);
                              setAttachedPhotos({ classroom: null, board: null });
                              setScannedStudentsList([]);
                              showToast('Database Transaction Complete! Attendance logs written to primary table with cascading constraints.', 'success');
                            }}
                            className="btn-primary"
                          >
                            Commit Attendance to Campus DB
                          </button>
                        </div>

                      </div>
                    )}

                  </div>

                </div>

                {/* RIGHT 1 COL: TEACHER WEEKLY TIMETABLE */}
                <div className="space-y-6">
                  
                  <div className="bg-white border border-slate-200 rounded shadow-sm p-6 text-xs hover:shadow-md transition-all">
                    <div className="border-b border-slate-100 pb-3 mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Calendar className="text-[#1e3a8a] flex-shrink-0" size={16} />
                        <h4 className="text-base font-bold text-slate-900">Preloaded Timetable</h4>
                      </div>

                      {/* Interactive toggle block */}
                      <div className="flex items-center bg-slate-100 p-0.5 rounded border border-slate-200 select-none self-start sm:self-auto">
                        <button
                          type="button"
                          onClick={() => setTeacherSchView('grid')}
                          className={`p-1 px-2 rounded text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                            teacherSchView === 'grid'
                              ? 'bg-[#1e3a8a] text-white shadow-sm font-bold'
                              : 'text-slate-500 hover:text-slate-900 font-medium'
                          }`}
                        >
                          <LayoutGrid size={11} />
                          <span>Grid</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTeacherSchView('list')}
                          className={`p-1 px-2 rounded text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                            teacherSchView === 'list'
                              ? 'bg-[#1e3a8a] text-white shadow-sm font-bold'
                              : 'text-slate-500 hover:text-slate-900 font-medium'
                          }`}
                        >
                          <List size={11} />
                          <span>List</span>
                        </button>
                      </div>
                    </div>
                    
                    <p className="text-slate-500 mb-4 text-[10px]">Your pre-approved weekly schedule, loaded and validated for Monday - Saturday.</p>

                    <AnimatePresence mode="wait">
                      {teacherSchView === 'grid' ? (
                        <motion.div
                          key="t-grid"
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -5 }}
                          transition={{ duration: 0.15 }}
                          className="grid grid-cols-2 gap-2"
                        >
                          {DAYS_OF_WEEK.map(day => {
                            const daySlots = schedules.filter(slot => slot.teacherUid === currentUser.uid && slot.dayOfWeek === day)
                              .sort((a,b) => a.startTime.localeCompare(b.startTime));
                            return (
                              <div key={day} className="bg-slate-50 border border-slate-150 rounded-lg p-2 flex flex-col justify-between min-h-[95px] select-none">
                                <div className="flex items-center justify-between border-b border-slate-200/50 pb-1 mb-1">
                                  <span className="font-bold text-[9px] uppercase font-mono tracking-wider text-slate-500">{day.substring(0,3)}</span>
                                  {daySlots.length > 0 && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                  )}
                                </div>
                                <div className="space-y-1 flex-grow flex flex-col justify-center">
                                  {daySlots.length > 0 ? (
                                    daySlots.map(slot => {
                                      const sub = subjects.find(s => s.subjectCode === slot.subjectCode);
                                      const sect = sections.find(s => s.sectionId === slot.sectionId);
                                      const styles = getSubjectColorStyles(slot.subjectCode);
                                      return (
                                        <div key={slot.scheduleId} className={`p-1.5 rounded border text-[9px] leading-tight ${styles.bg} ${styles.border} ${styles.text}`}>
                                          <div className="font-bold truncate">{sub?.subjectName || slot.subjectCode}</div>
                                          <div className="text-[8px] opacity-85 mt-0.5 truncate font-mono">Sec CS-{sect?.sectionName || slot.sectionId}</div>
                                          <div className="text-[8px] font-bold font-mono tracking-tighter mt-1">🕒 {slot.startTime.substring(0,5)}-{slot.endTime.substring(0,5)}</div>
                                        </div>
                                      );
                                    })
                                  ) : (
                                    <div className="text-[8px] text-slate-400 text-center uppercase font-mono py-2">No lecture</div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </motion.div>
                      ) : (
                        <motion.div
                          key="t-list"
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -5 }}
                          transition={{ duration: 0.15 }}
                          className="space-y-2.5"
                        >
                          {(() => {
                            const teacherSchedules = schedules.filter(slot => slot.teacherUid === currentUser.uid)
                              .sort((a,b) => {
                                const dayDiff = DAYS_OF_WEEK.indexOf(a.dayOfWeek) - DAYS_OF_WEEK.indexOf(b.dayOfWeek);
                                if (dayDiff !== 0) return dayDiff;
                                return a.startTime.localeCompare(b.startTime);
                              });

                            return teacherSchedules.length > 0 ? (
                              teacherSchedules.map(slot => {
                                const sub = subjects.find(s => s.subjectCode === slot.subjectCode);
                                const sect = sections.find(s => s.sectionId === slot.sectionId);
                                const styles = getSubjectColorStyles(slot.subjectCode);
                                return (
                                  <div key={slot.scheduleId} className={`border-l-4 p-3 rounded-lg border border-slate-150 ${styles.bg} ${styles.border} ${styles.text}`}>
                                    <div className="flex items-center justify-between">
                                      <span className={`px-2 py-0.5 rounded text-[8px] font-black font-mono uppercase ${styles.badgeBg}`}>{slot.dayOfWeek}</span>
                                      <span className="text-[9px] font-mono font-bold">Room {slot.classroomNo}</span>
                                    </div>
                                    <div className="font-bold text-slate-900 mt-1.5 leading-tight">{sub?.subjectName || slot.subjectCode}</div>
                                    <div className="text-[9px] mt-0.5 opacity-80 font-mono">Code: {slot.subjectCode} | Section CS-{sect?.sectionName || slot.sectionId}</div>
                                    <div className="text-[9px] font-bold font-mono mt-1.5">🕒 {slot.startTime.substring(0, 5)} - {slot.endTime.substring(0, 5)}</div>
                                  </div>
                                );
                              })
                            ) : (
                              <div className="p-6 text-center border border-dashed border-slate-200 rounded-lg">
                                <Calendar size={20} className="text-slate-350 mx-auto mb-2" />
                                <span className="text-[10px] font-bold font-mono text-slate-400 uppercase">No Classes Assigned</span>
                              </div>
                            );
                          })()}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                </div>

              </div>
              </div>
            )}

          </div>
        )}

        {/* ==================== 3. ADMIN / MANAGEMENT PORTAL ==================== */}
        {activeRole === UserRole.ADMIN && (
          <div className="space-y-6">
            
            {/* TOTAL STATISTICS BOARD CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              
              <div className="bg-white p-5 rounded border border-slate-200 shadow-sm flex items-center gap-4">
                <div className="w-12 h-12 bg-[#eff6ff] text-[#1e3a8a] rounded-full flex items-center justify-center">
                  <Users size={24} />
                </div>
                <div>
                  <span className="text-slate-500 text-xs font-mono block">TOTAL ROLL STUDENTS</span>
                  <strong className="text-2xl font-bold text-slate-900">{totalRegisteredStudents} {totalRegisteredStudents === 1 ? 'Student' : 'Students'}</strong>
                </div>
              </div>

              <div className="bg-white p-5 rounded border border-slate-200 shadow-sm flex items-center gap-4">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center">
                  <UserCheck size={24} />
                </div>
                <div>
                  <span className="text-slate-500 text-xs font-mono block">CUMULATIVE ATTEND</span>
                  <strong className="text-2xl font-bold text-slate-900">{dynamicCumulativeAverage.toFixed(1)}% Average</strong>
                </div>
              </div>

              <div className="bg-white p-5 rounded border border-slate-200 shadow-sm flex items-center gap-4">
                <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center">
                  <AlertTriangle size={24} />
                </div>
                <div>
                  <span className="text-slate-500 text-xs font-mono block">CRITICAL SHORTAGE</span>
                  <strong className="text-2xl font-bold text-slate-900">{shortageRoster.length} Flagged (&lt;75%)</strong>
                </div>
              </div>

              <div className="bg-white p-5 rounded border border-slate-200 shadow-sm flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-900 text-yellow-400 rounded-full flex items-center justify-center">
                  <ShieldAlert size={22} />
                </div>
                <div>
                  <span className="text-slate-500 text-xs font-mono block">SECURITY LOG AUDITS</span>
                  <strong className="text-2xl font-bold text-slate-900">100% Locked</strong>
                </div>
              </div>

            </div>



            {/* TAB CONTENT PANELS */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* LEFT 2 COLUMNS: SHORTAGE MONITOR AND ALERT TRIGGER ENGINE */}
              <div className="lg:col-span-2 space-y-6">
                
                {/* LOW ATTENDANCE SHORTAGE FILTER LIST */}
                <div className="bg-white border border-slate-200 rounded shadow-sm p-6">
                  
                  <div className="border-b border-slate-100 pb-3 mb-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="text-lg font-bold text-slate-950">Mandatory Attendance Shortage Monitoring Control</h3>
                      <p className="text-xs text-slate-500 font-mono">AUTOMATED MONITOR LIST COMPILING DEFICIT SCORERS UNDER 75%</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Filter size={14} className="text-slate-400" />
                      <select 
                        value={selectedSubjectFilter}
                        onChange={(e) => setSelectedSubjectFilter(e.target.value)}
                        className="p-1 px-2 border border-slate-200 rounded text-xs text-slate-700 bg-slate-50"
                      >
                        <option value="ALL">All Course Codes</option>
                        {subjects.map(s => (
                          <option key={s.subjectCode} value={s.subjectCode}>{s.subjectCode}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* HIGH DENSITY TABULAR VIEW */}
                  <div className="overflow-x-auto">
                    <table className="w-full table-dense">
                      <thead>
                        <tr>
                          <th>Roll No & Student Name</th>
                          <th>Section</th>
                          <th>Shortage Course</th>
                          <th className="text-center">Current %</th>
                          <th>Administrative Action Alerts Drafts</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shortageRoster
                          .filter(s => selectedSubjectFilter === 'ALL' || s.subjectCode === selectedSubjectFilter)
                          .map((item, index) => (
                            <tr key={`${item.studentUid}-${item.subjectCode}`} className="hover:bg-slate-50 transition-colors">
                              <td className="font-sans">
                                <div className="font-bold text-slate-900">{item.studentName}</div>
                                <div className="text-xs text-slate-500 font-mono">Roll: {item.rollNo} | {item.email}</div>
                              </td>
                              <td className="font-mono text-xs">{item.sectionName}</td>
                              <td className="font-semibold text-slate-700 text-xs">
                                {item.subjectName} ({item.subjectCode})
                              </td>
                              <td className="text-center">
                                <span className="p-1.5 px-2 bg-rose-50 text-rose-700 border border-rose-200 rounded text-xs font-bold font-mono">
                                  {item.percentage}%
                                </span>
                              </td>
                              <td>
                                <div className="flex items-center gap-2">
                                  {/* SMS TRIGGER */}
                                  <button
                                    onClick={() => {
                                      setShortageRoster(prev => prev.map((s, idx) => {
                                        if (idx === index) return { ...s, smsSent: true };
                                        return s;
                                      }));
                                      showToast(`SMS Aviso alert queued and transmitted to parent of ${item.studentName}.`, 'success');
                                    }}
                                    className={`px-2 py-1 text-[10px] rounded border font-semibold select-none ${
                                      item.smsSent ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-white text-[#1e3a8a] border-[#1e3a8a] hover:bg-slate-50'
                                    }`}
                                  >
                                    {item.smsSent ? 'SMS Sent ✓' : 'Send Parent SMS'}
                                  </button>

                                  {/* EMAIL TRIGGER */}
                                  <button
                                    onClick={() => {
                                      setShortageRoster(prev => prev.map((s, idx) => {
                                        if (idx === index) return { ...s, emailSent: true };
                                        return s;
                                      }));
                                      showToast(`Institutional Email Aviso dispatched to ${item.email}.`, 'success');
                                    }}
                                    className={`px-2 py-1 text-[10px] rounded border font-semibold select-none ${
                                      item.emailSent ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-slate-800 text-white border-slate-700 hover:bg-slate-900'
                                    }`}
                                  >
                                    {item.emailSent ? 'Email Dispatched ✓' : 'Send Email'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>

                </div>

                {/* SECTION 2: ACADEMIC CREDENTIAL GENERATION & USER REGISTRY */}
                <div className="bg-white border border-slate-200 rounded shadow-sm p-6 space-y-6">
                  
                  <div className="border-b border-slate-100 pb-3">
                    <h3 className="text-lg font-bold text-slate-950">Academic Account Provisioning Engine</h3>
                    <p className="text-xs text-slate-500 font-mono">GENERATE ONBOARDING ACCESS CREDENTIALS WITH MANDATORY CORPORATE EMAIL VALIDATION</p>
                  </div>

                  <form 
                    onSubmit={(e) => {
                      e.preventDefault();
                      const { fullName, email, password, role, rollNo, admissionNo, sectionId, employeeCode, department, assignedSubjects, customUid } = newUserForm;

                      if (!fullName || !email || !password) {
                        showToast('Validation Block: Please fill in Full Name, Email, and Password.', 'error');
                        return;
                      }

                      if (!email.toLowerCase().endsWith('@niet.co.in')) {
                        showToast('Validation Block: Official corporate email must terminate with @niet.co.in', 'error');
                        return;
                      }

                      // Check for duplicate email
                      if (users.some(u => u.email.toLowerCase() === email.toLowerCase())) {
                        showToast('Validation Block: An account with this email already exists.', 'error');
                        return;
                      }

                      // Set UID (either custom-crafted or auto-generated)
                      let newUid = customUid ? customUid.trim() : '';
                      if (newUid) {
                        if (users.some(u => u.uid.toLowerCase() === newUid.toLowerCase())) {
                          showToast(`Validation Block: ID / UID "${newUid}" is already assigned to another user!`, 'error');
                          return;
                        }
                      } else {
                        newUid = `${role.toLowerCase()}_${fullName.toLowerCase().replace(/\s+/g, '_')}_${Math.floor(Math.random() * 1000)}`;
                      }
                      
                      const newUser: User = {
                        uid: newUid,
                        email,
                        fullName,
                        role,
                        passwordChangedOnce: false,
                        password,
                        createdAt: new Date().toISOString()
                      };

                      // Update state
                      setUsers(prev => [...prev, newUser]);

                      if (role === UserRole.STUDENT) {
                        if (!rollNo || !admissionNo) {
                          showToast('Validation Block: Roll Number and Admission Number are required for students.', 'error');
                          return;
                        }
                        const newProfile: StudentProfile = {
                          studentUid: newUid,
                          rollNo,
                          admissionNo,
                          sectionId: parseInt(sectionId),
                          enrollmentConfirmed: false
                        };
                        setStudentProfiles(prev => [...prev, newProfile]);
                        showToast(`Student registry loaded: ${fullName} (ID: ${newUid}, Roll: ${rollNo}). Onboarding flow assigned.`, 'success');
                      } else if (role === UserRole.TEACHER) {
                        if (!employeeCode) {
                          showToast('Validation Block: Employee code is required for teachers.', 'error');
                          return;
                        }
                        const newProfile: TeacherProfile = {
                          teacherUid: newUid,
                          employeeCode,
                          department,
                          isProfileConfirmed: false,
                          assignedSubjects: assignedSubjects.length > 0 ? assignedSubjects : ['KCS-501']
                        };
                        setTeacherProfiles(prev => [...prev, newProfile]);
                        showToast(`Staff identity configured: ${fullName} (Faculty Code: ${employeeCode}). Checklist initialized.`, 'success');
                        
                        // Set faculty registration popup details
                        setFacultyRegistrationPopup({
                          name: fullName,
                          email: email,
                          employeeCode: employeeCode,
                          department: department
                        });
                      } else if (role === UserRole.ADMIN) {
                        showToast(`Administrator account provisioned: ${fullName}.`, 'success');
                      }

                      // Set popup details
                      setGeneratedUserPopup({
                        name: fullName,
                        email: email,
                        pass: password,
                        role: role === UserRole.STUDENT ? 'STUDENT' : role === UserRole.TEACHER ? 'FACULTY/TEACHER' : 'ADMINISTRATOR'
                      });

                      // Reset
                      setNewUserForm({
                        fullName: '',
                        email: '',
                        password: '',
                        customUid: '',
                        role: UserRole.STUDENT,
                        rollNo: '',
                        admissionNo: '',
                        sectionId: '101',
                        employeeCode: '',
                        department: 'Computer Science & Engineering',
                        assignedSubjects: []
                      });
                    }}
                    className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded border border-slate-200"
                  >
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 font-sans font-bold">FULL ACADEMIC NAME:</label>
                      <input 
                        type="text" 
                        required
                        className="input-enterprise py-1.5" 
                        placeholder="e.g. Dr. Amitabh Roy / Megha Sharma" 
                        value={newUserForm.fullName}
                        onChange={(e) => setNewUserForm(prev => ({ ...prev, fullName: e.target.value }))}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 font-sans font-bold">OFFICIAL COLLEGE EMAIL (@niet.co.in):</label>
                      <input 
                        type="email" 
                        required
                        className="input-enterprise py-1.5 font-mono" 
                        placeholder="username@niet.co.in" 
                        value={newUserForm.email}
                        onChange={(e) => setNewUserForm(prev => ({ ...prev, email: e.target.value }))}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-[#1e3a8a] font-sans font-bold">PROVISION INITIAL PASSWORD (MIN 8 CHARS):</label>
                      <input 
                        type="password" 
                        required
                        className="input-enterprise py-1.5 font-mono" 
                        placeholder="••••••••" 
                        value={newUserForm.password}
                        onChange={(e) => setNewUserForm(prev => ({ ...prev, password: e.target.value }))}
                      />
                      <p className="text-[9px] text-[#1e3a8a] leading-relaxed mt-1 opacity-80 font-medium">
                        🛡️ <strong>Change-Once Policy:</strong> Students can replace this with a personal password exactly once upon next login. Subsequent resets require management help.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 font-sans font-bold">REGULATION SECURITY ROLE:</label>
                      <select 
                        className="input-enterprise py-1.5"
                        value={newUserForm.role}
                        onChange={(e) => setNewUserForm(prev => ({ ...prev, role: e.target.value as any }))}
                      >
                        <option value={UserRole.STUDENT}>STUDENT (Client Portal)</option>
                        <option value={UserRole.TEACHER}>TEACHER (Faculty Console)</option>
                        <option value={UserRole.ADMIN}>ADMIN (Central Overseer)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 font-sans font-bold">CUSTOM STUDENT / USER ID (UID) (OPTIONAL):</label>
                      <input 
                        type="text" 
                        className="input-enterprise py-1.5 font-mono" 
                        placeholder="e.g. STU-10254 (Or leave empty for auto-generation)" 
                        value={newUserForm.customUid}
                        onChange={(e) => setNewUserForm(prev => ({ ...prev, customUid: e.target.value }))}
                      />
                      <p className="text-[9px] text-[#1e3a8a] leading-relaxed mt-1 opacity-80 font-medium">
                        🔑 <strong>Management Assigned ID:</strong> Explicitly set a login access identifier. If empty, the system generates a unique UID automatically.
                      </p>
                    </div>

                    {/* Student exclusive parameters */}
                    {newUserForm.role === UserRole.STUDENT && (
                      <>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 font-sans font-bold">UNIVERSITY ROLL NUMBER:</label>
                          <input 
                            type="text" 
                            required
                            className="input-enterprise py-1.5 font-mono" 
                            placeholder="e.g. 2200540100101" 
                            value={newUserForm.rollNo}
                            onChange={(e) => setNewUserForm(prev => ({ ...prev, rollNo: e.target.value }))}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 font-sans font-bold">CAMPUS ADMISSION NUMBER:</label>
                          <input 
                            type="text" 
                            required
                            className="input-enterprise py-1.5 font-mono" 
                            placeholder="e.g. 22B-CS-A43" 
                            value={newUserForm.admissionNo}
                            onChange={(e) => setNewUserForm(prev => ({ ...prev, admissionNo: e.target.value }))}
                          />
                        </div>
                        <div className="space-y-1 md:col-span-2">
                          <label className="text-[10px] text-slate-500 font-sans font-bold">ACADEMIC SECTION SCHEME-MAPPING:</label>
                          <select 
                            className="input-enterprise py-1.5"
                            value={newUserForm.sectionId}
                            onChange={(e) => setNewUserForm(prev => ({ ...prev, sectionId: e.target.value }))}
                          >
                            {sections.map(sec => (
                              <option key={sec.sectionId} value={sec.sectionId.toString()}>
                                {sec.sectionName} (Semester {sec.semester} &bull; {sec.branchId} &bull; {sec.academicYear})
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}

                    {/* Teacher exclusive parameters */}
                    {newUserForm.role === UserRole.TEACHER && (
                      <>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 font-sans font-bold">FACULTY EMPLOYEE CODE ID:</label>
                          <input 
                            type="text" 
                            required
                            className="input-enterprise py-1.5 font-mono" 
                            placeholder="e.g. EMP-NIET-8524" 
                            value={newUserForm.employeeCode}
                            onChange={(e) => setNewUserForm(prev => ({ ...prev, employeeCode: e.target.value }))}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 font-sans font-bold">DEPARTMENT ATTACHMENT:</label>
                          <select 
                            className="input-enterprise py-1.5"
                            value={newUserForm.department}
                            onChange={(e) => setNewUserForm(prev => ({ ...prev, department: e.target.value }))}
                          >
                            <option value="Computer Science & Engineering">CSE (Dept Computer Science)</option>
                            <option value="Information Technology">IT (Dept Information Tech)</option>
                            <option value="Electronics & Communication">ECE (Dept Electronics)</option>
                          </select>
                        </div>
                        <div className="space-y-1 md:col-span-2">
                          <label className="text-[10px] text-slate-500 font-sans font-bold">INITIAL SYLLABUS MAPPING (ASSIGNED SUBJECT):</label>
                          <div className="flex flex-wrap gap-2 pt-1">
                            {subjects.map(s => {
                              const isChecked = newUserForm.assignedSubjects.includes(s.subjectCode);
                              return (
                                <button
                                  type="button"
                                  key={s.subjectCode}
                                  onClick={() => {
                                    setNewUserForm(prev => {
                                      const exist = prev.assignedSubjects.includes(s.subjectCode);
                                      const updated = exist 
                                        ? prev.assignedSubjects.filter(code => code !== s.subjectCode)
                                        : [...prev.assignedSubjects, s.subjectCode];
                                      return { ...prev, assignedSubjects: updated };
                                    });
                                  }}
                                  className={`p-1.5 px-3 rounded text-[11px] font-semibold border transition select-none ${
                                    isChecked ? 'bg-blue-900 border-blue-900 text-white' : 'bg-white border-slate-200 text-slate-755 hover:bg-slate-50'
                                  }`}
                                >
                                  {s.subjectCode}: {s.subjectName.substring(0, 16)}... {isChecked ? '✓' : ''}
                                </button>
                              );
                            })}
                          </div>

                          {/* Quick Dynamic Subject Multiplier */}
                          <div className="mt-3 p-3 bg-slate-50 rounded border border-dashed border-slate-350">
                            <span className="text-[10px] font-bold text-slate-700 block mb-1 uppercase tracking-wider font-mono">
                              &bull; Custom Subject Onboarding (Will be auto-selected)
                            </span>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-1.5">
                              <input 
                                type="text"
                                placeholder="Subject Code (e.g. KCS-504)" 
                                value={inlineSubjCode}
                                onChange={(e) => setInlineSubjCode(e.target.value.toUpperCase())}
                                className="w-full bg-white text-slate-800 border border-slate-200 rounded px-2.5 py-1 text-xs focus:border-[#1e3a8a] focus:outline-none font-mono"
                              />
                              <div className="flex gap-2">
                                <input 
                                  type="text"
                                  placeholder="Subject Name (e.g. Complier Design)" 
                                  value={inlineSubjName}
                                  onChange={(e) => setInlineSubjName(e.target.value)}
                                  className="w-full bg-white text-slate-800 border border-slate-200 rounded px-2.5 py-1 text-xs focus:border-[#1e3a8a] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const code = inlineSubjCode.trim();
                                    const name = inlineSubjName.trim();
                                    if (!code || !name) {
                                      showToast('Validation Error: Type both Subject Code and Name.', 'error');
                                      return;
                                    }
                                    const exists = subjects.some(s => s.subjectCode.toUpperCase() === code.toUpperCase());
                                    if (exists) {
                                      showToast('Subject already exists. Selected code automatically.', 'info');
                                    } else {
                                      const newSub: Subject = { subjectCode: code, subjectName: name, credits: 3 };
                                      setSubjects(prev => [...prev, newSub]);
                                      // Trigger success popup
                                      setAdminActionSuccessPopup({
                                        title: 'Course Registered Successfully!',
                                        subtitle: 'Academic Curriculum Directory Synchronized',
                                        details: [
                                          { label: 'Syllabus Course Code', value: code },
                                          { label: 'Subject Name Label', value: name },
                                          { label: 'Department Stream Domain', value: 'Computer Science & Engineering' },
                                          { label: 'Assigned Credits Value', value: '3.0 Units' }
                                        ],
                                        message: 'This syllabus curriculum series has been integrated into the central course lists. Faculty can now assign weekly timetable slots under this course index.'
                                      });
                                    }
                                    
                                    setNewUserForm(prev => {
                                      if (prev.assignedSubjects.includes(code)) return prev;
                                      return { ...prev, assignedSubjects: [...prev.assignedSubjects, code] };
                                    });
                                    setInlineSubjCode('');
                                    setInlineSubjName('');
                                  }}
                                  className="px-3 bg-[#1e3a8a] hover:bg-blue-900 text-white font-bold rounded text-[10px] transition cursor-pointer whitespace-nowrap active:scale-95"
                                >
                                  Register Course
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    <div className="md:col-span-2 pt-2">
                      <button 
                        type="submit"
                        className="w-full text-xs font-bold py-2 px-4 rounded text-white bg-brand-blue hover:bg-[#002855] text-center shadow transition-all font-sans uppercase tracking-wider"
                      >
                        Generate Academic Identity Credentials
                      </button>
                    </div>
                  </form>

                  {/* DUST-FREE DYNAMIC FACULTY SUBJECT ASSIGNE/MAPPER */}
                  <div className="p-5 bg-gradient-to-br from-blue-50/70 to-indigo-50/30 border border-blue-200/80 rounded-lg space-y-3.5 shadow-xs">
                    <div className="flex items-center gap-2">
                      <PlusCircle className="text-[#1e3a8a]" size={18} />
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 font-sans">Dynamic Faculty Subject Mapping Service</h4>
                        <p className="text-[10.5px] text-slate-500 font-mono">MAP A SUBJECT TO A TEACHER PROFILE BY TYPING SUBJECT NAME & CODE</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 font-bold uppercase font-sans">1. Target Teacher Account:</label>
                        <select
                          className="w-full bg-white text-slate-800 border border-slate-200 rounded px-2.5 py-1.5 focus:border-[#1e3a8a] focus:outline-none text-xs font-sans"
                          value={mapperTeacherUid}
                          onChange={(e) => setMapperTeacherUid(e.target.value)}
                        >
                          <option value="">-- Choose Instructor --</option>
                          {users.filter(u => u.role === UserRole.TEACHER).map(teacher => {
                            const profile = teacherProfiles.find(tp => tp.teacherUid === teacher.uid);
                            const code = profile ? profile.employeeCode : 'No Code';
                            return (
                              <option key={teacher.uid} value={teacher.uid}>
                                {teacher.fullName} ({code})
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 font-bold uppercase font-sans">2. Subject Code:</label>
                        <input
                          type="text"
                          placeholder="e.g. KCS-503"
                          className="w-full bg-white text-slate-800 border border-slate-200 rounded px-2.5 py-1.5 focus:border-[#1e3a8a] focus:outline-none text-xs font-mono"
                          value={mapperSubjCode}
                          onChange={(e) => setMapperSubjCode(e.target.value.toUpperCase())}
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 font-bold uppercase font-sans">3. Subject Name:</label>
                        <input
                          type="text"
                          placeholder="e.g. Software Engineering"
                          className="w-full bg-white text-slate-800 border border-slate-200 rounded px-2.5 py-1.5 focus:border-[#1e3a8a] focus:outline-none text-xs font-sans"
                          value={mapperSubjName}
                          onChange={(e) => setMapperSubjName(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const uid = mapperTeacherUid;
                          const code = mapperSubjCode.trim();
                          const name = mapperSubjName.trim();

                          if (!uid) {
                            showToast('Validation Error: Please select an Instructor/Teacher from the dropdown.', 'error');
                            return;
                          }
                          if (!code || !name) {
                            showToast('Validation Error: Provide both subject code and subject name.', 'error');
                            return;
                          }

                          // 1. Ensure subject is present in the global subjects registry
                          const subjectExists = subjects.some(s => s.subjectCode.toUpperCase() === code.toUpperCase());
                          if (!subjectExists) {
                            const newSubject: Subject = {
                              subjectCode: code,
                              subjectName: name,
                              credits: 3
                            };
                            setSubjects(prev => [...prev, newSubject]);
                          }

                          // 2. Link this subject to the selected teacher profile, creating a profile if needed
                          setTeacherProfiles(prev => {
                            const profileExists = prev.some(tp => tp.teacherUid === uid);
                            if (profileExists) {
                              return prev.map(tp => {
                                if (tp.teacherUid === uid) {
                                  const alreadyAssigned = tp.assignedSubjects.includes(code);
                                  return {
                                    ...tp,
                                    assignedSubjects: alreadyAssigned 
                                      ? tp.assignedSubjects 
                                      : [...tp.assignedSubjects, code]
                                  };
                                }
                                return tp;
                              });
                            } else {
                              // Generate new teacher profile dynamically for mapping
                              const newProfile: TeacherProfile = {
                                teacherUid: uid,
                                employeeCode: 'EMP-NIET-' + Math.floor(1000 + Math.random() * 9000),
                                department: 'Computer Science & Engineering',
                                isProfileConfirmed: true,
                                assignedSubjects: [code]
                              };
                              return [...prev, newProfile];
                            }
                          });

                          // Clear inputs
                          setMapperSubjCode('');
                          setMapperSubjName('');
                          
                          const teacherUser = users.find(u => u.uid === uid);
                          const resolvedName = teacherUser ? teacherUser.fullName : uid;

                          setAdminActionSuccessPopup({
                            title: 'Faculty Course Mapping Successful!',
                            subtitle: 'Academic Curriculum Alignment Confirmed',
                            details: [
                              { label: 'Instructor/Faculty Name', value: resolvedName },
                              { label: 'Authorized Subject Code', value: code },
                              { label: 'Subject Name Label', value: name },
                              { label: 'Assigned Campus Sector', value: 'NIET Greater Noida Main' }
                            ],
                            message: 'The selected instructor has been securely assigned to teach this course curriculum. This subject will now display selectively for this teacher when configuring campus timetable entries.'
                          });

                          showToast(`Mapped Course ${code} to Instructor: ${resolvedName} (ID: ${uid}) successfully!`, 'success');
                        }}
                        className="px-4 py-2 bg-gradient-to-r from-blue-700 to-[#1e3a8a] text-white font-bold hover:from-blue-800 hover:to-blue-950 rounded text-xs transition cursor-pointer shadow-sm active:scale-95"
                      >
                        Register & Map Subject to Faculty
                      </button>
                    </div>
                  </div>

                  {/* CENTRAL DIVISION: SECTION SCHEME MAPPING ENGINE */}
                  <div className="bg-white border border-slate-200 rounded shadow-sm p-6 space-y-4">
                    <div className="border-b border-slate-100 pb-3 flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <Database className="text-[#1e3a8a]" size={18} />
                        <div>
                          <h3 className="text-base font-bold text-slate-950 font-sans leading-tight">Section Scheme Mapping Engine</h3>
                          <p className="text-[10px] text-slate-500 font-mono">MAP ACADEMIC CLASSROOM SECTOR CONTEXTS & CURRICULUM SCHEMES</p>
                        </div>
                      </div>
                      <div className="flex bg-slate-100 p-0.5 rounded text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() => setSectionMappingMode('write')}
                          className={`px-2.5 py-1 rounded transition cursor-pointer ${sectionMappingMode === 'write' ? 'bg-white text-[#1e3a8a] shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                        >
                          Manual Write
                        </button>
                        <button
                          type="button"
                          onClick={() => setSectionMappingMode('upload')}
                          className={`px-2.5 py-1 rounded transition cursor-pointer ${sectionMappingMode === 'upload' ? 'bg-white text-[#1e3a8a] shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                        >
                          Details Upload Options
                        </button>
                      </div>
                    </div>

                    {sectionMappingMode === 'write' ? (
                      /* Mode A: WRITE DETAILS MANUALLY */
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const { sectionId, sectionName, branchId, semester, academicYear } = manualSection;
                          const parsedId = parseInt(sectionId);
                          
                          if (isNaN(parsedId) || parsedId <= 0) {
                            showToast('Validation Block: Section ID must be a positive number.', 'error');
                            return;
                          }
                          if (!sectionName.trim()) {
                            showToast('Validation Block: Section Name is required.', 'error');
                            return;
                          }
                          
                          // Check if sectionId already exists in active registry
                          if (sections.some(s => s.sectionId === parsedId)) {
                            showToast(`Mapping Failure: Section ID ${parsedId} already exists in academic registry.`, 'error');
                            return;
                          }

                          const newSec: Section = {
                            sectionId: parsedId,
                            sectionName: sectionName.trim(),
                            branchId,
                            semester: parseInt(semester),
                            academicYear
                          };

                          // 1. Add to active options registry
                          setSections(prev => [...prev, newSec]);
                          setSectionUploadedPopup(newSec);

                          // 2. Automatically write and upload it as a custom option in the choice dropdown!
                          const customId = `SchemeManual_${Date.now()}`;
                          const newTemplate = {
                            id: customId,
                            label: `Scheme Option: ${branchId} ${sectionName.trim()} (ID ${parsedId} • Sem ${semester})`,
                            data: newSec
                          };
                          
                          setUploadTemplates(prev => {
                            const filtered = prev.filter(t => t.data.sectionId !== parsedId);
                            return [...filtered, newTemplate];
                          });
                          setSelectedUploadTemplate(customId);
                          setPastedJsonDetails(JSON.stringify(newSec, null, 2));

                          showToast(`Section ${sectionName.trim()} (ID: ${parsedId}) created & uploaded directly to Options choices list!`, 'success');

                          // Clear manual form
                          setManualSection({
                            sectionId: '',
                            sectionName: '',
                            branchId: 'CSE',
                            semester: '5',
                            academicYear: '2025-2026'
                          });
                        }}
                        className="space-y-4"
                      >
                        <p className="text-slate-500 text-xs leading-normal">
                          Type details manually to register a new Student Section with specific Branch, Academic Year, and Semester context mappings. Unassigned sections are instantly uploaded as choice templates.
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-[10px] text-slate-500 font-sans font-bold">SECTION ID (NUMERIC CODE):</label>
                            <input
                              type="number"
                              required
                              placeholder="e.g. 104"
                              className="py-1.5 font-mono text-xs w-full bg-white text-slate-800 border border-slate-205 rounded px-2.5 focus:border-[#1e3a8a] focus:outline-none"
                              value={manualSection.sectionId}
                              onChange={(e) => setManualSection(prev => ({ ...prev, sectionId: e.target.value }))}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-slate-500 font-sans font-bold">SECTION LABELED NAME:</label>
                            <input
                              type="text"
                              required
                              placeholder="e.g. CS-C"
                              className="py-1.5 text-xs w-full bg-white text-slate-800 border border-slate-205 rounded px-2.5 focus:border-[#1e3a8a] focus:outline-none"
                              value={manualSection.sectionName}
                              onChange={(e) => setManualSection(prev => ({ ...prev, sectionName: e.target.value }))}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-slate-500 font-sans font-bold">BRANCH SPECIALIZATION ID:</label>
                            <select
                              className="py-1.5 text-xs font-sans w-full bg-white text-slate-800 border border-slate-250 rounded px-2 focus:border-[#1e3a8a] focus:outline-none"
                              value={manualSection.branchId}
                              onChange={(e) => setManualSection(prev => ({ ...prev, branchId: e.target.value }))}
                            >
                              {branches.map(b => (
                                <option key={b.branchId} value={b.branchId}>{b.branchName} ({b.branchId})</option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-slate-500 font-sans font-bold">SEMESTER & YEAR TRACK:</label>
                            <div className="grid grid-cols-2 gap-2">
                              <select
                                className="py-1.5 text-xs w-full bg-white text-slate-850 border border-slate-205 rounded px-2 focus:border-[#1e3a8a] focus:outline-none"
                                value={manualSection.semester}
                                onChange={(e) => setManualSection(prev => ({ ...prev, semester: e.target.value }))}
                              >
                                {['1', '2', '3', '4', '5', '6', '7', '8'].map(sem => (
                                  <option key={sem} value={sem}>Sem {sem}</option>
                                ))}
                              </select>
                              <input
                                type="text"
                                required
                                placeholder="e.g. 2025-2026"
                                className="font-mono text-xs w-full bg-white text-slate-800 border border-slate-200 rounded px-2 focus:border-[#1e3a8a] focus:outline-none"
                                value={manualSection.academicYear}
                                onChange={(e) => setManualSection(prev => ({ ...prev, academicYear: e.target.value }))}
                              />
                            </div>
                          </div>
                        </div>

                        <button
                          type="submit"
                          className="w-full text-xs font-bold py-2 px-4 rounded text-white bg-blue-900 hover:bg-[#1e3a8a] text-center shadow transition-all font-sans uppercase tracking-wider cursor-pointer active:scale-[98%]"
                        >
                          Verify, Save & Upload directly to Option Choices
                        </button>
                      </form>
                    ) : (
                      /* Mode B: DETAILS UPLOAD IN OPTION AND THEN CHOOSE OPTION */
                      <div className="space-y-4">
                        <p className="text-slate-500 text-xs leading-normal">
                          Choose preconfigured scheme options template or load simulation file dataset, then click the action button to parse and map chosen configuration.
                        </p>

                        <div className="space-y-3">
                          {/* Choose Section Template Option */}
                          <div className="space-y-1">
                            <label className="text-[10px] text-slate-500 font-sans font-bold block">CHOOSE PRE-LOADED SCHEME OPTIONS TEMPLATE:</label>
                            <div className="flex gap-2">
                              <select
                                className="py-1.5 text-xs text-slate-800 flex-1 bg-white border border-slate-200 rounded px-2 focus:outline-none focus:border-[#1e3a8a] font-sans"
                                value={selectedUploadTemplate}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setSelectedUploadTemplate(val);
                                  const matched = uploadTemplates.find(t => t.id === val);
                                  if (matched) {
                                    setPastedJsonDetails(JSON.stringify(matched.data, null, 2));
                                  }
                                }}
                              >
                                {uploadTemplates.map(t => (
                                  <option key={t.id} value={t.id}>{t.label}</option>
                                ))}
                              </select>
                              
                              {uploadTemplates.length > 3 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const filtered = uploadTemplates.filter(t => t.id !== selectedUploadTemplate);
                                    setUploadTemplates(filtered);
                                    if (filtered.length > 0) {
                                      setSelectedUploadTemplate(filtered[0].id);
                                      setPastedJsonDetails(JSON.stringify(filtered[0].data, null, 2));
                                    }
                                    showToast("Removed custom template option.", "warning");
                                  }}
                                  className="px-2 py-1 bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-105 rounded text-[10.5px] font-bold cursor-pointer"
                                  title="Delete custom option template"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </div>

                          {/* File Drag & Drop Simulation */}
                          <div
                            onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
                            onDragLeave={() => setIsDraggingOver(false)}
                            onDrop={(e) => {
                              e.preventDefault();
                              setIsDraggingOver(false);
                              if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                                const file = e.dataTransfer.files[0];
                                setMockFileName(file.name);
                                const customSec = {
                                  "sectionId": 107,
                                  "sectionName": "CS-D",
                                  "branchId": "CSE",
                                  "semester": 6,
                                  "academicYear": "2025-2026"
                                };
                                setPastedJsonDetails(JSON.stringify(customSec, null, 2));
                                showToast(`Loaded scheme catalog file: ${file.name}`, 'info');
                              }
                            }}
                            className={`border-2 border-dashed rounded-lg p-4 text-center transition cursor-pointer ${
                              isDraggingOver ? 'border-[#1e3a8a] bg-blue-50/50' : 'border-slate-300 hover:border-slate-400 bg-slate-50'
                            }`}
                            onClick={() => {
                              // Simulate file selection
                              setMockFileName("niet_acad_scheme_sections_config.json");
                              const customSec = {
                                "sectionId": 108,
                                "sectionName": "CS-E",
                                "branchId": "CSE",
                                "semester": 5,
                                "academicYear": "2025-2026"
                              };
                              setPastedJsonDetails(JSON.stringify(customSec, null, 2));
                              showToast("Academic document details loaded into parsing editor!", "info");
                            }}
                          >
                            <Upload className="mx-auto text-slate-400 mb-1" size={20} />
                            <span className="block text-xs font-semibold text-slate-700">
                              {mockFileName ? `Attached: ${mockFileName}` : 'Drag & Drop Section Schema file or Click to load simulation config'}
                            </span>
                            <span className="block text-[9px] text-slate-400 font-mono mt-0.5">Supports CSV, JSON config schemes</span>
                          </div>

                          {/* Parsed / Pasted JSON Preview text area */}
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                              <label className="text-[10px] text-slate-400 font-bold block font-mono uppercase">MAP DETAILS PREVIEW EDITOR:</label>
                              <button
                                type="button"
                                onClick={() => {
                                  try {
                                    const parsed = JSON.parse(pastedJsonDetails);
                                    const parsedId = parseInt(parsed.sectionId);
                                    if (isNaN(parsedId) || parsedId <= 0) {
                                      showToast('Details Error: Invalid Section ID numeric attribute.', 'error');
                                      return;
                                    }
                                    if (!parsed.sectionName) {
                                      showToast('Details Error: Missing Section Name attribute.', 'error');
                                      return;
                                    }
                                    const customId = `SchemeCustom_${Date.now()}`;
                                    const newEntry = {
                                      id: customId,
                                      label: `Scheme Option: ${parsed.branchId || 'CSE'} ${parsed.sectionName} (ID ${parsedId} • Sem ${parsed.semester || 5})`,
                                      data: {
                                        sectionId: parsedId,
                                        sectionName: parsed.sectionName,
                                        branchId: parsed.branchId || 'CSE',
                                        semester: parseInt(parsed.semester) || 5,
                                        academicYear: parsed.academicYear || '2025-2026'
                                      }
                                    };
                                    setUploadTemplates(prev => {
                                      // filter out duplicates with same sectionId
                                      const filtered = prev.filter(t => t.data.sectionId !== parsedId);
                                      return [...filtered, newEntry];
                                    });
                                    setSelectedUploadTemplate(customId);
                                    showToast(`Successfully uploaded "${parsed.sectionName}" into options list templates! Try choosing it in the select-box now.`, 'success');
                                  } catch (e) {
                                    showToast('Details Upload Failed: Verify JSON format syntax in code editor first.', 'error');
                                  }
                                }}
                                className="text-[9.5px] font-bold text-indigo-700 hover:text-indigo-850 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2 py-0.5 rounded cursor-pointer transition uppercase"
                              >
                                ➕ Upload Current Preview as Option Template
                              </button>
                            </div>
                            <textarea
                              rows={4}
                              className="w-full text-xs font-mono p-2 bg-slate-900 text-emerald-400 border border-slate-800 rounded focus:outline-none placeholder:text-slate-600 focus:ring-1 focus:ring-emerald-500"
                              placeholder="Select scheme option template above, drag file, or edit raw JSON here, then apply."
                              value={pastedJsonDetails}
                              onChange={(e) => setPastedJsonDetails(e.target.value)}
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              try {
                                if (!pastedJsonDetails.trim()) {
                                  // Fallback to currently selected template option attribute
                                  const matched = uploadTemplates.find(t => t.id === selectedUploadTemplate);
                                  if (!matched) {
                                    showToast('Selection Block: No active template option chosen.', 'error');
                                    return;
                                  }
                                  const fallbackSec = matched.data;
                                  
                                  if (sections.some(s => s.sectionId === fallbackSec.sectionId)) {
                                    showToast(`Academic Registry Collision: Section ID ${fallbackSec.sectionId} already linked.`, 'error');
                                    return;
                                  }
                                  
                                  setSections(prev => [...prev, fallbackSec]);
                                  setSectionUploadedPopup(fallbackSec);
                                  showToast(`Discovered & Deployed Scheme Map: ${fallbackSec.sectionName} (ID: ${fallbackSec.sectionId}) successfully!`, 'success');
                                  return;
                                }

                                const parsed = JSON.parse(pastedJsonDetails);
                                const parsedId = parseInt(parsed.sectionId);
                                if (isNaN(parsedId) || parsedId <= 0) {
                                  showToast('Details Error: Invalid Section ID numeric attribute.', 'error');
                                  return;
                                }
                                if (!parsed.sectionName) {
                                  showToast('Details Error: Missing Section Name attribute.', 'error');
                                  return;
                                }

                                if (sections.some(s => s.sectionId === parsedId)) {
                                  showToast(`Academic Registry Collision: Section ID ${parsedId} already linked.`, 'error');
                                  return;
                                }

                                const newSec: Section = {
                                  sectionId: parsedId,
                                  sectionName: parsed.sectionName,
                                  branchId: parsed.branchId || 'CSE',
                                  semester: parseInt(parsed.semester) || 5,
                                  academicYear: parsed.academicYear || '2025-2026'
                                };

                                setSections(prev => [...prev, newSec]);

                                setSectionUploadedPopup(newSec);
                                // Also ensure it is uploaded / synced to choice templates options list so they choose it
                                setUploadTemplates(prev => {
                                  if (prev.some(t => t.data.sectionId === newSec.sectionId)) return prev;
                                  const customId = `SchemeCustom_${Date.now()}`;
                                  return [
                                    ...prev,
                                    {
                                      id: customId,
                                      label: `Scheme Option: ${newSec.branchId} ${newSec.sectionName} (ID ${newSec.sectionId} • Sem ${newSec.semester})`,
                                      data: newSec
                                    }
                                  ];
                                });

                                showToast(`Uploaded Details Confirmed: Labeled section "${parsed.sectionName}" successfully verified & mapped to choose lists!`, 'success');

                                // Reset preview editor
                                setPastedJsonDetails('');
                                setMockFileName(null);
                              } catch (err) {
                                showToast('Details Read Failed: Verify JSON formatting or select option template above.', 'error');
                              }
                            }}
                            className="w-full text-xs font-bold py-2 px-4 rounded text-white bg-indigo-600 hover:bg-indigo-700 text-center shadow transition-all font-sans uppercase tracking-wider cursor-pointer active:scale-98"
                          >
                            🚀 Apply Chosen Details Option & Map Scheme
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ACTIVE DIRECTORY REGISTRY USERS LIST TABLE */}
                  <div id="academic-directory-lookup-section" className="border border-slate-200 rounded overflow-hidden">
                    <div className="bg-slate-50 p-3 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 font-sans flex items-center gap-1.5">
                        <Users size={14} className="text-brand-blue" />
                        Integrated Academic Registry: Directory Lookup ({users.length} Records)
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">DATABASE PERSISTENT: LIVE MEMORY</span>
                    </div>

                    <div className="overflow-x-auto max-h-[300px]">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#eff6ff] text-[#1e3a8a] border-b border-slate-250 font-mono text-[10px] uppercase">
                          <tr>
                            <th className="p-2.5">Academic Identity</th>
                            <th className="p-2.5">Corporate Email Address</th>
                            <th className="p-2.5">Assigned Security Role</th>
                            <th className="p-2.5">Current Password</th>
                            <th className="p-2.5 text-right">Registry Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {users.map(u => {
                            const isHighlighted = highlightedUserUid === u.uid;
                            return (
                              <tr 
                                key={u.uid} 
                                id={`user-row-${u.uid}`}
                                title="Click to open details & override password"
                                onClick={() => {
                                  setSelectedProfileUser(u);
                                  showToast(`Retrieved academic record for ${u.fullName}`, 'success');
                                }}
                                className={`transition-all duration-500 cursor-pointer ${
                                  isHighlighted 
                                    ? 'bg-blue-100/80 font-semibold ring-2 ring-[#1e3a8a] ring-inset' 
                                    : 'hover:bg-slate-50'
                                }`}
                              >
                                <td className="p-2.5 font-bold text-slate-900 font-sans">
                                  {u.fullName}
                                  <span className="block text-[9px] text-[#1e3a8a] font-mono font-normal">UID: {u.uid}</span>
                                </td>
                                <td className="p-2.5 text-slate-700 font-mono">{u.email}</td>
                                <td className="p-2.5">
                                  <span className={`px-2 py-0.5 rounded text-[9px] font-bold font-mono tracking-wider ${
                                    u.role === UserRole.ADMIN ? 'bg-purple-100 text-purple-800' :
                                    u.role === UserRole.TEACHER ? 'bg-blue-100 text-[#1e3a8a]' : 'bg-slate-100 text-slate-800'
                                  }`}>
                                    {u.role}
                                  </span>
                                </td>
                                <td className="p-2.5 font-mono text-slate-600 select-all font-semibold">
                                  {u.password || '••••••••'}
                                  {u.passwordChangedOnce && (
                                    <span className="ml-1.5 px-1 py-0.2 bg-red-50 text-red-600 border border-red-100 rounded text-[8px] font-sans font-bold uppercase">
                                      LOCKED
                                    </span>
                                  )}
                                </td>
                                <td className="p-2.5 text-right">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedProfileUser(u);
                                      showToast(`Opening Credentials Panel for ${u.fullName}`, 'info');
                                    }}
                                    className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-sans font-bold text-[9px] uppercase transition cursor-pointer hover:shadow"
                                  >
                                    ⚙️ Manage credentials
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                </div>

              </div>

              {/* RIGHT 1 COLUMN: WEEKLY TIMETABLE SCHEDULE ENGINE */}
              <div className="space-y-6 font-sans">
                
                <div className="bg-white border border-slate-200 rounded shadow-sm p-6 space-y-4">
                  
                  <div className="border-b border-slate-100 pb-2 flex items-center gap-2">
                    <Calendar className="text-[#1e3a8a]" size={16} />
                    <h3 className="text-base font-bold text-slate-950 font-sans">Lecture Assignment Engine</h3>
                  </div>

                  <p className="text-slate-500 leading-normal text-xs font-sans">
                    Map and link syllabus subjects to teachers and student section groups to generate the weekly timetable. Elements update in real-time.
                  </p>

                  <form 
                    onSubmit={(e) => {
                      e.preventDefault();
                      const { sectionId, subjectCode, teacherUid, dayOfWeek, startTime, endTime, classroomNo, assignedDate } = newScheduleForm;

                      if (!subjectCode || !teacherUid || !classroomNo) {
                        showToast('Validation Block: Please select Subject, Teacher and Classroom.', 'error');
                        return;
                      }

                      // Convert hh:mm:ss style time to absolute minutes
                      const parseTimeToMinutes = (tStr: string): number => {
                        const parts = tStr.trim().split(':');
                        const hh = parseInt(parts[0] || '0', 10);
                        const mm = parseInt(parts[1] || '0', 10);
                        return hh * 60 + mm;
                      };

                      const newStart = parseTimeToMinutes(startTime);
                      const newEnd = parseTimeToMinutes(endTime);

                      if (newStart >= newEnd) {
                        showToast('Validation Block: Start time must occur before End time.', 'error');
                        return;
                      }

                      // Check for existing class that overlaps for the same teacher on the same day OR same specific date
                      const clashingSlot = schedules.find(slot => {
                        if (slot.teacherUid !== teacherUid) return false;
                        
                        // If both have specific date - check date match. Otherwise check weekday matching
                        if (assignedDate && slot.assignedDate) {
                          if (slot.assignedDate !== assignedDate) return false;
                        } else {
                          if (slot.dayOfWeek !== dayOfWeek) return false;
                        }

                        const slotStart = parseTimeToMinutes(slot.startTime);
                        const slotEnd = parseTimeToMinutes(slot.endTime);
                        // Overlap exists if: Math.max(start1, start2) < Math.min(end1, end2)
                        return Math.max(slotStart, newStart) < Math.min(slotEnd, newEnd);
                      });

                      if (clashingSlot) {
                        const clashingSubName = subjects.find(s => s.subjectCode === clashingSlot.subjectCode)?.subjectName || clashingSlot.subjectCode;
                        const teacherInfo = users.find(u => u.uid === teacherUid)?.fullName || teacherUid;
                        showToast(`SCHEDULING CLASH BLOCK: ${teacherInfo} is already assigned to active lecture [${clashingSlot.subjectCode}: ${clashingSubName}] in Room ${clashingSlot.classroomNo} during this time (${clashingSlot.startTime.substring(0, 5)} - ${clashingSlot.endTime.substring(0, 5)}) on ${dayOfWeek}${clashingSlot.assignedDate ? ` (on date ${clashingSlot.assignedDate})` : ''}.`, 'error');
                        return;
                      }

                      const newId = Math.floor(Math.random() * 10000) + 200;
                      const newSlot: TimetableSchedule = {
                        scheduleId: newId,
                        sectionId: parseInt(sectionId),
                        subjectCode,
                        teacherUid,
                        dayOfWeek: dayOfWeek as any,
                        startTime,
                        endTime,
                        classroomNo,
                        assignedDate: assignedDate || undefined
                      };

                      // Add schedule to database state
                      setSchedules(prev => [...prev, newSlot]);

                      // Update corresponding teacher profiles' assigned subjects to keep integrity in check 
                      setTeacherProfiles(prev => prev.map(tp => {
                        if (tp.teacherUid === teacherUid) {
                          if (!tp.assignedSubjects.includes(subjectCode)) {
                            return {
                              ...tp,
                              assignedSubjects: [...tp.assignedSubjects, subjectCode]
                            };
                          }
                        }
                        return tp;
                      }));

                      const targetSecLabel = sections.find(s => s.sectionId === parseInt(sectionId))?.sectionName || sectionId;
                      const teacherUserObj = users.find(u => u.uid === teacherUid);
                      const tLabel = teacherUserObj ? teacherUserObj.fullName : teacherUid;
                      const sLabel = subjects.find(s => s.subjectCode === subjectCode)?.subjectName || subjectCode;

                      setAdminActionSuccessPopup({
                        title: 'Timetable Lecture Deployed!',
                        subtitle: 'Noida Campus Scheduler Active',
                        details: [
                          { label: 'Instructor/Teacher Name', value: tLabel },
                          { label: 'Syllabus Course Node', value: `${subjectCode}: ${sLabel}` },
                          { label: 'Target Student Section Group', value: `CS-${targetSecLabel}` },
                          { label: 'Timetable Slot Info', value: `${dayOfWeek} (${startTime.substring(0, 5)} - ${endTime.substring(0, 5)})${assignedDate ? ` (📅 ${assignedDate})` : ''}` },
                          { label: 'Allocated Classroom Loc', value: `Room ${classroomNo}` }
                        ],
                        message: 'This scheduled weekly slot has been linked to the roster database. Students of Section CS-' + targetSecLabel + ' can now perform dynamic biometrics and proximity check-ins during this lecture timeline.'
                      });

                      setLectureDeplPopup({
                        subjectCode,
                        sectionId: targetSecLabel,
                        classroomNo
                      });

                      showToast(`Syllabus schedule successfully linked and deployed to Noida Campus!`, 'success');
                    }}
                    className="space-y-3 bg-slate-50 p-4 rounded border border-slate-200 text-xs"
                  >
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 font-bold block">TARGET STUDENT SECTION:</label>
                      <select 
                        className="input-enterprise py-1 bg-white font-mono"
                        value={newScheduleForm.sectionId}
                        onChange={(e) => setNewScheduleForm(prev => ({ ...prev, sectionId: e.target.value }))}
                      >
                        {sections.map(sec => (
                          <option key={sec.sectionId} value={sec.sectionId.toString()}>
                            {sec.sectionName} (Semester {sec.semester})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 font-bold block">MAPPED COURSE INSTRUCTOR:</label>
                      <select 
                        className="input-enterprise py-1 bg-white font-mono"
                        value={newScheduleForm.teacherUid}
                        onChange={(e) => {
                          const val = e.target.value;
                          const profile = teacherProfiles.find(tp => tp.teacherUid === val);
                          const tSubjects = profile ? profile.assignedSubjects : [];
                          setNewScheduleForm(prev => ({
                            ...prev,
                            teacherUid: val,
                            subjectCode: tSubjects.length > 0 ? tSubjects[0] : ''
                          }));
                        }}
                        required
                      >
                        <option value="">-- Choose Instructor --</option>
                        {users.filter(u => u.role === UserRole.TEACHER).map(t => (
                          <option key={t.uid} value={t.uid}>{t.fullName} ({t.uid})</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 font-bold block">ASSIGNED COURSE SUBJECT:</label>
                      <select 
                        className="input-enterprise py-1 bg-white font-mono"
                        value={newScheduleForm.subjectCode}
                        onChange={(e) => setNewScheduleForm(prev => ({ ...prev, subjectCode: e.target.value }))}
                        required
                      >
                        {(() => {
                          const selProfile = teacherProfiles.find(tp => tp.teacherUid === newScheduleForm.teacherUid);
                          const allowedSubjects = selProfile 
                            ? subjects.filter(s => selProfile.assignedSubjects.includes(s.subjectCode))
                            : [];

                          if (!newScheduleForm.teacherUid) {
                            return <option value="">-- Select Instructor First --</option>;
                          }
                          if (allowedSubjects.length === 0) {
                            return <option value="">-- No Subjects Assigned to Faculty (Map First) --</option>;
                          }
                          return allowedSubjects.map(s => (
                            <option key={s.subjectCode} value={s.subjectCode}>{s.subjectCode}: {s.subjectName}</option>
                          ));
                        })()}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 font-bold block">WEEKDAY:</label>
                        <select 
                          className="input-enterprise py-1 bg-white font-mono"
                          value={newScheduleForm.dayOfWeek}
                          onChange={(e) => setNewScheduleForm(prev => ({ ...prev, dayOfWeek: e.target.value as any }))}
                        >
                          <option value="MONDAY">Monday</option>
                          <option value="TUESDAY">Tuesday</option>
                          <option value="WEDNESDAY">Wednesday</option>
                          <option value="THURSDAY">Thursday</option>
                          <option value="FRIDAY">Friday</option>
                          <option value="SATURDAY">Saturday</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 font-bold block">CLASSROOM:</label>
                        <input 
                          type="text" 
                          required
                          className="input-enterprise py-1 bg-white font-mono" 
                          value={newScheduleForm.classroomNo}
                          onChange={(e) => setNewScheduleForm(prev => ({ ...prev, classroomNo: e.target.value }))}
                        />
                      </div>
                    </div>

                    {/* ASSIGNED DATE SELECTOR CALENDAR */}
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-500 font-bold block flex items-center gap-1.5">
                        <span>📅 SPECIFIC CALENDAR DATE (OPTIONAL SINGLE LECTURE):</span>
                      </label>
                      <input 
                        type="date"
                        className="input-enterprise py-1 bg-white font-mono w-full cursor-pointer text-xs"
                        value={newScheduleForm.assignedDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val) {
                            // Parse with local timezone context to prevent UTC shift
                            const dateObj = new Date(val + 'T00:00:00');
                            const daysList = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
                            const dayName = daysList[dateObj.getDay()];
                            if (dayName && dayName !== 'SUNDAY') {
                              setNewScheduleForm(prev => ({
                                ...prev,
                                assignedDate: val,
                                dayOfWeek: dayName as any
                              }));
                            } else {
                              setNewScheduleForm(prev => ({
                                ...prev,
                                assignedDate: val
                              }));
                            }
                          } else {
                            setNewScheduleForm(prev => ({
                              ...prev,
                              assignedDate: ''
                            }));
                          }
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 font-bold block">🕒 START TIME (CLOCK):</label>
                        <input 
                          type="time" 
                          required
                          className="input-enterprise py-1 bg-white font-mono cursor-pointer text-xs" 
                          value={newScheduleForm.startTime}
                          onChange={(e) => setNewScheduleForm(prev => ({ ...prev, startTime: e.target.value }))}
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 font-bold block">End Time (Clock):</label>
                        <input 
                          type="time" 
                          required
                          className="input-enterprise py-1 bg-white font-mono cursor-pointer text-xs" 
                          value={newScheduleForm.endTime}
                          onChange={(e) => setNewScheduleForm(prev => ({ ...prev, endTime: e.target.value }))}
                        />
                      </div>
                    </div>

                    <button 
                      type="submit"
                      className="w-full text-xs py-2 font-bold text-white bg-brand-blue hover:bg-[#002855] rounded shadow select-none uppercase tracking-wider transition-all"
                    >
                      Deploy Assigned Weekly Lecture
                    </button>
                    
                  </form>

                </div>

                {/* CURRENT ACTIVE SCHEDULES TABLE LISTING FOR THE INTRANET */}
                <div className="bg-white border border-slate-200 rounded shadow-sm p-4 space-y-3">
                  <span className="text-xs font-bold text-slate-900 block font-mono">LIVE CAMPUS SYLLABUS SCHEDULER TIMETABLE</span>
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {schedules.map(slot => {
                      const subj = subjects.find(s => s.subjectCode === slot.subjectCode);
                      const teach = users.find(u => u.uid === slot.teacherUid);
                      const sect = initialSections.find(sc => sc.sectionId === slot.sectionId);
                      return (
                        <div key={slot.scheduleId} className="p-2.5 bg-slate-50 border border-slate-150 rounded text-xs select-none">
                          <div className="flex items-center justify-between">
                            <span className="px-1.5 py-0.2 bg-blue-100 text-brand-blue text-[9px] font-bold font-mono rounded uppercase">{slot.dayOfWeek}</span>
                            <span className="font-mono text-[10px] text-[#1e3a8a] bg-blue-50 px-1 py-0.2 rounded border border-blue-100 font-bold">Unique Lecture ID: LCT-{slot.scheduleId}</span>
                          </div>
                          <div className="font-bold text-slate-900 mt-1">{subj ? subj.subjectName : slot.subjectCode}</div>
                          <div className="text-[10.5px] text-slate-500 mt-0.5">Faculty: {teach ? teach.fullName : slot.teacherUid}</div>
                          <div className="text-[10.5px] text-slate-600 font-mono mt-1 font-semibold">🕒 {slot.startTime.substring(0, 5)} - {slot.endTime.substring(0, 5)} | Section CS-{sect ? sect.sectionName : slot.sectionId} | Room {slot.classroomNo}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>

            </div>

          </div>
        )}

      </main>
    </>
  )}

      {/* SUCCESS CREATION OVERLAY MODAL */}
      <AnimatePresence>
        {generatedUserPopup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[9999]"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white rounded-xl shadow-2xl border border-slate-100 max-w-md w-full overflow-hidden"
            >
              <div className="p-6 text-center space-y-4">
                <div className="mx-auto w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600">
                  <CheckCircle size={28} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Generated Successfully!</h3>
                  <p className="text-xs text-slate-500 mt-1 uppercase font-mono tracking-wider">Academic Portal Identity Configured</p>
                </div>

                <div className="bg-slate-50 border border-slate-150 rounded-lg p-4 text-left space-y-3 font-mono text-xs">
                  <div className="flex justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-500 font-sans font-semibold">Account Role:</span>
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded font-bold text-[10px]">{generatedUserPopup.role}</span>
                  </div>
                  <div className="space-y-1">
                    <span className="text-slate-500 font-sans block font-semibold">Full Name:</span>
                    <strong className="text-slate-900 text-sm block font-sans">{generatedUserPopup.name}</strong>
                  </div>
                  <div className="space-y-1">
                    <span className="text-slate-500 font-sans block font-semibold">Authorized Email ID:</span>
                    <div className="bg-white border border-slate-200 rounded px-2.5 py-1.5 font-bold text-[#1e3a8a] select-all flex items-center justify-between">
                      <span>{generatedUserPopup.email}</span>
                      <span className="text-[9px] font-sans px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded">click to select all</span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-slate-500 font-sans block font-semibold">Temporary Password:</span>
                    <div className="bg-white border border-slate-200 rounded px-2.5 py-1.5 font-bold text-slate-800 select-all flex items-center justify-between">
                      <span>{generatedUserPopup.pass}</span>
                      <span className="text-[9px] font-sans px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded">click to select all</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    onClick={() => {
                      setGeneratedUserPopup(null);
                      showToast('Onboarding configuration dismissed.', 'info');
                    }}
                    className="w-full bg-[#1e3a8a] hover:bg-blue-900 text-white font-bold tracking-wide py-2.5 rounded shadow text-xs transition cursor-pointer"
                  >
                    Done! Authenticate Academic
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* FACULTY REGISTRATION SUCCESS OVERLAY MODAL */}
      <AnimatePresence>
        {facultyRegistrationPopup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[9999]"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white rounded-xl shadow-2xl border border-slate-100 max-w-sm w-full overflow-hidden"
            >
              <div className="p-6 text-center space-y-4">
                <div className="mx-auto w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600">
                  <CheckCircle size={28} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Registered Successfully!</h3>
                  <p className="text-[10px] text-slate-500 mt-1 uppercase font-mono tracking-wider font-semibold">Faculty Workspace Account Enabled</p>
                </div>

                <div className="bg-slate-50 border border-slate-150 rounded-lg p-3.5 text-left space-y-2 font-mono text-xs">
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase font-bold">Faculty Name:</span>
                    <strong className="text-slate-900 font-sans block text-sm font-semibold">{facultyRegistrationPopup.name}</strong>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100 mt-1">
                    <div>
                      <span className="text-slate-500 block text-[9px] uppercase font-bold">Faculty Code:</span>
                      <strong className="text-[#1e3a8a] block text-xs font-bold">{facultyRegistrationPopup.employeeCode}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[9px] uppercase font-bold">Department:</span>
                      <span className="text-slate-800 font-sans text-xs block truncate" title={facultyRegistrationPopup.department}>{facultyRegistrationPopup.department}</span>
                    </div>
                  </div>
                  <div className="pt-1.5 border-t border-slate-100 mt-1">
                    <span className="text-slate-500 block text-[9px] uppercase font-bold">Authorized Email ID:</span>
                    <span className="text-slate-800 text-xs block truncate font-semibold">{facultyRegistrationPopup.email}</span>
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    onClick={() => {
                      setFacultyRegistrationPopup(null);
                      showToast('Faculty registration confirmation finalized.', 'success');
                    }}
                    className="w-full bg-[#1e3a8a] hover:bg-blue-900 text-white font-bold py-2.5 rounded shadow text-xs transition cursor-pointer"
                  >
                    Confirm & Complete
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LECTURE DEPLOYMENT SUCCESS OVERLAY MODAL */}
      <AnimatePresence>
        {lectureDeplPopup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[9999]"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white rounded-xl shadow-2xl border border-slate-100 max-w-sm w-full overflow-hidden"
            >
              <div className="p-6 text-center space-y-4">
                <div className="mx-auto w-12 h-12 bg-blue-100 text-[#1e3a8a] rounded-full flex items-center justify-center border border-blue-200">
                  <CheckCircle size={24} className="text-[#1e3a8a]" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">Deployed Successfully!</h3>
                  <p className="text-[10px] text-slate-500 mt-1 uppercase font-mono tracking-wider font-semibold">Campus Intranet Dissemination Active</p>
                </div>

                <div className="bg-slate-50 border border-slate-155 rounded-lg p-3.5 text-left space-y-2 font-mono text-xs">
                  <div>
                    <span className="text-slate-500 block text-[9px] uppercase font-bold">Course / Syllabus Code:</span>
                    <strong className="text-[#1e3a8a] block text-sm font-extrabold">{lectureDeplPopup.subjectCode}</strong>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100 mt-1">
                    <div>
                      <span className="text-slate-500 block text-[9px] uppercase font-bold">Target Section:</span>
                      <strong className="text-slate-900 font-sans block text-xs font-semibold">{lectureDeplPopup.sectionId}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[9px] uppercase font-bold">Classroom Code:</span>
                      <strong className="text-slate-900 font-sans block text-xs font-semibold">{lectureDeplPopup.classroomNo}</strong>
                    </div>
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    onClick={() => {
                      setLectureDeplPopup(null);
                      showToast('Lecture deployment dismissed.', 'success');
                    }}
                    className="w-full bg-[#1e3a8a] hover:bg-blue-900 text-white font-bold py-2.5 rounded shadow text-xs transition cursor-pointer"
                  >
                    Acknowledge & Access Console
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* STUDENT PASSWORD SAVED SUCCESS OVERLAY MODAL */}
      <AnimatePresence>
        {passwordSavedPopup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[9999]"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white rounded-xl shadow-2xl border border-slate-100 max-w-sm w-full overflow-hidden"
            >
              <div className="p-6 text-center space-y-4">
                <div className="mx-auto w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600">
                  <CheckCircle size={28} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-800">Password Saved Successfully!</h3>
                  <p className="text-[10px] text-slate-500 mt-1 uppercase font-mono tracking-wider font-semibold">Student Secure Access Token Locked</p>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed font-sans px-1">
                  Your new alphanumeric password credentials have been permanently locked and written to NIET secure authentication logs. Student self-service credentials reset has been disabled.
                </p>

                <div className="pt-1">
                  <button
                    onClick={() => {
                      setPasswordSavedPopup(false);
                      showToast('Password locking sequence finalized.', 'success');
                    }}
                    className="w-full bg-[#1e3a8a] hover:bg-blue-900 text-white font-bold py-2.5 rounded shadow text-xs transition cursor-pointer"
                  >
                    Confirm & Enter Dashboard
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SECTION UPLOADED SUCCESS OVERLAY MODAL */}
      <AnimatePresence>
        {sectionUploadedPopup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[9999]"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white rounded-xl shadow-2xl border border-blue-100 max-w-sm w-full overflow-hidden"
            >
              <div className="p-6 text-center space-y-4">
                <div className="mx-auto w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600">
                  <CheckCircle size={28} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Section Stream Uploaded!</h3>
                  <p className="text-[10px] text-[#1e3a8a] mt-1 uppercase font-mono tracking-wider font-bold">Academic Registry Sync Success</p>
                </div>

                <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 text-left space-y-2">
                  <div className="flex justify-between text-xs pb-1.5 border-b border-slate-200/50">
                    <span className="text-slate-400">Section Label Name:</span>
                    <strong className="text-[#1e3a8a] font-sans font-bold">{sectionUploadedPopup.sectionName}</strong>
                  </div>
                  <div className="flex justify-between text-xs pb-1.5 border-b border-slate-200/50">
                    <span className="text-slate-400">Section Numeric ID:</span>
                    <strong className="text-slate-800 font-mono font-bold">{sectionUploadedPopup.sectionId}</strong>
                  </div>
                  <div className="flex justify-between text-xs pb-1.5 border-b border-slate-200/50">
                    <span className="text-slate-400">Academic Semester:</span>
                    <strong className="text-slate-800 font-semibold">Semester {sectionUploadedPopup.semester}</strong>
                  </div>
                  <div className="flex justify-between text-xs pb-1.5 border-b border-slate-200/50">
                    <span className="text-slate-400">Branch Specialization:</span>
                    <strong className="text-slate-800 font-bold">{sectionUploadedPopup.branchId}</strong>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Academic Year Term:</span>
                    <strong className="text-slate-800 font-mono">{sectionUploadedPopup.academicYear}</strong>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed font-sans px-1">
                  The classroom section details and syllabus configuration scheme have been recorded in the central database. Student accounts can now map directly to this stream cohort.
                </p>

                <div className="pt-1">
                  <button
                    onClick={() => {
                      setSectionUploadedPopup(null);
                      showToast('Database cohort sync verified.', 'success');
                    }}
                    className="w-full bg-[#1e3a8a] hover:bg-blue-900 text-white font-bold py-2.5 rounded shadow text-xs transition cursor-pointer"
                  >
                    Acknowledge & Sync Workspace
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DYNAMIC ADMINISTRATIVE ACTION SUCCESS POPUP */}
      <AnimatePresence>
        {adminActionSuccessPopup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[9999]"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white rounded-xl shadow-2xl border border-blue-100 max-w-sm w-full overflow-hidden"
            >
              <div className="p-6 text-center space-y-4">
                <div className="mx-auto w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600">
                  <CheckCircle size={28} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 leading-snug">{adminActionSuccessPopup.title}</h3>
                  <p className="text-[10px] text-[#1e3a8a] mt-1 uppercase font-mono tracking-wider font-bold">{adminActionSuccessPopup.subtitle}</p>
                </div>

                <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 text-left space-y-1.5 font-sans">
                  {adminActionSuccessPopup.details.map((detail, idx) => (
                    <div key={idx} className="flex justify-between text-xs pb-1.5 border-b border-slate-200/50 last:border-none last:pb-0">
                      <span className="text-slate-400">{detail.label}:</span>
                      <strong className="text-slate-800 font-bold text-right pl-2">{detail.value}</strong>
                    </div>
                  ))}
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed font-sans px-1 text-left">
                  {adminActionSuccessPopup.message}
                </p>

                <div className="pt-1">
                  <button
                    onClick={() => {
                      setAdminActionSuccessPopup(null);
                    }}
                    className="w-full bg-[#1e3a8a] hover:bg-blue-900 text-white font-bold py-2.5 rounded shadow text-xs transition cursor-pointer"
                  >
                    Acknowledge & Continue
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TEACHER REAL-TIME ANTI-PROXY INVESTIGATION MODAL */}
      <AnimatePresence>
        {showProxyAlertsModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 z-[9999]"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white rounded-xl shadow-2xl border border-rose-100 max-w-lg w-full overflow-hidden"
            >
              <div className="bg-rose-600 text-white p-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert size={20} />
                  <div>
                    <h3 className="font-bold text-sm tracking-wide uppercase font-sans">Anti-Proxy Live Monitor Shield</h3>
                    <p className="text-[10px] text-rose-100 font-mono">MAPPED HARDWARE DEVICE CLASH INTRANET CHECKS</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowProxyAlertsModal(false)}
                  className="text-rose-105 hover:text-white font-extrabold text-sm select-none cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-6 space-y-4 max-h-[420px] overflow-y-auto">
                <div className="text-xs text-slate-500 leading-normal">
                  The following biometric fingerprint anomalies or client GPS radius discrepancies were logged in real-time. Review academic records before dismissing or taking disciplinary action.
                </div>

                <div className="space-y-3.5">
                  {attendanceRecords
                    .filter(r => teacherActiveSession && r.sessionId === teacherActiveSession.sessionId && r.status === AttendanceStatus.FLAGGED_PROXY)
                    .map((record) => {
                      const spUser = users.find(u => u.uid === record.studentUid);
                      const rollNo = studentProfiles.find(sp => sp.studentUid === record.studentUid)?.rollNo || '2200540100084';
                      
                      return (
                        <div key={record.attendanceId} className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5 relative text-left">
                          <div className="flex justify-between items-start gap-2">
                            <div>
                              <strong className="text-slate-850 text-xs block font-bold">{spUser?.fullName || 'Unknown Student'}</strong>
                              <span className="text-[10px] text-slate-550 font-mono uppercase block">ROLL NO: {rollNo}</span>
                            </div>
                            <span className="bg-rose-100 text-rose-800 text-[9px] font-bold font-mono px-2 py-0.5 rounded-full uppercase">
                              Proxy Suspicion
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-slate-600 bg-white p-2 border border-slate-150 rounded">
                            <div>
                              <span className="text-slate-400 block text-[8px] font-bold uppercase">Incident Trigger:</span>
                              <span className="text-rose-700 font-semibold font-sans">Biometric Hash Clash</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[8px] font-bold uppercase">Time Logged:</span>
                              <span className="text-slate-800 font-semibold">{new Date(record.recordedAt).toLocaleTimeString()}</span>
                            </div>
                            <div className="col-span-2 pt-1 border-t border-slate-100">
                              <span className="text-slate-400 block text-[8px] font-bold uppercase">Shared Fingerprint Code:</span>
                              <span className="text-[#1e3a8a] block truncate text-[9.5px]" title={record.deviceFingerprintScanned}>
                                {record.deviceFingerprintScanned}
                              </span>
                            </div>
                            <div className="col-span-2 pt-1 border-t border-slate-100">
                              <span className="text-slate-400 block text-[8px] font-bold uppercase">GPS telemetry coordinates:</span>
                              <span className="text-slate-800 font-semibold">
                                Lat: {record.gpsLat.toFixed(5)}, Lon: {record.gpsLon.toFixed(5)} ({record.distanceFromCenterMeters.toFixed(1)}m from center)
                              </span>
                            </div>
                          </div>

                          <div className="flex justify-end gap-2 pt-1.5 border-t border-slate-100">
                            <button
                              id={`override-proxy-${record.attendanceId}`}
                              onClick={() => {
                                // Override: Change status to PRESENT
                                setAttendanceRecords(prev => 
                                  prev.map(r => r.attendanceId === record.attendanceId ? { ...r, status: AttendanceStatus.PRESENT } : r)
                                );
                                setScannedStudentsList(prev => {
                                  if (prev.some(s => s.uid === record.studentUid)) return prev;
                                  return [
                                    ...prev,
                                    {
                                      uid: record.studentUid,
                                      rName: spUser?.fullName || 'Spoken Student',
                                      rNo: rollNo,
                                      scannedAt: new Date().toLocaleTimeString()
                                    }
                                  ];
                                });
                                showToast(`Override verified for ${spUser?.fullName || 'student'}. Authenticated as PRESENT.`, 'success');
                              }}
                              className="text-[10px] font-bold py-1 px-2.5 rounded text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition cursor-pointer font-sans"
                            >
                              Override & Sign Present
                            </button>
                            <button
                              id={`reject-proxy-${record.attendanceId}`}
                              onClick={() => {
                                // Reject: Remove or update record to ABSENT
                                setAttendanceRecords(prev => 
                                  prev.map(r => r.attendanceId === record.attendanceId ? { ...r, status: AttendanceStatus.ABSENT } : r)
                                );
                                showToast(`Proxy alert confirmed for ${spUser?.fullName || 'student'}. Recorded as ABSENT.`, 'warning');
                              }}
                              className="text-[10px] font-bold py-1 px-2.5 rounded text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-250 transition cursor-pointer font-sans"
                            >
                              Confirm Fraud & Mark Absent
                            </button>
                          </div>
                        </div>
                      );
                    })}

                  {attendanceRecords.filter(r => teacherActiveSession && r.sessionId === teacherActiveSession.sessionId && r.status === AttendanceStatus.FLAGGED_PROXY).length === 0 && (
                    <div className="text-center py-6 text-slate-400 text-xs font-sans">
                      🎉 No active proxy-tampering incidents flagged for this session!
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-slate-50 p-4 border-t border-slate-100 flex justify-end gap-2">
                <button
                  id="close-proxy-alerts-modal-btn"
                  onClick={() => setShowProxyAlertsModal(false)}
                  className="bg-slate-800 hover:bg-slate-900 text-white font-bold py-1.5 px-4 text-xs rounded shadow transition cursor-pointer"
                >
                  Close Real-Time Monitor
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* GLOBAL SEARCH RECORD DOSSIER VIEWER MODAL */}
      <AnimatePresence>
        {selectedProfileUser && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[9999]"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white rounded-xl shadow-2xl border border-slate-100 max-w-lg w-full overflow-hidden"
            >
              {/* Header */}
              <div className="bg-gradient-to-r from-blue-900 to-[#1e3a8a] text-white p-5 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold font-sans">Academic Record Dossier</h3>
                  <p className="text-[10px] text-blue-200 font-mono uppercase tracking-wider">NIET Registry Lookup System Component</p>
                </div>
                <button
                  onClick={() => setSelectedProfileUser(null)}
                  className="p-1 rounded-full hover:bg-white/10 text-white/80 hover:text-white text-sm font-mono cursor-pointer"
                  title="Close dossier"
                >
                  ✕
                </button>
              </div>

              {/* Body */}
              <div className="p-6 space-y-5 text-left">
                {/* Identification */}
                <div className="flex items-center gap-4 border-b border-slate-100 pb-4">
                  <div className="w-12 h-12 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-900 font-extrabold text-base uppercase shrink-0">
                    {selectedProfileUser.fullName.split(' ').map(n => n[0]).join('')}
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-slate-900 font-sans leading-tight">{selectedProfileUser.fullName}</h4>
                    <p className="text-xs text-[#1e3a8a] font-semibold font-mono flex items-center gap-1.5 mt-1">
                      <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                        selectedProfileUser.role === UserRole.TEACHER ? 'bg-amber-100 text-amber-800' : 'bg-indigo-100 text-indigo-800'
                      }`}>
                        {selectedProfileUser.role}
                      </span>
                      <span>UID: {selectedProfileUser.uid}</span>
                    </p>
                  </div>
                </div>

                {/* Subfields based on role */}
                {selectedProfileUser.role === UserRole.STUDENT ? (() => {
                  const sp = studentProfiles.find(p => p.studentUid === selectedProfileUser.uid);
                  const enrolledCount = attendanceRecords.filter(r => r.studentUid === selectedProfileUser.uid).length;
                  const confirmed = sp?.enrollmentConfirmed;
                  
                  return (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3.5">
                        <div className="bg-slate-50 border border-slate-150 p-2.5 rounded">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase font-mono tracking-wide">University Roll Number</span>
                          <strong className="text-slate-800 text-sm font-mono block mt-0.5">{sp?.rollNo || 'Not Onboarded'}</strong>
                        </div>
                        <div className="bg-slate-50 border border-slate-150 p-2.5 rounded">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase font-mono tracking-wide">Admission Number</span>
                          <strong className="text-slate-800 text-sm font-mono block mt-0.5">{sp?.admissionNo || 'Not Onboarded'}</strong>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3.5">
                        <div className="bg-slate-50 border border-slate-150 p-2.5 rounded">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase font-mono tracking-wide">Section ID Assignment</span>
                          <strong className="text-slate-800 text-xs block mt-0.5">Section {sp?.sectionId || '101'} (Computer Science)</strong>
                        </div>
                        <div className="bg-slate-50 border border-slate-150 p-2.5 rounded">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase font-mono tracking-wide">Academic Status</span>
                          <span className={`inline-flex items-center gap-1 text-[11px] font-bold font-sans mt-1 ${
                            confirmed ? 'text-emerald-600' : 'text-amber-600'
                          }`}>
                            <span className={`w-2 h-2 rounded-full ${confirmed ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                            {confirmed ? 'Enrollment Approved' : 'Awaiting Initial Self-Onboard'}
                          </span>
                        </div>
                      </div>

                      <div className="bg-blue-50/50 border border-blue-100 p-3.5 rounded-lg">
                        <span className="text-[10px] font-bold text-[#1e3a8a] block uppercase font-mono tracking-wider mb-1.5">&bull; Active Attendance Summary</span>
                        <div className="flex justify-between items-center bg-white p-2 border border-blue-200/50 rounded text-xs">
                          <span className="text-slate-600">Total Checked In Sessions:</span>
                          <span className="font-bold text-slate-900 font-mono text-sm bg-blue-100 px-2 py-0.5 rounded border border-blue-100">{enrolledCount} Sessions</span>
                        </div>
                      </div>
                    </div>
                  );
                })() : (() => {
                  const tp = teacherProfiles.find(p => p.teacherUid === selectedProfileUser.uid);
                  const confirmed = tp?.isProfileConfirmed;
                  
                  return (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3.5">
                        <div className="bg-slate-50 border border-slate-150 p-2.5 rounded">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase font-mono tracking-wide">Faculty Employee Code</span>
                          <strong className="text-slate-800 text-sm font-mono block mt-0.5">{tp?.employeeCode || 'Not Authenticated'}</strong>
                        </div>
                        <div className="bg-slate-50 border border-slate-150 p-2.5 rounded">
                          <span className="text-[10px] font-bold text-slate-400 block uppercase font-mono tracking-wide">University Branch</span>
                          <strong className="text-slate-800 text-xs block mt-0.5">{tp?.department || 'Computer Science & Engineering'}</strong>
                        </div>
                      </div>

                      <div className="bg-slate-50 border border-slate-150 p-3 rounded space-y-1.5">
                        <span className="text-[10px] font-bold text-slate-400 block uppercase font-mono tracking-wide">Syllabus Subject Assignments</span>
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {tp?.assignedSubjects && tp.assignedSubjects.length > 0 ? (
                            tp.assignedSubjects.map((code) => {
                              const matchObj = subjects.find(s => s.subjectCode === code);
                              return (
                                <span key={code} className="px-2 py-1 bg-blue-50 border border-blue-200 text-blue-955 rounded font-mono text-[10.5px]" title={matchObj?.subjectName}>
                                  {code}
                                </span>
                              );
                            })
                          ) : (
                            <span className="text-[11px] text-slate-400 font-mono italic">No mapped subject codes. Use Mapper Service below to assign subjects.</span>
                          )}
                        </div>
                      </div>

                      <div className="bg-slate-50 border border-slate-150 p-2.5 rounded">
                        <span className="text-[10px] font-bold text-slate-400 block uppercase font-mono tracking-wide">Security Verification Audit</span>
                        <span className={`inline-flex items-center gap-1 text-[11px] font-bold font-sans mt-1 ${
                          confirmed ? 'text-emerald-600' : 'text-amber-500'
                        }`}>
                          <span className={`w-2 h-2 rounded-full ${confirmed ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                          {confirmed ? 'Academic Credential Clear' : 'Unconfirmed Academic Status'}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Shared details */}
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-lg font-mono text-xs space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Corporate Email:</span>
                    <strong className="text-slate-800">{selectedProfileUser.email}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Registration Date:</span>
                    <strong className="text-slate-800">
                      {selectedProfileUser.createdAt ? new Date(selectedProfileUser.createdAt).toLocaleDateString() : 'August 14, 2025'}
                    </strong>
                  </div>
                </div>

                {/* MANAGEMENT CREDENTIALS CONTROL PANEL (Visible to administrators/faculty only) */}
                {currentUser && (currentUser.role === UserRole.ADMIN || currentUser.role === UserRole.TEACHER) && (
                  <div className="bg-blue-50/40 border border-blue-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-[#1e3a8a] border-b border-blue-100 pb-1.5">
                      <Lock size={14} className="shrink-0" />
                      <span className="text-xs font-bold uppercase tracking-wide font-sans">
                        Management Credentials Control Panel
                      </span>
                    </div>
                    
                    <p className="text-[10.5px] text-slate-500 leading-relaxed font-sans">
                      Students can only self-change their password <strong>once</strong>. If they forget it or require subsequent modifications, you can force-reset it here.
                    </p>

                    <div className="flex flex-col gap-2">
                      <input
                        type="text"
                        placeholder="Type new secure credentials string"
                        value={mgtNewPassword}
                        onChange={(e) => setMgtNewPassword(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-mono focus:border-[#1e3a8a] focus:ring-1 focus:ring-[#1e3a8a] focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (mgtNewPassword.trim().length < 8) {
                              showToast('Credentials string must be at least 8 characters.', 'error');
                              return;
                            }
                            const newString = mgtNewPassword.trim();
                            
                            // Update password in global state and unlock self-reset
                            setUsers(prev => prev.map(u => {
                              if (u.uid === selectedProfileUser.uid) {
                                return { 
                                  ...u, 
                                  password: newString,
                                  passwordChangedOnce: false // Unlock so student gets initial setup banner again to reset it once!
                                };
                              }
                              return u;
                            }));
                            
                            setSelectedProfileUser(prev => prev ? { 
                              ...prev, 
                              password: newString,
                              passwordChangedOnce: false
                            } : null);
                            
                            showToast(`Credential overridden successfully for ${selectedProfileUser.fullName}. Student can now personalize it once on login.`, 'success');
                            setMgtNewPassword('');
                          }}
                          className="flex-1 py-1.5 bg-[#1e3a8a] hover:bg-blue-900 text-white font-bold text-[11px] rounded-lg transition cursor-pointer shadow-xs font-sans text-center"
                        >
                          🔄 Change & Unlock For Self-Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (mgtNewPassword.trim().length < 8) {
                              showToast('Credentials string must be at least 8 characters.', 'error');
                              return;
                            }
                            const newString = mgtNewPassword.trim();
                            
                            // Update password in global state and lock immediately
                            setUsers(prev => prev.map(u => {
                              if (u.uid === selectedProfileUser.uid) {
                                return { 
                                  ...u, 
                                  password: newString,
                                  passwordChangedOnce: true // Lock directly
                                };
                              }
                              return u;
                            }));
                            
                            setSelectedProfileUser(prev => prev ? { 
                              ...prev, 
                              password: newString,
                              passwordChangedOnce: true
                            } : null);
                            
                            showToast(`Credential updated and LOCKED for ${selectedProfileUser.fullName}. No self-service remains active.`, 'success');
                            setMgtNewPassword('');
                          }}
                          className="flex-1 py-1.5 bg-slate-700 hover:bg-slate-850 text-white font-bold text-[11px] rounded-lg transition cursor-pointer shadow-xs font-sans text-center"
                        >
                          🔒 Direct Set & Lock
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                      <div className="bg-white p-2 border border-slate-100 rounded-lg flex flex-col">
                        <span className="text-slate-400 font-medium">Registered Password:</span>
                        <strong className="font-mono text-slate-800 mt-0.5 truncate select-all" title="Click to copy">
                          {users.find(u => u.uid === selectedProfileUser.uid)?.password || '(Not set)'}
                        </strong>
                      </div>
                      <div className="bg-white p-2 border border-slate-100 rounded-lg flex flex-col">
                        <span className="text-slate-400 font-medium">Reset Action State:</span>
                        <span className={`font-bold mt-0.5 ${
                          users.find(u => u.uid === selectedProfileUser.uid)?.passwordChangedOnce 
                            ? 'text-red-600' 
                            : 'text-green-600'
                        }`}>
                          {users.find(u => u.uid === selectedProfileUser.uid)?.passwordChangedOnce ? 'Locked (Changed Once)' : 'Eligible for Self-Reset'}
                        </span>
                      </div>
                    </div>

                    {users.find(u => u.uid === selectedProfileUser.uid)?.passwordChangedOnce && (
                      <button
                        type="button"
                        onClick={() => {
                          setUsers(prev => prev.map(u => {
                            if (u.uid === selectedProfileUser.uid) {
                              return { ...u, passwordChangedOnce: false };
                            }
                            return u;
                          }));
                          setSelectedProfileUser(prev => prev ? { ...prev, passwordChangedOnce: false } : null);
                          showToast(`Self-reset flag unlocked for ${selectedProfileUser.fullName}.`, 'success');
                        }}
                        className="w-full text-center py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/50 rounded-lg font-bold text-[9px] uppercase font-mono tracking-wide cursor-pointer transition-colors"
                      >
                        Unlock Student Self-Reset Privilege manually
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Action buttons */}
              <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex justify-end gap-3">
                <button
                  onClick={() => {
                    setSelectedProfileUser(null);
                    showToast('Academic dossier dismissed.', 'info');
                  }}
                  className="px-4 py-2 bg-[#1e3a8a] hover:bg-blue-950 text-white font-bold rounded text-xs transition cursor-pointer shadow-sm"
                >
                  Close Dossier
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* --- ENTERPRISE TRADITIONAL FOOTER --- */}
      <footer className="mt-12 bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-500 z-10 font-mono">
        <p>&copy; 2026 Noida Institute of Engineering and Technology (NIET). All Rights Reserved.</p>
        <p className="text-[10px] text-slate-400 mt-1">
          Smart Attendance System "Attenza" | System Integrations: Google Firebase &amp; Cloud SQL (PostgreSQL Endpoint)
        </p>
      </footer>
    </div>
  );
}
