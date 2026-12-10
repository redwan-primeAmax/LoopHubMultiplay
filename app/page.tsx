import ArcadeHub from '@/components/ArcadeHub';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string; game?: string }>;
}) {
  const params = await searchParams;
  const initialRoomCode = typeof params?.room === 'string' ? params.room : '';
  const initialGameId = typeof params?.game === 'string' ? params.game : '';

  return <ArcadeHub initialRoomCode={initialRoomCode} initialGameId={initialGameId} />;
}
