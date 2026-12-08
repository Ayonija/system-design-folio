import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter11';
export const metadata = { title:'Design a news feed system · System Design Folio' };
export default function Page() { return <Chapter stages={stages} />; }
