'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { money, PRESET_COLORS, colorName, itemLabel, cleanWa } from '@/lib/i18n';
import { LangSwitch, useLang } from '@/components/LangProvider';
import Logo from '@/components/Logo';
import { shrink } from '@/lib/image';

const SIZES = ['S', 'M', 'L', 'XL', '2XL'];

const REC_KEY = 'vibe-track';
const readRecents = () => { try { return JSON.parse(localStorage.getItem(REC_KEY)) || []; } catch { return []; } };
const remember = (id, phone) => {
  try {
    const r = [{ id, phone }, ...readRecents().filter((x) => x.id !== id)].slice(0, 5);
    localStorage.setItem(REC_KEY, JSON.stringify(r));
  } catch {}
};
const shortId = (id) => id.slice(0, 8).toUpperCase();

const TrackIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 7l9-4 9 4-9 4-9-4Z" /><path d="M3 7v10l9 4 9-4V7" /><path d="M12 11v10" />
  </svg>
);

function Timeline({ status }) {
  const { t } = useLang();
  if (status === 'rejected' || status === 'cancelled') {
    return <p className="rounded-xl border border-red-500/40 bg-red-950/30 p-3 font-semibold text-red-300">{t(`st_${status}`)}</p>;
  }
  const steps = ['pending', 'confirmed', 'delivered'];
  const at = steps.indexOf(status);
  return (
    <ol className="flex items-start" aria-label={t('status')}>
      {steps.map((s, i) => (
        <li key={s} aria-current={i === at ? 'step' : undefined} className="relative flex flex-1 flex-col items-center gap-1.5 text-center text-xs">
          {i > 0 && <span className={`absolute -start-1/2 top-3 h-0.5 w-full ${i <= at ? 'bg-red-600' : 'bg-white/15'}`} />}
          <span className={`relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-bold ${i <= at ? 'border-red-600 bg-red-600 text-white' : 'border-white/25 bg-base text-muted'}`}>{i < at ? '✓' : i + 1}</span>
          <span className={i <= at ? 'font-semibold text-fg' : 'text-muted'}>{t(`st_${s}`)}</span>
        </li>
      ))}
    </ol>
  );
}

