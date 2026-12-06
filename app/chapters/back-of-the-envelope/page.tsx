import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter2';
export const metadata = { title:'Back-of-the-envelope estimation · System Design Folio' };
export default function Page() { return <Chapter stages={stages} />; }
