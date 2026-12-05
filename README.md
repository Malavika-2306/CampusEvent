# CampusActivities

A full-stack campus event discovery, student club management, transactional RSVP/waitlist, and attendance check-in platform built with **React 19 + Vite**, **Node.js + Express**, and **Prisma**.

---

## Key Features

- **Student Experience**
  - Search & filter approved campus events by keyword, category, and timeframe (`Upcoming` / `Past` / `All`).
  - View event details, remaining seat progress bar, event announcements, and download `.ics` calendar invites.
  - Register or join a waitlist atomically; cancelling a seat automatically promotes the earliest waitlisted student and sends an in-app notification.
  - Manage personal schedule (`My Activities`) with unique `CA-XXXXXX` check-in passes and edit profile/club memberships (`/profile`).
- **Organizer Portal**
  - Propose clubs, create/edit/cancel events with venue capacity validation, upload banner URLs, and post club or event announcements.
  - View live attendee rosters, export CSVs, and check in students by ticket code or one-click attendance marking.
- **Campus Admin Console**
  - Review pending clubs and events with **automatic venue schedule conflict detection** (`409` on overlapping bookings).
  - Manage campus venues, archive/restore clubs, and monitor campus-wide stats.
- **Security & Reliability**
  - JWT authentication (HTTP-only cookie + Bearer fallback), `bcryptjs` password hashing, Zod validation, `helmet` security headers, and rate-limited auth routes.

---

## Architecture

```text
CampusActivities/
├── Backend/
│   ├── prisma/
│   │   ├── schema.prisma           # SQLite local schema
│   │   ├── seed.js                 # Dev demo seed; production requires SEED_ADMIN_PASSWORD
│   │   └── postgres/
│   │       ├── schema.prisma       # Production PostgreSQL schema
│   │       └── migrations/         # Tracked SQL migrations for `prisma migrate deploy`
│   ├── src/
│   │   ├── lib/                    # Prisma client & domain constants
│   │   ├── middleware/             # Auth (JWT + RBAC) & centralized error handler
│   │   ├── routes/                 # auth, clubs, events, registrations, admin, notifications
│   │   ├── services/               # Venue conflict checker & club officer permissions
│   │   ├── app.js                  # Express app factory
│   │   └── server.js               # HTTP server entrypoint
│   └── tests/api.test.js           # Vitest integration tests
├── Frontend/
│   ├── src/
│   │   ├── components/             # Navbar, EventCard, StatusBadge
│   │   ├── context/                # AuthProvider & useAuth hook
│   │   ├── lib/                    # Fetch API client, date formatters, .ics generator
│   │   └── pages/                  # Events, EventDetail, Clubs, ClubDetail, MyActivities, Organizer, Admin, Profile, Auth
│   ├── vercel.json                 # SPA rewrite rule for Vercel
│   └── vite.config.js              # Local /api -> http://localhost:5000 proxy
└── package.json                    # Root convenience scripts
```

---

## Local Setup

### 1. Install Dependencies & Seed Database

From `Backend/`:

```powershell
cd Backend
npm install
npx prisma generate
npx prisma db push
npm run prisma:seed
```

From `Frontend/`:

```powershell
cd Frontend
npm install
```

### 2. Environment Variables

- **Backend** (`Backend/.env`, copied from `Backend/.env.example`):
  ```env
  PORT=5000
  DATABASE_URL="file:./dev.db"
  JWT_SECRET="campus-activities-dev-secret-change-in-prod"
  CLIENT_ORIGIN="http://localhost:5173,http://localhost:5174"
  ```
- **Frontend** (`Frontend/.env`, optional in dev; see `Frontend/.env.example`):
  ```env
  VITE_API_BASE_URL=
  ```

### 3. Run Locally

Start the backend and frontend in separate terminals:

```powershell
cd Backend
npm run dev
```

```powershell
cd Frontend
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

### 4. Seeded Demo Accounts

All seeded accounts use password `password123` (or click the quick demo buttons on `/auth`):

| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **Student** | `student@campus.edu` | Browse events/clubs, RSVP or join waitlist, view passes & profile |
| **Organizer** | `organizer@campus.edu` | Create/edit/cancel events, manage rosters & check-ins, post announcements |
| **Admin** | `admin@campus.edu` | Approve/reject events & clubs, prevent venue conflicts, manage venues & directory |

---

## API Overview

| Group | Endpoints |
| :--- | :--- |
| **Auth & Profile** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/me` |
| **Events** | `GET /api/events`, `GET /api/events/:id`, `POST /api/events`, `PATCH /api/events/:id`, `DELETE /api/events/:id`, `GET /api/events/:id/attendees`, `POST /api/events/:id/check-in`, `POST /api/events/:id/announcements` |
| **Registrations** | `POST /api/events/:id/register`, `DELETE /api/events/:id/register`, `GET /api/me/registrations`, `GET /api/me/organizer-data` |
| **Clubs** | `GET /api/clubs`, `GET /api/clubs/:id`, `POST /api/clubs`, `POST /api/clubs/:id/join`, `DELETE /api/clubs/:id/join`, `POST /api/clubs/:id/announcements` |
| **Admin & Venues** | `GET /api/venues`, `POST /api/venues`, `GET /api/admin/overview`, `PATCH /api/admin/clubs/:id/status`, `PATCH /api/admin/events/:id/status` |
| **Notifications** | `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all` |

---

## Testing & Verification

From the repository root:

```powershell
npm run test:backend
npm run lint
npm run build
```

---

## Production Deployment Guide (PostgreSQL + Render + Vercel)

1. **PostgreSQL Database (Neon or Supabase)**:
   - Create a free managed PostgreSQL database and copy its `DATABASE_URL` (with `?sslmode=require` if required by your provider).
2. **Backend (Render via [render.yaml](render.yaml))**:
   - Connect your GitHub repository in Render as a **Blueprint** (or create a Web Service with Root Directory `Backend`).
   - Build command: `npm install --include=dev && npm run prisma:deploy:postgres` (runs `prisma generate` and `prisma migrate deploy` against `prisma/postgres/schema.prisma` — never `db push`).
   - Start command: `npm start`
   - Environment variables: `NODE_ENV=production`, `COOKIE_SAMESITE=none`, `DATABASE_URL`, `JWT_SECRET` (strong 32+ char secret), and `CLIENT_ORIGIN` (your Vercel URL, e.g. `https://campus-activities.vercel.app`).
   - **Initial Admin Seeding (Secure)**: In production, `npm run prisma:seed` refuses default passwords and skips demo accounts by default. To create your initial admin and campus venues from the Render **Shell**, set `SEED_ADMIN_EMAIL` and a strong `SEED_ADMIN_PASSWORD` (12+ chars) and run `npm run prisma:seed`.
3. **Frontend (Vercel)**:
   - Import the repo in Vercel and set **Root Directory** to `Frontend`.
   - Set `VITE_API_BASE_URL` to your deployed Render backend origin (e.g. `https://campus-activities-api.onrender.com`).
   - [Frontend/vercel.json](Frontend/vercel.json) is already included for SPA client-side routing rewrites.
