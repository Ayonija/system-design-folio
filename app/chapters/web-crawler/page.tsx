import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter9';
export const metadata = { title:'Design a web crawler · System Design Folio' };
export default function Page() { return <Chapter stages={stages} />; }
