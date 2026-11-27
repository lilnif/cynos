'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { money } from '@/lib/i18n';
import { LangSwitch, useLang } from '@/components/LangProvider';
import Logo from '@/components/Logo';

const SIZES = ['S', 'M', 'L', 'XL', '2XL'];
const WA = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;

export default function Storefront({ products, zones, payment }) {
  const { t, lang } = useLang();
  const m = (n, c) => money(n, c, lang);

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

  const methods = [payment?.sham_cash_enabled && 'sham_cash', (payment ? payment.cod_enabled : true) && 'cod'].filter(Boolean);
  const active = methods.includes(method) ? method : methods.includes('cod') ? 'cod' : methods[0] || '';
  const zone = zones.find((z) => z.id === zoneId);
  const cur = cart[0]?.currency || 'SYP';
  const subtotal = cart.reduce((s, l) => s + l.price * l.qty, 0);
  const fee = zone ? Number(zone.fee) : 0;
  const total = subtotal + fee;
  const count = cart.reduce((s, l) => s + l.qty, 0);
  const shown = products.filter((p) => (!onlyStock || p.in_stock) && (!sizeF || p.sizes.includes(sizeF)));
  const note = payment?.[`sham_cash_note_${lang}`] || payment?.[`sham_cash_note_${lang === 'ar' ? 'en' : 'ar'}`];
  const acct = payment?.sham_cash_account;
  const qr = payment?.sham_cash_qr_url;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const upd = (i, patch) => setCart((c) => c.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const del = (i) => setCart((c) => c.filter((_, n) => n !== i));

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { setZoom(false); setOpen(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  const add = (p) => {
    setCart((c) => {
      const i = c.findIndex((l) => l.id === p.id && !l.size);
      if (i >= 0) return c.map((l, n) => (n === i ? { ...l, qty: Math.min(10, l.qty + 1) } : l));
      return [...c, { id: p.id, name: p.name, price: Number(p.price), currency: p.currency,
        image_url: p.image_url, sizes: p.sizes, size: p.sizes.length === 1 ? p.sizes[0] : '', qty: 1 }];
    });
    setDone(null);
    setOpen(true);
  };

  const copyAcct = () =>
    navigator.clipboard?.writeText(acct).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); });

  const waLink = (o) => {
    const ref = `#${o.id.slice(0, 8).toUpperCase()}`;
    const lines = [
      t('wa_hello', { ref }),
      ...o.items.map((i) => t('wa_item', i)),
      t('wa_delivery', { city: o.city, fee: m(o.fee, o.cur) }),
      t('wa_total', { total: m(o.total, o.cur) }),
      t('wa_pay', { method: t(o.method === 'cod' ? 'pay_cod' : 'pay_sham') }),
      o.method === 'sham_cash' && o.ref && t('wa_ref', { v: o.ref }),
      t('wa_name', { v: o.name }), t('wa_phone', { v: o.phone }), t('wa_addr', { v: o.notes }),
    ].filter(Boolean);
    return `https://wa.me/${WA}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (!active) return setErr(t('no_pay'));
    if (cart.some((l) => !l.size)) return setErr(t('err_size'));
    if (!zone) return setErr(t('err_city'));
    setBusy(true);
    const id = crypto.randomUUID();
    const items = cart.map((l) => ({ id: l.id, name: l.name, size: l.size, qty: l.qty, price: l.price, currency: l.currency }));
    const { error } = await supabase.from('orders').insert({
      id, customer_name: form.name.trim(), phone: form.phone.trim(), city: zone.city_name,
      address_notes: form.notes.trim(), items, delivery_fee: fee, total_price: total,
      payment_method: active, payment_reference: active === 'sham_cash' ? form.ref.trim() || null : null,
    });
    setBusy(false);
    if (error) {
      return setErr(error.message.includes('Invalid items') ? t('err_sold')
        : error.message.includes('Payment method') ? t('err_pay') : t('err_generic'));
    }
    setDone({ id, items, fee, cur, total, city: zone.city_name, method: active, ...form });
    setCart([]);
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-base/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 md:px-8 md:py-4">
          <Logo />
          <div className="flex items-center gap-2">
            <LangSwitch />
            <button onClick={() => setOpen(true)} aria-label={t('cart')}
              className="relative flex h-11 min-w-11 items-center justify-center gap-2 rounded-full bg-red-600 font-semibold text-white transition hover:bg-red-500 hover:shadow-glow md:px-5">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 7h12l-1 13H7L6 7Z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>
              <span className="hidden md:inline">{t('cart')}</span>
              {count > 0 && <span className="absolute -end-1 -top-1 rounded-full bg-white px-1.5 py-0.5 text-xs font-bold text-red-700 md:static md:px-2">{count}</span>}
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-4 pb-6 pt-10 md:px-8 md:pt-20">
        <h1 className="max-w-4xl font-display text-[2.6rem] font-extrabold leading-[1.15] md:text-7xl md:leading-[1.1]">{t('hero_title')}</h1>
        <p className="mt-5 max-w-xl text-lg text-muted">{t('hero_sub')}</p>
        <a href="#shop" className="btn mt-7">{t('hero_cta')}</a>
        <dl className="card mt-10 grid sm:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="border-t border-white/10 p-4 first:border-t-0 sm:border-t-0 sm:border-s sm:first:border-s-0">
              <dt className="font-semibold">{t(`perk${n}_t`)}</dt>
              <dd className="mt-1 text-sm text-muted">{t(`perk${n}_d`)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div id="shop" className="mx-auto flex max-w-7xl scroll-mt-20 flex-wrap items-center gap-2 px-4 pb-4 pt-8 md:px-8">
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
              <h3 className="font-display text-2xl font-extrabold">{t('done_title')}</h3>
              <p className="font-mono text-sm" dir="ltr">#{done.id.slice(0, 8).toUpperCase()}</p>
              <p>{t(done.method === 'cod' ? 'done_cod' : 'done_sham', { ref: `#${done.id.slice(0, 8).toUpperCase()}`, total: m(done.total, done.cur) })}</p>
              <a href={waLink(done)} target="_blank" rel="noopener noreferrer"
                className="block rounded-lg bg-[#25D366] py-3 text-center font-semibold text-black transition hover:brightness-95">{t('wa_btn')}</a>
              <button onClick={() => { setDone(null); setOpen(false); }} className="underline">{t('keep')}</button>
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
                      <input type="radio" name="pay" value={k} checked={active === k} onChange={() => setMethod(k)} className="mt-1 h-4 w-4 accent-red-600" />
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
