# Has Tracker — Apartment Management Platform

Production-oriented **MERN** platform for managing multiple apartment buildings and flats in Hyderabad.

- **Frontend:** React + TypeScript + Vite + Tailwind (Has Tracker design system)
- **Backend:** Node.js + Express + JWT RBAC
- **Database:** MongoDB Atlas (PostgreSQL-style relational modeling via Mongoose)

## Quick start

### 1. Install

```bash
npm install
npm install --prefix server
npm install --prefix client
```

### 2. Environment

`server/.env` is already configured for your Atlas cluster. For a fresh setup, copy:

```bash
cp server/.env.example server/.env
```

Required variables:

- `MONGODB_URI`
- `JWT_SECRET`
- `CLIENT_URL=http://localhost:5173`

### 3. Seed demo data (buildings, floors, flats, admin + tenant)

```bash
npm run seed
```

Demo logins:

| Role   | Email                         | Password      |
|--------|-------------------------------|---------------|
| Admin  | admin@pgplatform.local        | Admin@12345   |
| Tenant | tenant@pgplatform.local       | Tenant@12345  |
| Staff  | maintenance@pgplatform.local  | Staff@12345   |

### 4. Run

```bash
npm run dev
```

- App: http://localhost:5173  
- API: http://localhost:5000/api/health  

## Portals

- **Admin** `/admin` — dashboard, properties, flats, registrations, tenants, rent, tickets, staff, announcements, reports, settings
- **Tenant** `/tenant` — home, flat, payments, tickets, announcements, profile
- **Public registration** `/register/:token` — pending-approval intake (no private tenant data exposed)

## Security notes

- Role checks run on the API (`org_admin`, staff roles, `tenant`)
- Property-scoped staff access via `StaffAssignment`
- Tenant APIs only return the authenticated tenant’s records
- Flat assignment uses Mongo transactions + a partial unique index so two active tenants cannot share a flat
- Manual payments are stored as `verificationStatus: manual_recorded` (not gateway-verified)
- Uploaded files live under `server/uploads/private` and require auth to download
- Secrets stay in `server/.env` (never commit real credentials)

## Email notifications

In-app notifications always work. Email is **off** until configured:

```env
EMAIL_ENABLED=true
SMTP_HOST=...
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
EMAIL_FROM=noreply@yourdomain.com
```

Until then, notifications store `emailSkippedReason` explaining the missing setup.

## Tests

```bash
npm test --prefix server
```

Includes a concurrency test that only one active flat assignment can succeed.

## Main workflows

1. Admin creates properties ? floors ? flats  
2. Admin generates a registration link for a property  
3. Applicant submits `/register/:token` (stays **pending**)  
4. Admin approves ? tenant user created ? optional flat assign  
5. Occupancy updates per **flat** (one occupancy slot per unit)  
6. Tenant signs in, raises ticket ? staff updates ? resolve ? tenant confirms/reopens  
7. Admin records rent payments (manual) ? tenant sees only their receipts  
