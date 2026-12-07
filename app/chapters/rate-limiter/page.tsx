import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter4';
export const metadata = { title:'Design a rate limiter · System Design Folio' };
export default function Page() { return <Chapter stages={stages} />; }
