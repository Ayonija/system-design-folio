import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter4';
export const metadata = { title: 'Design a rate limiter with Ayonija' };
export default function Page() { return <Chapter stages={stages} />; }
