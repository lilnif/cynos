'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { money, PRESET_COLORS, colorName, itemLabel, cleanWa } from '@/lib/i18n';
import { LangSwitch, useLang } from '@/components/LangProvider';
import Logo from '@/components/Logo';
import { shrink } from '@/lib/image';

const SIZES = ['S', 'M', 'L', 'XL', '2XL'];
const BUCKET = 'product-images';
const QR_BUCKET = 'payment-assets';
const fail = (error) => { if (error) alert(error.message); return error; };
const DEFAULTS = { id: 1, whatsapp_number: '', sham_cash_enabled: true, cod_enabled: true, sham_cash_qr_url: null,
  sham_cash_account: '', sham_cash_note_ar: '', sham_cash_note_en: '' };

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
  const tabs = [['orders', 'tab_orders'], ['products', 'tab_products'], ['categories', 'tab_categories'], ['custom', 'tab_custom'], ['delivery', 'tab_delivery'], ['payments', 'tab_payments']];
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
      <Stats key={tab} />
      <nav className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} aria-pressed={tab === k}
            className={`rounded-lg border py-2.5 font-semibold transition ${tab === k ? 'border-red-600 bg-red-600 text-white' : 'border-white/15 bg-surface hover:border-red-500'}`}>{t(label)}</button>
        ))}
      </nav>
      {tab === 'orders' ? <Orders /> : tab === 'products' ? <Products /> : tab === 'categories' ? <Categories /> : tab === 'custom' ? <CustomRequests /> : tab === 'delivery' ? <Delivery /> : <Payments />}
    </main>
  );
}

const BADGE = {
  pending: 'border-amber-500/50 text-amber-300', confirmed: 'border-emerald-500/50 text-emerald-300',
  delivered: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300',
  rejected: 'border-red-500/50 text-red-400', cancelled: 'border-red-500/50 text-red-400',
};

function Proof({ o, onZoom }) {
  const { t } = useLang();
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  const label = t(o.payment_method === 'sham_cash' ? 'proof_label_sham' : 'proof_label_cod');
  useEffect(() => {
    if (!o.proof_url) return;
    supabase.storage.from('order-proofs').createSignedUrl(o.proof_url, 3600).then(({ data, error }) => {
      if (error) { console.error('Proof URL failed:', error); setFailed(true); } else setUrl(data.signedUrl);
    });
  }, [o.proof_url]);
  if (!o.proof_url || failed) return <p className="mt-3 text-sm text-muted">{label}: {t('no_proof')}</p>;
  return (
    <div className="mt-3">
      <p className="mb-1 text-sm font-semibold">{label}</p>
      <button type="button" onClick={() => url && onZoom(url)} aria-label={`${label}: ${t('tap_enlarge')}`}
        className="block overflow-hidden rounded-lg border border-white/15 bg-raised">
        {url ? <img src={url} alt={label} className="h-28 w-auto max-w-full object-cover" /> : <span className="block h-28 w-40 animate-pulse" />}
      </button>
      <p className="mt-1 text-xs text-muted">{t('tap_enlarge')}</p>
    </div>
  );
}

