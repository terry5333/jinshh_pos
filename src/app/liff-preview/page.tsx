import { redirect } from 'next/navigation';
import { LiffPreview } from './preview';

export default async function PreviewPage({ searchParams }: { searchParams: Promise<{ storeId?: string }> }) {
  if (process.env.NODE_ENV === 'production') {
    const { storeId } = await searchParams;
    const params = new URLSearchParams({ tab: 'order' });
    if (storeId) params.set('storeId', storeId);
    redirect(`/liff?${params}`);
  }
  return <LiffPreview />;
}
