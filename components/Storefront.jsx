'use client';
import { useState } from 'react';
import { supabase, fmt } from '@/lib/supabase';

const WA = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;
const field = 'w-full border-2 border-ink bg-paper px-3 py-3 text-base outline-none focus:border-cobalt';

const waLink = (o) =>
  `https://wa.me/${WA}?text=${encodeURIComponent(
    [
      `Hi Vibe Store! I just placed order #${o.id.slice(0, 8).toUpperCase()}`,
      ...o.items.map((i) => `- ${i.name}, size ${i.size}, qty ${i.qty}`),
      `Delivery to ${o.city}: ${fmt(o.fee, o.cur)}`,
      `Total (cash on delivery): ${fmt(o.total, o.cur)}`,
      `Name: ${o.name}`,
      `Phone: ${o.phone}`,
      `Address: ${o.notes}`,
    ].join('\n')
  )}`;

export default function Storefront({ products, zones }) {
  const [cart, setCart] = useState([]);
  const [open, setOpen] = useState(false);
  const [zoneId, setZoneId] = useState('');
  const [form, setForm] = useState({ name: '', phone: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(null);

  const zone = zones.find((z) => z.id === zoneId);
  const cur = cart[0]?.currency || 'SYP';
  const subtotal = cart.reduce((s, l) => s + l.price * l.qty, 0);
  const fee = zone ? Number(zone.fee) : 0;
  const count = cart.reduce((s, l) => s + l.qty, 0);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const upd = (i, patch) => setCart((c) => c.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const del = (i) => setCart((c) => c.filter((_, n) => n !== i));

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

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (cart.some((l) => !l.size)) return setErr('Pick a size for every item.');
    if (!zone) return setErr('Choose your city.');
    setBusy(true);
    const id = crypto.randomUUID();
    const items = cart.map((l) => ({ id: l.id, name: l.name, size: l.size, qty: l.qty, price: l.price, currency: l.currency }));
    const { error } = await supabase.from('orders').insert({
      id, customer_name: form.name.trim(), phone: form.phone.trim(), city: zone.city_name,
      address_notes: form.notes.trim(), items, delivery_fee: fee, total_price: subtotal + fee,
    });
    setBusy(false);
    if (error) {
      return setErr(error.message.includes('Invalid items')
        ? 'An item just sold out. Refresh the page and try again.'
        : 'Could not place your order. Check your connection and try again.');
    }
    setDone({ id, items, fee, cur, total: subtotal + fee, city: zone.city_name, ...form });
    setCart([]);
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b-2 border-ink bg-concrete px-4 py-3 md:px-8">
        <h1 className="font-display text-2xl">Vibe Store</h1>
        <button onClick={() => setOpen(true)} className="border-2 border-ink bg-ink px-4 py-2 font-semibold text-paper">
          Cart ({count})
        </button>
      </header>

      <section className="px-4 pb-8 pt-10 md:px-8 md:pt-16">
        <p className="max-w-4xl font-display text-5xl leading-[0.95] md:text-8xl">Streetwear made for Syrian streets.</p>
        <p className="mt-5 max-w-md text-lg">Pay in cash when your order arrives. Choose your city at checkout.</p>
      </section>

      {products.length === 0 && <p className="px-4 pb-16 md:px-8">The next drop is on its way. Check back soon.</p>}
      <main className="grid grid-cols-2 gap-3 px-4 pb-16 md:grid-cols-3 md:gap-4 md:px-8 lg:grid-cols-4">
        {products.map((p) => (
          <article key={p.id} className="flex flex-col border-2 border-ink bg-paper">
            <div className="relative aspect-[3/4] bg-concrete">
              {p.image_url && (
                <img src={p.image_url} alt={p.name} loading="lazy"
                  className={`h-full w-full object-cover ${p.in_stock ? '' : 'opacity-50 grayscale'}`} />
              )}
              {!p.in_stock && (
                <span className="absolute left-2 top-2 bg-ink px-2 py-1 text-sm font-semibold text-paper">Sold Out</span>
              )}
            </div>
            <div className="flex flex-1 flex-col gap-2 p-3">
              <h2 className="font-semibold leading-tight">{p.name}</h2>
              <p className="font-display">{fmt(p.price, p.currency)}</p>
              <div className="flex flex-wrap gap-1">
                {p.sizes.map((s) => <span key={s} className="border border-ink px-1.5 text-xs font-semibold">{s}</span>)}
              </div>
              <button onClick={() => add(p)} disabled={!p.in_stock}
                className="mt-auto bg-cobalt py-2.5 font-semibold text-paper disabled:bg-neutral-400">
                {p.in_stock ? 'Add to cart' : 'Sold out'}
              </button>
            </div>
          </article>
        ))}
      </main>

      <div className={`fixed inset-0 z-40 ${open ? '' : 'pointer-events-none'}`}>
        <div onClick={() => setOpen(false)}
          className={`absolute inset-0 bg-ink/50 transition-opacity ${open ? 'opacity-100' : 'opacity-0'}`} />
        <aside aria-hidden={!open}
          className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l-2 border-ink bg-concrete transition-transform duration-300 ${open ? 'translate-x-0' : 'translate-x-full'}`}>
          <div className="flex items-center justify-between border-b-2 border-ink p-4">
            <h2 className="font-display text-xl">Your cart</h2>
            <button onClick={() => setOpen(false)} aria-label="Close cart" className="px-2 text-3xl leading-none">×</button>
          </div>

          {done ? (
            <div className="space-y-4 overflow-y-auto p-4">
              <h3 className="font-display text-2xl">Order placed</h3>
              <p>Order #{done.id.slice(0, 8).toUpperCase()} is saved. Pay {fmt(done.total, done.cur)} in cash on delivery.
                Confirm on WhatsApp so we can start preparing it.</p>
              <a href={waLink(done)} target="_blank" rel="noopener noreferrer"
                className="block bg-[#25D366] py-3 text-center font-semibold text-ink">Confirm Order on WhatsApp</a>
              <button onClick={() => { setDone(null); setOpen(false); }} className="underline">Keep shopping</button>
            </div>
          ) : cart.length === 0 ? (
            <p className="p-4">Your cart is empty. Add something from the shop.</p>
          ) : (
            <>
              <form id="checkout" onSubmit={submit} className="flex-1 space-y-4 overflow-y-auto p-4">
                {cart.map((l, i) => (
                  <div key={i} className="flex gap-3 border-2 border-ink bg-paper p-2">
                    {l.image_url && <img src={l.image_url} alt="" className="h-24 w-20 object-cover" />}
                    <div className="flex-1 text-sm">
                      <div className="flex justify-between gap-2">
                        <b>{l.name}</b>
                        <button type="button" onClick={() => del(i)} aria-label={`Remove ${l.name}`} className="px-1 text-xl leading-none">×</button>
                      </div>
                      <div className="my-1.5 flex flex-wrap gap-1.5">
                        {l.sizes.map((s) => (
                          <button type="button" key={s} onClick={() => upd(i, { size: s })} aria-pressed={l.size === s}
                            className={`min-w-10 border-2 border-ink px-2 py-1 font-semibold ${l.size === s ? 'bg-ink text-paper' : ''}`}>{s}</button>
                        ))}
                      </div>
                      {!l.size && <p className="text-cobalt">Pick a size</p>}
                      <div className="mt-1 flex items-center justify-between">
                        <span className="flex items-center gap-2">
                          <button type="button" aria-label="Fewer" onClick={() => upd(i, { qty: Math.max(1, l.qty - 1) })} className="border-2 border-ink px-2">−</button>
                          {l.qty}
                          <button type="button" aria-label="More" onClick={() => upd(i, { qty: Math.min(10, l.qty + 1) })} className="border-2 border-ink px-2">+</button>
                        </span>
                        <b>{fmt(l.price * l.qty, l.currency)}</b>
                      </div>
                    </div>
                  </div>
                ))}
                <input className={field} placeholder="Full name" required value={form.name} onChange={set('name')} autoComplete="name" />
                <input className={field} placeholder="Phone number" type="tel" inputMode="tel" required minLength={8}
                  value={form.phone} onChange={set('phone')} autoComplete="tel" />
                <select className={field} required value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
                  <option value="">Choose your city</option>
                  {zones.map((z) => <option key={z.id} value={z.id}>{z.city_name} ({fmt(z.fee, cur)})</option>)}
                </select>
                <textarea className={field} rows={3} required placeholder="Neighborhood and address"
                  value={form.notes} onChange={set('notes')} />
              </form>
              <div className="space-y-1 border-t-2 border-ink bg-paper p-4">
                <p className="flex justify-between"><span>Items</span><span>{fmt(subtotal, cur)}</span></p>
                <p className="flex justify-between"><span>Delivery</span><span>{zone ? fmt(fee, cur) : 'Choose a city'}</span></p>
                <p className="flex justify-between font-display text-xl"><span>Total</span><span>{fmt(subtotal + fee, cur)}</span></p>
                {err && <p role="alert" className="text-cobalt">{err}</p>}
                <button form="checkout" disabled={busy} className="mt-2 w-full bg-cobalt py-3 font-semibold text-paper disabled:opacity-50">
                  {busy ? 'Placing order…' : 'Place order, pay on delivery'}
                </button>
              </div>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
