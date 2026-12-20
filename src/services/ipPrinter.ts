import type { Order } from '@/types/pos';

export async function printToIp(ip: string, port: number, storeName: string, order?: Order) {
  const response = await fetch('/api/print', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ip, port, storeName, order }),
  });
  const result = await response.json() as { error?: string };
  if (!response.ok) throw new Error(result.error || '出單失敗');
}
