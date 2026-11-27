'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { money } from '@/lib/i18n';
import { LangSwitch, useLang } from '@/components/LangProvider';
import Logo from '@/components/Logo';

const STATUSES = ['pending', 'confirmed', 'delivered', 'cancelled'];
const SIZES = ['S', 'M', 'L', 'XL', '2XL'];
const BUCKET = 'product-images';
const QR_BUCKET = 'payment-assets';
const fail = (error) => { if (error) alert(error.message); return error; };
const DEFAULTS = { id: 1, sham_cash_enabled: true, cod_enabled: true, sham_cash_qr_url: null,
  sham_cash_account: '', sham_cash_note_ar: '', sham_cash_note_en: '' };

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
  const { t } = useLang();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setErr(t('wrong'));
  };
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-4">
      <h1 className="sr-only">{t('adm_title')}</h1>
      <div className="flex items-center justify-between gap-2">
        <Logo />
        <LangSwitch />
      </div>
      <form onSubmit={submit} className="card space-y-3 p-4">
        <input className="field" type="email" dir="ltr" style={{ textAlign: 'start' }} placeholder={t('email')} autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="field" type="password" dir="ltr" style={{ textAlign: 'start' }} placeholder={t('password')} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {err && <p role="alert" className="text-red-400">{err}</p>}
        <button className="btn w-full">{t('sign_in')}</button>
      </form>
    </main>
  );
}

function Dashboard() {
  const { t } = useLang();
  const [tab, setTab] = useState('orders');
  const tabs = [['orders', 'tab_orders'], ['products', 'tab_products'], ['delivery', 'tab_delivery'], ['payments', 'tab_payments']];
  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="sr-only">{t('adm_title')}</h1>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div><Logo /><p className="mt-1.5 text-sm text-muted">{t('adm_label')}</p></div>
        <div className="flex items-center gap-3">
          <LangSwitch />
          <button onClick={() => supabase.auth.signOut()} className="underline">{t('sign_out')}</button>
        </div>
      </div>
      <nav className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} aria-pressed={tab === k}
            className={`rounded-lg border py-2.5 font-semibold transition ${tab === k ? 'border-red-600 bg-red-600 text-white' : 'border-white/15 bg-surface hover:border-red-500'}`}>{t(label)}</button>
        ))}
      </nav>
      {tab === 'orders' ? <Orders /> : tab === 'products' ? <Products /> : tab === 'delivery' ? <Delivery /> : <Payments />}
    </main>
  );
}

