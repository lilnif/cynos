import './globals.css';
import { Archivo_Black, Space_Grotesk } from 'next/font/google';

const display = Archivo_Black({ weight: '400', subsets: ['latin'], variable: '--font-display' });
const body = Space_Grotesk({ subsets: ['latin'], variable: '--font-body' });

export const metadata = {
  title: 'Vibe Store | Streetwear from Syria',
  description: 'Streetwear made for Syrian streets. Cash on delivery across Syria.',
};
export const viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body className="bg-concrete font-body text-ink antialiased">{children}</body>
    </html>
  );
}
