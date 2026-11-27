'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase, fmt } from '@/lib/supabase';

const STATUSES = ['pending', 'confirmed', 'delivered', 'cancelled'];
const SIZES = ['S', 'M', 'L', 'XL'];
const BUCKET = 'product-images';
const inp = 'w-full border-2 border-ink bg-paper px-3 py-2.5 text-base outline-none focus:border-cobalt';
const btn = 'border-2 border-ink bg-cobalt px-4 py-2.5 font-semibold text-paper disabled:opacity-50';
const card = 'border-2 border-ink bg-paper p-3';
const fail = (error) => { if (error) alert(error.message); return error; };

async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s);
    c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.85));
    return blob || file;
  } catch { return file; }
}

export default function Admin() {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return null;
  return session ? <Dashboard /> : <Login />;
}

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setErr('Wrong email or password.');
  };
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-4">
      <h1 className="font-display text-3xl">Vibe Store admin</h1>
      <form onSubmit={submit} className="space-y-3">
        <input className={inp} type="email" placeholder="Email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className={inp} type="password" placeholder="Password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {err && <p role="alert" className="text-cobalt">{err}</p>}
        <button className={`${btn} w-full`}>Sign in</button>
      </form>
    </main>
  );
}

function Dashboard() {
  const [tab, setTab] = useState('orders');
  const tabs = [['orders', 'Orders'], ['products', 'Products'], ['delivery', 'Delivery fees']];
  return (
    <main className="mx-auto max-w-3xl p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="font-display text-2xl">Vibe Store admin</h1>
        <button onClick={() => supabase.auth.signOut()} className="underline">Sign out</button>
      </div>
      <nav className="mb-4 grid grid-cols-3 gap-2">
        {tabs.map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`border-2 border-ink py-2.5 font-semibold ${tab === k ? 'bg-ink text-paper' : 'bg-paper'}`}>{l}</button>
        ))}
      </nav>
      {tab === 'orders' ? <Orders /> : tab === 'products' ? <Products /> : <Delivery />}
    </main>
  );
}

