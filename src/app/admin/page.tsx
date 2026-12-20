'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const query = window.location.search;
    router.replace(`/setting${query}`);
  }, [router]);

  return (
    <div className="min-h-dvh flex items-center justify-center bg-cream-100 text-espresso-500 text-sm">
      正在前往系統設定與後台管理 (/setting)...
    </div>
  );
}
