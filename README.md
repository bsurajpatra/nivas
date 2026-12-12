# Nivas — Community & Apartment Society Management Portal

Nivas is a full-stack MERN (MongoDB, Express, React, Node.js) community and apartment society management platform designed for multi-role residential complexes. It connects **Admins**, **Residents**, **Technicians**, and **Security Guards** in one unified system covering flats & member onboarding, maintenance ticket triage, amenity slot bookings, visitor gate passes, society notices, and monthly maintenance dues with a simulated payment gateway.

---

## Features & Functionality

### 1. Role-Based Access Control & Onboarding
- Four dedicated role portals: **Admin** (`/admin`), **Resident** (`/resident`), **Technician** (`/technician`), and **Security Guard** (`/guard`), protected by JWT authentication and live active-status verification middleware.
- **Admin Invite Workflow:** Admins invite residents or staff via email activation links (`/reset-password?token=...&invite=1`) and can update roles, staff departments, or deactivate accounts (with real-time deactivation modal handling and email notifications).
- **Occupant-Based Resident Access Gating:** Resident flat-dependent actions (`Amenity Bookings`, `Maintenance Tickets`, `Visitor Passes`, and `Maintenance Dues`) unlock strictly when the user profile is assigned as the occupant (`flatId`) of an active flat.

### 2. Society Flats & Members Management
- **Flats Management (`FlatsManager` & `FlatModal`):** Add flats individually, via **Bulk Floor/Unit Generator**, or via **CSV Import** (`block,flatNumber,ownerName,occupancyStatus`).
- **Owner vs. Occupant Separation:** Separates property ownership (`Flat.ownerId`) from unit occupancy (`User.flatId`), supports an **Occupant same as Owner** toggle, automatically unassigns occupants when a flat is marked `Vacant`, and emails owner/occupant accordingly.
- **Members Directory (`MembersManager`):** Searchable, role/status-filterable resident and staff directory with invite resends and profile/role updates.

### 3. Maintenance Dues & Mock Payment Gateway
- **Admin Billing Ledger (`DuesManager` & `GenerateDuesModal`):** Configure and persist the default **Monthly Amount** (`DueConfig`), generate monthly dues for all active flats, occupied flats only, or a specific block, edit unpaid amounts, toggle `Pending`/`Overdue`, send manual reminder emails, and automatically publish a society **Notice** when monthly dues are generated.
- **Dynamic Filtered Summaries:** Live **Collected (Paid)**, **Pending**, and **Overdue** totals scoped to active billing month/block/status filters with MongoDB compound indexes (`{ billingMonth: 1, status: 1 }`).
- **Mock Payment Gateway (`MockPaymentGateway` at `/payment-gateway`):** Resident **Pay Now** initiates a checkout session (`PG-SES-...`), redirects to **NivasPay Checkout** (`UPI`, `Card`, `NetBanking`), simulates **Success**, **Failure** (with reason selection), or **Cancel**, redirects back to the portal with status feedback, triggers payment receipt emails, and logs every attempt in a paginated **Payment Transaction Log** (`PaymentTransaction`).

### 4. Amenity Scheduling & Slot Bookings
- **Admin Amenity Configuration (`AmenityModal`):** Define open/close times (`HH:mm`), slot duration, active weekdays, monthly booking quota per flat, active/paused maintenance toggle, and amenity photo uploads (`multer`).
- **Resident Calendar Booking (`BookAmenityModal`):** Interactive month calendar showing available slots, instant booking confirmation, resident/admin rescheduling, admin cancellation, and automated lifecycle emails.

### 5. Maintenance Ticket Triage
- **Shared Triage Table (`TicketTable`):** Supports Flat and Society-level tickets (including admin-created society maintenance tickets), priority/status/date filters, media attachments, status timeline flowchart inspection (`TicketModal`), technician assignment, and fix verification.
- **Technician Queue & History (`TechnicianTicketQueue`):** Separate active queue and completed history with infinite-scroll pagination.

