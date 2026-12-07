import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter5';
export const metadata = { title: 'Design consistent hashing · System Design with Ayonija' };
export default function Page() { return <Chapter stages={stages} />; }
