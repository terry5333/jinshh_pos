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
  Gift,
  Award,
  Clock,
  UserCheck,
} from 'lucide-react';
import { usePos } from '@/lib/store';
import { ModifierModal } from '@/components/pos/ModifierModal';
import type { Order, OrderItem, OrderType, Product } from '@/types/pos';

interface LiffWindow extends Window {
  liff?: {
    init: (config: { liffId: string }) => Promise<void>;
    isLoggedIn: () => boolean;
    login: () => void;
    getProfile: () => Promise<{ userId: string; displayName: string }>;
  };
}

export default function LiffOrderingPage() {
  const { db, hydrated, submitLiffOrder, lookupMemberByPhone, upsertMember } = usePos();
  const [pageTab, setPageTab] = useState<'order' | 'member'>('order');
  const [activeCat, setActiveCat] = useState('all');
  const [orderType, setOrderType] = useState<OrderType>('takeout');
  const [tableNo, setTableNo] = useState('1桌');
  const [customerName, setCustomerName] = useState('LINE 顧客');
  const [customerPhone, setCustomerPhone] = useState('0912345678');
  const [lineUserId, setLineUserId] = useState<string | undefined>(undefined);
  const [liffStatus, setLiffStatus] = useState<'idle' | 'ready' | 'logged_in' | 'mock'>(
    process.env.NEXT_PUBLIC_LIFF_ID ? 'idle' : 'mock'
  );
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [modProduct, setModProduct] = useState<Product | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<Order | null>(null);
  const [bindMessage, setBindMessage] = useState<string | null>(null);

  // Detect QR URL params (?type=dine-in&table=1桌 or ?tab=member)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qType = params.get('type');
    const qTable = params.get('table');
    const qTab = params.get('tab');
    if (qTable) {
      setOrderType('dine-in');
      setTableNo(qTable);
    } else if (qType === 'dine-in') {
      setOrderType('dine-in');
    } else if (qType === 'takeout') {
      setOrderType('takeout');
    }
    if (qTab === 'member') {
      setPageTab('member');
    }
  }, []);

  const initLiffSdk = async () => {
    const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
    const liff = (window as LiffWindow).liff;
    if (!liffId || !liff) return;
    try {
      await liff.init({ liffId });
      if (liff.isLoggedIn()) {
        const profile = await liff.getProfile();
        setCustomerName(profile.displayName || 'LINE 會員');
        setLineUserId(profile.userId);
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

  const activeMember = useMemo(() => {
    if (lineUserId) {
      const byUid = db.members.find((m) => m.lineUserId === lineUserId);
      if (byUid) return byUid;
    }
    return lookupMemberByPhone(customerPhone);
  }, [customerPhone, db.members, lineUserId, lookupMemberByPhone]);

  const memberPointHistory = useMemo(() => {
    if (!activeMember) return [];
    return db.pointTransactions.filter((t) => t.memberId === activeMember.id);
  }, [activeMember, db.pointTransactions]);

  const memberOrderHistory = useMemo(() => {
    if (!activeMember) return [];
    return db.orders.filter(
      (o) =>
        o.status !== 'voided' &&
        (o.memberId === activeMember.id || o.memberPhone === activeMember.phone)
    );
  }, [activeMember, db.orders]);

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
        lineUserId,
      });
      setCart([]);
      setSubmittedOrder(created);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBindMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerPhone.trim()) return;
    const saved = upsertMember({
      phone: customerPhone,
      name: customerName,
      lineUserId,
    });
    setBindMessage(`已完成會員綁定：${saved.name}（目前點數 ${saved.points} 點）`);
    window.setTimeout(() => setBindMessage(null), 3000);
  };

  if (!hydrated) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-cream-100 text-espresso-500 text-sm">
        點餐頁面載入中...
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
              <div className="text-sm font-bold text-espresso-900">{db.settings.storeName}</div>
              <div className="text-[11px] text-espresso-500">
                掃碼點餐 & 會員中心（
                {liffStatus === 'logged_in'
                  ? 'LINE 已登入'
                  : process.env.NEXT_PUBLIC_LIFF_ID
                  ? 'Live'
                  : 'Mock'}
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
              POS
            </Link>
          </div>
        </div>

        {/* Sub-tab Switcher: 線上點餐 / 會員點數中心 */}
        <div className="max-w-lg mx-auto mt-2.5 grid grid-cols-2 gap-1.5 bg-cream-200/70 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setPageTab('order')}
            className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              pageTab === 'order' ? 'bg-white text-espresso-900 shadow-xs' : 'text-espresso-600'
            }`}
          >
            <UtensilsCrossed className="w-3.5 h-3.5" />
            <span>掃碼線上點餐</span>
          </button>
          <button
            type="button"
            onClick={() => setPageTab('member')}
            className={`min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              pageTab === 'member' ? 'bg-white text-espresso-900 shadow-xs' : 'text-espresso-600'
            }`}
          >
            <Gift className="w-3.5 h-3.5 text-amberwarm-600" />
            <span>
              會員中心{activeMember ? ` (${activeMember.points}點)` : ''}
            </span>
          </button>
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {pageTab === 'order' ? (
          <>
            {/* Welcome Note */}
            <div className="rounded-2xl bg-amberwarm-50 border border-amberwarm-200 px-4 py-2.5 text-xs text-amberwarm-700 font-medium">
              {db.settings.qrWelcomeNote}
            </div>

            {submittedOrder && (
              <div className="rounded-3xl bg-emerald-50 border border-emerald-200 p-5 space-y-2 shadow-soft">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-base">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>已送出點餐 #{submittedOrder.orderNumber}！</span>
                </div>
                <p className="text-xs text-emerald-700 leading-relaxed">
                  {submittedOrder.type === 'dine-in'
                    ? `桌號 ${submittedOrder.tableNo}`
                    : submittedOrder.tableNo}{' '}
                  訂單已即時進入櫃台 POS 與廚房 KDS 佇列
                  {submittedOrder.pointsEarned > 0 &&
                    `，本次獲得 ${submittedOrder.pointsEarned} 點會員點數`}
                  。
                </p>
              </div>
            )}

            {/* Order Type & Table / Member Phone */}
            <section className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-soft space-y-3">
              <div className="flex p-1 rounded-2xl bg-cream-100">
                <button
                  type="button"
                  onClick={() => setOrderType('dine-in')}
                  className={`flex-1 min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    orderType === 'dine-in'
                      ? 'bg-white text-espresso-900 shadow-xs'
                      : 'text-espresso-500'
                  }`}
                >
                  <UtensilsCrossed className="w-4 h-4" />
                  內用掃碼
                </button>
                <button
                  type="button"
                  onClick={() => setOrderType('takeout')}
                  className={`flex-1 min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    orderType === 'takeout'
                      ? 'bg-white text-espresso-900 shadow-xs'
                      : 'text-espresso-500'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4" />
                  外帶自取
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {orderType === 'dine-in' ? (
                  <select
                    value={tableNo}
                    onChange={(e) => setTableNo(e.target.value)}
                    aria-label="選擇內用桌號"
                    className="min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs font-bold"
                  >
                    {db.tables
                      .filter((t) => t.active)
                      .map((t) => (
                        <option key={t.id} value={t.name}>
                          內用 {t.name}
                        </option>
                      ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="取餐稱呼"
                    aria-label="取餐稱呼"
                    className="min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs"
                  />
                )}
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="會員手機 (自動集點)"
                  aria-label="會員手機"
                  className="min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs tabular-nums"
                />
              </div>

              {activeMember && (
                <div className="flex items-center justify-between text-xs px-3 py-2 rounded-2xl bg-cream-50 text-espresso-700">
                  <span className="font-semibold">
                    會員：{activeMember.name}
                  </span>
                  <span className="font-bold text-amberwarm-700 tabular-nums">
                    現有 {activeMember.points} 點
                  </span>
                </div>
              )}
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
                      soldOut
                        ? 'opacity-50 cursor-not-allowed'
                        : 'hover:border-amberwarm-500 cursor-pointer shadow-xs'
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
                      {soldOut ? (
                        <span className="text-[10px] font-bold">售完</span>
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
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
          </>
        ) : (
          /* MEMBER CENTER TAB */
          <div className="space-y-4">
            {/* Digital Membership Card */}
            <section className="rounded-4xl bg-gradient-to-br from-espresso-900 to-espresso-700 text-cream-50 p-6 shadow-glass space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-cream-300 font-semibold">
                    {db.settings.storeName} · LINE 會員卡
                  </div>
                  <h2 className="text-xl font-bold mt-1">
                    {activeMember ? activeMember.name : customerName}
                  </h2>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center">
                  <Award className="w-6 h-6 text-amberwarm-100" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="rounded-2xl bg-white/10 p-3.5">
                  <div className="text-[11px] text-cream-300">目前可用點數</div>
                  <div className="text-2xl font-extrabold text-amberwarm-100 mt-1 tabular-nums">
                    {activeMember ? activeMember.points : 0}{' '}
                    <span className="text-xs font-medium">點</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/10 p-3.5">
                  <div className="text-[11px] text-cream-300">累積消費金額</div>
                  <div className="text-2xl font-extrabold text-white mt-1 tabular-nums">
                    NT${activeMember ? activeMember.totalSpent.toLocaleString() : 0}
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-cream-200 pt-1">
                集點規則：每消費 NT${db.settings.pointsEarnPerAmount} 累積 1 點 · 每 1 點可折抵 NT$
                {db.settings.pointsRedeemValue}
              </div>
            </section>

            {/* Phone Bind / Lookup Form */}
            <form
              onSubmit={handleBindMember}
              className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3"
            >
              <h3 className="text-sm font-bold text-espresso-900 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[#06C755]" />
                查詢 / 綁定會員手機號碼
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="輸入手機號碼 (例 0912345678)"
                  className="min-h-[44px] px-3.5 rounded-2xl bg-cream-50 border border-stone-200 text-sm tabular-nums"
                />
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="您的稱呼"
                  className="min-h-[44px] px-3.5 rounded-2xl bg-cream-50 border border-stone-200 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-2xl bg-espresso-900 text-white text-xs font-bold hover:bg-espresso-700 cursor-pointer"
              >
                儲存並綁定會員資料
              </button>
              {bindMessage && (
                <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-xl px-3 py-2">
                  {bindMessage}
                </div>
              )}
            </form>

            {/* Point Transaction History */}
            <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
              <h3 className="text-sm font-bold text-espresso-900 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amberwarm-600" />
                點數異動明細
              </h3>
              {memberPointHistory.length === 0 ? (
                <p className="text-xs text-espresso-400">尚無點數累積或折抵紀錄</p>
              ) : (
                <div className="divide-y divide-stone-100">
                  {memberPointHistory.map((tx) => (
                    <div key={tx.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-espresso-900">{tx.reason}</div>
                        <div className="text-[11px] text-espresso-400 tabular-nums">
                          {new Date(tx.createdAt).toLocaleString('zh-TW', {
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div
                          className={`font-extrabold ${
                            tx.delta >= 0 ? 'text-emerald-700' : 'text-amberwarm-700'
                          }`}
                        >
                          {tx.delta >= 0 ? `+${tx.delta}` : tx.delta} 點
                        </div>
                        <div className="text-[10px] text-espresso-400">
                          餘額 {tx.balanceAfter}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Orders */}
            <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
              <h3 className="text-sm font-bold text-espresso-900">近期點餐紀錄</h3>
              {memberOrderHistory.length === 0 ? (
                <p className="text-xs text-espresso-400">尚無歷史訂單紀錄</p>
              ) : (
                <div className="space-y-2">
                  {memberOrderHistory.slice(0, 6).map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-2xl bg-cream-50 p-3 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-espresso-900 tabular-nums">
                          #{ord.orderNumber} · {ord.tableNo}
                        </div>
                        <div className="text-espresso-500 mt-0.5">
                          {ord.items.map((i) => `${i.productName}×${i.quantity}`).join('、')}
                        </div>
                      </div>
                      <div className="text-right tabular-nums font-bold text-amberwarm-700">
                        NT${ord.total}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Fixed Bottom Checkout Bar */}
      {pageTab === 'order' && cart.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-40 p-4 bg-white/95 backdrop-blur-md border-t border-stone-200">
          <div className="max-w-lg mx-auto">
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="w-full min-h-[54px] px-6 rounded-3xl bg-[#06C755] text-white font-bold text-base hover:brightness-95 flex items-center justify-between cursor-pointer shadow-soft"
            >
              <span className="tabular-nums">送出點餐 ({totalQty} 份)</span>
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
