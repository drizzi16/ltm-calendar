# LTM Calendar

Tiny shared weekly calendar for the LTM group. Pick yourself in the dropdown, click your own cells to add hour blocks. Everyone sees updates live.

## Stack

- Next.js 15 (App Router) + TypeScript + Tailwind
- Supabase Postgres + Realtime (free tier)
- Deploy: Vercel (free tier)

## One-time setup

### 1. Supabase project

1. Go to <https://supabase.com>, create a new free project (any region, save the DB password).
2. Open the project → **SQL Editor** → New query → paste the contents of [`supabase/schema.sql`](supabase/schema.sql) → Run. That creates tables, RLS policies, seeds the three members, and enables realtime.
3. Open **Settings → API**. Copy the **Project URL** and the **anon public** key.

### 2. Local env

```powershell
cd C:\Users\dante\trading-calendar
copy .env.local.example .env.local
```

Edit `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=https://YOURPROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...
```

### 3. Install + run

```powershell
npm install
npm run dev
```

Open <http://localhost:3000>.

## Deploy to Vercel

1. Push the repo to GitHub (`git init`, then create a repo, then push).
2. <https://vercel.com/new> → import the repo.
3. In **Environment Variables** add both `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Deploy. Share the URL.

## How it works

- The dropdown in the top right (“You”) sets the active editor — only that person’s row is editable for the session. Stored in `localStorage`, so each device remembers itself.
- Click an empty cell in your own row → add a time block (start, end, optional label like “market open”, “team call”).
- Click your own existing block → edit or delete.
- Add new members from the “+ Member” button.
- All inserts/updates/deletes broadcast over Supabase Realtime; everyone’s grid updates within a second.

## Notes

- Auth is intentionally trivial — anyone with the URL can read/write. Fine for a small private group, not for public deployment. If you want stronger guarantees later, lock RLS down to authenticated users and add Supabase magic-link auth.
- Times are stored in the database’s timezone-naive `time` type. Each user types times in their own local clock; there is no automatic conversion across timezones.