function Orders() {
  const { t, lang } = useLang();
  const [rows, setRows] = useState(null);
  const [zoom, setZoom] = useState(null);
  const [summary, setSummary] = useState({});
  const [chatFor, setChatFor] = useState(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(200);
    if (error) console.error('Orders query failed:', error);
    fail(error);
    setRows(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const loadMsgs = useCallback(async () => {
    const { data, error } = await supabase.from('order_messages').select('order_id, sender_role, created_at').order('created_at', { ascending: false }).limit(3000);
    if (error) return console.error('Message summary failed:', error);
    const map = {};
    for (const x of data) {
      if (!map[x.order_id]) map[x.order_id] = { count: 0, last: x.sender_role };
      map[x.order_id].count += 1;
    }
    setSummary(map);
  }, []);
  useEffect(() => {
    loadMsgs();
    const id = setInterval(() => { if (document.visibilityState === 'visible') loadMsgs(); }, 20000);
    return () => clearInterval(id);
  }, [loadMsgs]);
  const setStatus = async (id, status) => {
    const { error } = await supabase.from('orders').update({ status }).eq('id', id);
    if (error) console.error('Order status update failed:', error);
    if (fail(error)) return;
    setRows((r) => r.map((o) => (o.id === id ? { ...o, status } : o)));
  };
  if (!rows) return <p>{t('loading')}</p>;
  return (
    <div className="space-y-3">
      <button onClick={() => { load(); loadMsgs(); }} className="underline">{t('refresh')}</button>
      {rows.length === 0 && <p>{t('no_orders')}</p>}
      {rows.map((o) => {
        const cur = o.items[0]?.currency;
        const sham = o.payment_method === 'sham_cash';
        const sm = summary[o.id];
        const needsReply = sm?.last === 'customer';
        return (
          <article key={o.id} className="card p-3.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <b className="font-mono" dir="ltr">#{o.id.slice(0, 8).toUpperCase()}</b>
              <span dir="ltr">{new Date(o.created_at).toLocaleString(lang === 'ar' ? 'ar-SY-u-nu-latn' : undefined)}</span>
            </div>
            <p className="mt-1 font-semibold">{o.customer_name}</p>
            <a href={`tel:${o.phone}`} dir="ltr" className="text-red-400 underline">{o.phone}</a>
            <p>{o.delivery_zone}: {o.address}</p>
            <ul className="my-2 border-y border-white/10 py-2">
              {o.items.map((i, k) => <li key={k}>{itemLabel(t, lang, i)}</li>)}
            </ul>
            <p>{t('deliv_line', { fee: money(o.delivery_fee, cur, lang) })}. <b>{t('total_line', { total: money(o.total, cur, lang) })}</b></p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <span className={`rounded-full border px-2.5 py-0.5 font-semibold ${BADGE[o.status] || 'border-white/25'}`}>{t(`st_${o.status}`)}</span>
              <span className={`rounded-full border px-2.5 py-0.5 font-semibold ${sham ? 'border-red-500 text-red-400' : 'border-white/25'}`}>{t(sham ? 'pay_sham' : 'pay_cod')}</span>
              {sham && o.payment_reference && <span>{t('ref_short')}: <span className="font-mono" dir="ltr">{o.payment_reference}</span></span>}
              {needsReply && <span className="rounded-full border border-red-500/50 px-2.5 py-0.5 font-semibold text-red-400">{t('chat_needs_reply')}</span>}
            </p>
            <Proof o={o} onZoom={setZoom} />
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={() => setStatus(o.id, 'confirmed')} disabled={['confirmed', 'delivered'].includes(o.status)} className="btn flex-1">{t('btn_approve')}</button>
              <button onClick={() => setStatus(o.id, 'rejected')} disabled={o.status === 'rejected'}
                className="btn-ghost flex-1 !border-red-500/60 !text-red-400 hover:!bg-red-600 hover:!text-white disabled:pointer-events-none disabled:opacity-40">{t('btn_reject')}</button>
              <button onClick={() => setChatFor(o)} className="btn-ghost relative">
                {t('chat_admin_btn')}
                {sm?.count > 0 && <span className="ms-2 rounded-full bg-white/15 px-2 text-xs">{sm.count}</span>}
                {needsReply && <span aria-hidden="true" className="absolute -end-1 -top-1 h-3 w-3 rounded-full bg-red-500 ring-2 ring-surface" />}
              </button>
              {o.status === 'confirmed' && <button onClick={() => setStatus(o.id, 'delivered')} className="btn-ghost">{t('btn_delivered')}</button>}
            </div>
          </article>
        );
      })}
      {chatFor && <AdminChat order={chatFor} onClose={() => { setChatFor(null); loadMsgs(); }} />}
      {zoom && (
        <div onClick={() => setZoom(null)} role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
          <img src={zoom} alt="" className="max-h-[90vh] max-w-full rounded-lg" />
          <button onClick={() => setZoom(null)} aria-label={t('close')} className="absolute end-4 top-4 rounded-full bg-white px-4 py-2 text-2xl leading-none text-black">×</button>
        </div>
      )}
    </div>
  );
}

function Products() {
  const { t, lang } = useLang();
  const cats = useCategories();
  const [rows, setRows] = useState([]);
  const [f, setF] = useState({ name: '', description: '', price: '', currency: 'SYP', category_id: '', colors: [], sizes: [...SIZES], in_stock: true });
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
      ...f, category_id: f.category_id || null, price: Number(f.price), sizes: SIZES.filter((s) => f.sizes.includes(s)), image_url,
    });
    setBusy(false);
    if (fail(error)) return;
    setF({ ...f, name: '', description: '', price: '', colors: [] });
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
        <select className="field" aria-label={t('cat_label')} value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
          <option value="">{t('cat_none')}</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c[`name_${lang}`] || c.name_ar}</option>)}
        </select>
        <div className="space-y-2">
          <p className="text-sm font-semibold">{t('pc_title')}</p>
          <ColorsEditor colors={f.colors} onChange={(c) => setF({ ...f, colors: c })} />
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
      {rows.map((p) => <ProductRow key={p.id} p={p} reload={load} cats={cats} />)}
    </div>
  );
}

