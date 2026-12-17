import { SharedTabletClient } from '@/components/player/SharedTabletClient';

interface TabletBersamaPageProps {
  params: Promise<{ code: string }>;
}

export default async function TabletBersamaPage({
  params,
}: TabletBersamaPageProps) {
  const { code } = await params;
  return <SharedTabletClient joinCode={code} />;
}