### 6. Visitor Gate Passes & Security
- **Gate Verification & Pass Log (`VisitorPassManager`):** Residents and admins create 6-digit gate passes (`Expected`, `Checked In`, `Checked Out`, `Expired`); guards verify passes at the gate, trigger check-in/check-out emails, and track live inside-premises visitors.

### 7. Society Notices & Centralized Mail Bus
- **Notices (`NoticeFeed` & `NoticeModal`):** Split `audienceVisibility` and `listingVisibility` controls, pinned notices, image/PDF attachment support, creation-day visibility scoping for new accounts, and unread notice badges.
- **Pooled Event-Driven Mail Queue (`mailBus.js`):** Centralized `EventEmitter` + pooled Nodemailer transporter dispatching all system emails from `no-reply` with dynamic actor names/roles and non-blocking bulk queueing.

### 8. UX & Navigation Polish
- **Server-Side Pagination & Infinite Scroll:** Shared `useServerFeed` hook + MongoDB `$facet` pagination + `<DottedLoader />` across Flats, Members, Dues, Transaction Logs, Tickets, Visitor Passes, Bookings, and Notices.
- **URL-Persisted Sections (`usePersistentSection`):** Syncs sidebar navigation with `?tab=...` query params so page refreshes preserve the active section across all 4 portals.
- **Floating Toast Notifications (`FeedbackBanner`):** Top-center floating notifications for page actions (`z-[60]`, zero layout shift) while keeping form validation errors inline inside modals and auth forms.

---

## Technologies Used

### Frontend (`client/`)
- **React 19** (`react`, `react-dom`) & **Vite 8**
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **React Router DOM v7** (`react-router-dom`)
- **Axios** (`axios`) with JWT interceptor & deactivation detection
- **Lucide React** (`lucide-react`) for icons

### Backend (`server/`)
- **Node.js (ES Modules)** & **Express 5**
- **MongoDB Atlas** with **Mongoose 9**
- **Authentication & Security:** `jsonwebtoken`, `bcryptjs`, custom RBAC & active-user middleware
- **File Uploads & Email:** `multer`, `nodemailer`, `dotenv`, `cors`

---

## Application Architecture

Nivas uses a modular domain-driven Express backend paired with a role-partitioned React SPA:

```text
Nivas/
├── client/                         # React + Vite + Tailwind CSS v4 SPA
│   ├── src/
│   │   ├── api/                    # Axios client with JWT auth & account-status handling
│   │   ├── components/             # Shared UI (DuesManager, FlatsManager, MembersManager,
│   │   │                           # VisitorPassManager, TicketTable, NoticeFeed, Modals, FeedbackBanner)
│   │   ├── context/                # AuthContext (session, role, flatId, deactivation notice)
│   │   ├── hooks/                  # useServerFeed, usePersistentSection, useAutoDismissMessage, useDocumentTitle
│   │   └── pages/                  # AdminDashboard, ResidentDashboard, TechnicianDashboard,
│   │                               # GuardGate, MockPaymentGateway, Login, ResetPassword, Profile
├── server/                         # Express 5 + Mongoose 9 REST API (ES Modules)
│   ├── config/                     # env.js, db.js, multer.js, mailBus.js, mailTemplates.js
│   ├── middleware/                 # auth.js (JWT + live DB status/flat check), rbac.js, errorHandler.js
│   ├── modules/
│   │   ├── auth/                   # Auth, profile/avatar, Flats & Members management
│   │   ├── bookings/               # Amenities & slot calendar bookings
│   │   ├── dues/                   # Monthly dues, DueConfig, PaymentTransaction mock gateway
│   │   ├── notices/                # Notices, read tracking, bulk notice email queuing
│   │   ├── tickets/                # Maintenance ticket triage & status transitions
│   │   └── visitors/               # Gate passes & guard check-in/out logs
│   ├── utils/                      # pagination.js (parsePaginationQuery, buildPaginationMeta, escapeRegex)
│   └── server.js                   # App bootstrap, static /uploads, health probe, route mounting
```

### System & Module Architecture Diagram

![Nivas System Architecture](screenshots/architecture.png)

---

## Setup & Installation

