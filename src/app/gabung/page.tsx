import { JoinQuizClient } from '@/components/player/JoinQuizClient';

interface GabungPageProps {
  searchParams: Promise<{ kode?: string }>;
}

export default async function GabungPage({ searchParams }: GabungPageProps) {
  const { kode } = await searchParams;
  return <JoinQuizClient initialCode={kode ?? ''} />;
}