function Tracker({ open, prefill, onClose }) {
  const { t, lang } = useLang();
  const m = (n, c) => money(n, c, lang);
  const [form, setForm] = useState({ code: '', phone: '' });
  const [target, setTarget] = useState(null);
  const [order, setOrder] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [chat, setChat] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatErr, setChatErr] = useState('');
  const [seen, setSeen] = useState(0);
  const [recents, setRecents] = useState([]);
  const endRef = useRef(null);

  const load = useCallback(async (tg, silent = false) => {
    if (!silent) setBusy(true);
    const { data, error } = await supabase.rpc('get_customer_order', { p_order_id: tg.id, p_phone: tg.phone });
    if (!silent) setBusy(false);
    if (error) {
      console.error('Order lookup failed:', { message: error.message, details: error.details, hint: error.hint, code: error.code });
      if (!silent) setErr(t('err_track'));
      return;
    }
    if (!data) { if (!silent) { setErr(t('err_track_nf')); setOrder(null); } return; }
    setErr('');
    setOrder(data);
    if (!silent) remember(tg.id, tg.phone);
  }, [t]);

  useEffect(() => {
    if (!open) return;
    const r = readRecents();
    setRecents(r); setErr(''); setChat(false); setChatErr(''); setOrder(null);
    const first = prefill || r[0] || null;
    setTarget(first);
    if (first) load(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prefill]);

  useEffect(() => {
    if (!open || !target) return;
    const id = setInterval(() => { if (document.visibilityState === 'visible') load(target, true); }, 8000);
    return () => clearInterval(id);
  }, [open, target, load]);

  const msgs = order?.messages || [];
  const adminCount = msgs.filter((x) => x.sender_role === 'admin').length;
  const unread = !chat && adminCount > seen;
  useEffect(() => {
    if (!order) return;
    try { setSeen(Number(localStorage.getItem(`vibe-seen-${order.id}`)) || 0); } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id]);
  useEffect(() => {
    if (!chat || !order) return;
    setSeen(adminCount);
    try { localStorage.setItem(`vibe-seen-${order.id}`, String(adminCount)); } catch {}
    endRef.current?.scrollIntoView({ block: 'end' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat, adminCount, msgs.length, order?.id]);

  async function lookup(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    const { data: id, error } = await supabase.rpc('find_order_id', { p_code: form.code.trim(), p_phone: form.phone.trim() });
    if (error) {
      setBusy(false);
      console.error('Order code lookup failed:', { message: error.message, details: error.details, hint: error.hint, code: error.code });
      return setErr(t('err_track'));
    }
    if (!id) { setBusy(false); return setErr(t('err_track_nf')); }
    const tg = { id, phone: form.phone.trim() };
    setTarget(tg);
    await load(tg);
    setBusy(false);
  }

  async function send(e) {
    e.preventDefault();
    const message = text.trim();
    if (!message || sending || !target) return;
    setSending(true);
    setChatErr('');
    const { error } = await supabase.rpc('send_customer_order_message', { p_order_id: target.id, p_phone: target.phone, p_message: message });
    setSending(false);
    if (error) {
      console.error('Message send failed:', { message: error.message, details: error.details, hint: error.hint, code: error.code });
      return setChatErr(error.message.includes('Too many') ? t('err_chat_many') : t('err_chat'));
    }
    setText('');
    load(target, true);
  }

  const back = () => { setOrder(null); setTarget(null); setErr(''); setChat(false); setRecents(readRecents()); };
  const cur = order?.items?.[0]?.currency;
  const when = (d) => new Date(d).toLocaleString(lang === 'ar' ? 'ar-SY-u-nu-latn' : undefined, { dateStyle: 'short', timeStyle: 'short' });

  return (
    <div className={`fixed inset-0 z-50 transition-[visibility] duration-300 ${open ? 'visible' : 'invisible'}`}>
      <div onClick={onClose} className={`absolute inset-0 bg-black/70 transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`} />
      <aside role="dialog" aria-modal="true" aria-label={t('track_title')}
        className={`absolute end-0 top-0 flex h-full w-full max-w-md flex-col border-s border-white/10 bg-base shadow-2xl shadow-black transition-transform duration-300 ${open ? 'translate-x-0' : 'ltr:translate-x-full rtl:-translate-x-full'}`}>
        <div className="flex items-center justify-between border-b border-white/10 p-4">
          <h2 className="font-display text-xl font-extrabold">{t('track_title')}</h2>
          <button onClick={onClose} aria-label={t('close')} className="rounded-full px-3 py-1 text-2xl leading-none transition hover:bg-white/10">×</button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {!order ? (
            <>
              <p className="text-muted">{t('track_hint')}</p>
              <form onSubmit={lookup} className="space-y-3">
                <input className="field font-mono" dir="ltr" style={{ textAlign: 'start' }} placeholder={t('track_code')} required
                  value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} autoComplete="off" />
                <input className="field" type="tel" inputMode="tel" dir="ltr" style={{ textAlign: 'start' }} placeholder={t('phone')} required
                  value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoComplete="tel" />
                {err && <p role="alert" className="text-red-400">{err}</p>}
                <button disabled={busy} className="btn w-full">{busy ? t('loading') : t('track_go')}</button>
              </form>
              {recents.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold">{t('track_recent')}</p>
                  <div className="flex flex-wrap gap-2">
                    {recents.map((r) => (
                      <button key={r.id} type="button" onClick={() => { setTarget(r); setErr(''); load(r); }} className="pill font-mono" dir="ltr">#{shortId(r.id)}</button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-muted">{t('order_no')}</p>
                  <p className="font-mono text-xl" dir="ltr">#{shortId(order.id)}</p>
                </div>
                <button onClick={() => setChat((v) => !v)} aria-expanded={chat} className="btn-ghost relative !py-2">
                  {t('chat_btn')}
                  {msgs.length > 0 && <span className="ms-2 rounded-full bg-white/15 px-2 text-xs">{msgs.length}</span>}
                  {unread && <span role="status" aria-label={t('chat_new')} className="absolute -end-1 -top-1 h-3 w-3 rounded-full bg-red-500 ring-2 ring-base" />}
                </button>
              </div>

              <Timeline status={order.status} />

              {chat && (
                <section className="card flex flex-col" aria-label={t('chat_btn')}>
                  <div className="flex max-h-72 min-h-32 flex-col gap-2 overflow-y-auto p-3">
                    {msgs.length === 0 && <p className="m-auto text-center text-sm text-muted">{t('chat_empty')}</p>}
                    {msgs.map((x) => (
                      <div key={x.id} className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${x.sender_role === 'customer' ? 'self-end bg-red-600 text-white' : 'self-start border border-white/10 bg-raised'}`}>
                        <p className="mb-0.5 text-[11px] opacity-70">{x.sender_role === 'customer' ? t('chat_you') : t('chat_store')} · {when(x.created_at)}</p>
                        <p className="whitespace-pre-wrap break-words">{x.message}</p>
                      </div>
                    ))}
                    <div ref={endRef} />
                  </div>
                  <form onSubmit={send} className="flex gap-2 border-t border-white/10 p-2">
                    <input className="field !py-2" maxLength={1000} placeholder={t('chat_ph')} value={text} onChange={(e) => setText(e.target.value)} />
                    <button disabled={sending || !text.trim()} className="btn !px-4 !py-2">{t('chat_send')}</button>
                  </form>
                  {chatErr && <p role="alert" className="px-3 pb-2 text-sm text-red-400">{chatErr}</p>}
                </section>
              )}

              <div className="card space-y-2 p-3.5 text-sm">
                <div className="flex justify-between gap-2"><b>{order.customer_name}</b><span className="text-muted" dir="ltr">{when(order.created_at)}</span></div>
                <p className="text-muted">{order.delivery_zone}: {order.address}</p>
                <ul className="border-y border-white/10 py-2">{order.items.map((i, k) => <li key={k}>{itemLabel(t, lang, i)}</li>)}</ul>
                <p className="flex justify-between"><span>{t('items')}</span><span>{m(order.items_total, cur)}</span></p>
                <p className="flex justify-between"><span>{t('delivery')}</span><span>{m(order.delivery_fee, cur)}</span></p>
                <p className="flex justify-between font-semibold"><span>{t('total')}</span><span>{m(order.total, cur)}</span></p>
                <p className="flex justify-between text-muted"><span>{t('sec_payment')}</span><span>{t(order.payment_method === 'cod' ? 'pay_cod' : 'pay_sham')}</span></p>
              </div>
              <button onClick={back} className="underline">{t('track_other')}</button>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

const MAX_IMGS = 6;
const GARMENTS = ['hoodie', 'pants', 'other'];
const CP_SIZES = ['S', 'M', 'L', 'XL', '2XL'];
const WA_PATH = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z';

const PrintIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 3 3 6l2.5 4L8 9v12h8V9l2.5 1L21 6l-5-3a4 4 0 0 1-8 0Z" />
  </svg>
);

function CustomPrint({ open, onClose }) {
  const { t, lang } = useLang();
  const blank = { type: 'hoodie', size: 'M', color: '', name: '', phone: '', note: '' };
  const [f, setF] = useState(blank);
  const [imgs, setImgs] = useState([]);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(null);
  const imgsRef = useRef([]);
  imgsRef.current = imgs;
  useEffect(() => () => imgsRef.current.forEach((x) => URL.revokeObjectURL(x.url)), []);

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const close = () => { setDone(null); setErr(''); onClose(); };
  const addFiles = (e) => {
    const picked = Array.from(e.target.files || []).filter((x) => x.type.startsWith('image/'));
    const take = picked.slice(0, Math.max(0, MAX_IMGS - imgs.length));
    setImgs([...imgs, ...take.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
    setFileKey((k) => k + 1);
  };
  const removeImg = (i) => { URL.revokeObjectURL(imgs[i].url); setImgs(imgs.filter((_, n) => n !== i)); };

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (!f.color.trim()) return setErr(t('cp_err_color'));
    if (imgs.length === 0) return setErr(t('cp_err_images'));
    if (f.note.trim().length < 5) return setErr(t('cp_err_placement'));
    setBusy(true);
    try {
      const id = crypto.randomUUID();
      const urls = [];
      for (let i = 0; i < imgs.length; i += 1) {
        const blob = await shrink(imgs[i].file, 1600);
        const path = `${id}-${i + 1}.${blob.type.split('/')[1] || 'jpg'}`;
        const up = await supabase.storage.from('custom-designs').upload(path, blob, { contentType: blob.type });
        if (up.error) { console.error('Design upload failed:', up.error); return setErr(t('err_upload')); }
        urls.push(supabase.storage.from('custom-designs').getPublicUrl(path).data.publicUrl);
      }
      const { error } = await supabase.from('custom_requests').insert({
        id, customer_name: f.name.trim(), phone: f.phone.trim(), garment_type: f.type, garment_color: f.color.trim(),
        size: f.size, placement_description: f.note.trim(), image_urls: urls, status: 'pending',
      });
      if (error) {
        console.error('Custom request insert failed:', { message: error.message, details: error.details, hint: error.hint, code: error.code });
        return setErr(t('cp_err'));
      }
      imgs.forEach((x) => URL.revokeObjectURL(x.url));
      setImgs([]);
      setDone({ id, phone: f.phone.trim() });
      setF(blank);
    } catch (e2) {
      console.error('Custom request crashed:', e2);
      setErr(t('cp_err'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`fixed inset-0 z-50 transition-[visibility] duration-300 ${open ? 'visible' : 'invisible'}`}>
      <div onClick={close} className={`absolute inset-0 bg-black/70 transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`} />
      <aside role="dialog" aria-modal="true" aria-label={t('cp_title')}
        className={`absolute end-0 top-0 flex h-full w-full max-w-md flex-col border-s border-white/10 bg-base shadow-2xl shadow-black transition-transform duration-300 ${open ? 'translate-x-0' : 'ltr:translate-x-full rtl:-translate-x-full'}`}>
        <div className="flex items-center justify-between border-b border-white/10 p-4">
          <h2 className="font-display text-xl font-extrabold">{t('cp_title')}</h2>
          <button onClick={close} aria-label={t('close')} className="rounded-full px-3 py-1 text-2xl leading-none transition hover:bg-white/10">×</button>
        </div>

        {done ? (
          <div className="space-y-4 overflow-y-auto p-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600 text-2xl shadow-glow" aria-hidden="true">✓</div>
            <h3 className="font-display text-2xl font-extrabold">{t('cp_done_title')}</h3>
            <p className="font-mono text-xl" dir="ltr">#{done.id.slice(0, 8).toUpperCase()}</p>
            <p>{t('cp_done', { phone: done.phone })}</p>
            <button onClick={close} className="btn w-full">{t('keep')}</button>
          </div>
        ) : (
          <>
            <form id="custom-print" onSubmit={submit} className="flex-1 space-y-5 overflow-y-auto p-4">
              <p className="text-muted">{t('cp_hint')}</p>

              <fieldset>
                <legend className="mb-2 font-semibold">{t('cp_garment')}</legend>
                <div className="flex flex-wrap gap-2">
                  {GARMENTS.map((g) => <button type="button" key={g} onClick={() => setF({ ...f, type: g })} aria-pressed={f.type === g} className="pill">{t(`gt_${g}`)}</button>)}
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-2 font-semibold">{t('filter_size')}</legend>
                <div className="flex flex-wrap gap-2">
                  {CP_SIZES.map((s) => <button type="button" key={s} onClick={() => setF({ ...f, size: s })} aria-pressed={f.size === s} className="pill">{s}</button>)}
                </div>
              </fieldset>

              <fieldset className="space-y-2">
                <legend className="mb-2 font-semibold">{t('cp_color')} <span className="text-red-400">*</span></legend>
                <input className="field" required placeholder={t('cp_color_ph')} value={f.color} onChange={set('color')} />
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_COLORS.map((c) => (
                    <button type="button" key={c.hex} onClick={() => setF({ ...f, color: colorName(c, lang) })} aria-pressed={f.color === colorName(c, lang)}
                      className="pill flex items-center gap-1.5 !min-w-0 !px-2.5 !py-1">
                      <span className="h-3.5 w-3.5 rounded-full border border-white/30" style={{ background: c.hex }} />{colorName(c, lang)}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="space-y-3">
                <input className="field" placeholder={t('name')} required value={f.name} onChange={set('name')} autoComplete="name" />
                <input className="field" type="tel" inputMode="tel" dir="ltr" style={{ textAlign: 'start' }} placeholder={t('phone')} required minLength={8}
                  value={f.phone} onChange={set('phone')} autoComplete="tel" />
              </fieldset>

              <fieldset className="space-y-2">
                <legend className="mb-2 font-semibold">{t('cp_images')} <span className="text-red-400">*</span></legend>
                <input key={fileKey} type="file" accept="image/*" multiple disabled={imgs.length >= MAX_IMGS} onChange={addFiles} className="block w-full text-sm" />
                <p className="text-xs text-muted">{t('cp_images_help', { n: MAX_IMGS })}</p>
                {imgs.length > 0 && (
                  <ul className="grid grid-cols-3 gap-2">
                    {imgs.map((x, i) => (
                      <li key={x.url} className="relative aspect-square overflow-hidden rounded-lg border border-white/15 bg-raised">
                        <img src={x.url} alt="" className="h-full w-full object-cover" />
                        <button type="button" onClick={() => removeImg(i)} aria-label={t('remove_photo')} className="absolute end-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-lg leading-none text-white">×</button>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>

              <label className="block space-y-2">
                <span className="font-semibold">{t('cp_placement')} <span className="text-red-400">*</span></span>
                <textarea className="field" rows={5} required minLength={5} placeholder={t('cp_placement_ph')} value={f.note} onChange={set('note')} />
              </label>
            </form>
            <div className="space-y-2 border-t border-white/10 bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {err && <p role="alert" className="text-red-400">{err}</p>}
              <button form="custom-print" disabled={busy} className="btn w-full">{busy ? t('cp_sending') : t('cp_submit')}</button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

export default function Storefront({ products, zones, payment, categories = [] }) {
  const { t, lang } = useLang();
  const m = (n, c) => money(n, c, lang);
  const waNum = cleanWa(payment?.whatsapp_number || process.env.NEXT_PUBLIC_WHATSAPP_NUMBER);
  const cname = (c) => c[`name_${lang}`] || c.name_ar || c.name_en;

  const [cart, setCart] = useState([]);
  const [open, setOpen] = useState(false);
  const [zoneId, setZoneId] = useState('');
  const [method, setMethod] = useState('');
  const [form, setForm] = useState({ name: '', phone: '', notes: '', ref: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(null);
  const [zoom, setZoom] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sizeF, setSizeF] = useState('');
  const [onlyStock, setOnlyStock] = useState(false);
  const [cat, setCat] = useState('');
  const [proof, setProof] = useState(null);
  const [proofKey, setProofKey] = useState(0);
  const [track, setTrack] = useState({ open: false, prefill: null });
  const [customOpen, setCustomOpen] = useState(false);
  const [cardColor, setCardColor] = useState({});
  const [copiedCode, setCopiedCode] = useState(false);

  const methods = [payment?.sham_cash_enabled && 'sham_cash', (payment ? payment.cod_enabled : true) && 'cod'].filter(Boolean);
  const active = methods.includes(method) ? method : methods.includes('cod') ? 'cod' : methods[0] || '';
  const zone = zones.find((z) => z.id === zoneId);
  const cur = cart[0]?.currency || 'SYP';
  const subtotal = cart.reduce((s, l) => s + l.price * l.qty, 0);
  const fee = zone ? Number(zone.fee) : 0;
  const total = subtotal + fee;
  const count = cart.reduce((s, l) => s + l.qty, 0);
  const shown = products.filter((p) => (!onlyStock || p.in_stock) && (!sizeF || p.sizes.includes(sizeF)) && (!cat || p.category_id === cat));
  const note = payment?.[`sham_cash_note_${lang}`] || payment?.[`sham_cash_note_${lang === 'ar' ? 'en' : 'ar'}`];
  const acct = payment?.sham_cash_account;
  const qr = payment?.sham_cash_qr_url;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const upd = (i, patch) => setCart((c) => c.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const del = (i) => setCart((c) => c.filter((_, n) => n !== i));

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { setZoom(false); setOpen(false); setTrack((x) => ({ ...x, open: false })); setCustomOpen(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open || track.open || customOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open, track.open, customOpen]);

  const proofUrl = useMemo(() => (proof ? URL.createObjectURL(proof) : null), [proof]);
  useEffect(() => () => { if (proofUrl) URL.revokeObjectURL(proofUrl); }, [proofUrl]);
  const clearProof = () => { setProof(null); setProofKey((n) => n + 1); };
  const openTrack = (prefill = null) => setTrack({ open: true, prefill });
  const copyCode = (code) =>
    navigator.clipboard?.writeText(code).then(() => { setCopiedCode(true); setTimeout(() => setCopiedCode(false), 1800); });

  // Count one visit per browser session (refreshing does not add more).
  useEffect(() => {
    try {
      if (sessionStorage.getItem('vibe-visit')) return;
      sessionStorage.setItem('vibe-visit', '1');
      supabase.rpc('track_visit').then(({ error }) => { if (error) console.error('Visit tracking failed:', error); });
    } catch {}
  }, []);

  const add = (p) => {
    const colors = Array.isArray(p.colors) ? p.colors : [];
    const color = cardColor[p.id] || (colors.length === 1 ? colors[0] : null);
    setCart((c) => {
      const i = c.findIndex((l) => l.id === p.id && !l.size && l.color?.hex === color?.hex);
      if (i >= 0) return c.map((l, n) => (n === i ? { ...l, qty: Math.min(10, l.qty + 1) } : l));
      return [...c, { id: p.id, name: p.name, price: Number(p.price), currency: p.currency,
        image_url: p.image_url, sizes: p.sizes, size: p.sizes.length === 1 ? p.sizes[0] : '', colors, color, qty: 1 }];
    });
    setDone(null);
    setOpen(true);
  };

  const copyAcct = () =>
    navigator.clipboard?.writeText(acct).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); });

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (!active) return setErr(t('no_pay'));
    if (cart.some((l) => !l.size)) return setErr(t('err_size'));
    if (cart.some((l) => l.colors?.length && !l.color)) return setErr(t('err_color'));
    if (!zone) return setErr(t('err_city'));
    if (!proof) return setErr(t(active === 'cod' ? 'err_proof_id' : 'err_proof_sham'));
    setBusy(true);
    try {
      const id = crypto.randomUUID();
      const blob = await shrink(proof, 1600);
      const proof_url = `${id}.${blob.type.split('/')[1] || 'jpg'}`;
      const up = await supabase.storage.from('order-proofs').upload(proof_url, blob, { contentType: blob.type });
      if (up.error) {
        console.error('Proof upload failed:', { message: up.error.message, error: up.error });
        return setErr(t('err_upload'));
      }
      const items = cart.map((l) => ({ id: l.id, name: l.name, size: l.size, qty: l.qty, price: l.price, currency: l.currency, color: l.color || null }));
      const { error } = await supabase.from('orders').insert({
        id,
        customer_name: form.name.trim(),
        phone: form.phone.trim(),
        delivery_zone: zone.city_name,
        address: form.notes.trim(),
        payment_method: active,
        payment_reference: active === 'sham_cash' ? form.ref.trim() || null : null,
        proof_url,
        items,
        items_total: subtotal,
        delivery_fee: fee,
        total,
        status: 'pending',
      });
      if (error) {
        console.error('Order insert failed:', { message: error.message, details: error.details, hint: error.hint, code: error.code });
        const msg = error.message || '';
        return setErr(msg.includes('Invalid items') ? t('err_sold')
          : msg.includes('Payment method') ? t('err_pay')
          : msg.includes('Proof') ? t('err_proof') : t('err_generic'));
      }
      setDone({ id, items, fee, cur, total, city: zone.city_name, method: active, phone: form.phone.trim() });
      remember(id, form.phone.trim());
      setCart([]);
      clearProof();
    } catch (e2) {
      console.error('Order submit crashed:', e2);
      setErr(t('err_generic'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-base/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 md:px-8 md:py-4">
          <Logo />
          <div className="flex items-center gap-2">
            <LangSwitch />
            <button onClick={() => openTrack()} className="btn-ghost hidden !rounded-full !py-2 sm:inline-flex sm:gap-2"><TrackIcon />{t('track_btn')}</button>
            <button onClick={() => setOpen(true)} aria-label={t('cart')}
              className="relative flex h-11 min-w-11 items-center justify-center gap-2 rounded-full bg-red-600 font-semibold text-white transition hover:bg-red-500 hover:shadow-glow md:px-5">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 7h12l-1 13H7L6 7Z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>
              <span className="hidden md:inline">{t('cart')}</span>
              {count > 0 && <span className="absolute -end-1 -top-1 rounded-full bg-white px-1.5 py-0.5 text-xs font-bold text-red-700 md:static md:px-2">{count}</span>}
            </button>
          </div>
        </div>
        <button onClick={() => openTrack()} className="flex w-full items-center justify-center gap-2 border-t border-white/10 py-2 text-sm font-semibold text-muted transition hover:text-fg sm:hidden"><TrackIcon />{t('track_btn')}</button>
      </header>

      <section className="mx-auto max-w-7xl px-4 pb-6 pt-10 md:px-8 md:pt-20">
        <h1 className="max-w-4xl font-display text-[2.6rem] font-extrabold leading-[1.15] md:text-7xl md:leading-[1.1]">{t('hero_title')}</h1>
        <p className="mt-5 max-w-xl text-lg text-muted">{t('hero_sub')}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <a href="#shop" className="btn">{t('hero_cta')}</a>
          <button onClick={() => setCustomOpen(true)}
            className="btn-ghost gap-2 !border-red-500 !px-5 !py-3 !text-red-400 hover:!bg-red-600 hover:!text-white"><PrintIcon />{t('custom_cta')}</button>
        </div>
        <dl className="card mt-10 grid sm:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="border-t border-white/10 p-4 first:border-t-0 sm:border-t-0 sm:border-s sm:first:border-s-0">
              <dt className="font-semibold">{t(`perk${n}_t`)}</dt>
              <dd className="mt-1 text-sm text-muted">{t(`perk${n}_d`)}</dd>
            </div>
          ))}
        </dl>
      </section>

      {categories.length > 0 && (
        <nav id="shop" aria-label={t('categories')} className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-8 md:px-8">
          <ul className="flex gap-3 overflow-x-auto pb-2">
            {[{ id: '', all: true }, ...categories].map((c) => (
              <li key={c.id || 'all'} className="shrink-0">
                <button onClick={() => setCat(c.id)} aria-pressed={cat === c.id}
                  className={`group flex w-24 flex-col items-center gap-2 rounded-xl border p-2 transition md:w-32 ${cat === c.id ? 'border-red-500 bg-surface shadow-lift' : 'border-white/10 bg-surface hover:border-white/30'}`}>
                  <span className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg bg-raised">
                    {c.all ? <span className="px-1 text-center font-display text-lg font-extrabold">{t('filter_all')}</span>
                      : c.image_url ? <img src={c.image_url} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                      : <span className="font-display text-3xl font-extrabold text-red-500">{cname(c).slice(0, 1)}</span>}
                  </span>
                  {!c.all && <span className="line-clamp-2 text-center text-xs font-semibold md:text-sm">{cname(c)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div id={categories.length ? undefined : 'shop'} className="mx-auto flex max-w-7xl scroll-mt-20 flex-wrap items-center gap-2 px-4 pb-4 pt-8 md:px-8">
        <span className="me-1 text-sm font-semibold text-muted">{t('filter_size')}</span>
        {['', ...SIZES].map((s) => (
          <button key={s || 'all'} className="pill" aria-pressed={sizeF === s} onClick={() => setSizeF(s)}>{s || t('filter_all')}</button>
        ))}
        <span className="flex-1" />
        <button className="pill" aria-pressed={onlyStock} onClick={() => setOnlyStock((v) => !v)}>{t('filter_stock')}</button>
      </div>

      {products.length === 0 && <p className="mx-auto max-w-7xl px-4 pb-16 md:px-8">{t('empty_shop')}</p>}
      {products.length > 0 && shown.length === 0 && <p className="mx-auto max-w-7xl px-4 pb-16 md:px-8">{t('no_match')}</p>}
      <main className="mx-auto grid max-w-7xl grid-cols-2 gap-3 px-4 pb-28 md:grid-cols-3 md:gap-5 md:px-8 md:pb-20 lg:grid-cols-4">
        {shown.map((p) => (
          <article key={p.id} className="group card flex flex-col overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
            <div className="relative aspect-[4/5] overflow-hidden bg-raised">
              {p.image_url && (
                <img src={p.image_url} alt={p.name} loading="lazy"
                  className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${p.in_stock ? '' : 'opacity-55 grayscale'}`} />
              )}
              {!p.in_stock && (
                <span className="absolute start-2 top-2 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white">{t('sold_out')}</span>
              )}
            </div>
            <div className="flex flex-1 flex-col gap-2.5 p-3.5">
              <h2 className="line-clamp-2 font-semibold leading-snug">{p.name}</h2>
              <p className="font-display text-lg font-bold">{m(p.price, p.currency)}</p>
              <ul aria-label={t('sizes')} className="flex flex-wrap gap-1">
                {p.sizes.map((s) => <li key={s} className="rounded border border-white/15 px-1.5 py-0.5 text-xs font-semibold">{s}</li>)}
              </ul>
              {Array.isArray(p.colors) && p.colors.length > 0 && (
                <div role="group" aria-label={t('color_label')} className="flex flex-wrap gap-1.5">
                  {p.colors.map((c) => (
                    <button type="button" key={c.hex} title={colorName(c, lang)} aria-pressed={cardColor[p.id]?.hex === c.hex}
                      onClick={() => setCardColor((x) => ({ ...x, [p.id]: x[p.id]?.hex === c.hex ? null : c }))}
                      className="pill flex items-center gap-1.5 !min-w-0 !px-2 !py-0.5 text-xs">
                      <span className="h-3.5 w-3.5 rounded-full border border-white/30" style={{ background: c.hex }} />{colorName(c, lang)}
                    </button>
                  ))}
                </div>
              )}
              <button onClick={() => add(p)} disabled={!p.in_stock} className="btn mt-auto">
                {p.in_stock ? t('add') : t('sold_out')}
              </button>
            </div>
          </article>
        ))}
      </main>

      {count > 0 && !open && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-surface/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
          <button onClick={() => setOpen(true)} className="btn w-full justify-between">
            <span>{t('view_cart')} ({count})</span><span>{m(subtotal, cur)}</span>
          </button>
        </div>
      )}

      {waNum && (
        <a href={`https://wa.me/${waNum}`} target="_blank" rel="noopener noreferrer" aria-label={t('wa_support')} title={t('wa_support')}
          className={`fixed left-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-black/50 transition hover:scale-105 ${count > 0 && !open ? 'bottom-24 md:bottom-5' : 'bottom-5'}`}>
          <svg viewBox="0 0 24 24" className="h-8 w-8" fill="currentColor" aria-hidden="true"><path d={WA_PATH} /></svg>
        </a>
      )}

      <div className={`fixed inset-0 z-40 transition-[visibility] duration-300 ${open ? 'visible' : 'invisible'}`}>
        <div onClick={() => setOpen(false)} className={`absolute inset-0 bg-black/70 transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`} />
        <aside role="dialog" aria-modal="true" aria-label={t('cart_title')}
          className={`absolute end-0 top-0 flex h-full w-full max-w-md flex-col border-s border-white/10 bg-base shadow-2xl shadow-black transition-transform duration-300 ${open ? 'translate-x-0' : 'ltr:translate-x-full rtl:-translate-x-full'}`}>
          <div className="flex items-center justify-between border-b border-white/10 p-4">
            <h2 className="font-display text-xl font-extrabold">{t('cart_title')}</h2>
            <button onClick={() => setOpen(false)} aria-label={t('close')} className="rounded-full px-3 py-1 text-2xl leading-none transition hover:bg-white/10">×</button>
          </div>

          {done ? (
            <div className="space-y-4 overflow-y-auto p-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600 text-2xl shadow-glow" aria-hidden="true">✓</div>
              <h3 className="font-display text-2xl font-extrabold">{t('done_title')}</h3>
              <div>
                <p className="text-sm text-muted">{t('order_no')}</p>
                <div className="flex items-center gap-3">
                  <p className="font-mono text-2xl" dir="ltr">#{shortId(done.id)}</p>
                  <button type="button" onClick={() => copyCode(shortId(done.id))} className="btn-ghost !px-3 !py-1.5 text-sm">{copiedCode ? t('copied') : t('copy')}</button>
                </div>
                <p className="mt-1 text-xs text-muted">{t('track_keep')}</p>
              </div>
              <p>{t(done.method === 'cod' ? 'done_note_cod' : 'done_note_sham', { phone: done.phone })}</p>
              <div className="card space-y-2 p-3.5 text-sm">
                {done.items.map((i, k) => <p key={k}>{itemLabel(t, lang, i)}</p>)}
                <p className="flex justify-between border-t border-white/10 pt-2"><span>{t('delivery')} ({done.city})</span><span>{m(done.fee, done.cur)}</span></p>
                <p className="flex justify-between font-semibold"><span>{t('total')}</span><span>{m(done.total, done.cur)}</span></p>
                <p className="flex justify-between text-muted"><span>{t('sec_payment')}</span><span>{t(done.method === 'cod' ? 'pay_cod' : 'pay_sham')}</span></p>
                <p className="flex items-center justify-between text-muted"><span>{t('status')}</span><span className="rounded-full border border-red-500/40 px-2.5 py-0.5 text-red-400">{t('st_pending')}</span></p>
              </div>
              <button onClick={() => { const p = { id: done.id, phone: done.phone }; setDone(null); setOpen(false); openTrack(p); }} className="btn w-full">{t('track_btn')}</button>
              <button onClick={() => { setDone(null); setOpen(false); }} className="btn-ghost w-full">{t('keep')}</button>
            </div>
          ) : cart.length === 0 ? (
            <p className="p-4">{t('cart_empty')}</p>
          ) : (
            <>
              <form id="checkout" onSubmit={submit} className="flex-1 space-y-5 overflow-y-auto p-4">
                <div className="space-y-3">
                  {cart.map((l, i) => (
                    <div key={i} className="card flex gap-3 p-2.5">
                      {l.image_url && <img src={l.image_url} alt="" className="h-24 w-20 rounded-lg object-cover" />}
                      <div className="flex-1 text-sm">
                        <div className="flex justify-between gap-2">
                          <b>{l.name}</b>
                          <button type="button" onClick={() => del(i)} aria-label={t('remove', { name: l.name })} className="px-1 text-xl leading-none">×</button>
                        </div>
                        <div className="my-2 flex flex-wrap gap-1.5">
                          {l.sizes.map((s) => (
                            <button type="button" key={s} onClick={() => upd(i, { size: s })} aria-pressed={l.size === s} className="pill !px-3 !py-1">{s}</button>
                          ))}
                        </div>
                        {!l.size && <p className="text-red-400">{t('pick_size')}</p>}
                        {l.colors?.length > 0 && (
                          <>
                            <div role="group" aria-label={t('color_label')} className="my-2 flex flex-wrap gap-1.5">
                              {l.colors.map((c) => (
                                <button type="button" key={c.hex} onClick={() => upd(i, { color: c })} aria-pressed={l.color?.hex === c.hex}
                                  className="pill flex items-center gap-1.5 !min-w-0 !px-2.5 !py-1">
                                  <span className="h-3.5 w-3.5 rounded-full border border-white/30" style={{ background: c.hex }} />{colorName(c, lang)}
                                </button>
                              ))}
                            </div>
                            {!l.color && <p className="text-red-400">{t('pick_color')}</p>}
                          </>
                        )}
                        <div className="mt-1 flex items-center justify-between">
                          <span className="flex items-center gap-2">
                            <button type="button" aria-label={t('fewer')} onClick={() => upd(i, { qty: Math.max(1, l.qty - 1) })} className="btn-ghost !px-2.5 !py-0.5">−</button>
                            <span className="w-5 text-center">{l.qty}</span>
                            <button type="button" aria-label={t('more')} onClick={() => upd(i, { qty: Math.min(10, l.qty + 1) })} className="btn-ghost !px-2.5 !py-0.5">+</button>
                          </span>
                          <b>{m(l.price * l.qty, l.currency)}</b>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <fieldset className="space-y-3">
                  <legend className="mb-3 font-display font-extrabold">{t('sec_delivery')}</legend>
                  <input className="field" placeholder={t('name')} required value={form.name} onChange={set('name')} autoComplete="name" />
                  <input className="field" placeholder={t('phone')} type="tel" inputMode="tel" required minLength={8} dir="ltr"
                    style={{ textAlign: 'start' }} value={form.phone} onChange={set('phone')} autoComplete="tel" />
                  <select className="field" required value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
                    <option value="">{t('city_ph')}</option>
                    {zones.map((z) => <option key={z.id} value={z.id}>{z.city_name} ({m(z.fee, cur)})</option>)}
                  </select>
                  <textarea className="field" rows={3} required placeholder={t('address')} value={form.notes} onChange={set('notes')} />
                </fieldset>

                <fieldset className="space-y-3">
                  <legend className="mb-3 font-display font-extrabold">{t('sec_payment')}</legend>
                  {methods.length === 0 && <p>{t('no_pay')}</p>}
                  {methods.map((k) => (
                    <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${active === k ? 'border-red-600 bg-surface shadow-lift' : 'border-white/15 hover:border-white/40'}`}>
                      <input type="radio" name="pay" value={k} checked={active === k} onChange={() => { setMethod(k); clearProof(); }} className="mt-1 h-4 w-4 accent-red-600" />
                      <span>
                        <b className="block">{t(k === 'cod' ? 'pay_cod' : 'pay_sham')}</b>
                        <span className="text-sm text-muted">{t(k === 'cod' ? 'pay_cod_d' : 'pay_sham_d')}</span>
                      </span>
                    </label>
                  ))}

                  {active === 'sham_cash' && (
                    <div className="space-y-3 rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-sm">
                      <p>{t('sham_steps')}</p>
                      {acct && (
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-surface p-2.5">
                          <div className="min-w-0">
                            <p className="text-xs text-muted">{t('account')}</p>
                            <p dir="ltr" className="truncate text-start font-mono text-base">{acct}</p>
                          </div>
                          <button type="button" onClick={copyAcct} className="btn-ghost shrink-0 !py-1.5 text-sm">{copied ? t('copied') : t('copy')}</button>
                        </div>
                      )}
                      {qr && (
                        <button type="button" onClick={() => setZoom(true)} aria-label={t('enlarge')}
                          className="relative mx-auto block w-40 overflow-hidden rounded-lg border border-white/10 bg-white p-2">
                          <img src={qr} alt={t('qr_alt')} className="w-full" />
                          <span className="absolute inset-x-0 bottom-0 bg-black/80 py-1 text-center text-xs text-white">{t('enlarge')}</span>
                        </button>
                      )}
                      {note && <p className="whitespace-pre-line text-muted">{note}</p>}
                      <input className="field font-mono" dir="ltr" style={{ textAlign: 'start' }} placeholder={t('ref_label')} value={form.ref} onChange={set('ref')} />
                      <p className="font-semibold">{t('send_exact', { total: m(total, cur) })}</p>
                    </div>
                  )}
                  {active === 'cod' && (
                    <p className="rounded-xl border border-white/10 bg-surface p-3 text-sm">{t('cod_note', { total: m(total, cur) })}</p>
                  )}

                  {active && (
                    <div className="space-y-2 rounded-xl border border-white/15 bg-raised p-3 text-sm">
                      <p className="font-semibold">{t(active === 'cod' ? 'proof_id_title' : 'proof_sham_title')} <span className="text-red-400">*</span></p>
                      <p className="text-muted">{t(active === 'cod' ? 'proof_id_help' : 'proof_sham_help')}</p>
                      <input key={proofKey} type="file" accept="image/*" required className="block w-full text-sm"
                        onChange={(e) => setProof(e.target.files?.[0] || null)} />
                      {proofUrl && (
                        <div className="flex items-center gap-3">
                          <img src={proofUrl} alt="" className="h-20 w-20 rounded-lg border border-white/15 object-cover" />
                          <button type="button" onClick={clearProof} className="underline">{t('remove_photo')}</button>
                        </div>
                      )}
                      <p className="text-xs text-muted">{t('proof_private')}</p>
                    </div>
                  )}
                </fieldset>
              </form>

              <div className="space-y-1 border-t border-white/10 bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <p className="flex justify-between"><span>{t('items')}</span><span>{m(subtotal, cur)}</span></p>
                <p className="flex justify-between"><span>{t('delivery')}</span><span>{zone ? m(fee, cur) : t('pick_city')}</span></p>
                <p className="flex justify-between font-display text-xl font-extrabold"><span>{t('total')}</span><span>{m(total, cur)}</span></p>
                {err && <p role="alert" className="text-red-400">{err}</p>}
                <button form="checkout" disabled={busy || !active} className="btn mt-2 w-full">{busy ? t('placing') : t('place_order')}</button>
              </div>
            </>
          )}
        </aside>
      </div>

      <CustomPrint open={customOpen} onClose={() => setCustomOpen(false)} />
      <Tracker open={track.open} prefill={track.prefill} onClose={() => setTrack((x) => ({ ...x, open: false }))} />

      {zoom && qr && (
        <div onClick={() => setZoom(false)} role="dialog" aria-modal="true" aria-label={t('qr_alt')}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-6">
          <img src={qr} alt={t('qr_alt')} className="max-h-[80vh] max-w-full rounded-xl bg-white p-3" />
          <button onClick={() => setZoom(false)} aria-label={t('close')} className="absolute end-4 top-4 rounded-full bg-white px-4 py-2 text-2xl leading-none text-black">×</button>
        </div>
      )}
    </>
  );
}