### Prerequisites
- **Node.js** v18+ (tested on Node v20) and **npm**
- **MongoDB Atlas** connection string (or MongoDB URI)
- **SMTP credentials** for Nodemailer (e.g., Gmail App Password or Mailtrap/SMTP relay)

### 1. Clone the Repository
```bash
git clone <your-github-repo-url>
cd Nivas
```

### 2. Configure Backend (`server/`)
```bash
cd server
npm install
```

Create `server/.env` based on `server/.env.example`:
```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@<cluster-url>/nivas?retryWrites=true&w=majority
JWT_SECRET=replace-with-strong-random-hex-secret
CLIENT_URL=http://localhost:5173
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=replace-with-smtp-username
SMTP_PASS=replace-with-smtp-password
MAIL_FROM="Nivas Support <no-reply@nivas.app>"
RESET_TOKEN_EXPIRY_MINS=15
```

### 3. Configure Frontend (`client/`)
```bash
cd ../client
npm install
```

Create `client/.env` based on `client/.env.example`:
```env
VITE_API_BASE_URL=http://localhost:5000
```

---

## Running the Application

Open two terminals from the project root:

**Terminal 1 — Start the Backend API Server (`http://localhost:5000`):**
```bash
cd server
npm run dev
```
Verify the health endpoint at `http://localhost:5000/health` (`{ "status": "ok", "service": "nivas-server" }`).

**Terminal 2 — Start the Frontend Vite Dev Server (`http://localhost:5173`):**
```bash
cd client
npm run dev
```

**Production Build (Frontend):**
```bash
cd client
npm run build
npm run preview
```

---

## Screenshots

### Authentication & Profile

**Sign In (`/login`)**
![Nivas Sign In](screenshots/login.png)

**Profile & Account Security (`/admin?tab=profile`)**
![User Profile & Security](screenshots/profile.png)

### Admin Portal & Management Modals

**Society Overview (`/admin`)**
![Admin Overview](screenshots/admin-overview.png)

**Maintenance Ticket Triage (`/admin?tab=tickets`)**
![Admin Ticket Triage](screenshots/admin-tickets.png)

**Ticket Inspection & Status Timeline Modal**
![Ticket Triage Modal](screenshots/modal-ticket-triage.png)

**Amenities Management (`/admin?tab=amenities`)**
![Admin Amenities](screenshots/admin-amenities.png)

**Manage Amenity Modal (Schedule, Weekdays, Quota & Photo)**
![Manage Amenity Modal](screenshots/modal-manage-amenity.png)

**Visitor Passes & Gate Tracking (`/admin?tab=visitors`)**
![Admin Visitor Passes](screenshots/admin-visitors.png)

**Flats Management (`/admin?tab=flats`)**
![Admin Flats](screenshots/admin-flats.png)

**Manage Flat Modal (Owner Dropdown, Occupant same as Owner & Occupant)**
![Manage Flat Modal](screenshots/modal-manage-flat.png)

**Members Directory (`/admin?tab=members`)**
![Admin Members](screenshots/admin-members.png)

**Manage Member Modal**
![Manage Member Modal](screenshots/modal-manage-member.png)

**Society Notices Management (`/admin?tab=notices`)**
![Admin Notices](screenshots/admin-notices.png)

**Create Society Notice Modal (Visibility & Media Upload)**
![Create Notice Modal](screenshots/modal-create-notice.png)

**Society Dues Ledger & Monthly Rate (`/admin?tab=dues`)**
![Admin Society Dues](screenshots/admin-dues.png)

**Generate Monthly Dues Modal**
![Generate Monthly Dues Modal](screenshots/modal-generate-dues.png)

### Resident Portal, Modals & Mock Payment Gateway

**Resident Amenities & Bookings (`/resident?tab=bookings`)**
![Resident Amenities](screenshots/resident-bookings.png)

**Book Amenity Modal (Month Calendar & Available Slots)**
![Book Amenity Modal](screenshots/modal-book-amenity.png)

**Resident Maintenance Tickets (`/resident?tab=tickets`)**
![Resident Tickets](screenshots/resident-tickets.png)

**Resident Visitor Passes (`/resident?tab=visitors`)**
![Resident Visitor Passes](screenshots/resident-visitors.png)

