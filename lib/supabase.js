import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);
export const fmt = (n, cur = 'SYP') => `${Number(n).toLocaleString('en-US')} ${cur}`;
