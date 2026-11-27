import './globals.css';
import { Cairo, Syne, Plus_Jakarta_Sans, IBM_Plex_Mono } from 'next/font/google';
import LangProvider from '@/components/LangProvider';

const ar = Cairo({ subsets: ['arabic', 'latin'], variable: '--font-ar', display: 'swap' });
const display = Syne({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
const body = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
const mono = IBM_Plex_Mono({ weight: ['400', '500'], subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const metadata = {
  title: 'فايب ستور | Vibe Store',
  description: 'ستريت وير صُنع لشوارع سوريا. الدفع عبر شام كاش أو عند الاستلام. Streetwear from Syria.',
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#08080a', colorScheme: 'dark' };

// Runs before first paint so English visitors never see a right-to-left flash.
const initLang = `try{if(localStorage.getItem('vibe-lang')==='en'){var d=document.documentElement;d.lang='en';d.dir='ltr'}}catch(e){}`;

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning
      className={`${ar.variable} ${display.variable} ${body.variable} ${mono.variable}`}>
      <head><script dangerouslySetInnerHTML={{ __html: initLang }} /></head>
      <body className="bg-base font-body text-fg antialiased">
        <LangProvider>{children}</LangProvider>
      </body>
    </html>
  );
}
