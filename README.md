# EMU Math Lab Check-In & Check-Out Dashboard

Full-stack Next.js (App Router) + Tailwind CSS + Postgres application for **411 Pray-Harrold Hall**.

## Features
- **QR Station**: Generates real scannable QR codes (`/?action=checkin` and `/?action=checkout`) and shows live occupancy, wait time, and on-duty staff.
- **Mobile Check-In / Check-Out**: Phone-friendly check-in form with Digital Pass (live queue position & estimated wait) and quick check-out with 1-tap feedback.
- **Admin & Tutor View (PIN-Protected)**: Manage the Tutor Waitlist (`Claim Student`, `Mark Done`), view Currently in Lab (`Manual Check-Out`), adjust On-Duty Staff (`GAs` & `SI Leaders`), view Hourly Traffic Comparison, and export CSV reports.
- **Database Support**: Uses Postgres (`DATABASE_URL` or `POSTGRES_URL` for Vercel Postgres / Neon / Supabase) in production, and automatically falls back to a local `.data/mathlab.json` file when running locally without a database URL.

## Local Development
```bash
npm install
npm run dev
```
Open `http://localhost:3000`. Default Admin passcode is `4110` (configurable via `ADMIN_PIN`).

## Deploy to Vercel
1. Import the `yusuf-osuntuyi/mathlab` GitHub repository in Vercel.
2. Add a Postgres database (Neon, Supabase, or Vercel Postgres) and set `DATABASE_URL` in Vercel Environment Variables.
3. Set `ADMIN_PIN` and `ADMIN_SESSION_SECRET` in Vercel Environment Variables.
4. Deploy — the QR codes will automatically point to your live Vercel URL!
