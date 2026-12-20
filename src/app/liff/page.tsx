'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Script from 'next/script';
import {
  ShoppingBag,
  CheckCircle2,
  Plus,
  Minus,
  Gift,
  Award,
  UserPlus,
  Bell,
  QrCode,
  Ticket,
  Store,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  UtensilsCrossed,
  X,
  Phone,
  MapPin,
  Clock,
  Sparkles,
  User,
  Trash2,
  ReceiptText,
  AlertCircle,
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
    stores,
    activeStoreId,
    activeStore,
    storeNotFound,
    setActiveStoreId,
    hydrated,
    remoteReady,
    submitLiffOrder,
    redeemProductWithPoints,
    upsertMember,
  } = usePos();

  const [pageTab, setPageTab] = useState<'order' | 'member'>('order');
  const [orderSubTab, setOrderSubTab] = useState<'menu' | 'orders'>('menu');
  const [memberSubTab, setMemberSubTab] = useState<'points' | 'vouchers' | 'news' | 'info'>(
    'points'
  );
  const [orderType, setOrderType] = useState<OrderType>('takeout');
  const [tableNo, setTableNo] = useState<string>('外帶自取');
  const [isTableQrMode, setIsTableQrMode] = useState(false);
  const [skipRegForTableQr, setSkipRegForTableQr] = useState(false);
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
  const [bindDiagnostic, setBindDiagnostic] = useState<{
    switchedRichMenu: boolean;
    message?: string;
  } | null>(null);
  const [sdkLoaded, setSdkLoaded] = useState(false);

  // Ordering & Member Modals
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [cartSheetOpen, setCartSheetOpen] = useState(false);
  const [modProduct, setModProduct] = useState<Product | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<Order | null>(null);

  const [confirmRedeemProduct, setConfirmRedeemProduct] = useState<Product | null>(null);
  const [redeemOrder, setRedeemOrder] = useState<Order | null>(null);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);

  const effectiveLiffId =
    activeStore?.lineConfig.liffId?.trim() || process.env.NEXT_PUBLIC_LIFF_ID?.trim() || '';

  useEffect(() => {
    const rawParams = new URLSearchParams(window.location.search);
    const liffState = rawParams.get('liff.state');
    const mergedParams = new URLSearchParams(window.location.search);
    if (liffState) {
      const cleanedState = liffState.startsWith('?') ? liffState.slice(1) : liffState.replace(/^[^?]*\?/, '');
      const stateParams = new URLSearchParams(cleanedState);
      stateParams.forEach((v, k) => {
        if (!mergedParams.has(k)) mergedParams.set(k, v);
      });
    }

    const qStore = mergedParams.get('storeId');
    if (qStore) setActiveStoreId(qStore);

    const qTab = mergedParams.get('tab');
    const qTable = mergedParams.get('table');
    const qUid = mergedParams.get('lineUserId');
    if (qTable) {
      setIsTableQrMode(true);
      setOrderType('dine-in');
      setTableNo(qTable);
      setPageTab('order');
    } else if (qTab === 'orders') {
      setPageTab('order');
      setOrderSubTab('orders');
    } else if (qTab === 'member') {
      setPageTab('member');
    } else if (qTab === 'order' || mergedParams.get('type') === 'takeout') {
      setPageTab('order');
    }
    if (qUid) {
      setLineUserId(qUid);
      setLiffStatus('logged_in');
    } else if (remoteReady && !effectiveLiffId) {
      setLiffStatus('browser_demo');
    }
  }, [effectiveLiffId, remoteReady, setActiveStoreId]);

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
    if (effectiveLiffId && ((window as LiffWindow).liff || sdkLoaded)) {
      void initLiffSdk();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveLiffId, sdkLoaded]);

  useEffect(() => {
    if (liffStatus !== 'loading') return;
    const timer = window.setTimeout(() => {
      setLiffStatus((prev) => (prev === 'loading' ? 'browser_demo' : prev));
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [liffStatus]);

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

  const myOrders = useMemo(() => {
    return db.orders.filter((o) => {
      if (registeredMember) {
        if (o.memberId === registeredMember.id) return true;
        if (o.memberPhone && o.memberPhone === registeredMember.phone) return true;
      }
      if (isTableQrMode && o.type === 'dine-in' && o.tableNo === tableNo && o.status !== 'voided') {
        return true;
      }
      return false;
    });
  }, [db.orders, isTableQrMode, registeredMember, tableNo]);

  const isClosed = !db.settings.isOpen;
  const isOnlinePaused = isTableQrMode
    ? !db.settings.qrOrderingEnabled
    : !db.settings.takeoutEnabled;
  const isBrowseOnly = isClosed || isOnlinePaused;

  const totalAmount = cart.reduce((s, i) => s + i.lineTotal, 0);
  const totalQty = cart.reduce((s, i) => s + i.quantity, 0);

  const productQtyInCart = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.productId, (map.get(item.productId) ?? 0) + item.quantity);
    }
    return map;
  }, [cart]);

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

    let switchedOk = false;
    let diagnosticMsg: string | undefined;

    try {
      const res = await fetch('/api/line/bind-member', {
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
      const data = (await res.json()) as {
        switchedRichMenu?: boolean;
        switchError?: string;
        reason?: string;
        error?: string;
      };
      switchedOk = Boolean(data.switchedRichMenu);
      diagnosticMsg = data.switchError || data.reason || data.error;
    } catch {
      diagnosticMsg = '網路連線異常，未能呼叫圖文選單切換 API';
    }

    if (!lineUserId) setLineUserId(effectiveUid);
    setBindDiagnostic({
      switchedRichMenu: switchedOk,
      message: diagnosticMsg,
    });
    setRegSubmitting(false);
    setJustBoundDone(true);

    const liff = (window as LiffWindow).liff;
    if (switchedOk && liff?.isInClient?.()) {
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
    if (cart.length === 0 || submitting || isBrowseOnly) return;
    if (!registeredMember && !isTableQrMode) return;
    setSubmitting(true);
    try {
      const created = await submitLiffOrder({
        type: orderType,
        tableNo: orderType === 'dine-in' ? tableNo : '外帶自取',
        items: cart,
        memberName: registeredMember?.name || `${tableNo} 顧客`,
        memberPhone: registeredMember?.phone,
        lineUserId: registeredMember?.lineUserId || lineUserId || undefined,
      });
      setCart([]);
      setCartSheetOpen(false);
      setSubmittedOrder(created);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRedeem = async () => {
    if (!registeredMember || !confirmRedeemProduct) return;
    setRedeemError(null);
    try {
      const created = await redeemProductWithPoints({
        product: confirmRedeemProduct,
        memberId: registeredMember.id,
      });
      setRedeemOrder(created);
      setConfirmRedeemProduct(null);
    } catch (err) {
      setRedeemError(err instanceof Error ? err.message : '點數兌換失敗');
      setConfirmRedeemProduct(null);
    }
  };

  if (!hydrated || !remoteReady) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F6F4F0] text-[#787069] text-sm">
        載入 LINE 門市服務中...
      </div>
    );
  }

  if (stores.length === 0 || storeNotFound || !activeStore) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-[#F6F4F0] p-6 text-center space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-[#1C1815] text-[#F5C542] flex items-center justify-center shadow-sm">
          <Store className="w-7 h-7" />
        </div>
        <h1 className="text-lg font-bold text-[#1C1815]">尚無可用的門市資訊</h1>
        <p className="text-xs text-[#787069] max-w-xs leading-relaxed">
          請確認門市連結是否正確，或請店員於管理後台完成門市建檔。
        </p>
      </div>
    );
  }

  const storeTitle = db.settings.storeName || activeStore.id;
  const storeInitials = storeTitle.slice(0, 2);

  return (
    <div className="min-h-dvh bg-[#F6F4F0] text-[#1C1815]">
      <Script
        src="https://static.line-scdn.net/liff/edge/2/sdk.js"
        strategy="afterInteractive"
        onLoad={() => {
          setSdkLoaded(true);
          void initLiffSdk();
        }}
      />

      {/* =====================================================================
          1. REGISTRATION GATE (Skipped if Table QR guest clicks skip)
         ===================================================================== */}
      {!registeredMember && !(isTableQrMode && skipRegForTableQr) ? (
        <main className="max-w-md mx-auto min-h-dvh flex flex-col bg-[#F6F4F0]">
          {/* Editorial Dark Header */}
          <div className="relative bg-gradient-to-br from-[#231D19] via-[#2F2722] to-[#171310] text-white px-6 pt-12 pb-16 overflow-hidden">
            <div
              className="absolute inset-0 pointer-events-none opacity-45"
              style={{
                background:
                  'radial-gradient(circle at 80% 20%, rgba(245, 197, 66, 0.22), transparent 55%)',
              }}
            />
            <div className="relative flex flex-col items-center text-center space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/20 backdrop-blur-md flex items-center justify-center text-[#F5C542] text-xl font-bold tracking-wider shadow-lg">
                {storeInitials}
              </div>
              <div>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-[#F5C542] uppercase">
                  MEMBERSHIP BINDING
                </p>
                <h1 className="text-xl font-bold tracking-tight text-white mt-1">
                  {storeTitle} LINE 會員卡
                </h1>
              </div>
              <p className="text-xs text-stone-300 max-w-xs leading-relaxed">
                完成手機號碼綁定後，立即開啟外帶點餐與會員集點中心，消費明細將即時推播至您的 LINE。
              </p>
            </div>
          </div>

          {/* Overlapping Form Card */}
          <div className="-mt-8 px-4 pb-8 flex-1">
            <div className="rounded-[28px] bg-white border border-stone-200/80 p-6 shadow-[0_18px_48px_rgba(28,23,20,0.08)] space-y-5">
              {lineUserId ? (
                <div className="rounded-2xl bg-[#06C755]/8 border border-[#06C755]/25 px-3.5 py-2.5 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#06C755] text-white flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#057A37]">已連接您的 LINE 帳號</div>
                    <div className="text-[11px] font-mono text-[#057A37]/80 truncate">
                      {displayName ? `${displayName} · ` : ''}
                      {lineUserId}
                    </div>
                  </div>
                </div>
              ) : effectiveLiffId && liffStatus === 'loading' ? (
                <div className="rounded-2xl bg-[#F8F6F3] border border-stone-200 px-3.5 py-2.5 text-xs text-[#6E6760] text-center font-medium">
                  正在透過 LINE LIFF 讀取您的會員帳號...
                </div>
              ) : (
                liffStatus === 'ready' && (
                  <button
                    type="button"
                    onClick={() => (window as LiffWindow).liff?.login()}
                    className="w-full min-h-[46px] rounded-2xl bg-[#06C755] hover:bg-[#05b54d] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    授權 LINE 帳號自動帶入資料
                  </button>
                )
              )}

              <form onSubmit={handleRegisterMember} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#3D3630] mb-1.5">
                    會員姓名 / 稱呼
                  </label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="請輸入您的稱呼"
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F8F6F3] border border-stone-200/90 text-sm text-[#1C1815] placeholder:text-[#9E958C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309]"
                  />
                </div>

                <NumericInput
                  label="手機號碼（會員條碼與集點辨識，點擊使用安全數字鍵盤）"
                  value={regPhone}
                  onChangeValue={setRegPhone}
                  placeholder="09xxxxxxxx"
                  maxLength={10}
                />

                {regError && (
                  <div
                    role="alert"
                    className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-xl"
                  >
                    {regError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={regSubmitting || (Boolean(effectiveLiffId) && liffStatus === 'loading' && !lineUserId)}
                  className="w-full min-h-[52px] rounded-2xl bg-[#1C1815] hover:bg-[#322A25] disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#F5C542]" />
                  <span>{regSubmitting ? '正在綁定會員...' : '確認綁定 LINE 會員'}</span>
                </button>

                {isTableQrMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setSkipRegForTableQr(true);
                      setPageTab('order');
                    }}
                    className="w-full min-h-[44px] rounded-2xl bg-[#F4F1EC] hover:bg-[#EAE5DD] text-[#3D3630] text-xs font-bold cursor-pointer"
                  >
                    略過會員綁定，直接為「{tableNo}」桌邊點餐 →
                  </button>
                )}
              </form>
            </div>
          </div>
        </main>
      ) : justBoundDone ? (
        /* =====================================================================
           2. POST-BIND CONFIRMATION
           ===================================================================== */
        <main className="max-w-md mx-auto min-h-dvh flex items-center justify-center p-5 bg-[#F6F4F0]">
          <div className="w-full rounded-[28px] bg-white p-7 text-center shadow-[0_18px_48px_rgba(28,23,20,0.08)] border border-stone-200/80 space-y-5">
            <div className="w-16 h-16 rounded-full bg-[#06C755]/12 text-[#06C755] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-[#1C1815]">LINE 會員綁定成功</h1>
              <p className="text-xs text-[#787069] leading-relaxed">
                {bindDiagnostic?.switchedRichMenu
                  ? '已成功切換為「外帶點餐 ｜ 會員中心」圖文選單，現在即可開始線上點餐與累積點數。'
                  : '會員資料已建檔完成，現在即可開始線上點餐與累積點數。'}
              </p>
              {bindDiagnostic && !bindDiagnostic.switchedRichMenu && bindDiagnostic.message && (
                <div className="mt-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-800 text-left leading-relaxed">
                  <span className="font-bold">圖文選單切換提醒：</span>
                  {bindDiagnostic.message}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setJustBoundDone(false);
                  setPageTab('order');
                }}
                className="min-h-[48px] rounded-2xl bg-[#B45309] hover:bg-[#92400E] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                立即點餐
              </button>
              <button
                type="button"
                onClick={() => {
                  setJustBoundDone(false);
                  setPageTab('member');
                }}
                className="min-h-[48px] rounded-2xl bg-[#1C1815] hover:bg-[#322A25] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                會員中心
              </button>
            </div>
          </div>
        </main>
      ) : pageTab === 'order' ? (
        /* =====================================================================
           3. iCHEF-STYLE DINE-IN & TAKEOUT ORDERING UI (PDF Page 3)
           ===================================================================== */
        <div className="max-w-md mx-auto min-h-dvh bg-[#F6F4F0] pb-32 shadow-[0_0_40px_rgba(0,0,0,0.05)]">
          {/* Atmospheric Culinary Cover Banner */}
          <div className="relative h-36 bg-gradient-to-br from-[#231D19] via-[#342A23] to-[#171310] px-4 pt-3.5 overflow-hidden">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle at 85% 15%, rgba(217,119,6,0.28), transparent 55%), radial-gradient(circle at 15% 85%, rgba(245,197,66,0.12), transparent 50%)',
              }}
            />
            <div className="relative flex items-center justify-between">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold backdrop-blur-md ${
                  db.settings.isOpen
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                    : 'bg-stone-500/25 text-stone-200 border border-white/15'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    db.settings.isOpen ? 'bg-emerald-400' : 'bg-stone-400'
                  }`}
                />
                {db.settings.isOpen ? '營業中' : '目前休息中'}
              </span>

              {registeredMember ? (
                <button
                  type="button"
                  onClick={() => setPageTab('member')}
                  className="min-h-[34px] px-3 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 backdrop-blur-md text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Gift className="w-3.5 h-3.5 text-[#F5C542]" />
                  <span className="tabular-nums">{registeredMember.points} 點</span>
                  <ChevronRight className="w-3.5 h-3.5 text-white/70" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSkipRegForTableQr(false)}
                  className="min-h-[34px] px-3 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 backdrop-blur-md text-white text-xs font-semibold cursor-pointer"
                >
                  登入綁定集點
                </button>
              )}
            </div>
          </div>

          {/* Floating Store Info & Mode Toggle Card */}
          <div className="-mt-14 px-3.5 relative z-10">
            <div className="rounded-[22px] bg-white border border-stone-200/80 p-4 shadow-[0_10px_30px_rgba(28,23,20,0.08)] space-y-3.5">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#1C1815] text-[#F5C542] flex items-center justify-center font-bold text-base shrink-0 shadow-xs">
                  {storeInitials}
                </div>
                <div className="min-w-0 flex-1">
                  <h1 className="text-lg font-bold text-[#1C1815] tracking-tight truncate">
                    {storeTitle}
                  </h1>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#787069] mt-0.5">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3 text-[#B45309]" />
                      約 {db.settings.takeoutPrepMinutes} 分鐘取餐
                    </span>
                    {db.settings.storeAddress && (
                      <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                        <MapPin className="w-3 h-3 text-[#B45309] shrink-0" />
                        {db.settings.storeAddress}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Mode Badge (Takeout only, or locked Table QR) + Menu / My Orders Tabs */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F8F6F3] border border-stone-200/70 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-[#1C1815]">
                    {isTableQrMode ? (
                      <>
                        <UtensilsCrossed className="w-3.5 h-3.5 text-[#B45309]" />
                        <span>內用掃碼點餐 · {tableNo}</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-3.5 h-3.5 text-[#B45309]" />
                        <span>外帶線上點餐</span>
                      </>
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-[#787069]">
                    {db.settings.checkoutTiming === 'pay_first' ? '櫃檯先結帳' : '餐後至櫃檯結帳'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 bg-[#F4F1EC] p-1 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setOrderSubTab('menu')}
                    className={`min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      orderSubTab === 'menu'
                        ? 'bg-white text-[#1C1815] shadow-xs'
                        : 'text-[#6E6760] hover:text-[#1C1815]'
                    }`}
                  >
                    <UtensilsCrossed className="w-3.5 h-3.5 text-[#B45309]" />
                    瀏覽菜單 / 點餐
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderSubTab('orders')}
                    className={`min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      orderSubTab === 'orders'
                        ? 'bg-white text-[#1C1815] shadow-xs'
                        : 'text-[#6E6760] hover:text-[#1C1815]'
                    }`}
                  >
                    <ReceiptText className="w-3.5 h-3.5 text-[#B45309]" />
                    <span>我的訂單</span>
                    {myOrders.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#1C1815] text-white text-[10px] tabular-nums">
                        {myOrders.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {orderSubTab === 'menu' ? (
            <>
              {/* Browse-only Notice when shop is closed or online ordering paused */}
              {isBrowseOnly && (
                <div className="px-3.5 pt-3">
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                    <AlertCircle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">
                        {isClosed ? '目前為非營業時間' : '門市暫停線上接單'}
                      </div>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        現在僅供瀏覽菜單內容，暫不開放線上加入購物車與送出訂單。
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Sticky Category Pills */}
              {categories.length > 0 && (
                <div className="sticky top-0 z-20 bg-[#F6F4F0]/95 backdrop-blur-md px-3.5 py-3 border-b border-stone-200/70 mt-2">
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setActiveCat('all')}
                      className={`min-h-[36px] px-4 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        activeCat === 'all'
                          ? 'bg-[#1C1815] text-white shadow-xs'
                          : 'bg-white text-[#5C554E] border border-stone-200/90 hover:border-stone-300'
                      }`}
                    >
                      全部餐點
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setActiveCat(cat.id)}
                        className={`min-h-[36px] px-4 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                          activeCat === cat.id
                            ? 'bg-[#1C1815] text-white shadow-xs'
                            : 'bg-white text-[#5C554E] border border-stone-200/90 hover:border-stone-300'
                        }`}
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Main Menu Feed */}
              <div className="px-3.5 pt-3 space-y-3">
                {submittedOrder && (
                  <div
                    className={`rounded-2xl border p-4 space-y-2 ${
                      db.settings.checkoutTiming === 'pay_first'
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          db.settings.checkoutTiming === 'pay_first'
                            ? 'text-[#B45309]'
                            : 'text-emerald-600'
                        }`}
                      />
                      <div className="text-xs space-y-1">
                        <div className="font-bold text-sm tabular-nums">
                          已送出訂單 #{submittedOrder.orderNumber}（{submittedOrder.tableNo}）
                        </div>
                        <p className="font-semibold leading-relaxed">
                          {db.settings.checkoutTiming === 'pay_first'
                            ? '先結帳提醒：本門市採「先結帳」模式，請前往櫃檯完成結帳，收款確認後廚房即為您製作！'
                            : '餐後結帳提醒：訂單已送達門市廚房開始製作！請於取餐或離席前再至櫃檯結帳即可。'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setOrderSubTab('orders')}
                          className="underline font-bold cursor-pointer"
                        >
                          查看訂單狀態 →
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {products.length === 0 ? (
                  <div className="rounded-[22px] bg-white border border-stone-200/80 p-10 text-center space-y-2">
                    <UtensilsCrossed className="w-8 h-8 text-[#B5AEA6] mx-auto" />
                    <div className="text-sm font-bold text-[#3D3630]">目前尚未上架餐點</div>
                    <p className="text-xs text-[#8C857E]">
                      門市管理者可於後台「店家菜單建檔」新增分類與餐點品項。
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {products.map((p) => {
                      const soldOut = p.stock <= 0;
                      const qtyInCart = productQtyInCart.get(p.id) ?? 0;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={soldOut && !isBrowseOnly}
                          onClick={() => setModProduct(p)}
                          className={`w-full text-left rounded-[20px] bg-white p-3.5 border flex items-stretch justify-between gap-3 transition-all ${
                            soldOut
                              ? 'opacity-55 border-stone-200'
                              : 'border-stone-200/80 shadow-[0_2px_10px_rgba(28,23,20,0.03)] hover:border-[#B45309]/50 active:scale-[0.99] cursor-pointer'
                          }`}
                        >
                          <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <h3 className="text-[15px] font-bold text-[#1C1815] leading-snug">
                                  {p.name}
                                </h3>
                                {!isBrowseOnly && qtyInCart > 0 && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#B45309] text-white text-[10px] font-bold tabular-nums">
                                    已選 {qtyInCart}
                                  </span>
                                )}
                                {soldOut && (
                                  <span className="px-2 py-0.5 rounded-full bg-stone-200 text-stone-600 text-[10px] font-bold">
                                    已售完
                                  </span>
                                )}
                              </div>
                              {p.description && (
                                <p className="text-xs text-[#787069] line-clamp-2 mt-1 leading-relaxed">
                                  {p.description}
                                </p>
                              )}
                            </div>

                            <div className="pt-3 flex items-center gap-2">
                              <span className="text-[15px] font-extrabold text-[#1C1815] tabular-nums">
                                NT${p.price}
                              </span>
                              {p.modifiers.length > 0 && !soldOut && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#F6F4F0] text-[#6E6760]">
                                  客製選項
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="relative shrink-0 w-24 h-24 rounded-2xl overflow-hidden bg-[#F3EFE9] border border-stone-200/60 flex items-center justify-center">
                            {p.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={p.imageUrl}
                                alt={p.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <UtensilsCrossed className="w-6 h-6 text-[#BFB7AE]" />
                            )}

                            {!soldOut && !isBrowseOnly && (
                              <span className="absolute right-1.5 bottom-1.5 w-8 h-8 rounded-full bg-[#1C1815] text-white shadow-md flex items-center justify-center">
                                <Plus className="w-4 h-4" />
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Floating Dark Pill Cart Bar (Only when online ordering enabled) */}
              {!isBrowseOnly && cart.length > 0 && (
                <div className="fixed bottom-4 inset-x-3.5 max-w-md mx-auto z-40">
                  <button
                    type="button"
                    onClick={() => setCartSheetOpen(true)}
                    className="w-full min-h-[56px] px-5 rounded-full bg-[#1C1815] hover:bg-[#2F2722] text-white shadow-[0_14px_34px_rgba(28,23,20,0.32)] flex items-center justify-between transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded-full bg-[#F5C542] text-[#1C1815] text-xs font-extrabold flex items-center justify-center tabular-nums">
                        {totalQty}
                      </span>
                      <span className="text-sm font-bold">查看購物車明細</span>
                    </div>
                    <span className="text-base font-extrabold tabular-nums">
                      NT${totalAmount}
                    </span>
                  </button>
                </div>
              )}
            </>
          ) : (
            /* ===============================================================
               MY ORDERS TAB (Customer Live Order Status)
               =============================================================== */
            <div className="px-3.5 pt-4 space-y-3">
              <h2 className="text-sm font-bold text-[#1C1815]">我的點餐訂單紀錄</h2>
              {myOrders.length === 0 ? (
                <div className="rounded-[22px] bg-white border border-stone-200/80 p-10 text-center space-y-2">
                  <ReceiptText className="w-8 h-8 text-[#BFB7AE] mx-auto" />
                  <div className="text-sm font-bold text-[#3D3630]">目前尚無訂單紀錄</div>
                  <p className="text-xs text-[#8C857E]">
                    點餐送出後可在此即時查看廚房製作進度與結帳狀態。
                  </p>
                </div>
              ) : (
                myOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-[22px] bg-white border border-stone-200/80 p-4 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-base font-extrabold text-[#1C1815] tabular-nums">
                            #{ord.orderNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#F4F1EC] text-[11px] font-bold text-[#3D3630]">
                            {ord.type === 'dine-in' ? `內用 ${ord.tableNo}` : ord.tableNo}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8C857E] mt-0.5 tabular-nums">
                          {new Date(ord.createdAt).toLocaleString('zh-TW')}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            ord.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : ord.status === 'preparing'
                              ? 'bg-amber-100 text-[#B45309]'
                              : ord.status === 'voided'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-stone-200 text-[#3D3630]'
                          }`}
                        >
                          {ord.status === 'pending'
                            ? '待製作'
                            : ord.status === 'preparing'
                            ? '廚房製作中'
                            : ord.status === 'completed'
                            ? '已完成出餐'
                            : '已作廢'}
                        </span>
                        {ord.status !== 'voided' && (
                          <span
                            className={`text-[10px] font-bold ${
                              ord.paid === false ? 'text-red-600' : 'text-emerald-700'
                            }`}
                          >
                            {ord.paid === false ? '請至櫃檯結帳' : '已完成付款'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#FAF8F5] p-3 space-y-1 text-xs">
                      {ord.items.map((item) => (
                        <div key={item.id} className="flex justify-between gap-2">
                          <span className="text-[#2C2723] font-medium">
                            {item.productName} × {item.quantity}
                          </span>
                          <span className="font-bold tabular-nums text-[#1C1815]">
                            NT${item.lineTotal}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-stone-100 text-xs">
                      <span className="text-[#787069]">
                        {ord.paid === false
                          ? db.settings.checkoutTiming === 'pay_first'
                            ? '請先至櫃檯結帳後開火製作'
                            : '離席前至櫃檯結帳即可'
                          : `已累積 ${ord.pointsEarned} 點`}
                      </span>
                      <span className="text-base font-extrabold text-[#1C1815] tabular-nums">
                        NT${ord.total}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Slide-Up Cart Review Sheet */}
          {cartSheetOpen && (
            <div
              className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-md rounded-t-[28px] bg-white p-5 space-y-4 max-h-[82dvh] flex flex-col shadow-2xl">
                <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                  <div>
                    <h2 className="text-base font-bold text-[#1C1815]">確認點餐明細</h2>
                    <p className="text-xs text-[#787069]">
                      {orderType === 'dine-in' ? `內用 · ${tableNo}` : '外帶自取'} ·{' '}
                      {registeredMember ? `會員 ${registeredMember.name}` : '桌邊點餐顧客'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCartSheetOpen(false)}
                    aria-label="關閉購物車"
                    className="w-9 h-9 rounded-full bg-[#F4F1EC] flex items-center justify-center text-[#1C1815] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-stone-100">
                  {cart.map((item) => (
                    <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-[#1C1815]">{item.productName}</div>
                        {item.selectedModifiers.length > 0 && (
                          <div className="text-xs text-[#787069] mt-0.5">
                            {item.selectedModifiers.map((m) => m.optionName).join(' / ')}
                          </div>
                        )}
                        {item.note && (
                          <div className="text-[11px] text-[#B45309] mt-0.5">備註：{item.note}</div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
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
                          className="w-8 h-8 rounded-full bg-[#F4F1EC] flex items-center justify-center text-[#1C1815] cursor-pointer"
                          aria-label="減少數量"
                        >
                          {item.quantity === 1 ? (
                            <Trash2 className="w-3.5 h-3.5 text-red-600" />
                          ) : (
                            <Minus className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <span className="w-5 text-center text-sm font-bold tabular-nums">
                          {item.quantity}
                        </span>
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
                          className="w-8 h-8 rounded-full bg-[#F4F1EC] flex items-center justify-center text-[#1C1815] cursor-pointer"
                          aria-label="增加數量"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-16 text-right text-sm font-bold tabular-nums text-[#1C1815]">
                          NT${item.lineTotal}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-stone-200 space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-[#6E6760]">訂單合計</span>
                    <span className="text-xl font-extrabold text-[#1C1815] tabular-nums">
                      NT${totalAmount}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={submitting || cart.length === 0}
                    onClick={handleSubmitOrder}
                    className="w-full min-h-[52px] rounded-2xl bg-[#1C1815] hover:bg-[#2F2722] disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#F5C542]" />
                    <span>
                      {submitting
                        ? '正在傳送訂單至門市...'
                        : `送出${orderType === 'dine-in' ? `內用 (${tableNo})` : '外帶'}訂單`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : registeredMember ? (
        /* =====================================================================
           4. OCARD-STYLE MEMBER CENTER UI (PDF Pages 4, 5, 6 Faithful Craft)
           ===================================================================== */
        <div className="max-w-md mx-auto bg-white min-h-dvh pb-16 shadow-[0_0_40px_rgba(0,0,0,0.06)]">
          {/* Clean Top Bar */}
          <header className="bg-[#231F1D] text-white px-3.5 h-12 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPageTab('order')}
              className="min-h-[36px] px-2 -ml-1 rounded-lg hover:bg-white/10 text-xs font-medium text-stone-200 flex items-center gap-1 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              點餐
            </button>
            <div className="text-[15px] font-bold tracking-wide truncate max-w-[200px]">
              {storeTitle}
            </div>
            <button
              type="button"
              onClick={() => setMemberSubTab('news')}
              aria-label="品牌動態通知"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/10 text-stone-200 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
            </button>
          </header>

          {/* Luxury Dark Hero Cover with Centered Avatar & Barcode Trigger (PDF Page 6) */}
          <div className="relative h-[206px] bg-gradient-to-b from-[#3A302A] via-[#26201C] to-[#171311] text-white flex flex-col items-center justify-center overflow-hidden">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle at 50% 28%, rgba(245,197,66,0.18), transparent 62%), radial-gradient(circle at 85% 80%, rgba(180,83,9,0.22), transparent 55%)',
              }}
            />

            <div className="relative z-10 flex flex-col items-center">
              <div className="w-20 h-20 rounded-full bg-[#E6E2DE] border-[3px] border-white/95 shadow-[0_10px_28px_rgba(0,0,0,0.45)] flex items-center justify-center">
                <User className="w-10 h-10 text-[#9B958F]" />
              </div>
              <h1 className="mt-3 text-[18px] font-bold tracking-wide text-white">
                {registeredMember.name}
              </h1>
              <div className="text-[11px] font-medium text-stone-300 tracking-[0.22em] uppercase mt-0.5">
                {registeredMember.tier || 'VIP'}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowBarcodeModal(true)}
              className="absolute right-4 bottom-3.5 z-10 flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-white/90 hover:text-white transition-colors cursor-pointer"
            >
              <QrCode className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-wider">條碼</span>
            </button>
          </div>

          {/* 4-Column Dark Metallic Tab Strip (PDF Pages 4-6) */}
          <nav
            aria-label="會員中心分頁"
            className="grid grid-cols-4 bg-gradient-to-b from-[#292320] to-[#1D1916] border-t border-white/10"
          >
            {[
              {
                id: 'points' as const,
                label: '點數',
                top: (
                  <span className="text-[22px] font-light tabular-nums text-white leading-none">
                    {registeredMember.points}
                  </span>
                ),
              },
              {
                id: 'vouchers' as const,
                label: '禮物券',
                top: (
                  <span className="text-[22px] font-light tabular-nums text-white leading-none">
                    {registeredMember.vouchers?.filter((v) => v.status === 'available').length ?? 0}
                  </span>
                ),
              },
              {
                id: 'news' as const,
                label: '品牌動態',
                top: <Award className="w-5 h-5 text-stone-200" />,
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
                  className={`py-3 flex flex-col items-center justify-center gap-1.5 border-b-[3px] transition-all cursor-pointer ${
                    active
                      ? 'border-[#F5C542] text-white bg-white/[0.04]'
                      : 'border-transparent text-stone-400 hover:text-stone-200'
                  }`}
                >
                  <div className="h-6 flex items-center justify-center">{t.top}</div>
                  <span className="text-[11px] font-medium">{t.label}</span>
                </button>
              );
            })}
          </nav>

          {/* SUBTAB 1: POINTS REWARDS, HISTORY & RULES */}
          {memberSubTab === 'points' && (
            <div className="px-4 py-5 space-y-7">
              {redeemError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700"
                >
                  {redeemError}
                </div>
              )}
              {redeemOrder && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold">
                    兌換成功！單號 #{redeemOrder.orderNumber} 已送至門市出餐
                  </span>
                </div>
              )}

              {/* 點數獎勵 Banner Cards (PDF Page 4 Style) */}
              <section className="space-y-2.5">
                <h2 className="text-[14px] font-bold text-[#2C2723]">點數獎勵</h2>

                <div
                  className="relative rounded-xl h-[68px] px-4 flex items-center justify-between overflow-hidden shadow-xs"
                  style={{
                    background:
                      'linear-gradient(115deg, #6E625B 0%, #8C7F76 55%, #A3968D 100%)',
                  }}
                >
                  <div className="relative z-10 min-w-0 pr-3">
                    <div className="text-[14px] font-medium text-white">消費折抵優惠</div>
                    <div className="text-[11px] text-white/80 mt-0.5">
                      結帳出示會員條碼，每 {db.settings.pointsRedeemValue} 元可用 1 點折抵
                    </div>
                  </div>
                  <div className="relative z-10 text-right tabular-nums shrink-0 text-white">
                    <span className="text-[28px] font-light leading-none">1</span>
                    <span className="text-[11px] ml-0.5 opacity-90">點</span>
                  </div>
                </div>

                {redeemableProducts.map((p, idx) => {
                  const pts = p.redeemPoints || 0;
                  const canRedeem = registeredMember.points >= pts;
                  const gradients = [
                    'linear-gradient(115deg, #211C19 0%, #3D322B 60%, #191513 100%)',
                    'linear-gradient(115deg, #2B2420 0%, #4A3931 60%, #1F1916 100%)',
                    'linear-gradient(115deg, #1E2428 0%, #364147 60%, #171C1F 100%)',
                  ];
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!canRedeem}
                      onClick={() => setConfirmRedeemProduct(p)}
                      style={{ background: gradients[idx % gradients.length] }}
                      className={`relative w-full rounded-xl h-[68px] px-4 text-left text-white flex items-center justify-between overflow-hidden shadow-xs transition-opacity ${
                        canRedeem ? 'hover:opacity-95 cursor-pointer' : 'opacity-65 cursor-not-allowed'
                      }`}
                    >
                      {p.imageUrl && (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={p.imageUrl}
                            alt=""
                            className="absolute inset-0 w-full h-full object-cover opacity-35"
                          />
                          <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/70" />
                        </>
                      )}
                      <div className="relative z-10 min-w-0 pr-3">
                        <div className="text-[14px] font-medium text-white truncate">
                          [{storeTitle}] {p.name}
                        </div>
                        <div className="text-[11px] text-white/75 mt-0.5">
                          {canRedeem ? '點擊立即兌換贈品' : `尚差 ${pts - registeredMember.points} 點`}
                        </div>
                      </div>
                      <div className="relative z-10 text-right tabular-nums shrink-0 text-white">
                        <span className="text-[28px] font-light leading-none">{pts}</span>
                        <span className="text-[11px] ml-0.5 opacity-90">點</span>
                      </div>
                    </button>
                  );
                })}
              </section>

              {/* 點數歷史 Ledger (PDF Page 5 Style) */}
              <section className="space-y-3 pt-4 border-t border-stone-200/80">
                <h2 className="text-[14px] font-bold text-[#2C2723]">點數歷史</h2>
                {memberPointHistory.length === 0 ? (
                  <p className="text-xs text-[#8C857E] py-2">尚無點數異動紀錄</p>
                ) : (
                  <div className="divide-y divide-stone-200/75">
                    {(showAllHistory
                      ? memberPointHistory
                      : memberPointHistory.slice(0, 5)
                    ).map((tx) => {
                      const createdStr = new Date(tx.createdAt).toLocaleDateString('zh-TW');
                      const expStr = tx.expiresAt
                        ? new Date(tx.expiresAt).toLocaleDateString('zh-TW')
                        : new Date(tx.createdAt + 86400000 * 180).toLocaleDateString('zh-TW');
                      const isExpanded = expandedTxId === tx.id;
                      return (
                        <div key={tx.id} className="py-3.5">
                          <button
                            type="button"
                            onClick={() => setExpandedTxId(isExpanded ? null : tx.id)}
                            className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="text-[13px] font-normal text-[#2C2723] leading-snug">
                                {tx.reason}
                              </div>
                              <div className="text-[11px] text-[#8C857E] tabular-nums space-y-0.5">
                                <div>{createdStr}</div>
                                {tx.delta > 0 && <div>使用期限 {expStr}</div>}
                              </div>
                            </div>
                            <ChevronDown
                              className={`w-4 h-4 text-[#9B958F] shrink-0 transition-transform ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {isExpanded && (
                            <div className="mt-2.5 pt-2.5 border-t border-stone-100 flex items-center justify-between text-xs text-[#6E6760] tabular-nums">
                              <span>點數變動</span>
                              <span
                                className={`font-bold ${
                                  tx.delta >= 0 ? 'text-emerald-700' : 'text-[#B45309]'
                                }`}
                              >
                                {tx.delta >= 0 ? `+${tx.delta}` : tx.delta} 點
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {memberPointHistory.length > 5 && (
                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAllHistory((v) => !v)}
                      className="px-6 py-2 rounded-lg bg-[#F2F0ED] hover:bg-[#E7E3DF] text-xs font-medium text-[#5C554E] transition-colors cursor-pointer"
                    >
                      {showAllHistory ? '收合紀錄' : '查看更多'}
                    </button>
                  </div>
                )}
              </section>

              {/* 點數規則 Typography Block (PDF Page 6 Style) */}
              {db.settings.pointsRulesText && (
                <section className="pt-4 border-t border-stone-200/80 text-[12px] text-[#6E6760] leading-[1.8] whitespace-pre-line">
                  {db.settings.pointsRulesText}
                </section>
              )}
            </div>
          )}

          {/* SUBTAB 2: VOUCHERS */}
          {memberSubTab === 'vouchers' && (
            <div className="p-4 space-y-3">
              <h2 className="text-[14px] font-bold text-[#2C2723]">我的禮物券</h2>
              {(registeredMember.vouchers?.length ?? 0) === 0 ? (
                <div className="rounded-2xl bg-[#F8F6F3] border border-stone-200/70 p-8 text-center space-y-2">
                  <Ticket className="w-7 h-7 text-[#BFB7AE] mx-auto" />
                  <p className="text-xs text-[#8C857E]">目前尚無可用的禮物券</p>
                </div>
              ) : (
                registeredMember.vouchers?.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-stone-200 border-l-4 border-l-[#D97706] bg-[#FCFBF9] p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            v.conditionType === 'conditional'
                              ? 'bg-amber-100 text-[#B45309]'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {v.conditionType === 'conditional'
                            ? v.minSpend && v.minSpend > 0
                              ? `條件式 · 滿 NT$${v.minSpend} 可用`
                              : '條件式優惠券'
                            : '非條件式 · 無門檻'}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-[#1C1815] flex items-center gap-1.5">
                        <Ticket className="w-4 h-4 text-[#D97706] shrink-0" />
                        <span className="truncate">{v.title}</span>
                      </div>
                      <div className="text-xs text-[#6E6760] mt-0.5">{v.subtitle}</div>
                      {v.conditionNote && (
                        <div className="text-[11px] text-[#B45309] mt-0.5">
                          使用條件：{v.conditionNote}
                        </div>
                      )}
                      <div className="text-[11px] text-[#8C857E] mt-1.5 tabular-nums font-mono">
                        代碼：{v.code} · 到期：{new Date(v.expiresAt).toLocaleDateString('zh-TW')}
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
                        v.status === 'available'
                          ? 'bg-amber-100 text-[#B45309]'
                          : 'bg-stone-200 text-stone-500'
                      }`}
                    >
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
              <h2 className="text-[14px] font-bold text-[#2C2723]">品牌最新動態</h2>
              {(activeStore?.brandNews ?? []).length === 0 ? (
                <div className="rounded-2xl bg-[#F8F6F3] border border-stone-200/70 p-8 text-center space-y-2">
                  <Sparkles className="w-7 h-7 text-[#BFB7AE] mx-auto" />
                  <p className="text-xs text-[#8C857E]">目前尚無最新品牌公告</p>
                </div>
              ) : (
                (activeStore?.brandNews ?? []).map((n) => (
                  <div
                    key={n.id}
                    className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5] p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#1C1815] text-[#F5C542] text-[10px] font-bold">
                        {n.tag}
                      </span>
                      <span className="text-[11px] text-[#8C857E] tabular-nums">
                        {new Date(n.publishedAt).toLocaleDateString('zh-TW')}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[#1C1815]">{n.title}</div>
                    <p className="text-xs text-[#6E6760] leading-relaxed">{n.summary}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {/* SUBTAB 4: BRAND INFO */}
          {memberSubTab === 'info' && (
            <div className="p-4 space-y-3">
              <h2 className="text-[14px] font-bold text-[#2C2723]">門市品牌資訊</h2>
              <div className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5] p-4 space-y-3.5 text-xs text-[#4A423C]">
                <div className="flex items-start gap-2.5">
                  <Store className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#1C1815] text-sm">{storeTitle}</div>
                    <div className="text-[#6E6760] mt-0.5">
                      營業時間：{db.settings.businessHoursText || '依門市公告為準'}
                    </div>
                  </div>
                </div>
                {db.settings.storeAddress && (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                    <span>{db.settings.storeAddress}</span>
                  </div>
                )}
                {db.settings.storePhone && (
                  <div className="flex items-center gap-2.5">
                    <Phone className="w-4 h-4 text-[#B45309] shrink-0" />
                    <a
                      href={`tel:${db.settings.storePhone}`}
                      className="tabular-nums font-semibold text-[#1C1815] hover:underline"
                    >
                      {db.settings.storePhone}
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Redeem Confirmation Modal (No Native Confirm) */}
      {confirmRedeemProduct && registeredMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-[#1C1815]">確認使用點數兌換</h3>
            <p className="text-xs text-[#6E6760] leading-relaxed">
              確定消耗{' '}
              <span className="font-bold text-[#B45309] tabular-nums">
                {confirmRedeemProduct.redeemPoints} 點
              </span>{' '}
              兌換「{confirmRedeemProduct.name}」？確認後將直接傳送出餐至門市。
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmRedeemProduct(null)}
                className="flex-1 min-h-[44px] rounded-2xl bg-[#F4F1EC] text-[#1C1815] text-xs font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRedeem()}
                className="flex-1 min-h-[44px] rounded-2xl bg-[#1C1815] text-white text-xs font-bold cursor-pointer"
              >
                確認兌換
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Member Barcode Modal */}
      {showBarcodeModal && registeredMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-[28px] bg-white p-6 space-y-4 text-center shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#1C1815]">會員結帳條碼</span>
              <button
                type="button"
                onClick={() => setShowBarcodeModal(false)}
                aria-label="關閉條碼"
                className="w-9 h-9 rounded-full bg-[#F4F1EC] flex items-center justify-center text-[#1C1815] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <QrCodeCard
              url={registeredMember.barcodeCode || registeredMember.phone}
              title={registeredMember.name}
              subtitle={`手機：${registeredMember.phone} · 目前點數 ${registeredMember.points} 點`}
              size={180}
            />
          </div>
        </div>
      )}

      <ModifierModal
        product={modProduct}
        readOnly={isBrowseOnly}
        onClose={() => setModProduct(null)}
        onConfirm={(item) => {
          if (!isBrowseOnly) setCart((prev) => [...prev, item]);
        }}
      />
    </div>
  );
}
