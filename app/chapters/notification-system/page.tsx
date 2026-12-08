import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter10';
export const metadata = { title:'Design a notification system · System Design Folio' };
export default function Page() { return <Chapter stages={stages} />; }
