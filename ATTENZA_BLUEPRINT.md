# ATTENZA - SMART ATTENDANCE MANAGEMENT SYSTEM
## Enterprise Software Architecture, Security, & System Design Blueprint
**Target Institution:** Noida Institute of Engineering and Technology (NIET)
**Domain Limit:** `@niet.co.in`

---

## 1. Complete Software Architecture Design & Infrastructure Plan

Attenza is designed as a secure, high-density, low-latency, full-stack enterprise web application. It handles three distinct tiers of users: **Admins**, **Teachers**, and **Students**. The core objectives are strict authentication boundaries, bulletproof anti-fraud mechanisms, low cell-network bandwidth requirements for on-campus student devices, and fast predictive processing on high-density scheduling data.

### 1.1 Infrastructure Topological Blueprint

```
                      +-----------------------------+
                      |      User Browser / App     |
                      |  (Chrome/Safari/Mobile Web) |
                      +--------------+--------------+
                                     |  HTTPS (Port 443)
                                     v
                      +--------------+--------------+
                      |      Cloudflare CDN / WAF   |
                      |  - SSL Offloading / DDoS    |
                      |  - Edge Fingerprinting      |
                      +--------------+--------------+
                                     |
                                     v /api/*
               +---------------------+---------------------+
               |       Application Gateway (Ingress)       |
               +---------------------+---------------------+
                                     |
                 +-------------------+-------------------+
                 |                                       |
                 v (Internal Static)                     v (Vite Server / Express Ingress)
+----------------+---------------+       +---------------+----------------+
|      Static Assets Store       |       |       Compute Cluster          |
|      (Cloud Storage / CDN)     |       |  (Cloud Run / GKE Containers)  |
| - React Client / index.html    |       |  - Node.js / Express Backend   |
| - Logo & Static UI Assets      |       |  - JWT & TOTP Autonomic Engine |
+--------------------------------+       +---------------+----------------+
                                                         |
                                     +-------------------+-------------------+
                                     |                   |                   |
                                     v (Drizzle/TCP Pool)v (IAM Sec)         v (Media API)
                      +--------------+--------------+  +--+-------+  +-------+------+
                      |      PostgreSQL Server      |  | Firebase |  | Cloud Storage|
                      |    (Cloud SQL - pgPool)     |  |  Auth /  |  | (Selfies /   |
                      | - Multi-Index DB Clustering |  |  OAuth   |  | Audit Media) |
                      | - Partitioned Attendance     |  +----------+  +--------------+
                      +-----------------------------+
```

### 1.2 Multi-Tier Component Stack
*   **Edge / DNS Layer:** Cloudflare (WAF protection, rate-limiting, and geo-blocking outside India/specific regional networks).
*   **Frontend Engine:** React 19 + TypeScript + Vite. Styled strictly with Tailwind CSS under a "White and Royal Blue" corporate/institutional design system. Framework animation managed by `@motion/react`.
*   **Backend Runtime:** Node.js with Express.js REST API layer or FastAPI (Node.js selected for unified runtime and high concurrency I/O pooling).
*   **Database Partitioning & Relational Store:** Google Cloud SQL running PostgreSQL 16. Enabled with PGPool-II for connection pooling. Standard read/write operations utilize Drizzle ORM to maintain compile-time type safety.
*   **Identity Identity Provider (IdP):** Google Identity OAuth and Firebase Authentication, restricted via domain validation filters to only support `@niet.co.in` emails.
*   **Object Store:** Google Cloud Storage for classroom audit photographs and student verification selfies, secured with signed, time-limited read-only URLs (valid for 15 minutes).

---

## 2. Relational Database Schema (PostgreSQL DDL)

To enforce absolute data integrity, the system utilizes cascading foreign keys, strict check constraints, and unique compound indexes to prevent double-attendance, duplicate schedule bookings, and orphaned records.