function ProductRow({ p, reload, cats }) {
  const { t, lang } = useLang();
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
        <select className="field !py-2" aria-label={t('cat_label')} value={p.category_id || ''}
          onChange={(e) => patch({ category_id: e.target.value || null })}>
          <option value="">{t('cat_none')}</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c[`name_${lang}`] || c.name_ar}</option>)}
        </select>
        <details className="rounded-lg border border-white/10 p-2.5">
          <summary className="cursor-pointer text-sm font-semibold">{t('pc_title')} ({(p.colors || []).length})</summary>
          <div className="mt-3"><ColorsEditor colors={p.colors || []} onChange={(c) => patch({ colors: c })} /></div>
        </details>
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
      whatsapp_number: cleanWa(s.whatsapp_number) || null,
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
      <label className="block space-y-1"><span className="text-sm font-semibold">{t('pay_wa')}</span>
        <input className="field font-mono" type="tel" inputMode="numeric" dir="ltr" style={{ textAlign: 'start' }} placeholder="9639XXXXXXXX"
          value={s.whatsapp_number ?? ''} onChange={up('whatsapp_number')} />
        <span className="block text-xs text-muted">{t('pay_wa_help')}</span></label>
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

function useCategories() {
  const [cats, setCats] = useState([]);
  useEffect(() => {
    supabase.from('categories').select('*').order('sort_order').order('created_at').then(({ data, error }) => {
      fail(error);
      setCats(data ?? []);
    });
  }, []);
  return cats;
}

