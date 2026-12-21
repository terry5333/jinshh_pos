'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Script from 'next/script';
import {
  CheckCircle2,
  Plus,
  Minus,
  Gift,
  UserPlus,
  Bell,
  QrCode,
  Ticket,
  Store,
  ChevronLeft,
  ChevronDown,
  X,
  Phone,
  MapPin,
  Sparkles,
  User,
  Trash2,
  ReceiptText,
} from 'lucide-react';
import { calculateOrderTotals, usePos } from '@/lib/store';
import { applyVoucher } from '@/lib/voucherRules';
import { ModifierModal } from '@/components/pos/ModifierModal';
import { LiffMenu } from '@/components/liff/LiffMenu';
import { TableCheckoutCard } from '@/components/liff/TableCheckoutCard';
import { VoucherPicker } from '@/components/liff/VoucherPicker';
import { normalizeMemberPhone } from '@/lib/memberPhone';
import { hasTodayShift } from '@/lib/businessDay';
import styles from '@/components/liff/liff.module.css';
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
  const [showRegistration, setShowRegistration] = useState(false);
  const [memberSubTab, setMemberSubTab] = useState<'points' | 'vouchers' | 'news' | 'info'>(
    'points'
  );
  const [orderType, setOrderType] = useState<OrderType>('takeout');
  const [tableNo, setTableNo] = useState<string>('外帶自取');
  const [isTableQrMode, setIsTableQrMode] = useState(false);
  const [paramsReady, setParamsReady] = useState(false);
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
  const [membershipChoice, setMembershipChoice] = useState(false);
  const [dineMemberStep, setDineMemberStep] = useState<'choice' | 'phone' | 'register' | 'voucher' | null>(null);
  const [selectedVoucherId, setSelectedVoucherId] = useState<string>();
  const [orderMemberPhone, setOrderMemberPhone] = useState('');
  const [orderMemberError, setOrderMemberError] = useState('');
  const [registrationLaunched, setRegistrationLaunched] = useState(false);
  const [loadingTimedOut, setLoadingTimedOut] = useState(false);
  const [pickupTime, setPickupTime] = useState('asap');
  const [needsUtensils, setNeedsUtensils] = useState(false);
  const [takeoutAnswers, setTakeoutAnswers] = useState<Record<string, string>>({});
  const [clockNow, setClockNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setClockNow(Date.now()), 30000); return () => window.clearInterval(timer); }, []);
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
    if (hydrated && remoteReady) return;
    const timer = window.setTimeout(() => setLoadingTimedOut(true), 12000);
    return () => window.clearTimeout(timer);
  }, [hydrated, remoteReady]);

  useEffect(() => {
    if (!registrationLaunched) return;
    const returnToCart = () => {
      if (document.visibilityState !== 'visible') return;
      setRegistrationLaunched(false);
      setDineMemberStep('phone');
    };
    window.addEventListener('focus', returnToCart);
    document.addEventListener('visibilitychange', returnToCart);
    return () => {
      window.removeEventListener('focus', returnToCart);
      document.removeEventListener('visibilitychange', returnToCart);
    };
  }, [registrationLaunched]);

  useEffect(() => {
    const rawParams = new URLSearchParams(window.location.search);
    const liffState = rawParams.get('liff.state');
    const mergedParams = new URLSearchParams(window.location.search);
    if (liffState) {
      const cleanedState = liffState.startsWith('?')
        ? liffState.slice(1)
        : liffState.replace(/^[^?]*\?/, '');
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
    setParamsReady(true);
    if (qTable) {
      setIsTableQrMode(true);
      setOrderType('dine-in');
      setTableNo(qTable);
      setPageTab('order');
      setOrderSubTab('menu');
    } else if (qTab === 'orders') {
      setPageTab('order');
      setOrderSubTab('orders');
    } else if (qTab === 'member') {
      setPageTab('member');
    } else if (qTab === 'order' || mergedParams.get('type') === 'takeout') {
      setPageTab('order');
      setOrderSubTab('menu');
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
    if (paramsReady && !isTableQrMode && effectiveLiffId && ((window as LiffWindow).liff || sdkLoaded)) {
      void initLiffSdk();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveLiffId, sdkLoaded, paramsReady, isTableQrMode]);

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
      if (submittedOrder && o.id === submittedOrder.id) return true;
      return false;
    });
  }, [db.orders, isTableQrMode, registeredMember, submittedOrder, tableNo]);

  const shiftOpen = hasTodayShift(db.shifts, clockNow);
  const isClosed = !db.settings.isOpen || !shiftOpen;
  const isOnlinePaused = isTableQrMode
    ? !db.settings.qrOrderingEnabled
    : !db.settings.takeoutEnabled;
  const isBrowseOnly = isClosed || isOnlinePaused;
  const browseOnlyReason = !shiftOpen ? '門市尚未完成今日開班，暫時僅供瀏覽菜單' : isClosed
    ? '目前為非營業時間，僅供瀏覽菜單'
    : '門市目前暫停線上點餐接單，僅供瀏覽菜單';

  const totalAmount = cart.reduce((s, i) => s + i.lineTotal, 0);
  const missingTakeoutAnswers = orderType === 'takeout' && (db.settings.takeoutQuestions ?? []).some((q) => q.required && !takeoutAnswers[q.id]);
  const couponPreview = useMemo(() => {
    if (!selectedVoucherId) return null;
    const member = orderType === 'dine-in' || dineMemberStep === 'voucher' ? db.members.find((m) => normalizeMemberPhone(m.phone) === normalizeMemberPhone(orderMemberPhone)) : registeredMember;
    const voucher = member?.vouchers?.find((v) => v.id === selectedVoucherId);
    if (!voucher) return null;
    try {
      const result = applyVoucher(voucher, cart, db.products);
      return { total: calculateOrderTotals(result.items, result.discount, 0).total, gift: result.items.find((i) => i.voucherId)?.productName };
    } catch { return null; }
  }, [selectedVoucherId, orderType, dineMemberStep, db.members, db.products, orderMemberPhone, registeredMember, cart]);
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
    const cleanedPhone = normalizeMemberPhone(regPhone);
    if (!/^09\d{8}$/.test(cleanedPhone)) {
      setRegError('請輸入 09 開頭的 10 碼手機號碼');
      return;
    }
    if (db.members.some((member) => normalizeMemberPhone(member.phone) === cleanedPhone)) {
      setRegError('此手機號碼已建立會員資料，請使用既有會員或洽門市。');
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
    setRegSubmitting(false);
    setJustBoundDone(true);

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
  };

  const handleSubmitOrder = async (dineMemberMode?: 'phone' | 'guest') => {
    if (cart.length === 0 || submitting || isBrowseOnly) return;
    const questions = db.settings.takeoutQuestions ?? [];
    if (orderType === 'takeout' && questions.some((q) => q.required && !takeoutAnswers[q.id])) {
      setOrderMemberError('請先回答所有必填的外帶確認問題。'); return;
    }
    const chosenMember = dineMemberMode === 'phone'
      ? db.members.find((m) => normalizeMemberPhone(m.phone) === normalizeMemberPhone(orderMemberPhone))
      : orderType === 'takeout' && dineMemberMode !== 'guest' && db.settings.membershipEnabled !== false ? registeredMember : undefined;
    if (dineMemberMode === 'phone' && !chosenMember) {
      setOrderMemberError('找不到此電話的會員資料，請確認號碼或選擇加入會員。');
      return;
    }
    setSubmitting(true);
    try {
      const created = await submitLiffOrder({
        type: orderType,
        tableNo: orderType === 'dine-in' ? tableNo : '外帶自取',
        items: cart,
        pickupAt: orderType === 'takeout' ? (pickupTime === 'asap' ? Date.now() + db.settings.takeoutPrepMinutes * 60000 : new Date(pickupTime).getTime()) : undefined,
        needsUtensils: orderType === 'takeout' ? needsUtensils : undefined,
        takeoutAnswers: orderType === 'takeout' ? questions.filter((q) => takeoutAnswers[q.id]).map((q) => ({ question: q.label, answer: takeoutAnswers[q.id] })) : undefined,
        voucherId: chosenMember ? selectedVoucherId : undefined,
        memberName: chosenMember?.name || `${tableNo} 顧客`,
        memberPhone: chosenMember?.phone,
        lineUserId: chosenMember?.lineUserId,
      });
      setCart([]);
      setMembershipChoice(false);
      setDineMemberStep(null); setOrderMemberPhone(''); setOrderMemberError('');
      setSelectedVoucherId(undefined);
      setPickupTime('asap');
      setNeedsUtensils(false);
      setTakeoutAnswers({});
      setCartSheetOpen(false);
      setSubmittedOrder(created);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      setOrderMemberError(error instanceof Error ? error.message : '訂單送出失敗，請重試');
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
      <div className="min-h-dvh flex items-center justify-center bg-[#f8f5f0] text-[#6f655d] text-sm">
        {loadingTimedOut ? <div className="text-center space-y-3 p-5"><p>門市資料載入時間較長，請確認網路後重試。</p><button onClick={() => window.location.reload()} className="rounded-xl bg-[#29241f] text-white px-4 py-2">重新載入</button></div> : '載入 LINE 門市服務中...'}
      </div>
    );
  }

  if (stores.length === 0 || storeNotFound || !activeStore) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-[#f8f5f0] p-6 text-center space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-[#b9462b] text-white flex items-center justify-center shadow-sm">
          <Store className="w-7 h-7" />
        </div>
        <h1 className="text-lg font-bold text-[#29241f]">尚無可用的門市資訊</h1>
        <p className="text-xs text-[#6f655d] max-w-xs leading-relaxed">
          請確認門市連結是否正確，或請店員於管理後台完成門市建檔。
        </p>
      </div>
    );
  }

  if (isTableQrMode && !db.tables.some((table) => table.active && table.name === tableNo)) {
    return (
      <main className="min-h-dvh flex flex-col items-center justify-center bg-[#f8f5f0] p-6 text-center gap-3">
        <Store className="w-8 h-8 text-[#b9462b]" />
        <h1 className="text-xl font-bold text-[#29241f]">此桌位目前無法點餐</h1>
        <p className="text-sm text-[#6f655d]">桌位可能已停用或變更，請洽門市人員取得最新 QR Code。</p>
      </main>
    );
  }

  const storeTitle = db.settings.storeName || activeStore.id;

  const ordersContent = (
    <div className="space-y-3">
      {myOrders.length === 0 ? (
        <div className={styles.empty}>
          <ReceiptText size={26} />
          <strong>目前尚無訂單紀錄</strong>
          <span>點餐送出後，可在此即時查看餐點製作進度與櫃檯結帳狀態。</span>
        </div>
      ) : (
        myOrders.map((ord) => (
          <div
            key={ord.id}
            className="rounded-[20px] bg-white border border-[#e9e1d8] p-4 space-y-3 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold text-[#29241f] tabular-nums">
                    #{ord.orderNumber}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#f4efe8] text-[11px] font-bold text-[#594132]">
                    {ord.type === 'dine-in' ? `內用 ${ord.tableNo}` : ord.tableNo}
                  </span>
                </div>
                <div className="text-[11px] text-[#6f655d] mt-0.5 tabular-nums">
                  {new Date(ord.createdAt).toLocaleString('zh-TW')}
                </div>
              </div>

              <div className="flex flex-col items-end gap-1">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    ord.status === 'completed'
                      ? 'bg-emerald-100 text-emerald-800'
                      : ord.status === 'preparing'
                      ? 'bg-[#fff0e7] text-[#a83d27]'
                      : ord.status === 'voided'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-stone-200 text-[#29241f]'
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
                      ord.paid === false ? 'text-[#b9462b]' : 'text-emerald-700'
                    }`}
                  >
                    {ord.paid === false ? '請至櫃檯結帳' : '已完成付款'}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-[#f8f5f0] p-3 space-y-1 text-xs">
              {ord.items.map((item) => (
                <div key={item.id} className="flex justify-between gap-2">
                  <span className="text-[#29241f] font-medium">
                    {item.productName} × {item.quantity}
                  </span>
                  <span className="font-bold tabular-nums text-[#29241f]">
                    NT${item.lineTotal}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-[#e9e1d8] text-xs">
              <span className="text-[#6f655d]">
                {ord.paid === false
                  ? db.settings.checkoutTiming === 'pay_first'
                    ? '本門市採先結帳，請先至櫃檯付款後開始製作'
                    : '餐點製作中，請於離席前至櫃檯結帳'
                  : `已累積 ${ord.pointsEarned} 點`}
              </span>
              <span className="text-base font-extrabold text-[#b9462b] tabular-nums">
                NT$ {ord.total.toLocaleString()}
              </span>
            </div>
          </div>
        ))
      )}
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#f8f5f0] text-[#29241f]">
      {paramsReady && !isTableQrMode && <Script
        src="https://static.line-scdn.net/liff/edge/2/sdk.js"
        strategy="afterInteractive"
        onLoad={() => {
          setSdkLoaded(true);
          void initLiffSdk();
        }}
      />}

      {/* 1. REGISTRATION GATE */}
      {!justBoundDone && db.settings.membershipEnabled !== false && !registeredMember && (showRegistration || pageTab === 'member') ? (
        <main className="max-w-md mx-auto min-h-dvh flex flex-col bg-[#f8f5f0]">
          <button
            type="button"
            onClick={() => {
              setShowRegistration(false);
              setPageTab('order');
              if (cart.length) setCartSheetOpen(true);
            }}
            className="self-start mx-5 mt-5 flex items-center gap-1 text-sm font-semibold text-[#6f655d] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> 返回菜單
          </button>
          <div className={styles.registerHero}>
            <UserPlus size={25} />
            <h1>加入 {storeTitle} 會員</h1>
            <p>填寫稱呼與手機即可建立會員資料。每消費 NT${db.settings.pointsEarnPerAmount} 可累積 1 點，優惠券依門市活動提供。</p>
          </div>

          <div className="px-4 pb-8 flex-1">
            <div className="rounded-[28px] bg-white border border-stone-200/80 p-6 shadow-[0_18px_48px_rgba(28,23,20,0.08)] space-y-5">
              {lineUserId ? (
                <div className="rounded-2xl bg-[#06C755]/8 border border-[#06C755]/25 px-3.5 py-2.5 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#06C755] text-white flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#057A37]">已連接您的 LINE 帳號</div>
                    <div className="text-[11px] font-mono text-[#057A37]/80 truncate">
                      {displayName || 'LINE 帳號已連接'}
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
                    autoComplete="name"
                    placeholder="請輸入您的稱呼"
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-[#F8F6F3] border border-stone-200/90 text-sm text-[#1C1815] placeholder:text-[#9E958C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b9462b]"
                  />
                </div>

                <label className="block text-xs font-bold text-[#3D3630]">會員手機號碼
                  <input type="tel" inputMode="tel" autoComplete="tel-national" value={regPhone} maxLength={10} placeholder="09xxxxxxxx" required
                    onChange={(e) => { setRegPhone(e.target.value.replace(/\D/g, '').slice(0, 10)); setRegError(null); }}
                    className="mt-1.5 w-full min-h-[48px] px-4 rounded-2xl bg-[#F8F6F3] border border-stone-200 text-base" />
                </label>
                <p className="text-xs leading-relaxed text-[#78665c]">請使用日後在門市查詢會員時的手機號碼。</p>

                {regError && (
                  <div
                    role="alert"
                    className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-xl"
                  >
                    {regError}
                  </div>
                )}

                {regError?.includes('已建立會員') && <button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={() => {
                  setShowRegistration(false); setPageTab('order'); setRegError(null);
                  if (cart.length) { setOrderMemberPhone(regPhone); setDineMemberStep('phone'); setMembershipChoice(false); setCartSheetOpen(true); }
                }}>使用既有會員點餐</button>}
                <button
                  type="submit"
                  disabled={
                    regSubmitting ||
                    (Boolean(effectiveLiffId) && liffStatus === 'loading' && !lineUserId)
                  }
                  className="w-full min-h-[52px] rounded-2xl bg-[#b9462b] hover:bg-[#a83d27] disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#F5C542]" />
                  <span>{regSubmitting ? '正在建立會員...' : lineUserId ? '確認加入會員' : '建立會員資料'}</span>
                </button>
              </form>
            </div>
          </div>
        </main>
      ) : justBoundDone ? (
        /* 2. POST-BIND CONFIRMATION */
        <main className="max-w-md mx-auto min-h-dvh flex items-center justify-center p-5 bg-[#f8f5f0]">
          <div className="w-full rounded-[28px] bg-white p-7 text-center shadow-[0_18px_48px_rgba(28,23,20,0.08)] border border-stone-200/80 space-y-5">
            <div className="w-16 h-16 rounded-full bg-[#06C755]/12 text-[#06C755] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-[#1C1815]">會員資料已建立</h1>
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
                  setShowRegistration(false);
                  setPageTab('order');
                  if (cart.length > 0) { setMembershipChoice(false); setCartSheetOpen(true); }
                }}
                className="min-h-[48px] rounded-2xl bg-[#b9462b] hover:bg-[#a83d27] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                {cart.length ? '返回購物車' : '立即點餐'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setJustBoundDone(false);
                  setShowRegistration(false);
                  setPageTab('member');
                }}
                className="min-h-[48px] rounded-2xl bg-[#29241f] hover:bg-[#3e3730] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                會員中心
              </button>
            </div>
          </div>
        </main>
      ) : pageTab === 'order' || !registeredMember || db.settings.membershipEnabled === false ? (
        /* 3. UI4 MENU + ORDERS TAB */
        <>
          <LiffMenu
            storeTitle={storeTitle}
            settings={db.settings}
            categories={categories}
            products={products}
            activeCat={activeCat}
            setActiveCat={setActiveCat}
            orderType={orderType}
            setOrderType={setOrderType}
            tableNo={tableNo}
            setTableNo={setTableNo}
            tables={db.tables}
            isTableQrMode={isTableQrMode}
            hideModeSwitcher
            browseOnly={isBrowseOnly}
            browseOnlyReason={browseOnlyReason}
            orderSubTab={orderSubTab}
            onChangeOrderSubTab={setOrderSubTab}
            ordersCount={myOrders.length}
            ordersContent={ordersContent}
            memberPoints={registeredMember?.points}
            quantities={productQtyInCart}
            totalQty={totalQty}
            totalAmount={couponPreview?.total ?? totalAmount}
            onMember={() => {
              setPageTab('member');
              window.scrollTo({ top: 0 });
            }}
            onProduct={setModProduct}
            onCart={() => { setDineMemberStep(null); setOrderMemberError(''); setSelectedVoucherId(undefined); setCartSheetOpen(true); }}
            orderNotice={
              submittedOrder?.type === 'dine-in' ? (
                <TableCheckoutCard order={submittedOrder} storeId={activeStoreId} />
              ) : submittedOrder ? (
                <div
                  role="status"
                  className={`mb-4 rounded-2xl border p-4 flex items-start gap-3 ${
                    db.settings.checkoutTiming === 'pay_first'
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <CheckCircle2
                    className={`w-5 h-5 shrink-0 ${
                      db.settings.checkoutTiming === 'pay_first'
                        ? 'text-[#b9462b]'
                        : 'text-emerald-600'
                    }`}
                  />
                  <div className="text-sm space-y-1">
                    <strong>
                      已送出訂單 #{submittedOrder.orderNumber}（{submittedOrder.tableNo}）
                    </strong>
                    <p className="text-xs leading-relaxed">
                      {db.settings.checkoutTiming === 'pay_first'
                        ? '先結帳提醒：本門市採「先結帳」模式，請前往櫃檯完成結帳，收款後廚房將立即製作！'
                        : '餐後結帳提醒：訂單已送達門市廚房製作，請於離席或取餐前至櫃檯結帳即可。'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setOrderSubTab('orders')}
                      className="text-xs font-bold underline cursor-pointer"
                    >
                      切換至「訂單」分頁查看進度 →
                    </button>
                  </div>
                </div>
              ) : undefined
            }
          />

          {/* Slide-Up Cart Review Sheet */}
          {cartSheetOpen && !isBrowseOnly && (
            <div
              className={orderType === 'takeout' ? 'fixed inset-0 z-50 bg-[#f8f5f0] flex justify-center' : 'fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs'}
              role="dialog"
              aria-modal="true"
            >
              <div className={orderType === 'takeout' ? 'w-full max-w-lg h-full bg-white p-5 space-y-4 flex flex-col' : 'w-full max-w-md rounded-t-[28px] bg-white p-5 space-y-4 max-h-[82dvh] flex flex-col shadow-2xl'}>
                <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                  <div>
                    <h2 className="text-base font-bold text-[#1C1815]">{orderType === 'takeout' ? '外帶訂單確認' : '確認點餐明細'}</h2>
                    <p className="text-xs text-[#787069]">
                      {orderType === 'dine-in' ? `內用 · ${tableNo}` : '外帶自取'} ·{' '}
                      {registeredMember ? `會員 ${registeredMember.name}` : '桌邊掃碼顧客'}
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
                      NT${(couponPreview?.total ?? totalAmount).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#6f655d] bg-[#f8f5f0] rounded-xl px-3 py-2">
                    {db.settings.checkoutTiming === 'pay_first'
                      ? '提醒：門市採先結帳模式，送出訂單後請至櫃檯完成結帳，系統同時會發送 LINE 通知。'
                      : '提醒：送出後廚房即開始製作，系統會發送 LINE 訂單成立通知，離席前至櫃檯結帳即可。'}
                  </div>
                  {orderType === 'takeout' && <div className="space-y-2 text-sm">
                    <label className="block font-bold">取餐時間
                      <select value={pickupTime === 'asap' ? 'asap' : 'scheduled'} onChange={(e) => {
                        if (e.target.value === 'asap') setPickupTime('asap');
                        else { const d = new Date(Date.now() + 30 * 60000); setPickupTime(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)); }
                      }} className="block w-full rounded-xl border p-2 mt-1">
                        <option value="asap">盡快取餐</option><option value="scheduled">指定時間</option>
                      </select>
                    </label>
                    {pickupTime !== 'asap' && <input type="datetime-local" value={pickupTime} onChange={(e) => setPickupTime(e.target.value || 'asap')} className="w-full rounded-xl border p-2" />}
                    <label className="flex items-center gap-2"><input type="checkbox" checked={needsUtensils} onChange={(e) => setNeedsUtensils(e.target.checked)} /> 需要餐具</label>
                    {(db.settings.takeoutQuestions ?? []).map((q) => <label key={q.id} className="block font-bold">{q.label}{q.required ? ' *' : ''}
                      <select value={takeoutAnswers[q.id] ?? ''} onChange={(e) => { setTakeoutAnswers((prev) => ({ ...prev, [q.id]: e.target.value })); setOrderMemberError(''); }} className="block w-full mt-1 rounded-xl border bg-white p-3 font-normal">
                        <option value="">請選擇</option>{q.options.map((option) => <option key={option} value={option}>{option}</option>)}
                      </select>
                    </label>)}
                    <p className="text-xs text-stone-600">付款方式 · 到店付款</p>
                  </div>}
                  {orderType === 'takeout' && db.settings.membershipEnabled !== false && registeredMember && Boolean(registeredMember.vouchers?.length) && <VoucherPicker vouchers={registeredMember.vouchers ?? []} items={cart} products={db.products} selected={selectedVoucherId} onSelect={setSelectedVoucherId} />}
                  {orderType === 'takeout' && orderMemberError && <p role="alert" className="text-sm text-red-700">{orderMemberError}</p>}
                  {dineMemberStep && <div className="rounded-xl bg-amber-50 p-3 space-y-3 text-sm">
                    {dineMemberStep === 'choice' && <>
                      <p className="font-bold">請問您有門市會員嗎？</p>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className="rounded-xl bg-[#29241f] text-white px-3 py-2" onClick={() => setDineMemberStep('phone')}>已有會員</button>
                        <button type="button" className="rounded-xl border bg-white px-3 py-2" onClick={() => setDineMemberStep('register')}>沒有會員，加入享優惠</button>
                        <button type="button" className="rounded-xl border bg-white px-3 py-2" onClick={() => void handleSubmitOrder('guest')}>不加入，送出訂單</button>
                      </div>
                    </>}
                    {dineMemberStep === 'phone' && <>
                      <label className="block font-bold">會員手機號碼
                        <input type="tel" inputMode="tel" value={orderMemberPhone} onChange={(e) => { setOrderMemberPhone(e.target.value); setOrderMemberError(''); }} placeholder="輸入登記的手機號碼" className="block w-full mt-1 rounded-xl border bg-white p-3" />
                      </label>
                      {orderMemberError && <p role="alert" className="text-red-700">{orderMemberError}</p>}
                      <button type="button" disabled={submitting || !orderMemberPhone.trim()} className="rounded-xl bg-[#29241f] text-white px-3 py-2 disabled:opacity-50" onClick={() => {
                        const member = db.members.find((m) => normalizeMemberPhone(m.phone) === normalizeMemberPhone(orderMemberPhone));
                        if (!member) { setOrderMemberError('找不到此電話的會員資料，請確認號碼。'); return; }
                        if (member.vouchers?.some((v) => v.status === 'available')) { setOrderMemberError(''); setDineMemberStep('voucher'); }
                        else void handleSubmitOrder('phone');
                      }}>確認會員</button>
                    </>}
                    {dineMemberStep === 'voucher' && <>
                      <VoucherPicker vouchers={db.members.find((m) => normalizeMemberPhone(m.phone) === normalizeMemberPhone(orderMemberPhone))?.vouchers ?? []} items={cart} products={db.products} selected={selectedVoucherId} onSelect={setSelectedVoucherId} />
                      <p className="font-bold">優惠後合計 NT${(couponPreview?.total ?? totalAmount).toLocaleString()}{couponPreview?.gift && ` · 贈 ${couponPreview.gift}`}</p>
                      {orderMemberError && <p role="alert" className="text-red-700">{orderMemberError}</p>}
                      <button type="button" disabled={submitting} className="rounded-xl bg-[#29241f] text-white px-3 py-2" onClick={() => void handleSubmitOrder('phone')}>確認優惠並送單</button>
                    </>}
                    {dineMemberStep === 'register' && <>
                      <p className="font-bold">加入 LINE 會員可享集點與門市優惠</p>
                      <p>完成註冊後返回此點餐頁，輸入會員電話即可送單。購物車會保留在此頁。</p>
                      {effectiveLiffId ? <a href={`https://liff.line.me/${encodeURIComponent(effectiveLiffId)}?${new URLSearchParams({ storeId: activeStoreId, tab: 'member' })}`} onClick={() => setRegistrationLaunched(true)} target="_blank" rel="noopener noreferrer" className="inline-block rounded-xl bg-[#06C755] text-white px-3 py-2 font-bold">前往 LINE 註冊</a> : <p className="text-red-700">門市尚未設定 LINE 會員入口，請洽櫃檯。</p>}
                      <button type="button" className="rounded-xl border bg-white px-3 py-2" onClick={() => setDineMemberStep('phone')}>已完成註冊，輸入電話</button>
                      <button type="button" className="rounded-xl border bg-white px-3 py-2" onClick={() => void handleSubmitOrder('guest')}>略過送單</button>
                    </>}
                    <button type="button" className="text-xs underline" onClick={() => { setDineMemberStep(null); setOrderMemberError(''); setSelectedVoucherId(undefined); }}>返回確認餐點</button>
                  </div>}
                  {db.settings.membershipEnabled !== false && orderType !== 'dine-in' && !registeredMember && membershipChoice && !dineMemberStep && <div className="rounded-xl bg-amber-50 p-3 space-y-2 text-sm">
                    <p className="font-bold">您有會員嗎？加入會員可享集點與入會優惠。</p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="rounded-xl border bg-white px-3 py-2" onClick={() => { setCartSheetOpen(false); setShowRegistration(true); setPageTab('order'); }}>使用／加入會員</button>
                      <button type="button" className="rounded-xl bg-[#29241f] text-white px-3 py-2" onClick={() => void handleSubmitOrder()}>略過並送出</button>
                    </div>
                  </div>}
                  <button
                    type="button"
                    disabled={submitting || cart.length === 0 || missingTakeoutAnswers || Boolean(dineMemberStep) || (db.settings.membershipEnabled !== false && orderType !== 'dine-in' && !registeredMember && membershipChoice) || (orderType === 'takeout' && pickupTime !== 'asap' && (!Number.isFinite(new Date(pickupTime).getTime()) || new Date(pickupTime).getTime() < Date.now()))}
                    onClick={() => {
                      if (db.settings.membershipEnabled === false) void handleSubmitOrder('guest');
                      else if (orderType === 'dine-in') setDineMemberStep('choice');
                      else if (!registeredMember) setMembershipChoice(true);
                      else void handleSubmitOrder();
                    }}
                    className="w-full min-h-[52px] rounded-2xl bg-[#b9462b] hover:bg-[#a83d27] disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
        </>
      ) : (
        /* 4. UI4 MEMBER CENTER */
        <div className={styles.memberPage}>
          <div className={styles.memberShell}>
            <header className={styles.memberHeader}>
              <button
                type="button"
                onClick={() => {
                  setPageTab('order');
                  window.scrollTo({ top: 0 });
                }}
              >
                <ChevronLeft size={18} /> 點餐
              </button>
              <strong>會員中心</strong>
              <button
                type="button"
                aria-label="品牌動態通知"
                onClick={() => setMemberSubTab('news')}
              >
                <Bell size={19} />
              </button>
            </header>
            <section className={styles.memberCard} aria-label="會員卡">
              <div className={styles.memberCardTop}>
                <span className={styles.memberAvatar}>
                  <User size={24} />
                </span>
                <div>
                  <h1>{registeredMember.name}</h1>
                  <p>
                    {storeTitle} · {registeredMember.tier || 'VIP'}
                  </p>
                </div>
              </div>
              <div className={styles.memberCardBottom}>
                <div>
                  <small>目前可用點數</small>
                  <strong>{registeredMember.points.toLocaleString()}</strong> 點
                </div>
                <button type="button" onClick={() => setShowBarcodeModal(true)}>
                  <QrCode size={17} /> 會員條碼
                </button>
              </div>
            </section>
            <nav aria-label="會員中心分頁" className={styles.memberTabs}>
              {(
                [
                  { id: 'points', label: '點數', icon: <Gift size={19} /> },
                  { id: 'vouchers', label: '禮物券', icon: <Ticket size={19} /> },
                  { id: 'news', label: '品牌動態', icon: <Bell size={19} /> },
                  { id: 'info', label: '品牌資訊', icon: <Store size={19} /> },
                ] as const
              ).map((tab) => (
                <button
                  type="button"
                  key={tab.id}
                  aria-current={memberSubTab === tab.id ? 'page' : undefined}
                  onClick={() => setMemberSubTab(tab.id)}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </nav>
            <div className={styles.memberContent}>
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

                  <section className="space-y-2.5">
                    <h2 className="text-[14px] font-bold text-[#2C2723]">點數獎勵</h2>

                    <div
                      className="relative rounded-xl h-[68px] px-4 flex items-center justify-between overflow-hidden shadow-xs"
                      style={{
                        background: 'linear-gradient(115deg, #8f3a26 0%, #b84a2d 100%)',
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
                              {canRedeem
                                ? '點擊立即兌換贈品'
                                : `尚差 ${pts - registeredMember.points} 點`}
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

                  {db.settings.pointsRulesText && (
                    <section className="pt-4 border-t border-stone-200/80 text-[12px] text-[#6E6760] leading-[1.8] whitespace-pre-line">
                      {db.settings.pointsRulesText}
                    </section>
                  )}
                </div>
              )}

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
                        className="rounded-2xl border border-stone-200 border-l-4 border-l-[#b9462b] bg-[#FCFBF9] p-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                v.conditionType === 'conditional'
                                  ? 'bg-[#fff0e7] text-[#a83d27]'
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
                            <Ticket className="w-4 h-4 text-[#b9462b] shrink-0" />
                            <span className="truncate">{v.title}</span>
                          </div>
                          <div className="text-xs text-[#6E6760] mt-0.5">{v.subtitle}</div>
                          {v.conditionNote && (
                            <div className="text-[11px] text-[#b9462b] mt-0.5">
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
                              ? 'bg-[#fff0e7] text-[#b9462b]'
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
                          <span className="px-2.5 py-0.5 rounded-full bg-[#29241f] text-[#F5C542] text-[10px] font-bold">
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

              {memberSubTab === 'info' && (
                <div className="p-4 space-y-3">
                  <h2 className="text-[14px] font-bold text-[#2C2723]">門市品牌資訊</h2>
                  <div className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5] p-4 space-y-3.5 text-xs text-[#4A423C]">
                    <div className="flex items-start gap-2.5">
                      <Store className="w-4 h-4 text-[#b9462b] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-[#1C1815] text-sm">{storeTitle}</div>
                        <div className="text-[#6E6760] mt-0.5">
                          營業時間：{db.settings.businessHoursText || '依門市公告為準'}
                        </div>
                      </div>
                    </div>
                    {db.settings.storeAddress && (
                      <div className="flex items-start gap-2.5">
                        <MapPin className="w-4 h-4 text-[#b9462b] shrink-0 mt-0.5" />
                        <span>{db.settings.storeAddress}</span>
                      </div>
                    )}
                    {db.settings.storePhone && (
                      <div className="flex items-center gap-2.5">
                        <Phone className="w-4 h-4 text-[#b9462b] shrink-0" />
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
          </div>
        </div>
      )}

      {/* Redeem Confirmation Modal */}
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
              <span className="font-bold text-[#b9462b] tabular-nums">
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
                className="flex-1 min-h-[44px] rounded-2xl bg-[#b9462b] text-white text-xs font-bold cursor-pointer"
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
        customerMode
        readOnly={isBrowseOnly}
        product={modProduct}
        onClose={() => setModProduct(null)}
        onConfirm={(item) => {
          if (!isBrowseOnly) setCart((prev) => [...prev, item]);
        }}
      />
    </div>
  );
}
