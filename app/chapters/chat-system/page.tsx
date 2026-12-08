import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter12';
export const metadata = { title:'Design a chat system · System Design Folio' };
export default function Page() { return <Chapter stages={stages} />; }
