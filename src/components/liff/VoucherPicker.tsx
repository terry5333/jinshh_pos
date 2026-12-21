'use client';

import type { GiftVoucher, OrderItem, Product } from '@/types/pos';
import { voucherIssue } from '@/lib/voucherRules';

export function VoucherPicker({ vouchers, items, products, selected, onSelect }: {
  vouchers: GiftVoucher[]; items: OrderItem[]; products: Product[]; selected?: string; onSelect: (id?: string) => void;
}) {
  return <section className="space-y-2 text-sm">
    <h3 className="font-bold">選擇會員優惠券</h3>
    <button type="button" onClick={() => onSelect(undefined)} className={`rounded-xl border px-3 py-2 ${!selected ? 'bg-[#29241f] text-white' : 'bg-white'}`}>不使用</button>
    {vouchers.filter((v) => v.status === 'available').map((v) => {
      const issue = voucherIssue(v, items, products);
      return <button key={v.id} type="button" disabled={Boolean(issue)} onClick={() => onSelect(v.id)} className={`block w-full rounded-xl border p-3 text-left disabled:opacity-50 ${selected === v.id ? 'border-amber-700 bg-amber-50' : 'bg-white'}`}>
        <strong>{v.title}</strong><span className="block text-xs text-stone-600">{v.subtitle} · 到期 {new Date(v.expiresAt).toLocaleDateString('zh-TW')}</span>
        {issue && <span className="text-xs text-red-700">{issue}</span>}
      </button>;
    })}
  </section>;
}
