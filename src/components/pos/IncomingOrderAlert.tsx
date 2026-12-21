'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Bell, Volume2 } from 'lucide-react';
import type { Order } from '@/types/pos';

export function IncomingOrderAlert({ orders, onAccept, onOpen, compact = false }: { orders: Order[]; onAccept: (id: string) => void; onOpen?: (id: string) => void; compact?: boolean }) {
  const [enabled, setEnabled] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const pending = orders.filter((o) => o.status === 'pending');
  const count = pending.length;

  const ring = () => {
    const ctx = audio.current;
    if (!ctx || ctx.state !== 'running') return;
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + i * 0.24;
      osc.frequency.value = i === 1 ? 880 : 660;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.19);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(start); osc.stop(start + 0.2);
    }
  };

  useEffect(() => {
    if (!enabled || !count) return;
    ring();
    const timer = window.setInterval(ring, 10000);
    return () => window.clearInterval(timer);
  // Ring again when the number of unaccepted orders changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, count]);

  useEffect(() => () => { void audio.current?.close(); audio.current = null; }, []);

  const enableSound = async () => {
    try {
      const ctx = audio.current || new AudioContext();
      audio.current = ctx;
      await ctx.resume();
      setEnabled(ctx.state === 'running');
    } catch { setEnabled(false); }
  };

  return <section className={compact ? 'w-full' : 'max-w-[1600px] mx-auto w-full px-3 sm:px-5 pt-3'}>
    <div className={`${compact ? 'border-b px-4 py-1.5' : 'rounded-2xl border p-3'} flex flex-wrap items-center gap-3 ${count ? 'bg-amber-50 border-amber-300' : 'bg-white border-stone-200'}`}>
      <Bell size={19} className="text-amber-700" />
      <strong className="text-sm">{count ? `${count} 筆訂單等待接單` : '目前沒有待接訂單'}</strong>
      {!enabled && <button type="button" onClick={() => void enableSound()} className="rounded-xl bg-espresso-900 text-white px-3 py-2 text-xs font-bold flex items-center gap-1"><Volume2 size={15} /> 開啟接單提示音</button>}
      {enabled && <span className="text-xs text-emerald-700">提示音已開啟</span>}
      {pending.map((o) => <div key={o.id} className="flex gap-1 rounded-xl border border-amber-300 bg-white p-1">
        {o.type === 'dine-in' && o.paid === false && onOpen && <button type="button" onClick={() => onOpen(o.id)} className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-bold">載入 {o.tableNo} · #{o.orderNumber}</button>}
        <button type="button" onClick={() => onAccept(o.id)} className="rounded-lg bg-amber-700 text-white px-3 py-2 text-xs font-bold">
          接單 #{o.orderNumber} · {o.type === 'dine-in' ? o.tableNo : o.source === 'phone' ? '電話' : '外帶'}
        </button>
      </div>)}
    </div>
  </section>;
}
