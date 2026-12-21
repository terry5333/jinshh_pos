import type { Order } from '@/types/pos';

export function tableCheckoutCode(storeId: string, orderId: string) {
  return `WPOS-ORDER:${encodeURIComponent(storeId)}:${encodeURIComponent(orderId)}`;
}

export function readTableCheckoutCode(value: string, storeId: string): { orderId?: string; tableNo?: string } | null {
  const parts = value.trim().split(':');
  if (parts.length !== 3 || !['WPOS-ORDER', 'WPOS-TABLE'].includes(parts[0])) return null;
  try {
    if (decodeURIComponent(parts[1]) !== storeId) return null;
    const value = decodeURIComponent(parts[2]);
    return parts[0] === 'WPOS-ORDER' ? { orderId: value } : { tableNo: value };
  } catch { return null; }
}
export function isUnpaidDineOrder(order: Pick<Order, 'type' | 'status' | 'paid'>) {
  return order.type === 'dine-in' && order.status !== 'voided' && order.paid === false;
}
