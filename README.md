# 📊 Attenza – Smart Attendance Management System

Attenza is a modern, full-stack web application designed for universities, classrooms, and organizations to track attendance securely, minimize proxies, and manage academic sessions in real time. Built with a responsive design, it features multi-role dashboards, location validation, and automated report generation.

🌐 **Live Demo:** [https://attenza-nu.vercel.app/](https://attenza-nu.vercel.app/)

---

## 🚀 Features

### 🎓 Student Features
* **Secure Check-In:** Mark attendance instantly using unique session PINs or QR code verification.
* **Geofencing & Location Check:** Restricts marking attendance unless the student is within the authorized classroom radius.
* **Device Binding:** Restricts student accounts to a single authenticated device to prevent proxy misuse.
* **Personal Analytics:** View real-time personal attendance logs and percentage tracking per course.

### 👨‍🏫 Teacher Dashboard
* **Live Session Management:** Instantly launch live attendance sessions with custom expiration timers.
* **Dynamic Security:** Generate unique QR codes and rotating session PINs.
* **Proxy Prevention:** Option to require a live verification step (e.g., photo check) alongside coordinates.
* **Real-time Monitoring:** Watch live participant counters update as students submit their attendance.

### 🧑‍💼 Admin Dashboard
* **Centralized Control:** Manage comprehensive student, teacher, class, and department registries.
* **Analytics Reports:** Review aggregated institution-wide attendance statistics and trends.
* **Data Exporting:** Generate and download detailed attendance sheets instantly in PDF or Excel formats.

---

## 🛠️ Tech Stack

* **Frontend:** React.js, Next.js (App Router), Tailwind CSS
* **Backend Runtime:** Next.js Server Actions / API Routes
* **Database:** PostgreSQL / MongoDB (via Prisma ORM)
* **Authentication:** NextAuth.js / Clerk
* **Deployment & Hosting:** Vercel

---

## 📋 Prerequisites

Before running the project locally, ensure you have the following installed:
* [Node.js](https://nodejs.org/) (v18.x or higher)
* npm, yarn, or pnpm

---

## ⚙️ Getting Started

### 1. Clone the Repository
```bash
git clone [https://github.com/your-username/attenza.git](https://github.com/your-username/attenza.git)
cd attenza
