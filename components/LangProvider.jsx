'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DICT } from '@/lib/i18n';

const Ctx = createContext(null);
export const useLang = () => useContext(Ctx);

export default function LangProvider({ children }) {
  const [lang, setLangState] = useState('ar');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('vibe-lang');
      if (saved === 'en' || saved === 'ar') setLangState(saved);
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang, ready]);

  const setLang = useCallback((l) => {
    setLangState(l);
    try { localStorage.setItem('vibe-lang', l); } catch {}
  }, []);

  const t = useCallback(
    (k, v = {}) => (DICT[lang][k] ?? DICT.en[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? ''),
    [lang]
  );
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function LangSwitch() {
  const { lang, setLang } = useLang();
  return (
    <div role="group" aria-label="Language / اللغة"
      className="flex rounded-full border border-ink/20 bg-paper p-0.5 text-sm font-semibold">
      {[['ar', 'العربية'], ['en', 'English']].map(([k, label]) => (
        <button key={k} lang={k} onClick={() => setLang(k)} aria-pressed={lang === k}
          className={`rounded-full px-3 py-1 transition ${lang === k ? 'bg-ink text-paper' : 'hover:bg-ink/10'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
