import type { Order } from '@/types/pos';

declare global {
  interface Window { WarmPOSPrinter?: { print: (payload: string) => void } }
}

export async function printToIp(ip: string, port: number, storeName: string, order?: Order) {
  if (typeof window !== 'undefined' && window.WarmPOSPrinter) {
    const bridge = window.WarmPOSPrinter;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await new Promise<void>((resolve, reject) => {
      const finish = (event: Event) => {
        const result = (event as CustomEvent<{ id: string; error: string }>).detail;
        if (result.id !== id) return;
        window.clearTimeout(timer);
        window.removeEventListener('warmpos-print-result', finish);
        if (result.error) reject(new Error(result.error)); else resolve();
      };
      const timer = window.setTimeout(() => {
        window.removeEventListener('warmpos-print-result', finish);
        reject(new Error('Android 出單逾時，請確認出單機狀態後再補印'));
      }, 15000);
      window.addEventListener('warmpos-print-result', finish);
      try { bridge.print(JSON.stringify({ id, ip, port, storeName, order })); }
      catch (error) { window.clearTimeout(timer); window.removeEventListener('warmpos-print-result', finish); reject(error); }
    });
    return;
  }
  const response = await fetch('/api/print', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ip, port, storeName, order }),
  });
  const result = await response.json() as { error?: string };
  if (!response.ok) throw new Error(result.error || '出單失敗');
}
