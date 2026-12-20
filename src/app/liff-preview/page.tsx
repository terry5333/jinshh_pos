import { notFound } from 'next/navigation';
import { LiffPreview } from './preview';

export default function PreviewPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <LiffPreview />;
}
