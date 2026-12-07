import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter3';
export const metadata = { title: 'A framework for system design interviews · System Design with Ayonija' };
export default function Page() { return <Chapter stages={stages} />; }
