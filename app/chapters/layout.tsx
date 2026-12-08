import { SideNav } from '@/components/SideNav';
// Chapter pages only: the home page already lists every chapter.
export default function ChaptersLayout({ children }: { children: React.ReactNode }) {
  return <><SideNav />{children}</>;
}