async function uploadCover(file) {
  const blob = await shrink(file, 900);
  const path = `categories/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${blob.type.split('/')[1] || 'jpg'}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type });
  if (error) { fail(error); return null; }
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
const coverPath = (url) => url?.split(`/${BUCKET}/`)[1];

function Stats() {
  const { t } = useLang();
  const [s, setS] = useState(null);
  useEffect(() => {
    (async () => {
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Damascus' });
      const res = await Promise.all([
        supabase.from('site_stats').select('total_visits').eq('id', 1).maybeSingle(),
        supabase.from('daily_visits').select('visits').eq('day', today).maybeSingle(),
        supabase.from('orders').select('*', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('orders').select('*', { count: 'exact', head: true }),
      ]);
      res.forEach((r) => { if (r.error) console.error('Stats query failed:', r.error); });
      setS({ visits: res[0].data?.total_visits ?? 0, today: res[1].data?.visits ?? 0, pending: res[2].count ?? 0, orders: res[3].count ?? 0 });
    })();
  }, []);
  const cells = [['stat_visits', 'visits'], ['stat_today', 'today'], ['stat_pending', 'pending'], ['stat_orders', 'orders']];
  return (
    <dl className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {cells.map(([label, k]) => (
        <div key={k} className="card p-3">
          <dt className="text-xs text-muted">{t(label)}</dt>
          <dd className="font-display text-2xl font-extrabold" dir="ltr" style={{ textAlign: 'start' }}>{s ? Number(s[k]).toLocaleString('en-US') : '–'}</dd>
        </div>
      ))}
    </dl>
  );
}

function Categories() {
  const { t } = useLang();
  const [rows, setRows] = useState([]);
  const [f, setF] = useState({ name_ar: '', name_en: '' });
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('categories').select('*').order('sort_order').order('created_at');
    fail(error);
    setRows(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  async function add(e) {
    e.preventDefault();
    setBusy(true);
    const image_url = file ? await uploadCover(file) : null;
    if (file && !image_url) return setBusy(false);
    const { error } = await supabase.from('categories').insert({ name_ar: f.name_ar.trim(), name_en: f.name_en.trim(), image_url });
    setBusy(false);
    if (fail(error)) return;
    setF({ name_ar: '', name_en: '' });
    setFile(null);
    setFileKey((k) => k + 1);
    load();
  }
  return (
    <div className="space-y-4">
      <form onSubmit={add} className="card space-y-3 p-4">
        <h2 className="font-display text-lg font-extrabold">{t('cat_add')}</h2>
        <input className="field" dir="rtl" placeholder={t('cat_name_ar')} required value={f.name_ar} onChange={(e) => setF({ ...f, name_ar: e.target.value })} />
        <input className="field" dir="ltr" style={{ textAlign: 'start' }} placeholder={t('cat_name_en')} required value={f.name_en} onChange={(e) => setF({ ...f, name_en: e.target.value })} />
        <label className="block space-y-1"><span className="text-sm font-semibold">{t('cat_image')}</span>
          <input key={fileKey} type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0] || null)} className="block w-full" /></label>
        <button disabled={busy} className="btn w-full">{busy ? t('saving') : t('cat_add')}</button>
      </form>
      {rows.length === 0 && <p>{t('no_categories')}</p>}
      {rows.map((c) => <CategoryRow key={c.id} c={c} reload={load} />)}
    </div>
  );
}

function CategoryRow({ c, reload }) {
  const { t } = useLang();
  const [ar, setAr] = useState(c.name_ar);
  const [en, setEn] = useState(c.name_en);
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    let image_url = c.image_url;
    if (file) { image_url = await uploadCover(file); if (!image_url) return setBusy(false); }
    const { error } = await supabase.from('categories').update({ name_ar: ar.trim(), name_en: en.trim(), image_url }).eq('id', c.id);
    setBusy(false);
    if (fail(error)) return;
    if (file && c.image_url) { const old = coverPath(c.image_url); if (old) await supabase.storage.from(BUCKET).remove([old]); }
    setFile(null);
    setFileKey((k) => k + 1);
    reload();
  };
  const remove = async () => {
    if (!confirm(t('confirm_del', { name: c.name_ar }))) return;
    const { error } = await supabase.from('categories').delete().eq('id', c.id);
    if (fail(error)) return;
    const old = coverPath(c.image_url);
    if (old) await supabase.storage.from(BUCKET).remove([old]);
    reload();
  };
  return (
    <article className="card flex gap-3 p-3">
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-raised">
        {c.image_url && <img src={c.image_url} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <input className="field !py-2" dir="rtl" aria-label={t('cat_name_ar')} value={ar} onChange={(e) => setAr(e.target.value)} />
        <input className="field !py-2" dir="ltr" style={{ textAlign: 'start' }} aria-label={t('cat_name_en')} value={en} onChange={(e) => setEn(e.target.value)} />
        <input key={fileKey} type="file" accept="image/*" aria-label={t('cat_replace')} onChange={(e) => setFile(e.target.files[0] || null)} className="block w-full text-sm" />
        <div className="flex gap-2">
          <button onClick={save} disabled={busy} className="btn flex-1 !py-2">{busy ? t('saving') : t('save')}</button>
          <button onClick={remove} className="btn-ghost !py-1.5">{t('del')}</button>
        </div>
      </div>
    </article>
  );
}

function AdminChat({ order, onClose }) {
  const { t, lang } = useLang();
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('order_messages').select('*').eq('order_id', order.id).order('created_at');
    if (error) return console.error('Chat load failed:', error);
    setMsgs(data ?? []);
  }, [order.id]);
  useEffect(() => {
    load();
    const id = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 6000);
    return () => clearInterval(id);
  }, [load]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  async function send(e) {
    e.preventDefault();
    const message = text.trim();
    if (!message || sending) return;
    setSending(true);
    const { error } = await supabase.from('order_messages').insert({ order_id: order.id, sender_role: 'admin', message });
    setSending(false);
    if (error) { console.error('Chat send failed:', error); fail(error); return; }
    setText('');
    load();
  }
  const when = (d) => new Date(d).toLocaleString(lang === 'ar' ? 'ar-SY-u-nu-latn' : undefined, { dateStyle: 'short', timeStyle: 'short' });
  return (
    <div className="fixed inset-0 z-50">
      <div onClick={onClose} className="absolute inset-0 bg-black/70" />
      <aside role="dialog" aria-modal="true" className="absolute end-0 top-0 flex h-full w-full max-w-md flex-col border-s border-white/10 bg-base shadow-2xl shadow-black">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 p-4">
          <div>
            <h2 className="font-display text-lg font-extrabold">{t('chat_admin_title', { ref: `#${order.id.slice(0, 8).toUpperCase()}` })}</h2>
            <p className="text-sm text-muted">{order.customer_name} · <a href={`tel:${order.phone}`} dir="ltr" className="text-red-400 underline">{order.phone}</a></p>
          </div>
          <button onClick={onClose} aria-label={t('close')} className="rounded-full px-3 py-1 text-2xl leading-none transition hover:bg-white/10">×</button>
        </div>
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-4">
          {msgs.length === 0 && <p className="m-auto text-center text-sm text-muted">{t('chat_admin_empty')}</p>}
          {msgs.map((x) => (
            <div key={x.id} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${x.sender_role === 'admin' ? 'self-end bg-red-600 text-white' : 'self-start border border-white/10 bg-raised'}`}>
              <p className="mb-0.5 text-[11px] opacity-70">{x.sender_role === 'admin' ? t('chat_you') : order.customer_name} · {when(x.created_at)}</p>
              <p className="whitespace-pre-wrap break-words">{x.message}</p>
            </div>
          ))}
          <div ref={endRef} />
        </div>
        <form onSubmit={send} className="flex gap-2 border-t border-white/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <input className="field !py-2.5" maxLength={1000} placeholder={t('chat_admin_ph')} value={text} onChange={(e) => setText(e.target.value)} />
          <button disabled={sending || !text.trim()} className="btn !px-4">{t('chat_send')}</button>
        </form>
      </aside>
    </div>
  );
}

function ColorsEditor({ colors, onChange }) {
  const { t, lang } = useLang();
  const [hex, setHex] = useState('#dc2626');
  const [ar, setAr] = useState('');
  const [en, setEn] = useState('');
  const [msg, setMsg] = useState('');
  const has = (h) => colors.some((c) => c.hex.toLowerCase() === h.toLowerCase());
  const addColor = (c) => { if (!has(c.hex)) onChange([...colors, c]); };
  const addCustom = () => {
    const a = ar.trim();
    const e = en.trim();
    if (!a && !e) return setMsg(t('pc_need_name'));
    setMsg('');
    addColor({ hex: hex.toLowerCase(), name_ar: a || e, name_en: e || a });
    setAr('');
    setEn('');
  };
  return (
    <div className="space-y-3">
      {colors.length === 0 ? <p className="text-sm text-muted">{t('pc_none')}</p> : (
        <ul className="flex flex-wrap gap-2">
          {colors.map((c) => (
            <li key={c.hex} className="flex items-center gap-2 rounded-full border border-white/15 bg-raised py-1 ps-2.5 pe-1 text-sm">
              <span className="h-4 w-4 rounded-full border border-white/30" style={{ background: c.hex }} />
              {colorName(c, lang)}
              <button type="button" onClick={() => onChange(colors.filter((x) => x.hex !== c.hex))} aria-label={t('pc_remove', { name: colorName(c, lang) })}
                className="rounded-full px-2 text-lg leading-none transition hover:bg-white/10">×</button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <p className="mb-1.5 text-xs font-semibold text-muted">{t('pc_presets')}</p>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_COLORS.map((c) => (
            <button type="button" key={c.hex} onClick={() => addColor(c)} disabled={has(c.hex)} className="pill flex items-center gap-1.5 !min-w-0 !px-2.5 !py-1 disabled:opacity-40">
              <span className="h-3.5 w-3.5 rounded-full border border-white/30" style={{ background: c.hex }} />{colorName(c, lang)}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-semibold text-muted">{t('pc_custom')}</p>
        <div className="grid grid-cols-[3.5rem_1fr] gap-2">
          <input type="color" aria-label={t('pc_custom')} value={hex} onChange={(e) => setHex(e.target.value)} className="h-11 w-14 cursor-pointer rounded-lg border border-white/15 bg-raised p-1" />
          <input className="field !py-2" dir="rtl" placeholder={t('pc_name_ar')} value={ar} onChange={(e) => setAr(e.target.value)} />
          <input className="field col-span-2 !py-2" dir="ltr" style={{ textAlign: 'start' }} placeholder={t('pc_name_en')} value={en} onChange={(e) => setEn(e.target.value)} />
        </div>
        <button type="button" onClick={addCustom} className="btn-ghost !py-2">{t('pc_add')}</button>
        {msg && <p role="alert" className="text-sm text-red-400">{msg}</p>}
      </div>
    </div>
  );
}

const CR_STATUSES = ['pending', 'quoted', 'approved', 'rejected'];
const DESIGN_BUCKET = 'custom-designs';

function CustomRequests() {
  const { t } = useLang();
  const [rows, setRows] = useState(null);
  const [zoom, setZoom] = useState(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('custom_requests').select('*').order('created_at', { ascending: false }).limit(200);
    if (error) console.error('Custom requests query failed:', error);
    fail(error);
    setRows(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const patch = async (id, v) => {
    const { error } = await supabase.from('custom_requests').update(v).eq('id', id);
    if (error) console.error('Custom request update failed:', error);
    if (fail(error)) return;
    setRows((r) => r.map((x) => (x.id === id ? { ...x, ...v } : x)));
  };
  const remove = async (r) => {
    if (!confirm(t('confirm_del', { name: r.customer_name }))) return;
    const { error } = await supabase.from('custom_requests').delete().eq('id', r.id);
    if (fail(error)) return;
    const paths = (r.image_urls || []).map((u) => u.split(`/${DESIGN_BUCKET}/`)[1]).filter(Boolean);
    if (paths.length) await supabase.storage.from(DESIGN_BUCKET).remove(paths);
    setRows((x) => x.filter((y) => y.id !== r.id));
  };
  if (!rows) return <p>{t('loading')}</p>;
  return (
    <div className="space-y-3">
      <button onClick={load} className="underline">{t('refresh')}</button>
      {rows.length === 0 && <p>{t('cr_none')}</p>}
      {rows.map((r) => <RequestCard key={r.id} r={r} onPatch={patch} onRemove={remove} onZoom={setZoom} />)}
      {zoom && (
        <div onClick={() => setZoom(null)} role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
          <img src={zoom} alt="" className="max-h-[90vh] max-w-full rounded-lg" />
          <button onClick={() => setZoom(null)} aria-label={t('close')} className="absolute end-4 top-4 rounded-full bg-white px-4 py-2 text-2xl leading-none text-black">×</button>
        </div>
      )}
    </div>
  );
}

function RequestCard({ r, onPatch, onRemove, onZoom }) {
  const { t, lang } = useLang();
  const [note, setNote] = useState(r.admin_note || '');
  return (
    <article className="card p-3.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <b className="font-mono" dir="ltr">#{r.id.slice(0, 8).toUpperCase()}</b>
        <span dir="ltr">{new Date(r.created_at).toLocaleString(lang === 'ar' ? 'ar-SY-u-nu-latn' : undefined)}</span>
      </div>
      <p className="mt-1 font-semibold">{r.customer_name}</p>
      <a href={`tel:${r.phone}`} dir="ltr" className="text-red-400 underline">{r.phone}</a>
      <p className="mt-2 text-sm"><b>{t(`gt_${r.garment_type}`)}</b>, {t('filter_size')}: <span dir="ltr">{r.size}</span>, {t('cp_color')}: {r.garment_color}</p>
      <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{r.placement_description}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {(r.image_urls || []).map((u, k) => (
          <button key={k} type="button" onClick={() => onZoom(u)} aria-label={t('tap_enlarge')} className="overflow-hidden rounded-lg border border-white/15 bg-raised">
            <img src={u} alt="" loading="lazy" className="h-24 w-24 object-cover" />
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {CR_STATUSES.map((s) => <button key={s} onClick={() => onPatch(r.id, { status: s })} aria-pressed={r.status === s} className="pill">{t(`cr_${s}`)}</button>)}
      </div>
      <div className="mt-3 space-y-2">
        <textarea className="field !py-2" rows={2} aria-label={t('cr_note')} placeholder={t('cr_note')} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex gap-2">
          <button onClick={() => onPatch(r.id, { admin_note: note.trim() || null })} className="btn flex-1 !py-2">{t('save')}</button>
          <button onClick={() => onRemove(r)} className="btn-ghost !py-1.5">{t('del')}</button>
        </div>
      </div>
    </article>
  );
}