function Orders() {
  const { t, lang } = useLang();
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
  if (!rows) return <p>{t('loading')}</p>;
  return (
    <div className="space-y-3">
      <button onClick={load} className="underline">{t('refresh')}</button>
      {rows.length === 0 && <p>{t('no_orders')}</p>}
      {rows.map((o) => {
        const cur = o.items[0]?.currency;
        const sham = o.payment_method === 'sham_cash';
        return (
          <article key={o.id} className="card p-3.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <b className="font-mono" dir="ltr">#{o.id.slice(0, 8).toUpperCase()}</b>
              <span dir="ltr">{new Date(o.created_at).toLocaleString(lang === 'ar' ? 'ar-SY-u-nu-latn' : undefined)}</span>
            </div>
            <p className="mt-1 font-semibold">{o.customer_name}</p>
            <a href={`tel:${o.phone}`} dir="ltr" className="text-red-400 underline">{o.phone}</a>
            <p>{o.city}: {o.address_notes}</p>
            <ul className="my-2 border-y border-white/10 py-2">
              {o.items.map((i, k) => <li key={k}>{t('qty_size', i)}</li>)}
            </ul>
            <p>{t('deliv_line', { fee: money(o.delivery_fee, cur, lang) })}. <b>{t('total_line', { total: money(o.total_price, cur, lang) })}</b></p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <span className={`rounded-full border px-2.5 py-0.5 font-semibold ${sham ? 'border-red-500 text-red-400' : 'border-white/25'}`}>{t(sham ? 'pay_sham' : 'pay_cod')}</span>
              {sham && o.payment_reference && <span>{t('ref_short')}: <span className="font-mono" dir="ltr">{o.payment_reference}</span></span>}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {STATUSES.map((s) => (
                <button key={s} onClick={() => setStatus(o.id, s)} aria-pressed={o.status === s} className="pill">{t(`st_${s}`)}</button>
              ))}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Products() {
  const { t } = useLang();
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
    if (!f.sizes.length) return alert(t('one_size'));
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
      <form onSubmit={add} className="card space-y-3 p-4">
        <h2 className="font-display text-lg font-extrabold">{t('add_product')}</h2>
        <input className="field" placeholder={t('name_ph')} required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <textarea className="field" rows={2} placeholder={t('desc_ph')} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <input className="field" type="number" min="0" step="any" inputMode="decimal" placeholder={t('price')} required value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
          <select className="field" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
            <option>SYP</option><option>USD</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {SIZES.map((s) => (
            <button type="button" key={s} onClick={() => toggle(s)} aria-pressed={f.sizes.includes(s)} className="pill">{s}</button>
          ))}
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="h-5 w-5 accent-red-600" checked={f.in_stock} onChange={(e) => setF({ ...f, in_stock: e.target.checked })} /> {t('in_stock')}
        </label>
        <input key={fileKey} type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0] || null)} className="block w-full" />
        <button disabled={busy} className="btn w-full">{busy ? t('saving') : t('add_product')}</button>
      </form>
      {rows.map((p) => <ProductRow key={p.id} p={p} reload={load} />)}
    </div>
  );
}

function ProductRow({ p, reload }) {
  const { t } = useLang();
  const [price, setPrice] = useState(p.price);
  const patch = async (v) => { fail((await supabase.from('products').update(v).eq('id', p.id)).error); reload(); };
  const remove = async () => {
    if (!confirm(t('confirm_del', { name: p.name }))) return;
    const { error } = await supabase.from('products').delete().eq('id', p.id);
    if (fail(error)) return;
    const path = p.image_url?.split(`/${BUCKET}/`)[1];
    if (path) await supabase.storage.from(BUCKET).remove([path]);
    reload();
  };
  return (
    <article className="card flex gap-3 p-3">
      {p.image_url && <img src={p.image_url} alt="" className="h-24 w-20 rounded-lg object-cover" />}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="truncate font-semibold">{p.name} <span className="font-normal text-muted" dir="ltr">({p.sizes.join(', ')})</span></p>
        <div className="flex gap-2">
          <input className="field !py-2" type="number" min="0" step="any" inputMode="decimal" aria-label={t('price')} value={price} onChange={(e) => setPrice(e.target.value)} />
          <button onClick={() => patch({ price: Number(price) })} className="btn !py-2">{t('save')}</button>
        </div>
        <div className="flex gap-2">
          <button onClick={() => patch({ in_stock: !p.in_stock })} aria-pressed={!p.in_stock} className="pill flex-1">
            {p.in_stock ? t('in_stock') : t('out_stock')}
          </button>
          <button onClick={remove} className="btn-ghost !py-1.5">{t('del')}</button>
        </div>
      </div>
    </article>
  );
}

function Delivery() {
  const { t } = useLang();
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
      <form onSubmit={add} className="card grid gap-2 p-3 sm:grid-cols-[1fr_9rem_auto]">
        <input className="field" placeholder={t('city_new')} required value={city} onChange={(e) => setCity(e.target.value)} />
        <input className="field" type="number" min="0" step="any" inputMode="decimal" placeholder={t('fee')} required value={fee} onChange={(e) => setFee(e.target.value)} />
        <button className="btn">{t('add_city')}</button>
      </form>
      {rows.length === 0 && <p>{t('no_cities')}</p>}
      {rows.map((z) => <ZoneRow key={z.id} z={z} reload={load} />)}
    </div>
  );
}

function ZoneRow({ z, reload }) {
  const { t } = useLang();
  const [name, setName] = useState(z.city_name);
  const [fee, setFee] = useState(z.fee);
  const save = async () => {
    fail((await supabase.from('delivery_zones').update({ city_name: name.trim(), fee: Number(fee) }).eq('id', z.id)).error);
    reload();
  };
  const remove = async () => {
    if (!confirm(t('confirm_del', { name: z.city_name }))) return;
    fail((await supabase.from('delivery_zones').delete().eq('id', z.id)).error);
    reload();
  };
  return (
    <div className="card grid gap-2 p-3 sm:grid-cols-[1fr_9rem_auto_auto]">
      <input className="field" aria-label={t('city_new')} value={name} onChange={(e) => setName(e.target.value)} />
      <input className="field" type="number" min="0" step="any" inputMode="decimal" aria-label={t('fee')} value={fee} onChange={(e) => setFee(e.target.value)} />
      <button onClick={save} className="btn">{t('save')}</button>
      <button onClick={remove} className="btn-ghost">{t('del')}</button>
    </div>
  );
}

function Payments() {
  const { t } = useLang();
  const [s, setS] = useState(null);
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    supabase.from('payment_settings').select('*').eq('id', 1).maybeSingle().then(({ data, error }) => {
      if (error) setMsg({ ok: false, text: t('pay_err', { msg: error.message }) });
      setS(data || DEFAULTS);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!s) return <p>{t('loading')}</p>;
  const up = (k) => (e) => setS((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function save(e) {
    e.preventDefault();
    setMsg(null);
    if (!s.sham_cash_enabled && !s.cod_enabled) return setMsg({ ok: false, text: t('pay_need_one') });
    setBusy(true);
    const oldUrl = s.sham_cash_qr_url;
    let url = oldUrl;
    if (file) {
      const path = `sham-cash-qr-${Date.now()}.${(file.name.split('.').pop() || 'png').toLowerCase()}`;
      const { error } = await supabase.storage.from(QR_BUCKET).upload(path, file, { contentType: file.type });
      if (error) { setBusy(false); return setMsg({ ok: false, text: t('pay_err', { msg: error.message }) }); }
      url = supabase.storage.from(QR_BUCKET).getPublicUrl(path).data.publicUrl;
    }
    const row = {
      id: 1, sham_cash_enabled: s.sham_cash_enabled, cod_enabled: s.cod_enabled, sham_cash_qr_url: url,
      sham_cash_account: s.sham_cash_account?.trim() || null,
      sham_cash_note_ar: s.sham_cash_note_ar?.trim() || null,
      sham_cash_note_en: s.sham_cash_note_en?.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from('payment_settings').upsert(row);
    setBusy(false);
    if (error) return setMsg({ ok: false, text: t('pay_err', { msg: error.message }) });
    if (file && oldUrl) {
      const old = oldUrl.split(`/${QR_BUCKET}/`)[1];
      if (old) await supabase.storage.from(QR_BUCKET).remove([old]);
    }
    setS((x) => ({ ...x, ...row, sham_cash_account: row.sham_cash_account ?? '', sham_cash_note_ar: row.sham_cash_note_ar ?? '', sham_cash_note_en: row.sham_cash_note_en ?? '' }));
    setFile(null);
    setFileKey((k) => k + 1);
    setMsg({ ok: true, text: t('pay_saved') });
  }

  const shown = preview || s.sham_cash_qr_url;
  return (
    <form onSubmit={save} className="card space-y-4 p-4">
      <h2 className="font-display text-lg font-extrabold">{t('pay_title')}</h2>
      <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-red-600" checked={s.sham_cash_enabled} onChange={up('sham_cash_enabled')} /> {t('pay_sham_on')}</label>
      <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-red-600" checked={s.cod_enabled} onChange={up('cod_enabled')} /> {t('pay_cod_on')}</label>
      <label className="block space-y-1"><span className="text-sm font-semibold">{t('pay_account')}</span>
        <input className="field font-mono" dir="ltr" style={{ textAlign: 'start' }} value={s.sham_cash_account ?? ''} onChange={up('sham_cash_account')} /></label>
      <label className="block space-y-1"><span className="text-sm font-semibold">{t('pay_note_ar')}</span>
        <textarea className="field" dir="rtl" rows={3} value={s.sham_cash_note_ar ?? ''} onChange={up('sham_cash_note_ar')} /></label>
      <label className="block space-y-1"><span className="text-sm font-semibold">{t('pay_note_en')}</span>
        <textarea className="field" dir="ltr" style={{ textAlign: 'start' }} rows={3} value={s.sham_cash_note_en ?? ''} onChange={up('sham_cash_note_en')} /></label>
      <div className="space-y-2">
        <p className="text-sm font-semibold">{t('pay_qr')}</p>
        <div className="flex h-48 w-48 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-white p-2">
          {shown ? <img src={shown} alt={t('pay_preview')} className="max-h-full max-w-full" /> : <span className="p-2 text-center text-sm text-muted">{t('pay_qr_none')}</span>}
        </div>
        {preview && <p className="text-sm text-red-400">{t('pay_new')}</p>}
        <input key={fileKey} type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0] || null)} className="block w-full" />
      </div>
      {msg && <p role="status" className={`rounded-lg border p-3 text-sm font-semibold ${msg.ok ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300' : 'border-red-500/40 bg-red-950/40 text-red-300'}`}>{msg.text}</p>}
      <button disabled={busy} className="btn w-full">{busy ? t('saving') : t('save')}</button>
    </form>
  );
}
