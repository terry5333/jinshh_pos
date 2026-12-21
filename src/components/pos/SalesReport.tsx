'use client';

import { useMemo, useState } from 'react';
import type { Order, PaymentMethod } from '@/types/pos';

const paymentNames: Record<PaymentMethod, string> = { cash: '現金', card: '信用卡', line_pay: 'LINE Pay' };
export function SalesReport({ orders, onDailyReport }: { orders: Order[]; onDailyReport: () => void }) {
  const [range, setRange] = useState<'today' | 'week' | 'month' | 'all' | 'custom'>('today');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const stats = useMemo(() => {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    if (range === 'week') start.setDate(start.getDate() - 6);
    if (range === 'month') start.setDate(1);
    const lower = range === 'all' ? 0 : range === 'custom' ? (from ? new Date(`${from}T00:00:00`).getTime() : 0) : start.getTime();
    const upper = range === 'custom' && to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity;
    const selected = orders.filter((o) => (o.paidAt ?? o.createdAt) >= lower && (o.paidAt ?? o.createdAt) <= upper);
    const valid = selected.filter((o) => o.status !== 'voided');
    const paid = valid.filter((o) => o.paid === true);
    const sum = (list: Order[]) => list.reduce((n, o) => n + o.total, 0);
    const channels = [
      { name: '內用', amount: sum(paid.filter((o) => o.type === 'dine-in')) },
      { name: 'LINE 外帶', amount: sum(paid.filter((o) => o.type === 'takeout' && o.source === 'liff')) },
      { name: '電話外帶', amount: sum(paid.filter((o) => o.type === 'takeout' && o.source === 'phone')) },
      { name: '現場外帶', amount: sum(paid.filter((o) => o.type === 'takeout' && o.source !== 'liff' && o.source !== 'phone')) },
    ];
    const payments = (Object.keys(paymentNames) as PaymentMethod[]).map((method) => ({ name: paymentNames[method], amount: sum(paid.filter((o) => o.paymentMethod === method)) }));
    const products = new Map<string, { name: string; qty: number; amount: number }>();
    const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0, amount: 0 }));
    for (const o of paid) {
      const hour = hours[new Date(o.paidAt ?? o.createdAt).getHours()]; hour.count++; hour.amount += o.total;
      for (const item of o.items) {
        const p = products.get(item.productId) ?? { name: item.productName, qty: 0, amount: 0 };
        p.qty += item.quantity; p.amount += item.lineTotal; products.set(item.productId, p);
      }
    }
    const revenue = sum(paid);
    return { revenue, count: paid.length, avg: paid.length ? Math.round(revenue / paid.length) : 0,
      unpaid: sum(valid.filter((o) => o.paid !== true)), voidCount: selected.length - valid.length,
      voidAmount: sum(selected.filter((o) => o.status === 'voided')), channels, payments,
      products: [...products.values()].sort((a, b) => b.qty - a.qty).slice(0, 10), hours };
  }, [orders, range, from, to]);
  const money = (n: number) => `NT$${n.toLocaleString()}`;
  return <main className="max-w-[1600px] w-full mx-auto p-4 space-y-4">
    <section className="rounded-3xl bg-white border p-5 space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-2"><h1 className="text-xl font-extrabold">營業報表</h1>
        <button onClick={onDailyReport} className="rounded-xl bg-[#06C755] text-white px-4 py-2 font-bold text-sm">推播今日報表至 LINE</button></div>
      <div className="flex flex-wrap gap-2">{([['today','今日'],['week','近七日'],['month','本月'],['all','全部'],['custom','自訂']] as const).map(([id, name]) =>
        <button key={id} onClick={() => setRange(id)} className={`rounded-xl px-3 py-2 text-sm font-bold ${range === id ? 'bg-espresso-900 text-white' : 'border'}`}>{name}</button>)}</div>
      {range === 'custom' && <div className="flex gap-2"><input aria-label="開始日期" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="border rounded-xl p-2" /><input aria-label="結束日期" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="border rounded-xl p-2" /></div>}
      <p className="text-xs text-stone-600">營收與排行依收款時間計算，舊訂單使用建立時間。排除作廢單。</p>
    </section>
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">{[
      ['實收營收', money(stats.revenue)], ['已收款訂單', `${stats.count} 筆`], ['平均客單', money(stats.avg)],
      ['待收款', money(stats.unpaid)], ['作廢', `${stats.voidCount} 筆 · ${money(stats.voidAmount)}`],
    ].map(([label, value]) => <section key={label} className="rounded-2xl bg-white border p-4"><p className="text-xs text-stone-600">{label}</p><p className="text-lg font-extrabold">{value}</p></section>)}</div>
    <div className="grid lg:grid-cols-3 gap-3">{[['通路營收', stats.channels], ['付款方式', stats.payments]].map(([title, rows]) => <section key={title as string} className="rounded-3xl bg-white border p-5 space-y-2"><h2 className="font-bold">{title as string}</h2>
      {(rows as { name: string; amount: number }[]).map((r) => <div key={r.name} className="flex justify-between text-sm"><span>{r.name}</span><strong>{money(r.amount)}</strong></div>)}</section>)}
      <section className="rounded-3xl bg-white border p-5 space-y-2"><h2 className="font-bold">熱銷品項</h2>{stats.products.length ? stats.products.map((p, i) => <div key={`${p.name}-${i}`} className="flex justify-between text-sm"><span>{i + 1}. {p.name}</span><strong>{p.qty} 份 · {money(p.amount)}</strong></div>) : <p className="text-sm">尚無資料</p>}</section>
    </div>
    <section className="rounded-3xl bg-white border p-5 space-y-3"><h2 className="font-bold">各時段營收</h2><div className="space-y-1">{stats.hours.filter((h) => h.count > 0).map((h) => <div key={h.hour} className="flex items-center gap-2 text-xs"><span className="w-12">{String(h.hour).padStart(2,'0')}:00</span><div className="flex-1 bg-stone-100 rounded-full h-3"><div className="bg-amber-600 rounded-full h-3" style={{ width: `${h.amount / Math.max(1, ...stats.hours.map((x) => x.amount)) * 100}%` }} /></div><span>{h.count} 筆 · {money(h.amount)}</span></div>)}</div></section>
  </main>;
}
