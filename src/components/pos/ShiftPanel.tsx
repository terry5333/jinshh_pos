'use client';

import { useState } from 'react';
import { usePos } from '@/lib/store';
import type { Order } from '@/types/pos';
import { businessDate } from '@/lib/businessDay';

export function ShiftPanel({ orders, onOpened }: { orders: Order[]; onOpened?: () => void }) {
  const { db, saveShift } = usePos();
  const shifts = [...(db.shifts ?? [])].sort((a, b) => b.startedAt - a.startedAt);
  const [cash, setCash] = useState('');
  const current = shifts.find((s) => !s.endedAt);
  const amount = Number(cash || '0');
  const valid = cash.trim() !== '' && Number.isFinite(amount) && amount >= 0;
  const previousDay = current && businessDate(current.startedAt) !== businessDate(Date.now());
  return <main className="max-w-4xl w-full mx-auto p-4 space-y-4">
    <section className="rounded-3xl bg-white border p-5 space-y-3">
      <h1 className="text-xl font-extrabold">開班與收班</h1>
      <p className="text-sm text-stone-600">班別紀錄隨門市資料儲存。收班金額可用於核對現金。</p>
      <p className="font-bold">{current ? `開班中 · ${new Date(current.startedAt).toLocaleString()}` : '目前尚未開班'}</p>
      {previousDay && <p role="alert" className="text-sm font-bold text-red-700">上一營業日尚未收班，請先核對現金並收班，再開啟今日班別。</p>}
      <label className="block text-sm font-bold">{current ? '收班現金金額' : '開班備用金'}
        <input type="number" min="0" value={cash} onChange={(e) => setCash(e.target.value)} className="block mt-1 rounded-xl border p-2" />
      </label>
      <button disabled={!valid} className="rounded-xl bg-espresso-900 text-white px-4 py-3 font-bold disabled:opacity-50" onClick={() => {
        const now = Date.now();
        saveShift(current ? { ...current, endedAt: now, closingCash: amount } : { id: String(now), startedAt: now, openingCash: amount });
        setCash('');
        if (!current) onOpened?.();
      }}>{current ? '確認收班' : '確認開班'}</button>
    </section>
    {shifts.map((shift) => {
      const paid = orders.filter((o) => o.status !== 'voided' && o.paid === true && (o.paidAt ?? o.createdAt) >= shift.startedAt && (o.paidAt ?? o.createdAt) <= (shift.endedAt ?? Date.now()));
      return <section key={shift.id} className="rounded-2xl bg-white border p-4 space-y-1 text-sm">
        <h2 className="font-bold">{new Date(shift.startedAt).toLocaleString()} ～ {shift.endedAt ? new Date(shift.endedAt).toLocaleString() : '進行中'}</h2>
        <p>已收款 {paid.length} 筆 · NT${paid.reduce((sum, o) => sum + o.total, 0).toLocaleString()}</p>
        <p>開班備用金 NT${shift.openingCash}{shift.closingCash !== undefined && ` · 收班現金 NT$${shift.closingCash}`}</p>
      </section>;
    })}
  </main>;
}
