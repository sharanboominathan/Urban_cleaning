# SparkBath – apartment bathroom cleaning platform (frontend prototype)

Static site (HTML + CSS + vanilla JS, Lucide icons via CDN). No backend, no build step, no API keys.
All data lives in the browser's **LocalStorage** and is shared by the Customer, Admin and Employee roles,
so the full booking-to-review workflow can be tested end to end. "SparkBath" is a temporary brand name.

## Run locally

Any static server works (LocalStorage needs `http://localhost`, not always `file://`):

```powershell
python -m http.server 8080
```

Open <http://localhost:8080>. (Alternatives: `npx serve`, VS Code Live Server.)
Icons and fonts load from CDNs (unpkg, Google Fonts), so an internet connection is needed on first load.

## Accounts (prototype authentication – no real security)

| Role | How to get in |
|---|---|
| Admin | Private page `/admin/login.html` (not linked anywhere). Username `Varun`, password `demo@123` (edit in `assets/js/storage.js` → `authenticate`) |
| Customer | Self-register on `login.html` (name, mobile, email, password), then sign in with email or mobile. Booking requires login. |
| Employee | Created by admin in Admin → Employees (email + password). No self-registration. |

Sample employees from the seed data (e.g. `ravi@sparkbath.demo` / `demo123`) can be edited or reused. Admin → Settings → *Reset demo data* restores the seed data.

## Test the full workflow

1. Register at `login.html`, then `booking.html` – book (try promo `SPARK10`, society *Green Meadows Residency* for the 12% contract discount). Status: **Pending Admin Approval**.
2. Admin → Bookings → **Approve** → assign an employee (overlapping slots and off-duty staff are blocked).
3. Employee (Meena/Ravi, whoever was assigned) → job → Accept → On the way → Arrived → Start → upload before photos → Cleaning finished → after photos → notes → **Mark completed**.
4. Customer dashboard → live status, photos → **Confirm completion** → rate (overall, quality, behaviour, punctuality).
5. Admin → Reviews / Bookings → see the review; homepage ratings update too.

## Structure

```
index.html, services.html, booking.html, login.html, customer-dashboard.html
admin/      dashboard, bookings, customers, employees, apartments, pricing, contracts, reviews, reports, settings
employee/   dashboard.html, job-details.html
assets/css  style.css (design system + public site) · dashboard.css · responsive.css
assets/js   storage.js  data layer, seed data, sessions, notifications, overlap check
            pricing.js  every price is calculated from admin-editable config
            app.js      shared UI (toasts, modals, header/footer, bell, auth guard)
            home.js · services.js · booking.js · login.js · customer.js · admin.js · employee.js
assets/images  hero-bathroom.svg, favicon.svg
```

### Data model (LocalStorage key `sparkbath_db_v1`)

`pricing`, `employees`, `customers`, `societies`, `bookings`, `reviews`, `enquiries`, `notifications`.
A booking holds customer snapshot, society/block/floor/door, service, bathrooms, condition, date, slot, price breakup,
`status`, `employeeId`, `history[]` (timeline), `before[]`/`after[]` photos (compressed data URLs), notes, `reviewId`.

### Status workflow

`pending → approved → assigned → ontheway → inprogress → completed` (plus `rejected`, `cancelled`).
Customers can cancel only while `pending`. Employee sub-steps (accept, arrived, cleaning finished) are timestamps on the booking.

## Deploy as a static site

- **GitHub Pages:** push to GitHub → Settings → Pages → deploy from `main` / root.
- **Netlify:** drag-and-drop the folder at app.netlify.com/drop, or connect the repo (no build command, publish dir `.`).
- **Vercel:** `vercel` in the folder (framework preset "Other", no build command).

Note: each visitor has their *own* LocalStorage, so deployed demo data is not shared between devices.

## What needs a real backend before production

- Real authentication (OTP/password hashing, sessions/JWT), role-based authorisation; remove plaintext demo passwords.
- Shared database (bookings, users, societies, reviews) with server-side validation, transactions and audit logs.
- Server-side employee-assignment locking (prevent double booking across concurrent admins) and slot capacity.
- Photo storage (S3/Cloudinary) with signed uploads, size/type checks and retention rules; LocalStorage cannot hold many photos.
- Real notifications: SMS/WhatsApp/email/push (currently in-app only).
- Payments (UPI/cards/wallet), invoices, refunds, GST, employee payouts.
- Server-calculated pricing (client prices can be tampered with), promo-code abuse limits.
- Customer/employee privacy: restrict phone numbers, consent, data retention, DPDP compliance.
- Contract management (e-sign, renewals), recurring-plan scheduling and billing, reporting on server data.
- Live location for "on the way", employee KYC/background checks, support/dispute workflow, SEO-friendly server rendering.

## Notes

- Prices are **demo pricing** (₹399 / 749 / 1,049 / 1,299, monthly ₹1,199) and editable in Admin → Pricing Management.
- Competitor benchmarking (Urban Company, Pronto) was not scraped live; the UX borrows common patterns
  (package cards, transparent per-bathroom pricing, step-by-step booking, trust signals) without copying branding or text.
- Imagery is illustrated SVG (hero) and gradient/icon tiles; drop licensed photography into `assets/images/` and swap in `index.html` / `services.js`.
