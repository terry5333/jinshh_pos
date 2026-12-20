'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import {
  Smartphone,
  ShoppingBag,
  CheckCircle2,
  ArrowLeft,
  Plus,
  Minus,
  UtensilsCrossed,
} from 'lucide-react';
import { usePos } from '@/lib/store';
import { STORE_NAME } from '@/lib/seedData';
import { ModifierModal } from '@/components/pos/ModifierModal';
import type { Order, OrderItem, OrderType, Product } from '@/types/pos';

interface LiffWindow extends Window {
  liff?: {
    init: (config: { liffId: string }) => Promise<void>;
    isLoggedIn: () => boolean;
    login: () => void;
    getProfile: () => Promise<{ userId: string; displayName: string }>;
    isInClient: () => boolean;
  };
}

export default function LiffOrderingPage() {
  const { db, hydrated, submitLiffOrder } = usePos();
  const [activeCat, setActiveCat] = useState('all');
  const [orderType, setOrderType] = useState<OrderType>('takeout');
  const [tableNo, setTableNo] = useState('A3');
  const [customerName, setCustomerName] = useState('LINE 顧客');
  const [customerPhone, setCustomerPhone] = useState('');
  const [liffStatus, setLiffStatus] = useState<'idle' | 'ready' | 'logged_in' | 'mock'>(
    process.env.NEXT_PUBLIC_LIFF_ID ? 'idle' : 'mock'
  );
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [modProduct, setModProduct] = useState<Product | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<Order | null>(null);

  const initLiffSdk = async () => {
    const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
    const liff = (window as LiffWindow).liff;
    if (!liffId || !liff) return;
    try {
      await liff.init({ liffId });
      if (liff.isLoggedIn()) {
        const profile = await liff.getProfile();
        setCustomerName(profile.displayName || 'LINE 會員');
        setLiffStatus('logged_in');
      } else {
        setLiffStatus('ready');
      }
    } catch {
      setLiffStatus('ready');
    }
  };

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_LIFF_ID && (window as LiffWindow).liff) {
      void initLiffSdk();
    }
  }, []);

  const categories = useMemo(
    () => [...db.categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [db.categories]
  );

  const products = useMemo(
    () =>
      db.products.filter(
        (p) => p.available && (activeCat === 'all' || p.categoryId === activeCat)
      ),
    [activeCat, db.products]
  );

  const totalAmount = cart.reduce((s, i) => s + i.lineTotal, 0);
  const totalQty = cart.reduce((s, i) => s + i.quantity, 0);

  const handleSubmit = async () => {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const created = await submitLiffOrder({
        type: orderType,
        tableNo,
        items: cart,
        memberName: customerName,
        memberPhone: customerPhone,
      });
      setCart([]);
      setSubmittedOrder(created);
    } finally {
      setSubmitting(false);
    }
  };

  if (!hydrated) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-cream-100 text-espresso-500 text-sm">
        LIFF 載入中...
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-cream-100 pb-28">
      {process.env.NEXT_PUBLIC_LIFF_ID && (
        <Script
          src="https://static.line-scdn.net/liff/edge/2/sdk.js"
          strategy="afterInteractive"
          onLoad={() => void initLiffSdk()}
        />
      )}
      {/* Mobile-first LIFF Header */}
      <header className="sticky top-0 z-30 glass-panel border-b border-stone-200/70 px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-[#06C755] text-white flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-bold text-espresso-900">{STORE_NAME}</div>
              <div className="text-[11px] text-espresso-500">
                LINE LIFF 線上點餐（
                {liffStatus === 'logged_in'
                  ? 'LINE 已驗證'
                  : process.env.NEXT_PUBLIC_LIFF_ID
                  ? 'Live'
                  : 'Mock 預覽'}
                ）
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {liffStatus === 'ready' && (
              <button
                type="button"
                onClick={() => (window as LiffWindow).liff?.login()}
                className="px-3 min-h-[36px] rounded-xl bg-[#06C755] text-white text-xs font-bold cursor-pointer"
              >
                LINE 登入
              </button>
            )}
            <Link
              href="/"
              className="inline-flex items-center gap-1 px-3 min-h-[36px] rounded-xl bg-white border border-stone-200 text-xs font-bold text-espresso-700 hover:bg-cream-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              回 POS
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* Success Banner after order submission */}
        {submittedOrder && (
          <div className="rounded-3xl bg-emerald-50 border border-emerald-200 p-5 space-y-2 shadow-soft">
            <div className="flex items-center gap-2 text-emerald-800 font-bold text-base">
              <CheckCircle2 className="w-5 h-5" />
              <span>已送出訂單 #{submittedOrder.orderNumber}！</span>
            </div>
            <p className="text-xs text-emerald-700 leading-relaxed">
              訂單已即時同步至門市 POS 與廚房 KDS「待製作」佇列，請前往{' '}
              <Link href="/kds" className="underline font-bold">
                廚房看板 /kds
              </Link>{' '}
              查看即時狀態。
            </p>
          </div>
        )}

        {/* Customer & Order Type Card */}
        <section className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-soft space-y-3">
          <div className="flex p-1 rounded-2xl bg-cream-100">
            <button
              type="button"
              onClick={() => setOrderType('takeout')}
              className={`flex-1 min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                orderType === 'takeout' ? 'bg-white text-espresso-900 shadow-xs' : 'text-espresso-500'
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              自取外帶
            </button>
            <button
              type="button"
              onClick={() => setOrderType('dine-in')}
              className={`flex-1 min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                orderType === 'dine-in' ? 'bg-white text-espresso-900 shadow-xs' : 'text-espresso-500'
              }`}
            >
              <UtensilsCrossed className="w-4 h-4" />
              桌邊掃碼內用
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="LINE 暱稱"
              aria-label="LINE 顧客暱稱"
              className="min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs"
            />
            {orderType === 'dine-in' ? (
              <select
                value={tableNo}
                onChange={(e) => setTableNo(e.target.value)}
                aria-label="選擇內用桌號"
                className="min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs font-bold"
              >
                {['A1', 'A2', 'A3', 'A4', 'B1', 'B2'].map((t) => (
                  <option key={t} value={t}>
                    桌號 {t}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="手機號碼 (集點)"
                aria-label="會員手機"
                className="min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs tabular-nums"
              />
            )}
          </div>
        </section>

        {/* Categories */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveCat('all')}
            className={`min-h-[40px] px-4 rounded-2xl text-xs font-bold whitespace-nowrap cursor-pointer ${
              activeCat === 'all' ? 'bg-espresso-900 text-white' : 'bg-white text-espresso-700'
            }`}
          >
            全部
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCat(cat.id)}
              className={`min-h-[40px] px-4 rounded-2xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                activeCat === cat.id ? 'bg-espresso-900 text-white' : 'bg-white text-espresso-700'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Menu List */}
        <div className="space-y-2.5">
          {products.map((product) => {
            const soldOut = product.stock <= 0;
            return (
              <button
                key={product.id}
                type="button"
                disabled={soldOut}
                onClick={() => setModProduct(product)}
                className={`w-full text-left rounded-3xl p-4 bg-white border border-stone-200/80 flex items-center justify-between gap-3 transition-all ${
                  soldOut ? 'opacity-50 cursor-not-allowed' : 'hover:border-amberwarm-500 cursor-pointer shadow-xs'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-espresso-900">{product.name}</div>
                  {product.description && (
                    <div className="text-xs text-espresso-500 mt-0.5 truncate">
                      {product.description}
                    </div>
                  )}
                  <div className="text-sm font-extrabold text-amberwarm-700 mt-1.5 tabular-nums">
                    NT${product.price}
                  </div>
                </div>
                <span className="w-10 h-10 rounded-2xl bg-cream-100 text-espresso-900 flex items-center justify-center shrink-0">
                  {soldOut ? <span className="text-[10px] font-bold">售完</span> : <Plus className="w-4 h-4" />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Cart Summary */}
        {cart.length > 0 && (
          <section className="rounded-3xl bg-white border border-stone-200 p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-espresso-900">已選餐點明細</h2>
            {cart.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-espresso-900">{item.productName}</div>
                  <div className="text-espresso-500">
                    {item.selectedModifiers.map((m) => m.optionName).join(' / ')}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setCart((prev) =>
                        prev
                          .map((c) =>
                            c.id === item.id
                              ? c.quantity > 1
                                ? {
                                    ...c,
                                    quantity: c.quantity - 1,
                                    lineTotal: c.unitPrice * (c.quantity - 1),
                                  }
                                : null
                              : c
                          )
                          .filter((x): x is OrderItem => x !== null)
                      )
                    }
                    className="w-8 h-8 rounded-xl bg-cream-100 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-bold tabular-nums">{item.quantity}</span>
                  <span className="font-bold tabular-nums w-14 text-right">
                    NT${item.lineTotal}
                  </span>
                </div>
              </div>
            ))}
          </section>
        )}
      </main>

      {/* Fixed Bottom Checkout Bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-40 p-4 bg-white/95 backdrop-blur-md border-t border-stone-200">
          <div className="max-w-lg mx-auto">
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="w-full min-h-[54px] px-6 rounded-3xl bg-[#06C755] text-white font-bold text-base hover:brightness-95 flex items-center justify-between cursor-pointer shadow-soft"
            >
              <span className="tabular-nums">送出 LINE 點餐 ({totalQty} 份)</span>
              <span className="tabular-nums">NT${totalAmount}</span>
            </button>
          </div>
        </div>
      )}

      <ModifierModal
        product={modProduct}
        onClose={() => setModProduct(null)}
        onConfirm={(item) => setCart((prev) => [...prev, item])}
      />
    </div>
  );
}
