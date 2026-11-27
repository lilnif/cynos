import { createClient } from '@supabase/supabase-js';
import Storefront from '@/components/Storefront';

export const revalidate = 30;

export default async function Home() {
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false } }
  );
  const [p, z, s] = await Promise.all([
    db.from('products').select('*').order('created_at', { ascending: false }),
    db.from('delivery_zones').select('*').order('city_name'),
    db.from('payment_settings').select('*').eq('id', 1).maybeSingle(),
  ]);
  return <Storefront products={p.data ?? []} zones={z.data ?? []} payment={s.data ?? null} />;
}
