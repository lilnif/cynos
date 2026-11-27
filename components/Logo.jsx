'use client';
import { useLang } from '@/components/LangProvider';

export default function Logo() {
  const { t } = useLang();
  return (
    <p className="flex items-center gap-2.5 font-display font-extrabold leading-tight">
      <svg viewBox="0 0 48 48" aria-hidden="true"
        className="h-11 w-11 shrink-0 rounded-[10px] shadow-glow md:h-14 md:w-14">
        <rect width="48" height="48" fill="#dc2626" />
        <path d="M11 12h8l5 15 5-15h8L27 37h-6z" fill="#08080a" />
      </svg>
      <span className="text-[1.7rem] md:text-4xl">{t('brand')}</span>
    </p>
  );
}
