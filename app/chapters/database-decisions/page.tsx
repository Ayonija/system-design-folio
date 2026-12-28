import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter16';
export const metadata = { title: 'Decisions around databases with Ayonija' };
export default function Page() { return <Chapter stages={stages} />; }
