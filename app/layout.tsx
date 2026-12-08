import './globals.css';
import { Newsreader, IBM_Plex_Sans } from 'next/font/google';
const serif = Newsreader({ subsets: ['latin'], variable: '--font-serif' });
const sans = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-sans' });
export const metadata = { title: 'System Design with Ayonija', description: 'Interactive walkthroughs of System Design Interview chapters' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body className={`${serif.variable} ${sans.variable} font-sans antialiased`}>{children}</body></html>;
}
