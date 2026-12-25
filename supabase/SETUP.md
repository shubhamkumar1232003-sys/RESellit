# RESellit — Architecture, Supabase Setup & Deployment Guide

## Current Runtime Backend
In this AI Studio workspace (where Cloud SQL was declined), RESellit runs a **real, full-stack Express + WebSocket (`ws`) server (`server.ts`)** backed by an atomic file database (`data/resellit-db.json`) and validated disk image storage (`data/uploads/`). It implements **all 16 tables/collections**, salted `scrypt` authentication, server-side RBAC, INR (`₹`) currency formatting, Website CMS, Developer Profile Management, and Admin Activity Logs out of the box.

## Optional Migration to Supabase (PostgreSQL + Storage + Auth)
1. Create a free project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run the migration files in order:
   - `supabase/migrations/001_schema.sql` (16 tables, FKs, indexes, `updated_at` triggers, auto-profile trigger)
   - `supabase/migrations/002_rls_policies.sql` (Row Level Security on every table)
   - `supabase/migrations/003_storage.sql` (buckets: `product-images`, `avatars`, `site-assets`, `developer-photos`)
   - `supabase/migrations/004_seed.sql` (categories, INR settings, homepage/about CMS, FAQs)
3. Promote your **first Super Admin** manually in the Supabase SQL Editor (after registering once through the app):
   ```sql
   INSERT INTO public.admin_roles (user_id, role)
   SELECT id, 'super_admin' FROM public.profiles WHERE email = 'your-email@college.edu'
   ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin';
   ```
4. Configure environment variables (`.env` locally, server secrets in hosting):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side only — **never** prefix with `VITE_`)

## Local Development
```bash
npm install
npm run dev      # Starts Express + Vite + WebSocket server on http://localhost:3000
npm run lint     # TypeScript type-check (tsc --noEmit)
npm run build    # Builds dist/ frontend and server.js backend bundle
npm start        # Runs compiled production server.js
```

## Free Deployment Options
- **Frontend + Backend (Node/Express)**: Render (free web service), Railway, or Fly.io using `npm run build` and `npm start`.
- **Database & Storage**: Supabase Free Tier (500 MB PostgreSQL + 1 GB Storage + Auth + Realtime).
- Set `ADMIN_PASSCODE` and `SESSION_SECRET` as private server environment variables before going live.
