import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter14';
export const metadata = { title:'Design YouTube · System Design Folio' };
export default function Page() { return <Chapter stages={stages} />; }
