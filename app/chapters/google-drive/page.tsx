import { Chapter } from '@/components/Chapter';
import { stages } from '@/content/chapter15';
export const metadata = { title:'Design Google Drive · System Design Folio' };
export default function Page() { return <Chapter stages={stages} />; }
