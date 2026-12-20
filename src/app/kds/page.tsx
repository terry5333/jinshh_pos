'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChefHat,
  Clock,
  Volume2,
  VolumeX,
  CheckCircle2,
  Flame,
  RotateCcw,
  Smartphone,
  AlertTriangle,
} from 'lucide-react';
import { TopNav } from '@/components/common/TopNav';
import { usePos } from '@/lib/store';
import type { Order, OrderStatus } from '@/types/pos';

function playKitchenChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [659.25, 880]; // E5 -> A5 pleasant bell
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.38);
    });
  } catch {
    // Ignore autoplay restriction before user interaction
  }
}

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function KdsPage() {
  const { db, hydrated, updateOrderStatus } = usePos();
  const [filter, setFilter] = useState<'active' | OrderStatus>('active');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [warnMinutes, setWarnMinutes] = useState(5);
  const [nowTs, setNowTs] = useState(() => Date.now());

  const prevPendingIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  // Live 1-second timer for elapsed duration badges
  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Sound notification when new pending orders arrive
  useEffect(() => {
    const currentPending = db.orders.filter((o) => o.status === 'pending');
    const nextIds = new Set(currentPending.map((o) => o.id));

    if (!initializedRef.current) {
      prevPendingIdsRef.current = nextIds;
      initializedRef.current = true;
      return;
    }

    let hasNew = false;
    for (const id of nextIds) {
      if (!prevPendingIdsRef.current.has(id)) {
        hasNew = true;
        break;
      }
    }
    prevPendingIdsRef.current = nextIds;

    if (hasNew && soundEnabled) {
      playKitchenChime();
    }
  }, [db.orders, soundEnabled]);

  const counts = useMemo(() => {
    return {
      pending: db.orders.filter((o) => o.status === 'pending').length,
      preparing: db.orders.filter((o) => o.status === 'preparing').length,
      completed: db.orders.filter((o) => o.status === 'completed').length,
    };
  }, [db.orders]);

  const visibleOrders = useMemo(() => {
    const list = db.orders.filter((o) => {
      if (o.status === 'voided') return false;
      if (filter === 'active') return o.status === 'pending' || o.status === 'preparing';
      return o.status === filter;
    });
    // Oldest active orders first so kitchen prioritizes earliest tickets
    return [...list].sort((a, b) =>
      filter === 'completed' ? b.updatedAt - a.updatedAt : a.createdAt - b.createdAt
    );
  }, [db.orders, filter]);

  const advanceOrder = (order: Order) => {
    if (order.status === 'pending') {
      updateOrderStatus(order.id, 'preparing');
    } else if (order.status === 'preparing') {
      updateOrderStatus(order.id, 'completed');
    }
    if (soundEnabled) playKitchenChime();
  };

  if (!hydrated) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-cream-100 text-espresso-500 text-sm">
        廚房看板連線中...
      </div>
    );
  }

  if (db.settings.kdsEnabled === false) {
    return (
      <div className="min-h-dvh flex flex-col bg-cream-100">
        <TopNav />
        <main className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
          <ChefHat className="w-12 h-12 text-espresso-400" />
          <h1 className="text-lg font-extrabold text-espresso-900">
            此門市未開啟 KDS 廚房顯示看板
          </h1>
          <p className="text-xs text-espresso-500">
            如需使用 KDS，請至「店家設定 → 接單與出餐」或「平台總後台 → 功能模組開關」啟用。
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-cream-100">
      <TopNav />

      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 sm:p-6 space-y-5">
        {/* KDS Toolbar */}
        <div className="rounded-3xl bg-white/90 backdrop-blur-md border border-stone-200/80 p-4 shadow-soft flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-espresso-900 text-white flex items-center justify-center">
              <ChefHat className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-espresso-900">
                廚房即時出單看板（KDS）
              </h1>
              <p className="text-xs text-espresso-500">
                與前台 POS 及 LINE LIFF 同步 · 點擊卡片即可推進製作進度
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filter Pills */}
            <div className="flex items-center gap-1 bg-cream-100 p-1 rounded-2xl">
              {[
                { id: 'active' as const, label: `進行中 (${counts.pending + counts.preparing})` },
                { id: 'pending' as const, label: `待製作 (${counts.pending})` },
                { id: 'preparing' as const, label: `製作中 (${counts.preparing})` },
                { id: 'completed' as const, label: `已完成 (${counts.completed})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilter(t.id)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer tabular-nums ${
                    filter === t.id
                      ? 'bg-white text-espresso-900 shadow-xs'
                      : 'text-espresso-500 hover:text-espresso-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Overtime Threshold Selector */}
            <label className="inline-flex items-center gap-1.5 px-3 min-h-[42px] rounded-2xl bg-cream-50 border border-stone-200 text-xs font-semibold text-espresso-700">
              <Clock className="w-3.5 h-3.5 text-amberwarm-600" />
              <span>逾時提醒</span>
              <select
                value={warnMinutes}
                onChange={(e) => setWarnMinutes(Number(e.target.value))}
                className="bg-transparent font-bold text-espresso-900 focus:outline-none tabular-nums"
              >
                <option value={3}>3 分鐘</option>
                <option value={5}>5 分鐘</option>
                <option value={10}>10 分鐘</option>
              </select>
            </label>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playKitchenChime();
              }}
              className={`min-h-[42px] px-3.5 rounded-2xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                soundEnabled
                  ? 'bg-amberwarm-50 border-amberwarm-300 text-amberwarm-700'
                  : 'bg-white border-stone-200 text-espresso-500'
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-4 h-4" />
                  <span>提示音開啟</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4" />
                  <span>靜音模式</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Orders Grid */}
        {visibleOrders.length === 0 ? (
          <div className="rounded-4xl bg-white/80 border border-stone-200/70 p-12 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto mb-3 opacity-80" />
            <h2 className="text-lg font-bold text-espresso-900">目前沒有待處理的廚房單</h2>
            <p className="text-sm text-espresso-500 mt-1">
              從前台 POS 結帳或至 /liff 線上點餐送出新單後，將會即時出現在此處
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            {visibleOrders.map((order) => {
              const elapsedMs = nowTs - order.createdAt;
              const elapsedMin = elapsedMs / 60000;
              const isCritical =
                order.status !== 'completed' && elapsedMin >= warnMinutes * 2;
              const isWarning =
                order.status !== 'completed' && !isCritical && elapsedMin >= warnMinutes;

              return (
                <article
                  key={order.id}
                  className={`rounded-3xl bg-white border-2 shadow-soft flex flex-col justify-between overflow-hidden transition-all ${
                    isCritical
                      ? 'border-red-400 ring-2 ring-red-100'
                      : isWarning
                      ? 'border-amberwarm-500'
                      : order.status === 'preparing'
                      ? 'border-espresso-900'
                      : 'border-stone-200/80'
                  }`}
                >
                  {/* Ticket Header */}
                  <div>
                    <div
                      className={`px-5 py-3.5 flex items-center justify-between gap-2 ${
                        isCritical
                          ? 'bg-red-50'
                          : isWarning
                          ? 'bg-amberwarm-50'
                          : order.status === 'preparing'
                          ? 'bg-espresso-900 text-white'
                          : 'bg-cream-100'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xl font-extrabold tabular-nums">
                          #{order.orderNumber}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            order.status === 'preparing' && !isCritical && !isWarning
                              ? 'bg-white/20 text-white'
                              : 'bg-white text-espresso-900 border border-stone-200/60'
                          }`}
                        >
                          {order.type === 'dine-in' ? `內用 ${order.tableNo}` : order.tableNo}
                        </span>
                        {order.source === 'liff' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#06C755] text-white text-[10px] font-bold">
                            <Smartphone className="w-3 h-3" />
                            LIFF
                          </span>
                        )}
                      </div>

                      <div
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold tabular-nums ${
                          isCritical
                            ? 'bg-red-600 text-white'
                            : isWarning
                            ? 'bg-amberwarm-600 text-white'
                            : order.status === 'preparing'
                            ? 'bg-white/15 text-white'
                            : 'bg-white text-espresso-700'
                        }`}
                      >
                        {(isCritical || isWarning) && (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        )}
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formatElapsed(elapsedMs)}</span>
                      </div>
                    </div>

                    {/* Items */}
                    <div className="p-5 space-y-3">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="pb-3 last:pb-0 border-b last:border-b-0 border-stone-100"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-base font-bold text-espresso-900">
                              {item.productName}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-xl bg-cream-200 text-espresso-900 text-sm font-extrabold tabular-nums shrink-0">
                              ×{item.quantity}
                            </span>
                          </div>

                          {item.selectedModifiers.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {item.selectedModifiers.map((m) => (
                                <span
                                  key={`${item.id}-${m.optionId}`}
                                  className="px-2 py-0.5 rounded-lg bg-cream-100 text-espresso-700 text-xs font-medium"
                                >
                                  {m.optionName}
                                </span>
                              ))}
                            </div>
                          )}

                          {item.note && (
                            <div className="mt-1.5 px-2.5 py-1 rounded-xl bg-amberwarm-50 border border-amberwarm-200 text-xs font-bold text-amberwarm-700">
                              備註：{item.note}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Ticket Actions */}
                  <div className="px-4 py-3.5 bg-cream-50 border-t border-stone-200/70 flex items-center gap-2">
                    {order.status !== 'pending' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateOrderStatus(
                            order.id,
                            order.status === 'completed' ? 'preparing' : 'pending'
                          )
                        }
                        aria-label="退回上一狀態"
                        className="min-h-[48px] px-3.5 rounded-2xl bg-white border border-stone-200 text-espresso-600 hover:text-espresso-900 flex items-center justify-center cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}

                    {order.status !== 'completed' ? (
                      <button
                        type="button"
                        onClick={() => advanceOrder(order)}
                        className={`flex-1 min-h-[48px] px-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-all ${
                          order.status === 'pending'
                            ? 'bg-amberwarm-600 text-white hover:bg-amberwarm-700'
                            : 'bg-emerald-700 text-white hover:bg-emerald-800'
                        }`}
                      >
                        {order.status === 'pending' ? (
                          <>
                            <Flame className="w-4 h-4" />
                            <span>開始製作</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>出餐完成</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="flex-1 min-h-[48px] rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>已於 {new Date(order.updatedAt).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })} 出餐</span>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
