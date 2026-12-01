# Tempo AI

> Your time, intelligently organised.

An AI-native calendar built with Next.js 16, TypeScript, Tailwind CSS v4, Supabase and the OpenAI API.

## Features

- **AI assistant**: chat in natural language (“Move my gym session to Thursday”). The model reads your calendar through server-side tools and **proposes** changes. Nothing is written until you confirm, and the server re-validates every action.
- **Smart Calendar**: day, week and month views. Create, edit and delete events, with priorities, categories, statuses and reminders.
- **Smart Scheduling**: describe your work. The AI extracts tasks, then a deterministic planner places them in real free time around your events.
- **Smart Rescheduling**: past events you didn't complete get AI-ranked alternative slots. Other events are never overwritten.
- **Daily Briefing**: an AI summary of today's schedule, priorities, deadlines and free time.
- **Analytics**: time by category, a weekly load chart, completed tasks and upcoming commitments.
- **Reminders**: in-app toasts, plus optional browser notifications.

## Setup

1. **Install**
   ```bash
   npm install
   ```
2. **Database**: run `supabase/migrations/20261201000000_init.sql` in the Supabase SQL editor (or `supabase db push`). It creates `profiles`, `categories`, `events`, `tasks` and `user_preferences`. RLS is enabled on every table so users can only access their own rows. A trigger seeds a profile, preferences and starter categories for each new user.
3. **Environment**: copy `.env.example` to `.env.local` and fill in:
   - `SUPABASE_URL` and `SUPABASE_ANON_KEY`. The `NEXT_PUBLIC_` versions also work, as do `SUPABASE_KEY` and `SUPABASE_PUBLISHABLE_KEY`. Use the anon or publishable key, never the service_role key.
   - `OPENAI_API_KEY` (server-only, never exposed to the browser)
   - `OPENAI_MODEL` (optional, default `gpt-5-mini`)
   - `SITE_URL` (optional; detected automatically on Vercel)
4. **Auth**: in Supabase → Authentication → URL Configuration, add `http://localhost:3000/auth/callback` (and your Vercel URL) to the redirect URLs.
5. **Run**
   ```bash
   npm run dev
   ```

## Deploying to Vercel

Import the repo, set the same environment variables in the Vercel project settings and deploy. Then update `NEXT_PUBLIC_SITE_URL` and the Supabase redirect URLs to the production domain.

## Architecture

```
src/
  app/
    (auth)/login, signup          Email + password auth
    (app)/overview … settings     Protected app (server-checked in layout + proxy)
    api/ai/chat                   Tool-calling assistant loop (read tools + propose_* tools)
    api/ai/apply                  Executes a confirmed proposal (zod-validated, conflict-checked)
    api/ai/briefing               Structured-output daily briefing
    api/ai/schedule               AI task extraction + deterministic slot planning
    api/ai/reschedule             Real free slots, ranked by AI
  lib/
    scheduling.ts                 Time-zone-aware free-slot finder & planner
    ai/                           OpenAI client, tools, context, apply logic (server-only)
    data.ts                       Typed Supabase CRUD used by the UI (RLS-scoped)
    validation.ts, proposals.ts   Zod schemas shared by client & server
  components/                     UI kit, calendar views, assistant, scheduling, overview
supabase/migrations/              Schema + RLS policies
```

**Security model:** the browser only holds the public anon key, and all data access runs as the signed-in user under RLS. AI routes authenticate the user, use the same RLS-scoped client (no service-role key), validate all model output with zod, and never write without a user confirmation.
