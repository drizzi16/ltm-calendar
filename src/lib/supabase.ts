import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

if (!url || !anonKey) {
  // eslint-disable-next-line no-console
  console.warn(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. Copy .env.local.example to .env.local and fill them in."
  );
}

export const supabase = createClient(url ?? "", anonKey ?? "", {
  realtime: { params: { eventsPerSecond: 10 } },
});

export type Member = {
  id: string;
  name: string;
  color: string;
  created_at: string;
};

export type TimeBlock = {
  id: string;
  member_id: string;
  date: string; // YYYY-MM-DD
  start_time: string; // HH:MM:SS
  end_time: string;
  label: string | null;
  created_at: string;
};
