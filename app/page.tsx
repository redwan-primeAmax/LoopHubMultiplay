import ArcadeHub from '@/components/ArcadeHub';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string }>;
}) {
  const params = await searchParams;
  const initialRoomCode = typeof params?.room === 'string' ? params.room : '';

  return <ArcadeHub initialRoomCode={initialRoomCode} />;
}