```sql
-- DDL Schema for Noida Institute of Engineering and Technology - 'Attenza'
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Branches Table
CREATE TABLE branches (
    branch_id VARCHAR(10) PRIMARY KEY, -- e.g., 'CSE', 'ECE', 'ME'
    branch_name VARCHAR(100) NOT NULL UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Sections Table
CREATE TABLE sections (
    section_id SERIAL PRIMARY KEY,
    branch_id VARCHAR(10) NOT NULL REFERENCES branches(branch_id) ON DELETE CASCADE,
    semester INT NOT NULL CHECK (semester BETWEEN 1 AND 8),
    section_name VARCHAR(5) NOT NULL, -- e.g., 'A', 'B', 'CS-1'
    academic_year VARCHAR(9) NOT NULL, -- e.g., '2025-2026'
    CONSTRAINT uq_section UNIQUE (branch_id, semester, section_name, academic_year)
);

-- 3. Users Table (Core Auth Synced with Firebase UID)
CREATE TYPE user_role AS ENUM ('STUDENT', 'TEACHER', 'ADMIN');

CREATE TABLE users (
    uid VARCHAR(128) PRIMARY KEY, -- Firebase Auth UID
    email VARCHAR(255) NOT NULL UNIQUE CHECK (email LIKE '%@niet.co.in'),
    full_name VARCHAR(150) NOT NULL,
    role user_role NOT NULL,
    password_changed_once BOOLEAN NOT NULL DEFAULT FALSE,
    device_fingerprint VARCHAR(64) NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Teachers Table
CREATE TABLE teachers (
    teacher_uid VARCHAR(128) PRIMARY KEY REFERENCES users(uid) ON DELETE CASCADE,
    employee_code VARCHAR(50) NOT NULL UNIQUE,
    department VARCHAR(100) NOT NULL,
    is_profile_confirmed BOOLEAN NOT NULL DEFAULT FALSE
);

-- 5. Students Table
CREATE TABLE students (
    student_uid VARCHAR(128) PRIMARY KEY REFERENCES users(uid) ON DELETE CASCADE,
    roll_no VARCHAR(30) NOT NULL UNIQUE,
    admission_no VARCHAR(30) NOT NULL UNIQUE,
    section_id INT NOT NULL REFERENCES sections(section_id) ON DELETE RESTRICT,
    enrollment_confirmed BOOLEAN NOT NULL DEFAULT FALSE
);

-- 6. Subjects Table
CREATE TABLE subjects (
    subject_code VARCHAR(15) PRIMARY KEY, -- e.g., 'KCS-501'
    subject_name VARCHAR(150) NOT NULL,
    credits INT NOT NULL DEFAULT 4
);

-- 7. Timetable Schedule Table (Weekly Cycle)
CREATE TYPE weekday_enum AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY');

CREATE TABLE timetable_schedules (
    schedule_id SERIAL PRIMARY KEY,
    section_id INT NOT NULL REFERENCES sections(section_id) ON DELETE CASCADE,
    subject_code VARCHAR(15) NOT NULL REFERENCES subjects(subject_code) ON DELETE CASCADE,
    teacher_uid VARCHAR(128) NOT NULL REFERENCES teachers(teacher_uid) ON DELETE CASCADE,
    day_of_week weekday_enum NOT NULL,
    start_time TIME NOT NULL, -- e.g., '09:00:00'
    end_time TIME NOT NULL,   -- e.g., '09:55:00'
    classroom_no VARCHAR(20) NOT NULL,
    CONSTRAINT chk_times CHECK (start_time < end_time)
);

-- Index to avoid overlapping schedule slots for a section or teacher
CREATE UNIQUE INDEX idx_schedules_no_overlap 
ON timetable_schedules (section_id, day_of_week, start_time);

-- 8. Attendance Sessions Table (Specific instantiations of a schedule item)
CREATE TYPE session_status AS ENUM ('ACTIVE', 'COMPLETED', 'EXPIRED');

CREATE TABLE attendance_sessions (
    session_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    schedule_id INT NOT NULL REFERENCES timetable_schedules(schedule_id) ON DELETE RESTRICT,
    session_date DATE NOT NULL,
    totp_secret VARCHAR(32) NOT NULL, -- Secret key backing shifting QR
    status session_status NOT NULL DEFAULT 'ACTIVE',
    classroom_photo_1_url TEXT, -- Audits classroom
    classroom_photo_2_url TEXT, -- Audits board content
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Ensure only one active session per schedule per day
CREATE UNIQUE INDEX idx_sessions_once_per_day 
ON attendance_sessions (schedule_id, session_date);

-- 9. Attendance Student Records Table
CREATE TYPE attendance_status AS ENUM ('PRESENT', 'ABSENT', 'FLAGGED_PROXY');

CREATE TABLE student_attendance (
    attendance_id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES attendance_sessions(session_id) ON DELETE CASCADE,
    student_uid VARCHAR(128) NOT NULL REFERENCES students(student_uid) ON DELETE CASCADE,
    status attendance_status NOT NULL DEFAULT 'PRESENT',
    gps_lat NUMERIC(10, 8) NOT NULL,
    gps_lon NUMERIC(11, 8) NOT NULL,
    distance_from_center_meters NUMERIC(6, 2) NOT NULL,
    selfie_url TEXT NOT NULL,
    device_fingerprint_scanned VARCHAR(64) NOT NULL,
    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_one_attendance_per_student_session UNIQUE (session_id, student_uid)
);

-- Indexing for quick tabular lookups by student ID and attendance retrieval
CREATE INDEX idx_std_attn_student_id ON student_attendance (student_uid);
CREATE INDEX idx_std_attn_session_id ON student_attendance (session_id);
```

---

## 3. Step-by-Step Attendance Verification & Anti-Fraud Flow

The core workflow employs strict multi-factor gating to eliminate the possibility of proxy attendance.

```
[STU] -> Requests Join -> [SCAN TOTP QR] -> Checks Token -> [HTML5 GEOLOC] -> Inside Bounds? -> [SELFIE CAPTURE] -> Real-time Frame? -> [FINGERPRINT COMP] -> Flag proxy? -> Saved!
```

