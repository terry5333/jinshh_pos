'use client';

import type { StoreTenant } from '@/types/pos';

export function StoreOperationsOverview({ stores }: { stores: StoreTenant[] }) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const rows = stores.map((store) => {
    const today = store.db.orders.filter((o) => o.createdAt >= start.getTime() && o.status !== 'voided');
    const paid = today.filter((o) => o.paid === true);
    return { id: store.id, name: store.db.settings.storeName, open: store.db.settings.isOpen,
      revenue: paid.reduce((n, o) => n + o.total, 0), count: today.length,
      pending: store.db.orders.filter((o) => o.status === 'pending').length,
      lowStock: store.db.products.filter((p) => p.available && p.stock <= p.safetyStock).length };
  });
  return <section className="lg:col-span-12 rounded-3xl bg-white border border-stone-200 p-5 space-y-4">
    <h2 className="text-xl font-extrabold">門市營運總覽</h2>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[
      ['今日實收', `NT$${rows.reduce((n, r) => n + r.revenue, 0).toLocaleString()}`],
      ['今日訂單', `${rows.reduce((n, r) => n + r.count, 0)} 筆`],
      ['待接單', `${rows.reduce((n, r) => n + r.pending, 0)} 筆`],
      ['低庫存品項', `${rows.reduce((n, r) => n + r.lowStock, 0)} 項`],
    ].map(([label, value]) => <div key={label} className="rounded-2xl bg-cream-50 p-3"><p className="text-xs text-stone-600">{label}</p><p className="font-extrabold text-lg">{value}</p></div>)}</div>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="text-stone-600"><th className="p-2">門市</th><th>營業</th><th>今日實收</th><th>訂單</th><th>待接</th><th>低庫存</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id} className="border-t"><td className="p-2 font-bold">{r.name}</td><td>{r.open ? '營業中' : '休息中'}</td><td>NT${r.revenue.toLocaleString()}</td><td>{r.count}</td><td>{r.pending}</td><td>{r.lowStock}</td></tr>)}</tbody></table></div>
  </section>;
}
