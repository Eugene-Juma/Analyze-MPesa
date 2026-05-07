# M-Pesa Statement Analyzer

A secure, production-grade web application for analyzing Safaricom M-Pesa PDF statements.
Built with Next.js 14, Supabase, and deployed on Vercel.

---

## 🚀 Quick Start

### 1. Clone & Install

```bash
git clone <your-private-repo-url>
cd mpesa-analyzer
npm install
```

### 2. Set Up Supabase

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** and run the full contents of `supabase/schema.sql`
3. Copy your project URL and API keys

### 3. Set Up Resend (Email)

1. Sign up at [resend.com](https://resend.com)
2. Create an API key
3. Verify your sending domain

### 4. Set Up Africa's Talking (SMS)

1. Sign up at [africastalking.com](https://africastalking.com)
2. Create an API key (use `sandbox` username for testing)
3. Set a Sender ID

### 5. Set Up Upstash Redis (Rate Limiting)

1. Create a Redis database at [upstash.com](https://upstash.com)
2. Copy the REST URL and token

### 6. Configure Environment Variables

```bash
cp .env.example .env.local
# Fill in all values in .env.local
```

Generate your encryption key:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 7. Run Locally

```bash
npm run dev
# Open http://localhost:3000
```

---

## 🚀 Deploy to Vercel

### 1. Push to Private GitHub Repository

```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin <your-private-repo-url>
git push -u origin main
```

### 2. Import to Vercel

1. Go to [vercel.com](https://vercel.com) → New Project
2. Import your private GitHub repository
3. Framework: **Next.js** (auto-detected)
4. Add all environment variables from `.env.example`
5. Deploy

### 3. Configure Cron Jobs

Vercel will automatically pick up the cron jobs from `vercel.json`:
- Weekly digest: Every Monday at 8 AM
- Monthly cleanup: 1st of every month at 2 AM

---

## 🏗️ Architecture

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 App Router |
| Styling | Tailwind CSS |
| Auth | Custom JWT + Supabase Auth |
| Database | Supabase (PostgreSQL + RLS) |
| Storage | Supabase Storage (private bucket) |
| Encryption | AES-256-GCM (Node.js crypto) |
| Email | Resend |
| SMS | Africa's Talking |
| Rate Limiting | Upstash Redis |
| Deployment | Vercel + Edge Functions |

---

## 🔐 Security Features

- **Device binding**: SHA-256 fingerprint per session (1 device/user)
- **AES-256-GCM**: All sensitive transaction fields encrypted at rest
- **Row Level Security**: Supabase RLS ensures complete data isolation
- **Rate limiting**: Login (5/15min), Upload (10/day), API (100/min)
- **Security headers**: CSP, HSTS, X-Frame-Options on all responses
- **Audit logging**: Every action logged with IP + device hash

## 📁 Project Structure

```
mpesa-analyzer/
├── app/
│   ├── (auth)/          # Login, Register pages
│   ├── (dashboard)/     # Protected app pages
│   └── api/             # All API routes
├── components/          # Reusable UI components
├── lib/                 # Business logic
│   ├── mpesa-parser.ts  # PDF extraction
│   ├── categorizer.ts   # Transaction categorization
│   ├── audit-engine.ts  # Financial audit logic
│   ├── encryption.ts    # AES-256-GCM
│   ├── email.ts         # Resend integration
│   └── sms.ts           # Africa's Talking integration
├── supabase/
│   └── schema.sql       # Full DB schema + RLS
└── types/
    └── index.ts         # TypeScript types
```

---

## 📋 Environment Variables

See `.env.example` for all required variables.

**Critical:**
- `ENCRYPTION_KEY` — 64-char hex key for AES-256-GCM. Never change after storing data.
- `SUPABASE_SERVICE_ROLE_KEY` — Server-side only. Never expose to client.
- `CRON_SECRET` — Protects cron endpoints from unauthorized triggers.

---

## 📜 License

Private — All rights reserved.