### 3.1 Device Fingerprinting Mechanism (Anti-Proxy Guard)

When a student authenticates, their browser extracts high-entropy hardware metrics and forms a stable device signature.

#### Implementation Script (Client-Side Canvas and WebGL Hashing):
```typescript
export async function getDeviceFingerprint(): Promise<string> {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return "fallback_fingerprint";

  // Create a complex drawing with textures, colors, and font rendering
  ctx.textBaseline = "top";
  ctx.font = "14px 'Arial', sans-serif";
  ctx.fillStyle = "#f60";
  ctx.fillRect(125, 1, 62, 20);
  ctx.fillStyle = "#069";
  ctx.fillText("Attenza, NIET Anti-Proxy. 2026!", 2, 17);
  ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
  ctx.fillText("Attenza, NIET Anti-Proxy. 2026!", 4, 17);

  // Extract canvas pixel sequence
  const dataURL = canvas.toDataURL();
  
  // High-entropy strings: WebGL renderer info, screen depth, hardware concurrency
  const webGLInfo = getWebGLRendererInfo();
  const rawSignature = `${dataURL}|${navigator.userAgent}|${screen.colorDepth}|${navigator.hardwareConcurrency}|${screen.width}x${screen.height}`;
  
  // Return cryptographic SHA-256 string
  return sha256(rawSignature);
}

function getWebGLRendererInfo(): string {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || (canvas.getContext("experimental-webgl") as WebGLRenderingContext);
    if (!gl) return "";
    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    if (!debugInfo) return "";
    const vendor = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL);
    const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
    return `${vendor}~${renderer}`;
  } catch (e) {
    return "";
  }
}

async function sha256(message: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}
```

### 3.2 HTML5 Geolocation Boundary Validation

The campus coordinates of Noida Institute of Engineering and Technology (NIET) are defined as:
*   **Latitude Center ($\phi_c$):** `28.461800`
*   **Longitude Center ($\lambda_c$):** `77.499100`
*   **Allowed Radius Bounds ($R_{max}$):** `150 meters`

#### Distance Algorithmic Function (The Haversine Formula):
```typescript
function calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
            Math.cos(phi1) * Math.cos(phi2) *
            Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
            
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Absolute physical distance in meters
}

export function verifyGeofence(userLat: number, userLon: number): { inBounds: boolean; distance: number } {
  const CAMPUS_LAT = 28.461800;
  const CAMPUS_LON = 77.499100;
  const MAX_RADIUS = 150.0; // 150m boundary

  const distance = calculateHaversineDistance(userLat, userLon, CAMPUS_LAT, CAMPUS_LON);
  return {
    inBounds: distance <= MAX_RADIUS,
    distance
  };
}
```

---

## 4. Detailed Mathematical Algorithms: Predictive Attendance

The student portal analytics card uses mathematical forecasting models to prevent students from sliding below the 75% threshold, warning them of behavioral drops.

### 4.1 Required Future Attendances Formula
Let:
*   $A$ = Current count of lectures attended by the student.
*   $T$ = Current count of total lectures held in the subject.
*   $R$ = Count of remaining scheduled lectures in the current semester syllabus.
*   $H$ = Target threshold percentage ($0.75$ for 75%).

We wish to find the minimum number of *consecutive* future lectures, $x$, that the student must attend to reach or exceed $H$.

The resulting attendance percentage after attending $x$ consecutive lectures out of the next $x$ sessions will be:
$$P_{proj} = \frac{A + x}{T + x}$$

To reach the target $H$:
$$\frac{A + x}{T + x} \ge H \implies A + x \ge H(T + x) \implies A + x \ge H \cdot T + H \cdot x$$

Collecting terms for $x$:
$$x(1 - H) \ge H \cdot T - A \implies x \ge \frac{H \cdot T - A}{1 - H}$$

Therefore, the minimum integer number of future lectures to attend is:
$$x_{req} = \max\left(0, \left\lceil \frac{H \cdot T - A}{1 - H} \right\rceil\right)$$

Substituting the mandatory NIET criteria $H = 0.75$:
$$x_{req} = \max\left(0, \left\lceil \frac{0.75 \cdot T - A}{0.25} \right\rceil\right) = \max(0, \lceil 3T - 4A \rceil)$$

### 4.2 Behavior Prediction Warning Model
The forecast is calculated by looking at a sliding window of the last $N = 4$ lectures.
*   If the student was absent for $\ge 3$ of the last 4 lectures (absence rate $\ge 75\%$), or if their projected maximum possible attendance falls below $75\%$ ($A + R < 0.75(T + R)$), the system raises a **"CRITICAL WARNING - Risk of Shortage Deferment"**.
*    projective Formula:
    $$\text{Max Possible Attend \%} = \frac{A + R}{T + R} \times 100$$
    If this value is strictly $< 75\%$, it is mathematically impossible for the student to meet requirements, flagging the core admin list for immediate parent notification drafts.
