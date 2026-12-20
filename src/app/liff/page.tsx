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
  Bell,
  QrCode,
  Ticket,
  Newspaper,
  Store,
  ChevronDown,
  UtensilsCrossed,
  X,
  Phone,
  MapPin,
} from 'lucide-react';
import { usePos } from '@/lib/store';
import { ModifierModal } from '@/components/pos/ModifierModal';
import { NumericInput } from '@/components/common/VirtualNumericKeypad';
import { QrCodeCard } from '@/components/common/QrCodeCard';
import type { Order, OrderItem, OrderType, Product } from '@/types/pos';

interface LiffWindow extends Window {
  liff?: {
    init: (config: { liffId: string }) => Promise<void>;
    isLoggedIn: () => boolean;
    login: () => void;
    getProfile: () => Promise<{ userId: string; displayName: string }>;
    isInClient: () => boolean;
    closeWindow: () => void;
  };
}

export default function LiffOrderingPage() {
  const {
    db,
    activeStoreId,
    activeStore,
    setActiveStoreId,
    hydrated,
    submitLiffOrder,
    redeemProductWithPoints,
    upsertMember,
  } = usePos();

  const [pageTab, setPageTab] = useState<'order' | 'member'>('order');
  const [memberSubTab, setMemberSubTab] = useState<'points' | 'vouchers' | 'news' | 'info'>(
    'points'
  );
  const [orderType, setOrderType] = useState<OrderType>('takeout');
  const [tableNo, setTableNo] = useState<string>('外帶自取');
  const [activeCat, setActiveCat] = useState('all');

  const [lineUserId, setLineUserId] = useState<string>('');
  const [displayName, setDisplayName] = useState<string>('');
  const [liffStatus, setLiffStatus] = useState<'loading' | 'ready' | 'logged_in' | 'browser_demo'>(
    'loading'
  );

  // Registration form
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regError, setRegError] = useState<string | null>(null);
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [justBoundDone, setJustBoundDone] = useState(false);

  // Ordering & Member Modals
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [modProduct, setModProduct] = useState<Product | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<Order | null>(null);
  const [redeemOrder, setRedeemOrder] = useState<Order | null>(null);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);

  const effectiveLiffId =
    activeStore?.lineConfig.liffId?.trim() || process.env.NEXT_PUBLIC_LIFF_ID?.trim() || '';

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qStore = params.get('storeId');
    if (qStore) setActiveStoreId(qStore);

    const qTab = params.get('tab');
    const qTable = params.get('table');
    const qUid = params.get('lineUserId');
    if (qTab === 'member') {
      setPageTab('member');
    } else if (qTab === 'order' || params.get('type') === 'takeout' || qTable) {
      setPageTab('order');
    }
    if (qTable) {
      setOrderType('dine-in');
      setTableNo(qTable);
    }
    if (qUid) {
      setLineUserId(qUid);
      setLiffStatus('logged_in');
    } else if (!effectiveLiffId) {
      setLiffStatus('browser_demo');
    }
  }, [effectiveLiffId, setActiveStoreId]);

  const initLiffSdk = async () => {
    const liff = (window as LiffWindow).liff;
    if (!effectiveLiffId || !liff) return;
    try {
      await liff.init({ liffId: effectiveLiffId });
      if (liff.isLoggedIn()) {
        const profile = await liff.getProfile();
        setLineUserId(profile.userId);
        setDisplayName(profile.displayName || 'LINE 會員');
        setRegName((prev) => prev || profile.displayName || '');
        setLiffStatus('logged_in');
      } else if (liff.isInClient()) {
        liff.login();
      } else {
        setLiffStatus('ready');
      }
    } catch {
      setLiffStatus('browser_demo');
    }
  };

  useEffect(() => {
    if (effectiveLiffId && (window as LiffWindow).liff) {
      void initLiffSdk();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveLiffId]);

  const registeredMember = useMemo(() => {
    if (!lineUserId) return undefined;
    return db.members.find((m) => m.lineUserId === lineUserId);
  }, [db.members, lineUserId]);

  const memberPointHistory = useMemo(() => {
    if (!registeredMember) return [];
    return db.pointTransactions.filter((t) => t.memberId === registeredMember.id);
  }, [db.pointTransactions, registeredMember]);

  const redeemableProducts = useMemo(
    () =>
      db.products.filter(
        (p) =>
          p.available &&
          p.stock > 0 &&
          typeof p.redeemPoints === 'number' &&
          p.redeemPoints > 0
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

  const handleRegisterMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = regPhone.trim();
    if (!cleanedPhone || cleanedPhone.length < 8) {
      setRegError('請輸入正確的手機號碼（至少 8 碼）');
      return;
    }
    setRegSubmitting(true);
    setRegError(null);
    const effectiveUid = lineUserId || `U_WEB_${cleanedPhone}`;
    const finalName = regName.trim() || displayName || `會員 ${cleanedPhone.slice(-4)}`;

    upsertMember({
      phone: cleanedPhone,
      name: finalName,
      lineUserId: effectiveUid,
    });

    try {
      await fetch('/api/line/bind-member', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeId: activeStoreId,
          storeName: db.settings.storeName,
          lineUserId: effectiveUid,
          name: finalName,
          phone: cleanedPhone,
          lineConfig: activeStore?.lineConfig,
        }),
      });
    } catch {
      // ignore offline preview error
    }

    if (!lineUserId) setLineUserId(effectiveUid);
    setRegSubmitting(false);
    setJustBoundDone(true);

    const liff = (window as LiffWindow).liff;
    if (liff?.isInClient?.()) {
      window.setTimeout(() => {
        try {
          liff.closeWindow();
        } catch {
          // ignore if outside LIFF webview
        }
      }, 1500);
    }
  };

  const handleSubmitOrder = async () => {
    if (cart.length === 0 || submitting || !registeredMember) return;
    setSubmitting(true);
    try {
      const created = await submitLiffOrder({
        type: orderType,
        tableNo: orderType === 'dine-in' ? tableNo : '外帶自取',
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
      {effectiveLiffId && (
        <Script
          src="https://static.line-scdn.net/liff/edge/2/sdk.js"
          strategy="afterInteractive"
          onLoad={() => void initLiffSdk()}
        />
      )}

      {/* REGISTRATION GATE (Page 8 Flow) */}
      {!registeredMember ? (
        <main className="max-w-md mx-auto p-4 sm:p-6 pt-8 space-y-5">
          <div className="rounded-4xl bg-white border border-stone-200/80 p-6 shadow-glass space-y-5">
            <div className="flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-3xl bg-[#06C755]/15 text-[#059643] flex items-center justify-center mb-3">
                <UserPlus className="w-7 h-7" />
              </div>
              <h1 className="text-xl font-extrabold text-espresso-900">
                加入 {db.settings.storeName} LINE 會員
              </h1>
              <p className="text-xs text-espresso-500 mt-1.5 leading-relaxed">
                綁定成功後將立即發送 LINE 歡迎通知，並解鎖下方圖文選單「外帶點餐」與「會員中心」！
              </p>
            </div>

            {lineUserId ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800">
                <div className="font-bold">已自動帶入 LINE User ID</div>
                <div className="font-mono text-[11px] truncate mt-0.5">{lineUserId}</div>
              </div>
            ) : (
              liffStatus === 'ready' && (
                <button
                  type="button"
                  onClick={() => (window as LiffWindow).liff?.login()}
                  className="w-full min-h-[44px] rounded-2xl bg-[#06C755] text-white text-sm font-bold cursor-pointer"
                >
                  授權 LINE 帳號自動帶入 ID
                </button>
              )
            )}

            <form onSubmit={handleRegisterMember} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                  您的稱呼 / 姓名
                </label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="例如：王小明"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-cream-50 border border-stone-200 text-sm"
                />
              </div>

              <NumericInput
                label="手機號碼（集點與會員條碼用，點擊內建數字鍵盤輸入）"
                value={regPhone}
                onChangeValue={setRegPhone}
                placeholder="例如：0912345678"
                maxLength={10}
              />

              {regError && (
                <div className="text-xs font-bold text-red-600 bg-red-50 px-3 py-2 rounded-xl">
                  {regError}
                </div>
              )}

              <button
                type="submit"
                disabled={regSubmitting}
                className="w-full min-h-[50px] rounded-2xl bg-espresso-900 hover:bg-espresso-700 disabled:opacity-50 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{regSubmitting ? '綁定中...' : '確認綁定 LINE 會員'}</span>
              </button>
            </form>

            {/* Quick browser preview button using seeded member */}
            <div className="pt-3 border-t border-stone-100 text-center">
              <button
                type="button"
                onClick={() => {
                  const seedUid = db.members[0]?.lineUserId || 'U_MOCK_8821A0912';
                  setLineUserId(seedUid);
                }}
                className="text-xs font-semibold text-amberwarm-700 hover:underline cursor-pointer"
              >
                體驗測試：以示範會員（{db.members[0]?.name || '王雅婷'}）進入預覽 →
              </button>
            </div>
          </div>
        </main>
      ) : justBoundDone ? (
        /* Post-bind confirmation screen (also auto-closes in LINE LIFF) */
        <main className="max-w-md mx-auto p-4 pt-14">
          <div className="rounded-4xl bg-white p-7 text-center shadow-glass border border-stone-200 space-y-4">
            <div className="w-16 h-16 rounded-full bg-[#06C755]/15 text-[#06C755] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h1 className="text-xl font-extrabold text-espresso-900">
              LINE 會員綁定成功！
            </h1>
            <p className="text-xs text-espresso-500 leading-relaxed">
              已為您切換為「外帶點餐 ｜ 會員中心」雙鈕圖文選單並發送綁定完成通知。
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setJustBoundDone(false);
                  setPageTab('order');
                }}
                className="min-h-[46px] rounded-2xl bg-amberwarm-600 text-white text-sm font-bold cursor-pointer"
              >
                立即外帶點餐
              </button>
              <button
                type="button"
                onClick={() => {
                  setJustBoundDone(false);
                  setPageTab('member');
                }}
                className="min-h-[46px] rounded-2xl bg-espresso-900 text-white text-sm font-bold cursor-pointer"
              >
                進入會員中心
              </button>
            </div>
          </div>
        </main>
      ) : pageTab === 'order' ? (
        /* =====================================================================
           TAB 1: iCHEF-STYLE DINE-IN & TAKEOUT ORDERING UI (PDF Page 3)
           ===================================================================== */
        <div className="max-w-lg mx-auto">
          {/* Brand Cover Hero Card */}
          <div className="bg-espresso-900 text-white px-4 pt-4 pb-5 rounded-b-4xl shadow-soft space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amberwarm-600 text-white flex items-center justify-center font-extrabold text-sm">
                  {db.settings.storeName.slice(0, 2)}
                </div>
                <div>
                  <h1 className="text-base font-extrabold leading-tight">
                    {db.settings.storeName}
                  </h1>
                  <div className="flex items-center gap-2 text-[11px] text-cream-200 mt-0.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 font-bold">
                      {db.settings.isOpen ? '營業中' : '休息中'}
                    </span>
                    <span className="tabular-nums">
                      預估約 {db.settings.takeoutPrepMinutes} 分鐘
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPageTab('member')}
                className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Gift className="w-3.5 h-3.5 text-amberwarm-100" />
                <span className="tabular-nums">{registeredMember.points} 點</span>
              </button>
            </div>

            {/* Mode Switcher: Dine-in / Takeout */}
            <div className="flex items-center gap-2 bg-white/10 p-1 rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setOrderType('takeout');
                  setTableNo('外帶自取');
                }}
                className={`flex-1 min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                  orderType === 'takeout'
                    ? 'bg-amberwarm-600 text-white shadow-xs'
                    : 'text-cream-200'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                外帶自取
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrderType('dine-in');
                  if (tableNo === '外帶自取') {
                    setTableNo(db.tables[0]?.name || '1桌');
                  }
                }}
                className={`flex-1 min-h-[38px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                  orderType === 'dine-in'
                    ? 'bg-white text-espresso-900 shadow-xs'
                    : 'text-cream-200'
                }`}
              >
                <UtensilsCrossed className="w-3.5 h-3.5" />
                內用點餐 {orderType === 'dine-in' ? `(${tableNo})` : ''}
              </button>
            </div>

            {orderType === 'dine-in' && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {db.tables
                  .filter((t) => t.active)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTableNo(t.name)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                        tableNo === t.name
                          ? 'bg-amberwarm-600 text-white'
                          : 'bg-white/15 text-cream-100'
                      }`}
                    >
                      {t.name}
                    </button>
                  ))}
              </div>
            )}
          </div>

          <div className="p-4 space-y-4">
            {/* Category Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setActiveCat('all')}
                className={`min-h-[38px] px-4 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer ${
                  activeCat === 'all'
                    ? 'bg-espresso-900 text-white'
                    : 'bg-white border border-stone-200 text-espresso-700'
                }`}
              >
                全部餐點
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCat(cat.id)}
                  className={`min-h-[38px] px-4 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer ${
                    activeCat === cat.id
                      ? 'bg-espresso-900 text-white'
                      : 'bg-white border border-stone-200 text-espresso-700'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Menu List */}
            <div className="space-y-2.5">
              {products.map((p) => {
                const soldOut = p.stock <= 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={soldOut}
                    onClick={() => setModProduct(p)}
                    className={`w-full text-left rounded-3xl p-4 border bg-white flex items-center justify-between gap-3 transition-all ${
                      soldOut
                        ? 'opacity-50 border-stone-200 cursor-not-allowed'
                        : 'border-stone-200/80 shadow-soft hover:border-amberwarm-500 cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-base font-bold text-espresso-900">{p.name}</span>
                        {soldOut && (
                          <span className="px-2 py-0.5 rounded-full bg-stone-200 text-[10px] font-bold">
                            已售完
                          </span>
                        )}
                      </div>
                      {p.description && (
                        <p className="text-xs text-espresso-500 line-clamp-2">{p.description}</p>
                      )}
                      <div className="text-sm font-extrabold text-amberwarm-700 tabular-nums pt-0.5">
                        NT${p.price}
                      </div>
                    </div>
                    {!soldOut && (
                      <span className="w-10 h-10 rounded-2xl bg-espresso-900 text-white flex items-center justify-center shrink-0">
                        <Plus className="w-4 h-4" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {cart.length > 0 && (
              <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-2.5 shadow-soft">
                <div className="text-xs font-bold text-espresso-700">目前購物車明細</div>
                {cart.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-stone-100 last:border-b-0"
                  >
                    <div>
                      <div className="font-bold text-espresso-900">{item.productName}</div>
                      {item.selectedModifiers.length > 0 && (
                        <div className="text-espresso-400">
                          {item.selectedModifiers.map((m) => m.optionName).join(' / ')}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev
                              .map((x) =>
                                x.id === item.id
                                  ? x.quantity > 1
                                    ? {
                                        ...x,
                                        quantity: x.quantity - 1,
                                        lineTotal: x.unitPrice * (x.quantity - 1),
                                      }
                                    : null
                                  : x
                              )
                              .filter((x): x is OrderItem => x !== null)
                          )
                        }
                        className="w-7 h-7 rounded-lg bg-cream-100 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-bold tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev.map((x) =>
                              x.id === item.id
                                ? {
                                    ...x,
                                    quantity: x.quantity + 1,
                                    lineTotal: x.unitPrice * (x.quantity + 1),
                                  }
                                : x
                            )
                          )
                        }
                        className="w-7 h-7 rounded-lg bg-cream-100 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <span className="font-bold text-espresso-900 tabular-nums w-12 text-right">
                        ${item.lineTotal}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {submittedOrder && (
              <div className="rounded-3xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900 space-y-1">
                <div className="font-extrabold flex items-center gap-1.5 text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  已送出訂單 #{submittedOrder.orderNumber}（{submittedOrder.tableNo}）
                </div>
                <p>廚房與門市 POS 已同步接單！預計於取餐後累積點數。</p>
              </div>
            )}
          </div>

          {/* Sticky Bottom Checkout Bar (iChef style) */}
          {cart.length > 0 && (
            <div className="fixed bottom-4 inset-x-4 max-w-lg mx-auto z-40">
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitOrder}
                className="w-full min-h-[54px] px-5 rounded-full bg-espresso-900 hover:bg-espresso-700 text-white shadow-glass flex items-center justify-between cursor-pointer"
              >
                <span className="text-sm font-bold tabular-nums">
                  送出{orderType === 'dine-in' ? `內用 (${tableNo})` : '外帶'}訂單 · {totalQty} 件
                </span>
                <span className="text-base font-extrabold tabular-nums">
                  NT${totalAmount}
                </span>
              </button>
            </div>
          )}
        </div>
      ) : (
        /* =====================================================================
           TAB 2: OCARD-STYLE MEMBER CENTER UI (PDF Pages 4, 5, 6)
           ===================================================================== */
        <div className="max-w-lg mx-auto bg-white min-h-dvh pb-20 shadow-soft">
          {/* Top Brand Bar */}
          <div className="bg-[#23201E] text-white px-4 py-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPageTab('order')}
              className="text-xs font-semibold text-cream-200 hover:text-white cursor-pointer"
            >
              ← 外帶點餐
            </button>
            <div className="text-sm font-bold">{db.settings.storeName}</div>
            <button
              type="button"
              onClick={() => setMemberSubTab('news')}
              aria-label="品牌通知"
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
            </button>
          </div>

          {/* Dark Hero Card with Avatar, Tier & Barcode Button (Page 6 Screenshot) */}
          <div className="relative bg-gradient-to-b from-[#3A312C] via-[#2D2622] to-[#1D1917] text-white px-5 pt-7 pb-5 flex flex-col items-center">
            <div className="w-20 h-20 rounded-full bg-cream-200 border-4 border-white/80 flex items-center justify-center text-espresso-900 font-extrabold text-2xl shadow-lg">
              {registeredMember.name.slice(0, 1)}
            </div>
            <h1 className="mt-2.5 text-lg font-extrabold tracking-wide">
              {registeredMember.name}
            </h1>
            <div className="text-xs font-semibold text-amber-300 tracking-widest uppercase">
              {registeredMember.tier || 'VIP'}
            </div>

            <button
              type="button"
              onClick={() => setShowBarcodeModal(true)}
              className="absolute right-4 bottom-4 flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <QrCode className="w-5 h-5" />
              <span className="text-[10px] font-bold">條碼</span>
            </button>
          </div>

          {/* Ocard 4-Column Tab Strip */}
          <div className="grid grid-cols-4 bg-[#26221F] text-stone-300 border-t border-white/10">
            {[
              {
                id: 'points' as const,
                label: '點數',
                top: <span className="text-xl font-extrabold tabular-nums text-white">{registeredMember.points}</span>,
              },
              {
                id: 'vouchers' as const,
                label: '禮物券',
                top: (
                  <span className="text-xl font-extrabold tabular-nums text-white">
                    {registeredMember.vouchers?.filter((v) => v.status === 'available').length ?? 0}
                  </span>
                ),
              },
              {
                id: 'news' as const,
                label: '品牌動態',
                top: <Newspaper className="w-5 h-5 text-stone-200" />,
              },
              {
                id: 'info' as const,
                label: '品牌資訊',
                top: <Store className="w-5 h-5 text-stone-200" />,
              },
            ].map((t) => {
              const active = memberSubTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMemberSubTab(t.id)}
                  className={`py-3 flex flex-col items-center justify-center gap-1 border-b-3 transition-colors cursor-pointer ${
                    active
                      ? 'border-amber-400 text-white bg-white/5'
                      : 'border-transparent text-stone-400'
                  }`}
                >
                  <div className="h-7 flex items-center justify-center">{t.top}</div>
                  <span className="text-[11px] font-bold">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* SUBTAB 1: POINTS REWARDS, HISTORY & RULES (Pages 4-6) */}
          {memberSubTab === 'points' && (
            <div className="p-4 space-y-6">
              {redeemError && (
                <div className="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700">
                  {redeemError}
                </div>
              )}
              {redeemOrder && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900">
                  <div className="font-extrabold">
                    兌換成功！單號 #{redeemOrder.orderNumber} 已送至門市出餐
                  </div>
                </div>
              )}

              {/* 點數獎勵 Cards (Page 4) */}
              <section className="space-y-2.5">
                <h2 className="text-sm font-extrabold text-espresso-900">點數獎勵</h2>

                <div className="rounded-2xl bg-gradient-to-r from-[#8D7C72] to-[#A99A90] text-white px-4 py-4 flex items-center justify-between shadow-sm">
                  <div>
                    <div className="text-sm font-bold">消費折抵優惠</div>
                    <div className="text-[11px] text-white/80">
                      結帳時報手機號碼可直接以點數折現
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-2xl font-extrabold">1</span>
                    <span className="text-xs ml-1">點</span>
                  </div>
                </div>

                {redeemableProducts.map((p) => {
                  const pts = p.redeemPoints || 0;
                  const canRedeem = registeredMember.points >= pts;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!canRedeem}
                      onClick={() => void handleRedeemProduct(p)}
                      className={`w-full rounded-2xl px-4 py-4 text-left text-white flex items-center justify-between shadow-sm transition-all ${
                        canRedeem
                          ? 'bg-gradient-to-r from-[#362E2A] via-[#4C403A] to-[#2B2420] hover:opacity-95 cursor-pointer'
                          : 'bg-gradient-to-r from-[#524A45] to-[#3B3430] opacity-75 cursor-not-allowed'
                      }`}
                    >
                      <div className="min-w-0 pr-3">
                        <div className="text-sm font-bold truncate">
                          [{db.settings.storeName}] {p.name}
                        </div>
                        <div className="text-[11px] text-stone-300 mt-0.5">
                          {canRedeem ? '點擊立即以點數兌換' : `尚差 ${pts - registeredMember.points} 點`}
                        </div>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <span className="text-2xl font-extrabold">{pts}</span>
                        <span className="text-xs ml-1">點</span>
                      </div>
                    </button>
                  );
                })}
              </section>

              {/* 點數歷史 Ledger (Page 5) */}
              <section className="space-y-3 pt-2 border-t border-stone-200">
                <h2 className="text-sm font-extrabold text-espresso-900">點數歷史</h2>
                {memberPointHistory.length === 0 ? (
                  <p className="text-xs text-espresso-400">尚無點數異動紀錄</p>
                ) : (
                  <div className="divide-y divide-stone-100">
                    {(showAllHistory
                      ? memberPointHistory
                      : memberPointHistory.slice(0, 5)
                    ).map((tx) => {
                      const createdStr = new Date(tx.createdAt).toLocaleDateString('zh-TW');
                      const expStr = tx.expiresAt
                        ? new Date(tx.expiresAt).toLocaleDateString('zh-TW')
                        : new Date(tx.createdAt + 86400000 * 180).toLocaleDateString('zh-TW');
                      return (
                        <div key={tx.id} className="py-3 flex items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="text-xs font-semibold text-espresso-900">
                              {tx.reason}
                            </div>
                            <div className="text-[11px] text-espresso-400 tabular-nums">
                              {createdStr}
                              {tx.delta > 0 && ` · 使用期限 ${expStr}`}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className={`text-xs font-extrabold tabular-nums ${
                                tx.delta >= 0 ? 'text-emerald-700' : 'text-amberwarm-700'
                              }`}
                            >
                              {tx.delta >= 0 ? `+${tx.delta}` : tx.delta} 點
                            </span>
                            <ChevronDown className="w-3.5 h-3.5 text-espresso-300" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {memberPointHistory.length > 5 && (
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => setShowAllHistory((v) => !v)}
                      className="px-5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-bold text-espresso-700 cursor-pointer"
                    >
                      {showAllHistory ? '收合紀錄' : '查看更多'}
                    </button>
                  </div>
                )}
              </section>

              {/* 點數規則 (Page 6) */}
              <section className="pt-3 border-t border-stone-200 text-xs text-espresso-500 leading-relaxed whitespace-pre-line">
                {db.settings.pointsRulesText}
              </section>
            </div>
          )}

          {/* SUBTAB 2: VOUCHERS */}
          {memberSubTab === 'vouchers' && (
            <div className="p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-espresso-900">我的禮物券</h2>
              {(registeredMember.vouchers?.length ?? 0) === 0 ? (
                <div className="rounded-3xl bg-cream-50 p-8 text-center text-xs text-espresso-400">
                  目前尚無可用的禮物券
                </div>
              ) : (
                registeredMember.vouchers?.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-3xl border border-amberwarm-200 bg-amberwarm-50 p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-extrabold text-espresso-900 flex items-center gap-1.5">
                        <Ticket className="w-4 h-4 text-amberwarm-600" />
                        {v.title}
                      </div>
                      <div className="text-xs text-espresso-600 mt-0.5">{v.subtitle}</div>
                      <div className="text-[11px] text-espresso-400 mt-1 tabular-nums">
                        代碼：{v.code} · 到期：{new Date(v.expiresAt).toLocaleDateString('zh-TW')}
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-white text-amberwarm-700 text-xs font-bold">
                      {v.status === 'available' ? '可使用' : '已使用'}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* SUBTAB 3: BRAND NEWS */}
          {memberSubTab === 'news' && (
            <div className="p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-espresso-900">品牌最新動態</h2>
              {(activeStore?.brandNews ?? []).map((n) => (
                <div
                  key={n.id}
                  className="rounded-3xl border border-stone-200 bg-cream-50 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full bg-espresso-900 text-white text-[10px] font-bold">
                      {n.tag}
                    </span>
                    <span className="text-[11px] text-espresso-400 tabular-nums">
                      {new Date(n.publishedAt).toLocaleDateString('zh-TW')}
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-espresso-900">{n.title}</div>
                  <p className="text-xs text-espresso-600 leading-relaxed">{n.summary}</p>
                </div>
              ))}
            </div>
          )}

          {/* SUBTAB 4: BRAND INFO */}
          {memberSubTab === 'info' && (
            <div className="p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-espresso-900">門市品牌資訊</h2>
              <div className="rounded-3xl border border-stone-200 bg-cream-50 p-4 space-y-3 text-xs text-espresso-700">
                <div className="flex items-start gap-2">
                  <Store className="w-4 h-4 text-amberwarm-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-espresso-900">{db.settings.storeName}</div>
                    <div>{db.settings.businessHoursText}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-amberwarm-600 shrink-0 mt-0.5" />
                  <span>{db.settings.storeAddress}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-amberwarm-600 shrink-0" />
                  <span className="tabular-nums">{db.settings.storePhone}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Member Barcode Modal */}
      {showBarcodeModal && registeredMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-4xl bg-white p-6 space-y-4 text-center shadow-glass">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-espresso-900">會員結帳條碼</span>
              <button
                type="button"
                onClick={() => setShowBarcodeModal(false)}
                className="w-9 h-9 rounded-full bg-cream-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <QrCodeCard
              url={registeredMember.barcodeCode || registeredMember.phone}
              title={registeredMember.name}
              subtitle={`手機：${registeredMember.phone} · 點數 ${registeredMember.points} 點`}
              size={180}
            />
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
