import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter6';
export const metadata = { title:'Design a key-value store · System Design Folio' };
export default function Page() { return <Chapter stages={stages} />; }
