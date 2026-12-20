'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Script from 'next/script';
import {
  Smartphone,
  ShoppingBag,
  CheckCircle2,
  Plus,
  Minus,
  Gift,
  Award,
  Clock,
  UserPlus,
  Sparkles,
} from 'lucide-react';
import { usePos } from '@/lib/store';
import { ModifierModal } from '@/components/pos/ModifierModal';
import type { Order, OrderItem, Product } from '@/types/pos';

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
  const {
    db,
    hydrated,
    submitLiffOrder,
    redeemProductWithPoints,
    upsertMember,
  } = usePos();

  const [pageTab, setPageTab] = useState<'order' | 'member'>('order');
  const [activeCat, setActiveCat] = useState('all');
  const [lineUserId, setLineUserId] = useState<string>('');
  const [displayName, setDisplayName] = useState<string>('');
  const [liffStatus, setLiffStatus] = useState<'loading' | 'ready' | 'logged_in' | 'browser_demo'>(
    process.env.NEXT_PUBLIC_LIFF_ID ? 'loading' : 'browser_demo'
  );

  // Registration form for new LINE users
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regError, setRegError] = useState<string | null>(null);

  // Takeout ordering state
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [modProduct, setModProduct] = useState<Product | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<Order | null>(null);
  const [redeemOrder, setRedeemOrder] = useState<Order | null>(null);
  const [redeemError, setRedeemError] = useState<string | null>(null);

  // Detect Rich Menu target (?tab=order or ?tab=member) & optional ?lineUserId= for testing
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qTab = params.get('tab');
    const qUid = params.get('lineUserId');
    if (qTab === 'member') {
      setPageTab('member');
    } else if (qTab === 'order' || params.get('type') === 'takeout') {
      setPageTab('order');
    }
    if (qUid) {
      setLineUserId(qUid);
      setLiffStatus('logged_in');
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
        setLineUserId(profile.userId);
        setDisplayName(profile.displayName || 'LINE 會員');
        setRegName((prev) => prev || profile.displayName || '');
        setLiffStatus('logged_in');
      } else if (liff.isInClient()) {
        // Inside LINE app: trigger login so userId is captured automatically
        liff.login();
      } else {
        setLiffStatus('ready');
      }
    } catch {
      setLiffStatus('browser_demo');
    }
  };

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_LIFF_ID && (window as LiffWindow).liff) {
      void initLiffSdk();
    }
  }, []);

  // Match registered member by LINE userId (or demo fallback phone/localStorage)
  const registeredMember = useMemo(() => {
    if (!lineUserId) return undefined;
    return db.members.find((m) => m.lineUserId === lineUserId);
  }, [db.members, lineUserId]);

  const memberPointHistory = useMemo(() => {
    if (!registeredMember) return [];
    return db.pointTransactions.filter((t) => t.memberId === registeredMember.id);
  }, [db.pointTransactions, registeredMember]);

  const memberOrderHistory = useMemo(() => {
    if (!registeredMember) return [];
    return db.orders.filter(
      (o) =>
        o.status !== 'voided' &&
        (o.memberId === registeredMember.id || o.memberPhone === registeredMember.phone)
    );
  }, [db.orders, registeredMember]);

  const redeemableProducts = useMemo(
    () =>
      db.products.filter(
        (p) => p.available && p.stock > 0 && typeof p.redeemPoints === 'number' && p.redeemPoints > 0
      ),
    [db.products]
  );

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

  const handleRegisterMember = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = regPhone.trim();
    if (!cleanedPhone || cleanedPhone.length < 8) {
      setRegError('請輸入正確的手機號碼（至少 8 碼）');
      return;
    }
    const effectiveUid = lineUserId || `U_WEB_${cleanedPhone}`;
    if (!lineUserId) setLineUserId(effectiveUid);
    upsertMember({
      phone: cleanedPhone,
      name: regName.trim() || displayName || `會員 ${cleanedPhone.slice(-4)}`,
      lineUserId: effectiveUid,
    });
    setRegError(null);
  };

  const handleSubmitTakeout = async () => {
    if (cart.length === 0 || submitting || !registeredMember) return;
    setSubmitting(true);
    try {
      const created = await submitLiffOrder({
        type: 'takeout',
        tableNo: '外帶自取',
        items: cart,
        memberName: registeredMember.name,
        memberPhone: registeredMember.phone,
        lineUserId: registeredMember.lineUserId || lineUserId,
      });
      setCart([]);
      setSubmittedOrder(created);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRedeemProduct = async (product: Product) => {
    if (!registeredMember) return;
    setRedeemError(null);
    try {
      const created = await redeemProductWithPoints({
        product,
        memberId: registeredMember.id,
      });
      setRedeemOrder(created);
    } catch (err) {
      setRedeemError(err instanceof Error ? err.message : '點數兌換失敗');
    }
  };

  if (!hydrated) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-cream-100 text-espresso-500 text-sm">
        載入 LINE 服務中...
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

      {/* Header */}
      <header className="sticky top-0 z-30 glass-panel border-b border-stone-200/70 px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-[#06C755] text-white flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-bold text-espresso-900">{db.settings.storeName}</div>
              <div className="text-[11px] text-espresso-500">
                {registeredMember
                  ? `${registeredMember.name} · ${registeredMember.points} 點`
                  : 'LINE 會員外帶與點數中心'}
              </div>
            </div>
          </div>

          {liffStatus === 'ready' && !lineUserId && (
            <button
              type="button"
              onClick={() => (window as LiffWindow).liff?.login()}
              className="px-3.5 min-h-[36px] rounded-xl bg-[#06C755] text-white text-xs font-bold cursor-pointer"
            >
              LINE 授權登入
            </button>
          )}
        </div>

        {/* Rich Menu Sub-tabs (visible once member is registered) */}
        {registeredMember && (
          <div className="max-w-lg mx-auto mt-2.5 grid grid-cols-2 gap-1.5 bg-cream-200/70 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setPageTab('order')}
              className={`min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                pageTab === 'order' ? 'bg-white text-espresso-900 shadow-xs' : 'text-espresso-600'
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span>外帶點餐</span>
            </button>
            <button
              type="button"
              onClick={() => setPageTab('member')}
              className={`min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                pageTab === 'member' ? 'bg-white text-espresso-900 shadow-xs' : 'text-espresso-600'
              }`}
            >
              <Gift className="w-4 h-4 text-amberwarm-600" />
              <span>會員中心 ({registeredMember.points}點)</span>
            </button>
          </div>
        )}
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* STEP 1: MEMBER REGISTRATION GATE (Auto-captures LINE userId) */}
        {!registeredMember ? (
          <section className="rounded-4xl bg-white border border-stone-200/80 p-6 shadow-glass space-y-5 mt-2">
            <div className="flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-3xl bg-[#06C755]/15 text-[#059643] flex items-center justify-center mb-3">
                <UserPlus className="w-7 h-7" />
              </div>
              <h1 className="text-xl font-bold text-espresso-900">
                歡迎加入 {db.settings.storeName} 會員
              </h1>
              <p className="text-xs text-espresso-500 mt-1 leading-relaxed">
                完成一次會員註冊後，即可立即使用「外帶點餐」與「會員點數兌換商品」服務
              </p>
            </div>

            {lineUserId ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
                <div className="font-bold">已自動帶入您的 LINE User ID</div>
                <div className="font-mono text-[11px] truncate mt-0.5">{lineUserId}</div>
              </div>
            ) : (
              liffStatus === 'ready' && (
                <button
                  type="button"
                  onClick={() => (window as LiffWindow).liff?.login()}
                  className="w-full min-h-[44px] rounded-2xl bg-[#06C755] text-white text-sm font-bold cursor-pointer"
                >
                  使用 LINE 帳號自動帶入資料
                </button>
              )
            )}

            <form onSubmit={handleRegisterMember} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-espresso-700 mb-1">
                  會員稱呼 / LINE 暱稱
                </label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="請輸入您的稱呼"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-cream-50 border border-stone-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-espresso-700 mb-1">
                  手機號碼（集點與取餐核對用）
                </label>
                <input
                  type="tel"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="例如：0912345678"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-cream-50 border border-stone-200 text-sm tabular-nums"
                />
              </div>

              {regError && (
                <div className="text-xs font-semibold text-red-600">{regError}</div>
              )}

              <button
                type="submit"
                className="w-full min-h-[50px] rounded-2xl bg-espresso-900 text-white text-sm font-bold hover:bg-espresso-700 cursor-pointer shadow-sm"
              >
                完成會員註冊，開始{pageTab === 'member' ? '查看會員中心' : '外帶點餐'}
              </button>
            </form>

            {/* Quick Test Profile Helper in Browser Outside LINE */}
            {!lineUserId && (
              <div className="pt-3 border-t border-stone-200/70 space-y-2">
                <div className="text-[11px] text-espresso-400 text-center">
                  若於電腦瀏覽器測試，可點選測試已註冊會員：
                </div>
                <div className="flex flex-wrap gap-2 justify-center">
                  {db.members.slice(0, 2).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        if (m.lineUserId) setLineUserId(m.lineUserId);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-cream-100 text-xs font-bold text-espresso-700 hover:bg-cream-200 cursor-pointer"
                    >
                      測試登入：{m.name} ({m.points}點)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : pageTab === 'order' ? (
          /* STEP 2A: TAKEOUT ORDERING */
          <>
            {submittedOrder && (
              <div className="rounded-3xl bg-emerald-50 border border-emerald-200 p-5 space-y-2 shadow-soft">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-base">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>外帶點餐成功！取餐單號 #{submittedOrder.orderNumber}</span>
                </div>
                <p className="text-xs text-emerald-700 leading-relaxed">
                  已送至門市 POS 並準備出廚房單（預估約 {db.settings.takeoutPrepMinutes} 分鐘）
                  {submittedOrder.pointsEarned > 0 &&
                    `，本次獲得 ${submittedOrder.pointsEarned} 點`}
                  。
                </p>
              </div>
            )}

            <div className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-soft flex items-center justify-between">
              <div>
                <div className="text-xs text-espresso-500">外帶取餐會員</div>
                <div className="text-sm font-bold text-espresso-900">
                  {registeredMember.name}（{registeredMember.phone}）
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-amberwarm-100 text-amberwarm-700 text-xs font-extrabold tabular-nums">
                可用 {registeredMember.points} 點
              </span>
            </div>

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
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-espresso-900">{product.name}</span>
                        {product.redeemPoints && product.redeemPoints > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-amberwarm-100 text-amberwarm-700 text-[10px] font-bold tabular-nums">
                            可 {product.redeemPoints} 點兌換
                          </span>
                        )}
                      </div>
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

            {cart.length > 0 && (
              <section className="rounded-3xl bg-white border border-stone-200 p-4 space-y-2.5">
                <h2 className="text-sm font-bold text-espresso-900">已選外帶餐點</h2>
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
          /* STEP 2B: MEMBER CENTER + POINT PRODUCT REDEMPTION */
          <div className="space-y-4">
            {/* Digital Card */}
            <section className="rounded-4xl bg-gradient-to-br from-espresso-900 to-espresso-700 text-cream-50 p-6 shadow-glass space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-cream-300 font-semibold">
                    {db.settings.storeName} · LINE 會員卡
                  </div>
                  <h2 className="text-xl font-bold mt-1">{registeredMember.name}</h2>
                  <div className="text-xs text-cream-300 tabular-nums">{registeredMember.phone}</div>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center">
                  <Award className="w-6 h-6 text-amberwarm-100" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="rounded-2xl bg-white/10 p-3.5">
                  <div className="text-[11px] text-cream-300">目前可用點數</div>
                  <div className="text-2xl font-extrabold text-amberwarm-100 mt-1 tabular-nums">
                    {registeredMember.points} <span className="text-xs font-medium">點</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/10 p-3.5">
                  <div className="text-[11px] text-cream-300">累積消費總額</div>
                  <div className="text-2xl font-extrabold text-white mt-1 tabular-nums">
                    NT${registeredMember.totalSpent.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-cream-200">
                每消費 NT${db.settings.pointsEarnPerAmount} 累積 1 點 · 點數可直接兌換下方門市商品
              </div>
            </section>

            {/* Redeem Success Banner */}
            {redeemOrder && (
              <div className="rounded-3xl bg-emerald-50 border border-emerald-200 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>商品兌換成功！取餐單號 #{redeemOrder.orderNumber}</span>
                </div>
                <p className="text-xs text-emerald-700">
                  已送出「{redeemOrder.items[0]?.productName}」至門市櫃台準備出餐，請憑單號取餐！
                </p>
              </div>
            )}

            {redeemError && (
              <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-semibold text-red-700">
                {redeemError}
              </div>
            )}

            {/* Point Product Redemption Storefront */}
            <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-espresso-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amberwarm-600" />
                  會員點數兌換商品
                </h3>
                <span className="text-xs font-bold text-amberwarm-700 tabular-nums">
                  我的點數：{registeredMember.points} 點
                </span>
              </div>

              {redeemableProducts.length === 0 ? (
                <p className="text-xs text-espresso-400">目前尚無設定可兌換商品</p>
              ) : (
                <div className="space-y-2.5">
                  {redeemableProducts.map((prod) => {
                    const cost = prod.redeemPoints || 0;
                    const enough = registeredMember.points >= cost;
                    return (
                      <div
                        key={prod.id}
                        className="rounded-2xl bg-cream-50 border border-stone-200/70 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-espresso-900">{prod.name}</div>
                          <div className="text-xs text-espresso-500 tabular-nums">
                            原價 NT${prod.price} · 兌換需{' '}
                            <span className="font-bold text-amberwarm-700">{cost} 點</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!enough}
                          onClick={() => handleRedeemProduct(prod)}
                          className={`min-h-[40px] px-4 rounded-xl text-xs font-bold transition-all shrink-0 ${
                            enough
                              ? 'bg-espresso-900 text-white hover:bg-espresso-700 cursor-pointer'
                              : 'bg-stone-200 text-stone-500 cursor-not-allowed'
                          }`}
                        >
                          {enough ? '立即兌換' : `尚缺 ${cost - registeredMember.points} 點`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Point Transaction History */}
            <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
              <h3 className="text-sm font-bold text-espresso-900 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amberwarm-600" />
                點數累積與兌換明細
              </h3>
              {memberPointHistory.length === 0 ? (
                <p className="text-xs text-espresso-400">尚無點數異動紀錄</p>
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
              <h3 className="text-sm font-bold text-espresso-900">近期點餐與兌換紀錄</h3>
              {memberOrderHistory.length === 0 ? (
                <p className="text-xs text-espresso-400">尚無歷史紀錄</p>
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
                        {ord.total === 0 && ord.pointsUsed > 0
                          ? `-${ord.pointsUsed} 點`
                          : `NT$${ord.total}`}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {registeredMember && pageTab === 'order' && cart.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-40 p-4 bg-white/95 backdrop-blur-md border-t border-stone-200">
          <div className="max-w-lg mx-auto">
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitTakeout}
              className="w-full min-h-[54px] px-6 rounded-3xl bg-[#06C755] text-white font-bold text-base hover:brightness-95 flex items-center justify-between cursor-pointer shadow-soft"
            >
              <span className="tabular-nums">送出外帶點餐 ({totalQty} 份)</span>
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
