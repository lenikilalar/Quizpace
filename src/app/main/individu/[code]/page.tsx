import { IndividualPhoneClient } from '@/components/player/IndividualPhoneClient';

interface IndividuPageProps {
  params: Promise<{ code: string }>;
}

export default async function IndividuPage({ params }: IndividuPageProps) {
  const { code } = await params;
  return <IndividualPhoneClient joinCode={code} />;
}
