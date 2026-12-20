'use client';

import React, { useState } from 'react';
import { usePos } from '@/lib/store';
import type { Order, PaymentMethod } from '@/types/pos';

export function SettleOrdersDialog({ orders, onClose, onConfirm }: {
  orders: Order[]; onClose: () => void;
  onConfirm: (method: PaymentMethod, member?: { phone: string; name?: string }) => void;
}) {
  const { db } = usePos();
  const [join, setJoin] = useState(false);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [error, setError] = useState('');
  const existing = db.members.find((m) => m.phone === phone.trim());
  const total = orders.reduce((sum, o) => sum + o.total, 0);
  return <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="訂單收款">
    <form className="w-full max-w-md rounded-3xl bg-white p-6 space-y-4" onSubmit={(e) => {
      e.preventDefault();
      if (join && !/^09\d{8}$/.test(phone.trim())) { setError('請輸入 10 碼手機號碼'); return; }
      onConfirm(method, join ? { phone: phone.trim(), name: existing?.name || name.trim() } : undefined);
    }}>
      <h2 className="text-xl font-bold">訂單收款</h2>
      <p className="text-lg font-bold">{orders.length} 筆 · NT$ {total.toLocaleString()}</p>
      <label className="block text-sm font-bold">付款方式
        <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className="mt-1 block w-full rounded-xl border p-2">
          {(['cash', 'card', 'line_pay'] as const).filter((m) => db.settings.enabledPayments[m]).map((m) =>
            <option key={m} value={m}>{{ cash: '現金', card: '信用卡', line_pay: 'LINE Pay' }[m]}</option>)}
        </select>
      </label>
      <div className="space-y-2">
        <p className="text-sm font-bold">是否加入會員或使用會員優惠？</p>
        <p className="text-xs text-espresso-500">可累積點數，並領取門市設定的入會禮券。</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => setJoin(true)} className={`rounded-xl px-3 py-2 text-sm ${join ? 'bg-amberwarm-600 text-white' : 'border'}`}>加入／使用會員</button>
          <button type="button" onClick={() => { setJoin(false); setError(''); }} className={`rounded-xl px-3 py-2 text-sm ${!join ? 'bg-espresso-900 text-white' : 'border'}`}>略過</button>
        </div>
        {join && <><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="會員手機號碼" className="w-full rounded-xl border p-3" />
          {existing ? <p className="text-sm">會員：{existing.name}</p> : <input value={name} onChange={(e) => setName(e.target.value)} placeholder="新會員稱呼（選填）" className="w-full rounded-xl border p-3" />}</>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>
      <div className="flex gap-2"><button type="button" onClick={onClose} className="flex-1 rounded-xl border p-3">取消</button>
        <button type="submit" className="flex-1 rounded-xl bg-espresso-900 text-white p-3 font-bold">確認收款</button></div>
    </form>
  </div>;
}