function Orders() {
  const [rows, setRows] = useState(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(200);
    fail(error);
    setRows(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const setStatus = async (id, status) => {
    const { error } = await supabase.from('orders').update({ status }).eq('id', id);
    if (fail(error)) return;
    setRows((r) => r.map((o) => (o.id === id ? { ...o, status } : o)));
  };
  if (!rows) return <p>Loading…</p>;
  return (
    <div className="space-y-3">
      <button onClick={load} className="underline">Refresh</button>
      {rows.length === 0 && <p>No orders yet. New orders show up here.</p>}
      {rows.map((o) => {
        const cur = o.items[0]?.currency;
        return (
          <article key={o.id} className={card}>
            <div className="flex justify-between text-sm">
              <b>#{o.id.slice(0, 8).toUpperCase()}</b>
              <span>{new Date(o.created_at).toLocaleString()}</span>
            </div>
            <p className="mt-1 font-semibold">{o.customer_name}</p>
            <a href={`tel:${o.phone}`} className="text-cobalt underline">{o.phone}</a>
            <p>{o.city}: {o.address_notes}</p>
            <ul className="my-2 border-y border-ink py-2">
              {o.items.map((i, k) => <li key={k}>{i.qty} × {i.name}, size {i.size}</li>)}
            </ul>
            <p>Delivery {fmt(o.delivery_fee, cur)}. <b>Total {fmt(o.total_price, cur)}</b></p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {STATUSES.map((s) => (
                <button key={s} onClick={() => setStatus(o.id, s)} aria-pressed={o.status === s}
                  className={`border-2 border-ink py-2 text-sm font-semibold capitalize ${o.status === s ? 'bg-ink text-paper' : ''}`}>{s}</button>
              ))}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Products() {
  const [rows, setRows] = useState([]);
  const [f, setF] = useState({ name: '', description: '', price: '', currency: 'SYP', sizes: [...SIZES], in_stock: true });
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('products').select('*').order('created_at', { ascending: false });
    fail(error);
    setRows(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const toggle = (s) => setF((x) => ({ ...x, sizes: x.sizes.includes(s) ? x.sizes.filter((v) => v !== s) : [...x.sizes, s] }));

  async function add(e) {
    e.preventDefault();
    if (!f.sizes.length) return alert('Pick at least one size.');
    setBusy(true);
    let image_url = null;
    if (file) {
      const blob = await shrink(file);
      const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${blob.type.split('/')[1] || 'jpg'}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type });
      if (error) { setBusy(false); return fail(error); }
      image_url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    }
    const { error } = await supabase.from('products').insert({
      ...f, price: Number(f.price), sizes: SIZES.filter((s) => f.sizes.includes(s)), image_url,
    });
    setBusy(false);
    if (fail(error)) return;
    setF({ ...f, name: '', description: '', price: '' });
    setFile(null);
    setFileKey((k) => k + 1);
    load();
  }

  return (
    <div className="space-y-4">
      <form onSubmit={add} className={`${card} space-y-3`}>
        <h2 className="font-display text-lg">Add product</h2>
        <input className={inp} placeholder="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <textarea className={inp} rows={2} placeholder="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <input className={inp} type="number" min="0" step="any" inputMode="decimal" placeholder="Price" required value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
          <select className={inp} value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
            <option>SYP</option><option>USD</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {SIZES.map((s) => (
            <button type="button" key={s} onClick={() => toggle(s)} aria-pressed={f.sizes.includes(s)}
              className={`min-w-12 border-2 border-ink py-2 font-semibold ${f.sizes.includes(s) ? 'bg-ink text-paper' : ''}`}>{s}</button>
          ))}
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="h-5 w-5" checked={f.in_stock} onChange={(e) => setF({ ...f, in_stock: e.target.checked })} /> In stock
        </label>
        <input key={fileKey} type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0] || null)} className="block w-full" />
        <button disabled={busy} className={`${btn} w-full`}>{busy ? 'Saving…' : 'Add product'}</button>
      </form>
      {rows.map((p) => <ProductRow key={p.id} p={p} reload={load} />)}
    </div>
  );
}

function ProductRow({ p, reload }) {
  const [price, setPrice] = useState(p.price);
  const patch = async (v) => { fail((await supabase.from('products').update(v).eq('id', p.id)).error); reload(); };
  const remove = async () => {
    if (!confirm(`Delete ${p.name}?`)) return;
    const { error } = await supabase.from('products').delete().eq('id', p.id);
    if (fail(error)) return;
    const path = p.image_url?.split(`/${BUCKET}/`)[1];
    if (path) await supabase.storage.from(BUCKET).remove([path]);
    reload();
  };
  return (
    <article className={`${card} flex gap-3`}>
      {p.image_url && <img src={p.image_url} alt="" className="h-24 w-20 object-cover" />}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="truncate font-semibold">{p.name} <span className="font-normal">({p.sizes.join(', ')})</span></p>
        <div className="flex gap-2">
          <input className={inp} type="number" min="0" step="any" inputMode="decimal" aria-label="Price" value={price} onChange={(e) => setPrice(e.target.value)} />
          <button onClick={() => patch({ price: Number(price) })} className={btn}>Save</button>
        </div>
        <div className="flex gap-2">
          <button onClick={() => patch({ in_stock: !p.in_stock })}
            className={`flex-1 border-2 border-ink py-2 font-semibold ${p.in_stock ? '' : 'bg-ink text-paper'}`}>
            {p.in_stock ? 'In stock' : 'Out of stock'}
          </button>
          <button onClick={remove} className="border-2 border-ink px-4 py-2 font-semibold">Delete</button>
        </div>
      </div>
    </article>
  );
}

function Delivery() {
  const [rows, setRows] = useState([]);
  const [city, setCity] = useState('');
  const [fee, setFee] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('delivery_zones').select('*').order('city_name');
    fail(error);
    setRows(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const add = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from('delivery_zones').insert({ city_name: city.trim(), fee: Number(fee) });
    if (fail(error)) return;
    setCity(''); setFee(''); load();
  };
  return (
    <div className="space-y-3">
      <form onSubmit={add} className={`${card} grid gap-2 sm:grid-cols-[1fr_9rem_auto]`}>
        <input className={inp} placeholder="City (e.g. Damascus)" required value={city} onChange={(e) => setCity(e.target.value)} />
        <input className={inp} type="number" min="0" step="any" inputMode="decimal" placeholder="Fee" required value={fee} onChange={(e) => setFee(e.target.value)} />
        <button className={btn}>Add city</button>
      </form>
      {rows.length === 0 && <p>No cities yet. Customers can only check out after you add one.</p>}
      {rows.map((z) => <ZoneRow key={z.id} z={z} reload={load} />)}
    </div>
  );
}

function ZoneRow({ z, reload }) {
  const [name, setName] = useState(z.city_name);
  const [fee, setFee] = useState(z.fee);
  const save = async () => {
    fail((await supabase.from('delivery_zones').update({ city_name: name.trim(), fee: Number(fee) }).eq('id', z.id)).error);
    reload();
  };
  const remove = async () => {
    if (!confirm(`Delete ${z.city_name}?`)) return;
    fail((await supabase.from('delivery_zones').delete().eq('id', z.id)).error);
    reload();
  };
  return (
    <div className={`${card} grid gap-2 sm:grid-cols-[1fr_9rem_auto_auto]`}>
      <input className={inp} aria-label="City" value={name} onChange={(e) => setName(e.target.value)} />
      <input className={inp} type="number" min="0" step="any" inputMode="decimal" aria-label="Fee" value={fee} onChange={(e) => setFee(e.target.value)} />
      <button onClick={save} className={btn}>Save</button>
      <button onClick={remove} className="border-2 border-ink px-4 py-2 font-semibold">Delete</button>
    </div>
  );
}
