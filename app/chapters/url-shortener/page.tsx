import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter8';
export const metadata = { title: 'Design a URL shortener · System Design with Ayonija' };
export default function Page() { return <Chapter stages={stages} />; }