**Create Visitor Pass Modal**
![Create Visitor Pass Modal](screenshots/modal-visitor-pass.png)

**Resident Maintenance Dues & Payment Transaction Log (`/resident?tab=dues`)**
![Resident Maintenance Dues and Transaction Log](screenshots/resident-dues.png)

**NivasPay Mock Payment Gateway (`/payment-gateway`)**
![NivasPay Mock Payment Gateway](screenshots/mock-payment-gateway.png)

**Resident Notices (`/resident?tab=notices`)**
![Resident Notices](screenshots/resident-notices.png)

### Technician Portal

**Technician Active Ticket Queue (`/technician`)**
![Technician Queue](screenshots/technician-queue.png)

**Technician Completed History (`/technician?tab=completed`)**
![Technician Completed History](screenshots/technician-completed.png)

### Guard Portal

**Guard Gate Verification (`/guard`)**
![Guard Gate Verification](screenshots/guard-gate.png)

**Guard All Passes Log (`/guard?tab=history`)**
![Guard All Passes Log](screenshots/guard-history.png)

---

## AI Development Experience — Using Code0

During the development of Nivas, the **Code0** extension served as a pair-programming engineering partner across backend API design, MongoDB aggregation optimization, React state/component architecture, and iterative debugging. Rather than generating isolated boilerplate, Code0 worked directly within the repository context to keep conventions consistent across modules and verify every change against syntax checks and Vite production builds.

### Specific Tasks Where Code0 Accelerated Development

1. **Centralized Event-Driven Mail Bus & Pooled Email Queue (`mailBus.js`, `mailTemplates.js`):**
   - Used Code0 to refactor scattered direct email sends into a single `EventEmitter`-driven mail bus (`MAIL_EVENTS` + `MAIL_BUILDERS`) backed by a pooled Nodemailer queue (`enqueueBulkMailEvents`), ensuring all notifications dispatch from `no-reply` with dynamic actor names/roles (`issuedBy`) and without blocking API responses (especially for society-wide notice broadcasts).
2. **Server-Side Pagination, `$facet` Aggregations, and Infinite Scroll (`pagination.js`, `useServerFeed.js`):**
   - Collaborated with Code0 to migrate lists (Notices, Maintenance Tickets, Visitor Passes, Society Flats, Members, Bookings, and Maintenance Dues) from client-side slicing to uniform server-side pagination using MongoDB `$facet` pipelines and a shared `IntersectionObserver` hook (`useServerFeed`) with `<DottedLoader />` and debounced search.
3. **Owner vs. Occupant Data Modeling & Access Gating (`Flat.js`, `flatMemberController.js`, `FlatModal.jsx`):**
   - Designed and implemented the separation between flat ownership (`Flat.ownerId`) and unit occupancy (`User.flatId`), including the **Occupant same as Owner** workflow, automatic occupant unassignment when a flat is marked `Vacant`, role-independent occupant feature gating, and dual/deduplicated owner-occupant email alerts.
4. **Mock Payment Gateway Checkout & Audit Transparency (`PaymentTransaction.js`, `dueController.js`, `MockPaymentGateway.jsx`):**
   - Built a complete sandbox checkout workflow (`/dues/:id/checkout` → `/payment-gateway` → `/transactions/:sessionId/complete` → portal fallback redirect) supporting simulated `Success`, `Failure` (with selectable failure reasons), and cancellation outcomes while logging every attempt in a paginated **Payment Transaction Log** and emailing settlement receipts.
5. **Cross-Portal UI Unification, URL State Sync, and Non-Shifting Notifications (`DuesManager.jsx`, `usePersistentSection.js`, `FeedbackBanner.jsx`):**
   - Extracted shared components (`DuesManager`, `VisitorPassManager`, `TicketTable`) reused across Admin and Resident/Guard views, added `?tab=` URL persistence via `usePersistentSection` so browser refreshes preserve the active section, and converted page-level alerts into a top-center floating toast (`FeedbackBanner`) while keeping modal/auth validation errors inline.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details (Copyright © 2026 B Suraj Patra).
