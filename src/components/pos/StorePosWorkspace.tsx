'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Sparkles,
  ReceiptText,
  AlertCircle,
  CheckCircle2,
  ShoppingBag,
  Settings,
  Clock,
  Flame,
  Printer,
  Banknote,
  Utensils,
  LayoutGrid,
  Users,
  BarChart3,
  Archive,
  Power,
  Send,
  Smartphone,
} from 'lucide-react';
import { usePos, calculateOrderTotals } from '@/lib/store';
import { PosRail } from '@/components/pos/PosRail';
import { FoodIllustration } from '@/components/liff/FoodIllustration';
import styles from '@/components/pos/pos-workspace.module.css';
import { AuthModal } from '@/components/auth/AuthModal';
import { StoreOnboardingWizard } from '@/components/pos/StoreOnboardingWizard';
import { ModifierModal } from '@/components/pos/ModifierModal';
import { CartPanel } from '@/components/pos/CartPanel';
import { HeldOrdersDrawer } from '@/components/pos/HeldOrdersDrawer';
import { CheckoutModal } from '@/components/pos/CheckoutModal';
import { ReceiptModal } from '@/components/pos/ReceiptModal';
import { TableScanner } from '@/components/pos/TableScanner';
import { ShiftPanel } from '@/components/pos/ShiftPanel';
import { SalesReport } from '@/components/pos/SalesReport';
import { IncomingOrderAlert } from '@/components/pos/IncomingOrderAlert';
import { SettleOrdersDialog } from '@/components/pos/SettleOrdersDialog';
import { printToIp } from '@/services/ipPrinter';
import { applyVoucher, voucherIssue } from '@/lib/voucherRules';
import { normalizeMemberPhone } from '@/lib/memberPhone';
import { isUnpaidDineOrder } from '@/lib/tableCheckout';
import { businessDate, hasTodayShift } from '@/lib/businessDay';
import { triggerCashDrawerPulse } from '@/services/hardwareService';
import type {
  DiscountConfig,
  HeldOrder,
  LineMessagePreview,
  Order,
  OrderItem,
  OrderType,
  PaymentMethod,
  Product,
} from '@/types/pos';

type WorkspaceMode = 'tables' | 'pos' | 'orders' | 'reports' | 'shifts';
type OrderFilter = 'all' | 'line' | 'dine_in' | 'phone' | 'takeout_pos' | 'unpaid' | 'completed' | 'voided';

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cash: '現金',
  card: '信用卡',
  line_pay: 'LINE Pay',
};

export function StorePosWorkspace() {
  const {
    db,
    stores,
    activeStoreId,
    activeStore,
    storeNotFound,
    hydrated,
    syncError,
    retryStoreSync,
    currentEmployee,
    checkoutOrder,
    holdOrder,
    deleteHeldOrder,
    updateOrderStatus,
    markOrderPaid,
    reviseDineOrder,
    updateSettings,
    logCashDrawerOpen,
    triggerDailyReportLine,
    resolveProductModifiers,
  } = usePos();

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('tables');
  const [clockNow, setClockNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setClockNow(Date.now()), 30000); return () => window.clearInterval(timer); }, []);
  const shiftReady = hasTodayShift(db.shifts, clockNow);
  const [focusedTable, setFocusedTable] = useState<string | null>(null);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [preorderId, setPreorderId] = useState<string | null>(null);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string>();
  const [orderSearch, setOrderSearch] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [showCashDrawerAuth, setShowCashDrawerAuth] = useState(false);

  const activeTables = useMemo(
    () => db.tables.filter((t) => t.active),
    [db.tables]
  );
  const [orderType, setOrderType] = useState<OrderType>('dine-in');
  const [phoneMode, setPhoneMode] = useState(false);
  const [callerName, setCallerName] = useState('');
  const [callerPhone, setCallerPhone] = useState('');
  const [tableNo, setTableNo] = useState<string>('1桌');

  const [cartItems, setCartItems] = useState<OrderItem[]>([]);
  const [discountConfig, setDiscountConfig] = useState<DiscountConfig>({
    type: 'none',
    value: 0,
  });
  const [memberPhone, setMemberPhone] = useState('');
  const [memberNameInput, setMemberNameInput] = useState('');
  const [memberConfirmed, setMemberConfirmed] = useState(false);
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [appliedVoucherId, setAppliedVoucherId] = useState<string | undefined>(undefined);

  const [modifierProduct, setModifierProduct] = useState<Product | null>(null);
  const [heldDrawerOpen, setHeldDrawerOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [settleIds, setSettleIds] = useState<string[]>([]);
  const [completedReceipt, setCompletedReceipt] = useState<{
    order: Order;
    linePreview: LineMessagePreview | null;
    defaultTab?: 'receipt' | 'kitchen' | 'line';
  } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3200);
  };

  const printOrder = async (order: Order) => {
    if (!db.settings.printerIp) { showToast('請先在設定中填寫出單機 IP'); return; }
    try {
      await printToIp(db.settings.printerIp, db.settings.printerPort || 9100, db.settings.storeName, order);
      showToast(`單號 #${order.orderNumber} 已送至出單機`);
    } catch (error) { showToast(error instanceof Error ? error.message : '出單失敗'); }
  };

  const acceptOrder = (id: string) => {
    const order = db.orders.find((o) => o.id === id && o.status === 'pending');
    if (!order) return;
    updateOrderStatus(id, 'preparing');
    if (db.settings.printerIp) void printOrder(order);
  };

  const actorForActions = currentEmployee ??
    db.employees[0] ?? {
      id: 'pos-operator',
      name: '值班人員',
      title: 'Staff',
      role: 'staff' as const,
      patternHash: '',
      active: true,
    };

  const sortedCategories = useMemo(
    () => [...db.categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [db.categories]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.products.filter((p) => {
      if (!p.available) return false;
      if (activeCategoryId !== 'all' && p.categoryId !== activeCategoryId) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !(p.description || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activeCategoryId, db.products, searchQuery]);

  const tableStats = useMemo(() => {
    const map = new Map<string, { active: number; unpaid: number; count: number; totalAmount: number }>();
    for (const o of db.orders) {
      if (!isUnpaidDineOrder(o)) continue;
      const key = o.type === 'takeout' ? '__takeout__' : o.tableNo;
      const cur = map.get(key) ?? { active: 0, unpaid: 0, count: 0, totalAmount: 0 };
      const active = o.status === 'pending' || o.status === 'preparing';
      if (active) cur.active += 1;
      if (o.paid === false) cur.unpaid += 1;
      if (o.paid === false) {
        cur.count += 1;
        cur.totalAmount += o.total;
      }
      map.set(key, cur);
    }
    return map;
  }, [db.orders]);

  const pendingLineCount = useMemo(
    () =>
      db.orders.filter(
        (o) =>
          o.source === 'liff' &&
          o.status !== 'voided' &&
          (o.status === 'pending' || o.status === 'preparing' || o.paid === false)
      ).length,
    [db.orders]
  );

  const currentSelectionOrders = useMemo(() => {
    return db.orders.filter((o) => {
      if (o.status === 'voided') return false;
      if (orderType === 'takeout') return o.type === 'takeout' && (o.source === 'phone') === phoneMode && o.status !== 'completed';
      return (
        isUnpaidDineOrder(o) &&
        o.tableNo === tableNo &&
        o.paid === false
      );
    });
  }, [db.orders, orderType, tableNo, phoneMode]);

  const filteredOrdersList = useMemo(() => {
    return db.orders.filter((o) => {
      if (orderFilter === 'line') return o.source === 'liff' && o.type === 'takeout';
      if (orderFilter === 'dine_in') return o.type === 'dine-in';
      if (orderFilter === 'phone') return o.source === 'phone';
      if (orderFilter === 'takeout_pos') return o.type === 'takeout' && o.source !== 'liff' && o.source !== 'phone';
      if (orderFilter === 'unpaid') return o.status !== 'voided' && o.paid === false;
      if (orderFilter === 'completed') return o.status === 'completed';
      if (orderFilter === 'voided') return o.status === 'voided';
      return true;
    });
  }, [db.orders, orderFilter]);
  const visibleOrders = filteredOrdersList.filter((o) => !orderSearch.trim() || `${o.orderNumber} ${o.tableNo}`.toLowerCase().includes(orderSearch.trim().toLowerCase()));
  const selectedOrder = visibleOrders.find((o) => o.id === selectedOrderId) ?? visibleOrders[0];

  const matchedMember = useMemo(
    () => memberPhone ? db.members.find((member) => normalizeMemberPhone(member.phone) === normalizeMemberPhone(memberPhone)) : undefined,
    [db.members, memberPhone]
  );

  const handleMemberPhoneChange = (phone: string) => {
    if (appliedVoucherId) {
      setCartItems((items) => items.filter((i) => !i.voucherId));
      setDiscountConfig({ type: 'none', value: 0 });
    }
    setMemberPhone(phone);
    setMemberConfirmed(false);
    setPointsToRedeem(0);
    setAppliedVoucherId(undefined);
  };

  const handleSelectVoucher = (id: string | undefined) => {
    if (!id) {
      setAppliedVoucherId(undefined);
      setCartItems((items) => items.filter((i) => !i.voucherId));
      setDiscountConfig({ type: 'none', value: 0 });
      return;
    }
    const voucher = matchedMember?.vouchers?.find((v) => v.id === id);
    if (!voucher || !memberConfirmed) return;
    try {
      const result = applyVoucher(voucher, cartItems, db.products);
      setCartItems(result.items); setDiscountConfig(result.discount); setAppliedVoucherId(id);
      setPointsToRedeem(0);
    } catch (error) { showToast(error instanceof Error ? error.message : '無法使用優惠券'); }
  };

  const handleDiscountChange = (discount: DiscountConfig) => {
    if (appliedVoucherId) {
      setAppliedVoucherId(undefined);
      setCartItems((items) => items.filter((i) => !i.voucherId));
    }
    setDiscountConfig(discount);
  };

  const { total } = useMemo(
    () =>
      calculateOrderTotals(
        cartItems,
        discountConfig,
        memberConfirmed ? pointsToRedeem : 0,
        db.settings.pointsEarnPerAmount,
        db.settings.pointsRedeemValue
      ),
    [
      cartItems,
      db.settings.pointsEarnPerAmount,
      db.settings.pointsRedeemValue,
      discountConfig,
      memberConfirmed,
      pointsToRedeem,
    ]
  );

  const resetCart = () => {
    setPreorderId(null);
    setCartItems([]);
    setDiscountConfig({ type: 'none', value: 0 });
    setMemberPhone('');
    setMemberNameInput('');
    setMemberConfirmed(false);
    setPointsToRedeem(0);
    setAppliedVoucherId(undefined);
  };

  const handleSelectTable = (name: string) => {
    if (preorderId) resetCart();
    setPhoneMode(false);
    setOrderType('dine-in');
    setTableNo(name);
    setActiveCategoryId('all'); setSearchQuery('');
    setWorkspaceMode('pos');
  };

  const handleSelectTakeout = () => {
    if (preorderId) resetCart();
    setPhoneMode(false);
    setOrderType('takeout');
    setActiveCategoryId('all'); setSearchQuery('');
    setWorkspaceMode('pos');
  };

  const handleProductClick = (product: Product) => {
    const originalQty = preorderId ? (db.orders.find((o) => o.id === preorderId)?.items ?? [])
      .filter((i) => i.productId === product.id).reduce((n, i) => n + i.quantity, 0) : 0;
    const inCart = cartItems.filter((i) => i.productId === product.id).reduce((n, i) => n + i.quantity, 0);
    if (inCart >= product.stock + originalQty) { showToast('此品項庫存不足'); return; }
    if (resolveProductModifiers(product).length) { setModifierProduct(product); return; }
    setCartItems((items) => {
      const plain = items.find((i) => i.productId === product.id && !i.voucherId && !i.isComplimentary && !i.note && !i.selectedModifiers.length && !i.redeemWithPoints);
      return plain ? items.map((i) => i.id === plain.id ? { ...i, quantity: i.quantity + 1, lineTotal: i.unitPrice * (i.quantity + 1) } : i)
        : [...items, { id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, productId: product.id, productName: product.name,
          unitPrice: product.price, quantity: 1, selectedModifiers: [], lineTotal: product.price }];
    });
  };

  const openPreorder = (code: { orderId?: string; tableNo?: string }) => {
    const candidates = db.orders.filter((o) => isUnpaidDineOrder(o) &&
      (code.orderId ? o.id === code.orderId : o.tableNo === code.tableNo));
    if (candidates.length !== 1) return false;
    const order = candidates[0];
    if (cartItems.length && preorderId !== order.id && !window.confirm('目前購物車有餐點，是否改為載入這筆預點單？')) return false;
    resetCart();
    setPreorderId(order.id);
    setCartItems(order.items.map((item) => ({ ...item, selectedModifiers: [...item.selectedModifiers] })));
    setDiscountConfig(order.discountConfig ?? { type: 'none', value: 0 });
    setMemberPhone(order.memberPhone ?? '');
    setMemberConfirmed(Boolean(order.memberId));
    setPhoneMode(false); setOrderType('dine-in'); setTableNo(order.tableNo);
    setSelectedTable(null); setWorkspaceMode('pos');
    return true;
  };

  const handleUpdateQty = (itemId: string, delta: number) => {
    const item = cartItems.find((i) => i.id === itemId);
    if (item && delta > 0) {
      const product = db.products.find((p) => p.id === item.productId);
      const reserved = preorderId ? (db.orders.find((o) => o.id === preorderId)?.items ?? []).filter((i) => i.productId === item.productId).reduce((n, i) => n + i.quantity, 0) : 0;
      const quantity = cartItems.filter((i) => i.productId === item.productId).reduce((n, i) => n + i.quantity, 0);
      if (!product || quantity + delta > product.stock + reserved) { showToast('此品項庫存不足'); return; }
    }
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.id !== itemId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return {
            ...item,
            quantity: nextQty,
            lineTotal: item.unitPrice * nextQty,
          };
        })
        .filter((x): x is OrderItem => x !== null)
    );
  };

  const handleToggleItemComp = (itemId: string) => {
    setCartItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        if (item.isComplimentary) {
          const orig = item.originalUnitPrice ?? item.unitPrice;
          return {
            ...item,
            isComplimentary: false,
            unitPrice: orig,
            lineTotal: orig * item.quantity,
          };
        }
        return {
          ...item,
          isComplimentary: true,
          originalUnitPrice: item.originalUnitPrice ?? item.unitPrice,
          unitPrice: 0,
          lineTotal: 0,
        };
      })
    );
  };

  const handleHoldOrder = (label: string) => {
    if (cartItems.length === 0) return;
    holdOrder({
      label,
      type: orderType,
      tableNo,
      items: cartItems,
      discountConfig,
      memberPhone: memberPhone.trim() || undefined,
    });
    resetCart();
    showToast(`已掛單暫存：${label}`);
  };

  const handleRecallHeld = (held: HeldOrder) => {
    setCartItems(held.items);
    setOrderType(held.type);
    setTableNo(held.tableNo);
    setDiscountConfig(held.discountConfig);
    handleMemberPhoneChange(held.memberPhone || '');
    deleteHeldOrder(held.id);
    setHeldDrawerOpen(false);
    setWorkspaceMode('pos');
    showToast(`已叫回掛單：${held.label}`);
  };

  const handleConfirmCheckout = async (
    paymentMethod: PaymentMethod,
    cashReceived?: number,
    paid = true
  ) => {
    if (!hasTodayShift(db.shifts)) { setCheckoutOpen(false); setWorkspaceMode('shifts'); showToast('請先完成今日開班'); return; }
    if (db.settings.membershipEnabled !== false && appliedVoucherId) {
      const voucher = memberConfirmed ? matchedMember?.vouchers?.find((v) => v.id === appliedVoucherId) : undefined;
      const issue = voucher ? voucherIssue(voucher, cartItems, db.products) : '請重新確認會員及優惠券';
      if (issue) { setCheckoutOpen(false); showToast(issue); return; }
    }
    if (preorderId) {
      if (!paid) return;
      const revised = reviseDineOrder(preorderId, cartItems, discountConfig, memberConfirmed ? pointsToRedeem : 0);
      if (!revised) { setCheckoutOpen(false); resetCart(); showToast('此筆預點單已無法結帳，請重新掃碼'); return; }
      const phone = db.settings.membershipEnabled === false ? undefined : memberConfirmed ? matchedMember?.phone : memberPhone.trim() || undefined;
      markOrderPaid(revised.id, paymentMethod, cashReceived, phone ? { phone, name: memberNameInput.trim() || undefined, voucherId: appliedVoucherId } : undefined);
      if (revised.status === 'pending') {
        updateOrderStatus(revised.id, 'preparing');
        if (db.settings.printerIp) void printOrder({ ...revised, status: 'preparing', paid: true });
      }
      setCheckoutOpen(false); resetCart();
      setCompletedReceipt({ order: { ...revised, paid: true, paidAt: Date.now(), paymentMethod, cashReceived }, linePreview: null, defaultTab: 'receipt' });
      showToast(`已完成原預點單 #${revised.orderNumber} 收款`);
      return;
    }
    const canApplyExistingMember = db.settings.membershipEnabled !== false && Boolean(matchedMember && memberConfirmed);
    const effectivePhone = db.settings.membershipEnabled === false ? undefined : matchedMember
      ? canApplyExistingMember
        ? matchedMember.phone
        : undefined
      : memberPhone.trim() || undefined;

    const result = await checkoutOrder({
      type: orderType,
      tableNo,
      items: cartItems,
      discountConfig,
      memberPhone: effectivePhone,
      memberName: !matchedMember ? memberNameInput.trim() || undefined : undefined,
      pointsToRedeem: canApplyExistingMember ? pointsToRedeem : 0,
      appliedVoucherId: canApplyExistingMember ? appliedVoucherId : undefined,
      paymentMethod,
      cashReceived,
      paid,
      source: phoneMode ? 'phone' : 'pos',
      customerName: phoneMode ? callerName.trim() : undefined,
      customerPhone: phoneMode ? callerPhone.trim() : undefined,
    });

    if (paid && paymentMethod === 'cash' && db.settings.cashDrawerEnabled) {
      void triggerCashDrawerPulse().catch(() => undefined);
    }

    setCheckoutOpen(false);
    resetCart();
    if (phoneMode) { setCallerName(''); setCallerPhone(''); }
    setCompletedReceipt({
      order: result.order,
      linePreview: result.linePreview,
      defaultTab: 'kitchen',
    });

    if (result.lowStockTriggered.length > 0) {
      showToast(
        `庫存警告：${result.lowStockTriggered.map((p) => p.name).join('、')} 已低於安全庫存`
      );
    }
  };

  const handleSettleTableOrders = () => {
    const unpaid = currentSelectionOrders.filter((o) => o.paid === false);
    if (unpaid.length === 0) return;
    setSettleIds(unpaid.map((o) => o.id));
  };

  if (!hydrated) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-cream-100 text-espresso-500 text-sm">
        系統載入中...
      </div>
    );
  }

  if (stores.length === 0 || (!activeStore && !storeNotFound)) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-cream-100 p-6 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-white border border-stone-200 shadow-soft flex items-center justify-center text-espresso-900">
          <LayoutGrid className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-extrabold text-espresso-900">尚未建立任何門市</h1>
        <p className="text-sm text-espresso-500 max-w-md leading-relaxed">
          本系統已清空所有預設範例資料。請先前往管理員總控台建立您的第一間門市、菜單與 LINE OA 設定。
        </p>
        <Link
          href="/admin"
          className="min-h-[48px] px-6 rounded-2xl bg-espresso-900 hover:bg-espresso-700 text-white text-sm font-bold inline-flex items-center justify-center shadow-sm"
        >
          前往總控台建立第一間門市
        </Link>
      </div>
    );
  }

  if (storeNotFound) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-cream-100 p-6 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-espresso-900">找不到門市代碼：{activeStoreId}</h1>
        <p className="text-sm text-espresso-500">請前往總控台建立此門市或選擇已建立的門市。</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/admin" className="min-h-[44px] px-5 py-3 rounded-2xl bg-espresso-900 text-white text-sm font-bold inline-flex items-center">
            前往總控台管理門市
          </Link>
          {stores[0] && (
            <Link
              href={`/${stores[0].id}/pos`}
              className="min-h-[44px] px-5 py-3 rounded-2xl bg-white border border-stone-200 text-sm font-bold inline-flex items-center"
            >
              前往 {stores[0].db.settings.storeName || stores[0].id}
            </Link>
          )}
        </div>
      </div>
    );
  }

  const onlineAccepting = db.settings.isOpen && db.settings.takeoutEnabled;

  return (
    <div className={styles.shell}>
      <PosRail storeId={activeStoreId} storeName={db.settings.storeName} kdsEnabled={db.settings.kdsEnabled !== false} lineCount={pendingLineCount}
        onlineAccepting={onlineAccepting} onSwitchEmployee={() => setShowShiftModal(true)} onToggleOnline={() => {
          const nextEnabled = !onlineAccepting;
          updateSettings({ isOpen: true, takeoutEnabled: nextEnabled }, actorForActions);
          showToast(nextEnabled ? '已開啟 LINE 線上點餐接單' : '已暫停 LINE 線上點餐');
        }}
        active={workspaceMode === 'tables' || workspaceMode === 'pos' ? 'tables' : workspaceMode === 'orders' ? (orderFilter === 'line' ? 'line' : 'orders') : workspaceMode}
        onTables={() => setWorkspaceMode('tables')} onHeld={() => setHeldDrawerOpen(true)}
        onOrders={() => { setOrderFilter('all'); setWorkspaceMode('orders'); }}
        onLine={() => { setOrderFilter('line'); setWorkspaceMode('orders'); }}
        onReports={() => setWorkspaceMode('reports')} onShifts={() => setWorkspaceMode('shifts')} />
      <div className={styles.content}>
      {syncError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 bg-red-50 border-b border-red-200 px-4 py-3 text-sm text-red-800">
        <span>門市資料同步失敗，變更尚未確認送達其他裝置。{syncError}</span>
        <button type="button" onClick={retryStoreSync} className="rounded-xl border border-red-300 bg-white px-3 py-2 font-bold">重試同步</button>
      </div>}

      {activeStore && !activeStore.onboardingCompleted && <StoreOnboardingWizard />}

      {activeStore?.onboardingCompleted && !currentEmployee && (
        <AuthModal mode="lockscreen" />
      )}

      {currentEmployee && showShiftModal && (
        <AuthModal
          mode="lockscreen"
          title="切換班別與員工驗證"
          subtitle={`目前值班：${currentEmployee.name} · 繪製圖形鎖或輸入 PIN 碼交班`}
          onSuccess={(emp) => {
            setShowShiftModal(false);
            showToast(`已切換為 ${emp.name} 值班`);
          }}
        />
      )}

      {showCashDrawerAuth && (
        <AuthModal
          mode="manager-elevate"
          title="驗證開啟電子錢櫃"
          subtitle="請繪製九宮格圖形鎖或切換輸入員工 PIN 碼以彈開錢櫃"
          onCancel={() => setShowCashDrawerAuth(false)}
          onSuccess={async (emp) => {
            setShowCashDrawerAuth(false);
            logCashDrawerOpen(emp);
            const res = await triggerCashDrawerPulse();
            showToast(`${emp.name} 驗證通過：${res.message}`);
          }}
        />
      )}

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-espresso-900 text-white text-sm font-semibold shadow-glass flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-amberwarm-100 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {shiftReady && (workspaceMode === 'tables' || workspaceMode === 'pos') && <header className={styles.toolbar}>
        <nav aria-label="點餐模式" className={styles.tabs}>
          <button className={workspaceMode === 'tables' || (workspaceMode === 'pos' && orderType === 'dine-in') ? styles.tabActive : ''} onClick={() => setWorkspaceMode('tables')}>內用</button>
          <button className={workspaceMode === 'pos' && orderType === 'takeout' && !phoneMode ? styles.tabActive : ''} onClick={handleSelectTakeout}>外帶</button>
          <button className={workspaceMode === 'pos' && phoneMode ? styles.tabActive : ''} onClick={() => { handleSelectTakeout(); setPhoneMode(true); }}>電話</button>
          <button onClick={() => { setOrderFilter('line'); setWorkspaceMode('orders'); }}>LINE</button>
        </nav>
      </header>}

      {shiftReady && <IncomingOrderAlert compact orders={db.orders} onAccept={acceptOrder} onOpen={(id) => {
        if (!openPreorder({ orderId: id })) showToast('此筆訂單目前無法載入');
      }} />}

      {!shiftReady && workspaceMode !== 'shifts' && workspaceMode !== 'orders' && <div className="w-full"><p className="mx-auto max-w-4xl px-4 pt-5 text-sm font-bold text-amberwarm-700">請完成今日開班後使用 POS。若昨日尚未收班，請先完成收班。</p><ShiftPanel orders={db.orders} onOpened={() => { setClockNow(Date.now()); setWorkspaceMode('tables'); }} /></div>}

      {shiftReady && workspaceMode === 'tables' && <main className={styles.floorLayout}>
        <aside className={styles.ticket}>
          <div className={styles.ticketHeading}><span>桌位訂單</span>{focusedTable && <button onClick={() => setFocusedTable(null)} aria-label="取消選桌">✕</button>}</div>
          <div className={styles.ticketBody}>
            {focusedTable ? <>
              <div className={styles.ticketCard}><strong className="text-lg">{focusedTable}</strong><p className="text-sm text-neutral-600">{activeTables.find((t) => t.name === focusedTable)?.seats} 人桌</p></div>
              {db.orders.filter((o) => isUnpaidDineOrder(o) && o.tableNo === focusedTable).map((o) => <article key={o.id} className={styles.ticketCard}>
                <strong>單號 #{o.orderNumber}</strong>
                {o.items.map((i) => <p key={i.id} className="text-sm mt-1">{i.productName} × {i.quantity}</p>)}
                <p className="font-bold mt-2">NT${o.total.toLocaleString()}</p>
                <button className={styles.secondary + ' w-full mt-2'} onClick={() => { if (!openPreorder({ orderId: o.id })) showToast('此筆訂單目前無法載入'); }}>載入 POS</button>
              </article>)}
            </> : <div className="space-y-3 text-sm">
              <h2 className="font-bold text-espresso-900">桌位總覽</h2>
              {[...new Set(activeTables.map((t) => t.seats))].sort((a, b) => a - b).map((seats) => {
                const tables = activeTables.filter((t) => t.seats === seats);
                return <div key={seats} className="flex justify-between text-espresso-700"><span>{seats} 人桌</span><strong>{tables.filter((t) => Boolean(tableStats.get(t.name)?.unpaid)).length} / {tables.length} 使用中</strong></div>;
              })}
              <div className="border-t border-stone-200 pt-3 space-y-2 text-espresso-600">
                <p className="flex justify-between"><span>暫存內用單</span><strong>{db.heldOrders.filter((o) => o.type === 'dine-in').length} 筆</strong></p>
                <p className="flex justify-between"><span>待接內用單</span><strong>{db.orders.filter((o) => o.type === 'dine-in' && o.status === 'pending').length} 筆</strong></p>
                <p className="flex justify-between"><span>今日已結帳</span><strong>{db.orders.filter((o) => o.type === 'dine-in' && o.paid && o.status !== 'voided' && businessDate(o.paidAt ?? o.createdAt) === businessDate(clockNow)).length} 筆</strong></p>
              </div>
              <p className="text-xs text-espresso-500">選擇桌位查看訂單</p>
            </div>}
          </div>
          <div className={styles.ticketActions}>
            <details className={styles.scannerDetails}><summary>掃描結帳碼</summary><TableScanner storeId={activeStoreId} onOrder={openPreorder} /></details>
            {focusedTable && <>
              <button className={styles.action} onClick={() => handleSelectTable(focusedTable)}>點餐／加點</button>
              {Boolean(tableStats.get(focusedTable)?.unpaid) && <button className={styles.secondary} onClick={() => setSelectedTable(focusedTable)}>查看桌單／結帳</button>}
            </>}
          </div>
        </aside>
        <section className={styles.floor} aria-label="桌位平面圖">
          <div className={styles.floorHeading}>全部桌位 <span className="ml-3 text-xs font-normal text-neutral-600">{activeTables.length} 桌</span></div>
          <div className={styles.floorCanvas}>
            {activeTables.map((tbl) => {
              const stat = tableStats.get(tbl.name);
              const busy = Boolean(stat?.unpaid);
              return <button key={tbl.id} type="button" aria-pressed={focusedTable === tbl.name} onClick={() => setFocusedTable(tbl.name)}
                onDoubleClick={() => busy ? setSelectedTable(tbl.name) : handleSelectTable(tbl.name)}
                style={{ left: `${tbl.x ?? 8}%`, top: `${tbl.y ?? 10}%`, width: `${tbl.width ?? 17}%`, height: `${tbl.height ?? 22}%` }}
                className={[styles.table, tbl.shape === 'circle' ? styles.tableCircle : '', busy ? styles.tableBusy : '', focusedTable === tbl.name ? styles.tableFocused : ''].join(' ')}>
                <span className={styles.tableName}>{tbl.name}</span><span className={styles.tableSeats}>{busy ? `${stat?.count} 單 · ` : ''}{tbl.seats} 人</span>
              </button>;
            })}
          </div>
        </section>
      </main>}

      {/* MODE 2: DINE-IN & TAKEOUT COUNTER ORDERING */}
      {shiftReady && workspaceMode === 'pos' && (
        <main className={styles.counterLayout + ' flex-1 w-full p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-[minmax(280px,32%)_minmax(0,1fr)] gap-3 lg:h-[calc(100dvh-85px)]'}>
          {/* Left Menu Area */}
          <section aria-label="商品目錄" className={styles.counterMenu + ' lg:col-start-2 lg:row-start-1 flex flex-col min-h-0 gap-3'}>
            {preorderId && <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-900 flex justify-between gap-2">已載入 {tableNo} 的預點單 #{db.orders.find((o) => o.id === preorderId)?.orderNumber} · 結帳將更新原訂單
              <button className="underline shrink-0" onClick={() => { resetCart(); setWorkspaceMode('tables'); }}>退出預點</button></div>}
            {phoneMode && <div className="rounded-2xl bg-white border border-stone-200 p-4 space-y-2">
              <h2 className="font-bold">電話點餐</h2>
              <div className="grid grid-cols-2 gap-2">
                <input value={callerName} onChange={(e) => setCallerName(e.target.value)} placeholder="取餐稱呼" className="rounded-xl border p-2 text-sm" />
                <input type="tel" value={callerPhone} onChange={(e) => setCallerPhone(e.target.value)} placeholder="聯絡電話" className="rounded-xl border p-2 text-sm" />
              </div>
            </div>}
            {currentSelectionOrders.length > 0 && (
              <div className="rounded-2xl bg-amberwarm-50 border border-amberwarm-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-espresso-800 font-semibold">
                  <Clock className="w-4 h-4 text-amberwarm-700 shrink-0" />
                  <span>
                    {orderType === 'dine-in' ? `${tableNo}` : '外帶'} 目前有{' '}
                    <span className="font-extrabold tabular-nums">
                      {currentSelectionOrders.length}
                    </span>{' '}
                    筆進行中／未結帳訂單：
                    {currentSelectionOrders
                      .map((o) => `#${o.orderNumber}(NT$${o.total}${o.paid === false ? ' 未結' : ''})`)
                      .join('、')}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {orderType === 'dine-in' && currentSelectionOrders.filter((o) => o.paid === false).map((o) => <button key={o.id} type="button" onClick={() => { if (!openPreorder({ orderId: o.id })) showToast('此筆訂單目前無法載入'); }} className="px-3 py-2 rounded-xl bg-white border border-amber-300 font-bold">載入 #{o.orderNumber}</button>)}
                  {orderType === 'dine-in' &&
                    currentSelectionOrders.some((o) => o.paid === false) && (
                      <button
                        type="button"
                        onClick={handleSettleTableOrders}
                        className="px-3 py-1.5 rounded-xl bg-espresso-900 text-white font-bold cursor-pointer"
                      >
                        一鍵完成本桌收款
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => setWorkspaceMode('orders')}
                    className="font-bold text-amberwarm-700 hover:underline cursor-pointer"
                  >
                    訂單明細 →
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-espresso-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜尋餐點品項..."
                  aria-label="搜尋餐點"
                  className="w-full min-h-[46px] pl-11 pr-4 rounded-3xl bg-white/95 border border-stone-200/80 text-sm text-espresso-900 placeholder:text-espresso-400 shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-amberwarm-600"
                />
              </div>

              {orderType === 'takeout' && <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-2xl border border-stone-200">
                <button type="button" onClick={() => setPhoneMode(false)} className={`px-3 py-2 rounded-xl text-xs font-bold ${!phoneMode ? 'bg-espresso-900 text-white' : ''}`}>現場外帶</button>
                <button type="button" onClick={() => setPhoneMode(true)} className={`px-3 py-2 rounded-xl text-xs font-bold ${phoneMode ? 'bg-espresso-900 text-white' : ''}`}>電話點餐</button>
                <button type="button" onClick={() => { setOrderFilter('line'); setWorkspaceMode('orders'); }} className="px-3 py-2 rounded-xl text-xs font-bold">LINE 外帶訂單</button>
              </div>}
            </div>

            <div
              role="tablist"
              aria-label="商品分類"
              className="flex items-center gap-2 overflow-x-auto pb-1 shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeCategoryId === 'all'}
                onClick={() => setActiveCategoryId('all')}
                className={`min-h-[42px] px-4 rounded-2xl text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                  activeCategoryId === 'all'
                    ? 'bg-espresso-900 text-white shadow-sm'
                    : 'bg-white/85 text-espresso-700 border border-stone-200/70 hover:bg-white'
                }`}
              >
                全部品項
              </button>
              {sortedCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={activeCategoryId === cat.id}
                  onClick={() => setActiveCategoryId(cat.id)}
                  className={`min-h-[42px] px-4 rounded-2xl text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                    activeCategoryId === cat.id
                      ? 'bg-espresso-900 text-white shadow-sm'
                      : 'bg-white/85 text-espresso-700 border border-stone-200/70 hover:bg-white'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Product Grid */}
            <div className="flex-1 overflow-y-auto pr-1">
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3 pb-4">
                {filteredProducts.map((product) => {
                  const reserved = preorderId ? (db.orders.find((o) => o.id === preorderId)?.items ?? []).filter((i) => i.productId === product.id).reduce((n, i) => n + i.quantity, 0) : 0;
                  const soldOut = product.stock + reserved <= 0;
                  const lowStock = !soldOut && product.stock <= product.safetyStock;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={soldOut}
                      onClick={() => handleProductClick(product)}
                      className={`group text-left rounded-3xl p-4 border transition-all flex flex-col justify-between min-h-[146px] ${
                        soldOut
                          ? 'bg-stone-200/60 border-stone-300/60 opacity-60 cursor-not-allowed'
                          : 'bg-white/95 border-stone-200/80 shadow-soft hover:border-amberwarm-500 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="aspect-[2.2] overflow-hidden rounded-xl bg-cream-200 flex items-center justify-center">
                          {product.imageUrl ? <img src={product.imageUrl} alt="" className="w-full h-full object-cover" /> : <FoodIllustration className="w-full h-full" variant={product.name.length % 3} />}
                        </div>
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                              soldOut
                                ? 'bg-stone-300 text-stone-700'
                                : lowStock
                                ? 'bg-amberwarm-100 text-amberwarm-700'
                                : 'bg-cream-100 text-espresso-600'
                            }`}
                          >
                            {lowStock && <AlertCircle className="w-3 h-3" />}
                            {soldOut ? '已售完' : `剩 ${product.stock}`}
                          </span>
                          {product.modifiers.length > 0 && !soldOut && (
                            <span className="text-[11px] font-medium text-espresso-400 flex items-center gap-0.5">
                              <Sparkles className="w-3 h-3" />
                              規格
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-bold text-espresso-900 leading-snug">
                          {product.name}
                        </h3>
                        {product.description && (
                          <p className="text-xs text-espresso-500 line-clamp-2 leading-relaxed">
                            {product.description}
                          </p>
                        )}
                      </div>

                      <div className="pt-3 mt-2 border-t border-stone-100 flex items-center justify-between">
                        <span className="text-lg font-extrabold text-espresso-900 tabular-nums">
                          NT${product.price}
                        </span>
                        {!soldOut && (
                          <span className="w-8 h-8 rounded-full bg-cream-100 group-hover:bg-espresso-900 group-hover:text-white text-espresso-700 flex items-center justify-center text-lg font-bold transition-colors">
                            +
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Quick Table Switch Bar */}
            {orderType === 'dine-in' && activeTables.length > 0 && (
              <div className="rounded-3xl bg-white/90 border border-stone-200/80 p-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
                {activeTables.map((tbl) => (
                  <button
                    key={tbl.id}
                    type="button"
                    onClick={() => handleSelectTable(tbl.name)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                      tableNo === tbl.name
                        ? 'bg-espresso-900 text-white'
                        : 'bg-cream-100 text-espresso-700 hover:bg-cream-200'
                    }`}
                  >
                    {tbl.name}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Right Cart Panel */}
          <section className={styles.counterCart + ' lg:col-start-1 lg:row-start-1 lg:h-full min-h-[460px]'}>
            <CartPanel
              preorder={Boolean(preorderId)}
              voucherAlreadyApplied={Boolean(preorderId && db.orders.find((o) => o.id === preorderId)?.appliedVoucherId)}
              items={cartItems}
              orderType={orderType}
              tableNo={tableNo}
              discountConfig={discountConfig}
              setDiscountConfig={handleDiscountChange}
              memberPhone={memberPhone}
              onMemberPhoneChange={handleMemberPhoneChange}
              matchedMember={matchedMember}
              memberConfirmed={memberConfirmed}
              onConfirmMember={setMemberConfirmed}
              pointsToRedeem={pointsToRedeem}
              setPointsToRedeem={setPointsToRedeem}
              appliedVoucherId={appliedVoucherId}
              onSelectVoucher={handleSelectVoucher}
              heldCount={db.heldOrders.length}
              onUpdateQty={handleUpdateQty}
              onToggleItemComp={handleToggleItemComp}
              onRemoveItem={(id) =>
                setCartItems((prev) => prev.filter((item) => item.id !== id))
              }
              onClearCart={resetCart}
              onHoldOrder={handleHoldOrder}
              onOpenHeldDrawer={() => setHeldDrawerOpen(true)}
              onOpenCheckout={() => {
                if (phoneMode && (!callerName.trim() || !callerPhone.trim())) { showToast('請填寫電話訂單的取餐稱呼與聯絡電話'); return; }
                setCheckoutOpen(true);
              }}
            />
          </section>
        </main>
      )}

      {/* MODE 3: ORDERS MANAGEMENT (Separated POS Takeout vs LINE Online vs Dine-in) */}
      {workspaceMode === 'orders' && (
        <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-5 space-y-4">
          <div className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-soft flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-espresso-900">訂單管理</h1>
              <p className="text-xs text-espresso-500">
                清楚區分「LINE 線上單」、「現場外帶單」與「內用桌邊單」，支援一鍵製作、完成出餐、補收款與列印
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 bg-cream-100 p-1 rounded-2xl">
              {[
                { id: 'all' as const, label: `全部 (${db.orders.length})` },
                {
                  id: 'line' as const,
                  label: `LINE 外帶 (${db.orders.filter((o) => o.source === 'liff' && o.type === 'takeout').length})`,
                },
                { id: 'dine_in' as const, label: `內用 (${db.orders.filter((o) => o.type === 'dine-in').length})` },
                { id: 'phone' as const, label: `電話 (${db.orders.filter((o) => o.source === 'phone').length})` },
                {
                  id: 'takeout_pos' as const,
                  label: `現場外帶 (${db.orders.filter((o) => o.type === 'takeout' && o.source !== 'liff' && o.source !== 'phone').length})`,
                },
                {
                  id: 'unpaid' as const,
                  label: `待收款 (${db.orders.filter((o) => o.status !== 'voided' && o.paid === false).length})`,
                },
                {
                  id: 'completed' as const,
                  label: `已完成 (${db.orders.filter((o) => o.status === 'completed').length})`,
                },
                {
                  id: 'voided' as const,
                  label: `已作廢 (${db.orders.filter((o) => o.status === 'voided').length})`,
                },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold cursor-pointer tabular-nums ${
                    orderFilter === f.id
                      ? 'bg-white text-espresso-900 shadow-xs'
                      : 'text-espresso-500 hover:text-espresso-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {!shiftReady && <p className="text-sm font-bold text-amberwarm-700">目前未開班，交易記錄僅供查看。</p>}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(280px,1fr)_minmax(320px,0.85fr)] gap-4 items-start">
            <section className="rounded-2xl border border-stone-200 bg-white overflow-hidden">
              <div className="p-3 border-b border-stone-200"><input type="search" value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} placeholder="搜尋單號／桌號" className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm" /></div>
              <div className="max-h-[65dvh] overflow-y-auto">{visibleOrders.map((o) => <button key={o.id} type="button" onClick={() => setSelectedOrderId(o.id)}
                className={`w-full flex items-center justify-between gap-3 px-4 py-4 text-left border-b border-stone-100 ${selectedOrder?.id === o.id ? 'bg-amberwarm-50 border-l-4 border-l-amberwarm-600' : 'hover:bg-cream-50'}`}>
                <span><strong>#{o.orderNumber}</strong><span className="block text-xs text-espresso-500">{o.type === 'dine-in' ? `內用 ${o.tableNo}` : '外帶'} · {new Date(o.createdAt).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })}</span></span>
                <span className="font-bold text-amberwarm-700">NT${o.total.toLocaleString()}</span>
              </button>)}{!visibleOrders.length && <p className="p-6 text-sm text-espresso-500">沒有符合的交易記錄</p>}</div>
            </section>
            {selectedOrder && [selectedOrder].map((ord) => (
              <div
                key={ord.id}
                className={`rounded-3xl bg-white border p-5 shadow-soft flex flex-col justify-between gap-4 ${
                  ord.status === 'voided'
                    ? 'opacity-60 border-stone-200'
                    : ord.source === 'liff'
                    ? 'border-[#06C755]/45'
                    : 'border-stone-200/80'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-lg font-extrabold text-espresso-900 tabular-nums">
                        #{ord.orderNumber}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-cream-200 text-xs font-bold text-espresso-800">
                        {ord.type === 'dine-in' ? `內用 ${ord.tableNo}` : ord.tableNo}
                      </span>
                      {ord.source === 'liff' && (
                        <span className="px-2 py-0.5 rounded-full bg-[#06C755]/15 text-[#059643] text-[11px] font-bold inline-flex items-center gap-1">
                          <Smartphone className="w-3 h-3" />
                          {ord.type === 'dine-in' ? 'LINE 桌邊掃碼' : 'LINE 外帶'}
                        </span>
                      )}
                      {ord.source === 'phone' && <span className="text-xs font-bold text-amber-700">電話訂單</span>}
                      {ord.paid === false && ord.status !== 'voided' && (
                        <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">
                          待櫃檯收款
                        </span>
                      )}
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${
                        ord.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : ord.status === 'preparing'
                          ? 'bg-amberwarm-100 text-amberwarm-700'
                          : ord.status === 'voided'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-stone-200 text-espresso-800'
                      }`}
                    >
                      {ord.status === 'pending'
                        ? '待製作'
                        : ord.status === 'preparing'
                        ? '製作中'
                        : ord.status === 'completed'
                        ? '已完成'
                        : '已作廢'}
                    </span>
                  </div>

                  {ord.memberName && (
                    <div className="text-xs font-semibold text-espresso-600">
                      顧客：{ord.memberName}
                      {ord.memberPhone ? ` (${ord.memberPhone})` : ''}
                    </div>
                  )}
                  {ord.source === 'phone' && <div className="text-sm font-semibold">取餐聯絡：{ord.customerName} · {ord.customerPhone}</div>}
                  {ord.type === 'takeout' && ord.pickupAt && <p className="text-xs font-semibold">取餐時間：{new Date(ord.pickupAt).toLocaleString('zh-TW')} · {ord.needsUtensils ? '需要餐具' : '不需餐具'}</p>}
                  {ord.takeoutAnswers?.map((a, i) => <p key={i} className="text-xs text-espresso-600">{a.question}：{a.answer}</p>)}

                  <div className="rounded-2xl bg-cream-50 p-3 space-y-1.5 text-xs">
                    {ord.items.map((item) => (
                      <div key={item.id} className="flex justify-between gap-2">
                        <div>
                          <span className="font-bold text-espresso-900">
                            {item.productName} × {item.quantity}
                          </span>
                          {item.selectedModifiers.length > 0 && (
                            <span className="text-espresso-500 ml-1.5">
                              ({item.selectedModifiers.map((m) => m.optionName).join(' / ')})
                            </span>
                          )}
                        </div>
                        <span className="font-semibold tabular-nums shrink-0">
                          NT${item.lineTotal}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-xs text-espresso-500 tabular-nums">
                    <span>
                      {new Date(ord.createdAt).toLocaleTimeString('zh-TW', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {PAYMENT_LABEL[ord.paymentMethod]}
                    </span>
                    <span className="text-base font-extrabold text-amberwarm-700">
                      NT${ord.total}
                    </span>
                  </div>
                </div>

                <fieldset disabled={!shiftReady} className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100">
                  {ord.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => acceptOrder(ord.id)}
                      className="flex-1 min-h-[42px] px-3 rounded-2xl bg-amberwarm-600 text-white text-xs font-bold hover:bg-amberwarm-700 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Flame className="w-3.5 h-3.5" />
                      開始製作
                    </button>
                  )}
                  {ord.status === 'preparing' && (
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(ord.id, 'completed')}
                      className="flex-1 min-h-[42px] px-3 rounded-2xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      出餐完成
                    </button>
                  )}
                  {ord.paid === false && ord.status !== 'voided' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSettleIds([ord.id]);
                      }}
                      className="flex-1 min-h-[42px] px-3 rounded-2xl bg-espresso-900 text-white text-xs font-bold hover:bg-espresso-700 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Banknote className="w-3.5 h-3.5" />
                      完成收款
                    </button>
                  )}
                  <button
                    type="button" onClick={() => void printOrder(ord)}
                    className="min-h-[42px] px-3 rounded-2xl bg-cream-100 text-espresso-800 text-xs font-bold flex items-center gap-1">
                    <Printer size={15} /> IP 補印
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCompletedReceipt({
                        order: ord,
                        linePreview: null,
                        defaultTab: 'kitchen',
                      })
                    }
                    className="min-h-[42px] px-3.5 rounded-2xl bg-amberwarm-100 text-amberwarm-700 text-xs font-bold hover:bg-amberwarm-200/70 flex items-center gap-1 cursor-pointer"
                  >
                    <Utensils className="w-3.5 h-3.5" />
                    廚房單
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCompletedReceipt({
                        order: ord,
                        linePreview: null,
                        defaultTab: 'receipt',
                      })
                    }
                    className="min-h-[42px] px-3.5 rounded-2xl bg-cream-100 text-espresso-800 text-xs font-bold hover:bg-cream-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    收據
                  </button>
                </fieldset>
              </div>
            ))}
          </div>
        </main>
      )}

      {/* MODE 4: POS SALES REPORTS */}
      {workspaceMode === 'reports' && <SalesReport orders={db.orders} onDailyReport={() => {
        void triggerDailyReportLine(actorForActions).then(() => showToast('已觸發今日報表推播'));
      }} />}
      {workspaceMode === 'shifts' && <ShiftPanel orders={db.orders} onOpened={() => { setClockNow(Date.now()); setWorkspaceMode('tables'); }} />}

      {shiftReady && selectedTable && <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="桌位訂單">
        <section className="w-full max-w-lg max-h-[85dvh] overflow-y-auto rounded-3xl bg-white p-5 space-y-3">
          <div className="flex justify-between items-center"><h2 className="text-xl font-extrabold">{selectedTable} · 桌位訂單</h2><button onClick={() => setSelectedTable(null)} className="rounded-xl border px-3 py-2">關閉</button></div>
          {db.orders.filter((o) => isUnpaidDineOrder(o) && o.tableNo === selectedTable).map((o) => <article key={o.id} className="rounded-2xl bg-stone-50 p-3 space-y-1">
            <h3 className="font-bold">#{o.orderNumber} · {o.status === 'pending' ? '待接單' : o.status === 'preparing' ? '製作中' : '已完成'} · {o.paid === false ? '未付款' : '已付款'}</h3>
            {o.items.map((i) => <p key={i.id} className="text-sm">{i.productName} × {i.quantity}</p>)}
            <p className="font-bold text-right">NT${o.total}</p>
            {o.status === 'pending' && <button onClick={() => acceptOrder(o.id)} className="rounded-xl bg-red-700 text-white px-3 py-2 text-sm">接單</button>}
          </article>)}
          <div className="flex gap-2"><button onClick={() => { const name = selectedTable; setSelectedTable(null); handleSelectTable(name); }} className="rounded-xl border px-4 py-3 font-bold">點餐／加點</button>
            <button onClick={() => { const ids = db.orders.filter((o) => o.type === 'dine-in' && o.tableNo === selectedTable && o.status !== 'voided' && o.paid === false).map((o) => o.id); setSelectedTable(null); if (ids.length) setSettleIds(ids); else showToast('本桌沒有待收款訂單'); }} className="rounded-xl bg-espresso-900 text-white px-4 py-3 font-bold">本桌結帳</button></div>
        </section>
      </div>}

      {/* Optional Bottom Hardware Bar: Open Cash Drawer (Requires Pattern or PIN) */}
      {db.settings.cashDrawerEnabled && (
        <div className="max-w-[1600px] w-full mx-auto px-3 sm:px-5 pt-2">
          <div className="rounded-2xl bg-white/95 border border-stone-200/80 px-4 py-2.5 shadow-soft flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-espresso-600">
              <Archive className="w-4 h-4 text-amberwarm-600" />
              <span className="font-semibold">已啟用電子錢櫃連動（安全稽核模式）</span>
            </div>
            <button
              type="button"
              onClick={() => setShowCashDrawerAuth(true)}
              className="min-h-[42px] px-4 rounded-xl bg-espresso-900 hover:bg-espresso-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Archive className="w-4 h-4 text-amberwarm-100" />
              開啟錢櫃（需圖形鎖／PIN 驗證）
            </button>
          </div>
        </div>
      )}

      {/* POS Modals */}
      <ModifierModal
        product={modifierProduct}
        onClose={() => setModifierProduct(null)}
        onConfirm={(item) => {
          const product = db.products.find((p) => p.id === item.productId);
          const reserved = preorderId ? (db.orders.find((o) => o.id === preorderId)?.items ?? []).filter((i) => i.productId === item.productId).reduce((n, i) => n + i.quantity, 0) : 0;
          const inCart = cartItems.filter((i) => i.productId === item.productId).reduce((n, i) => n + i.quantity, 0);
          if (!product || inCart + item.quantity > product.stock + reserved) { showToast('此品項庫存不足，請調整數量'); return; }
          setCartItems((prev) => [...prev, item]);
        }}
      />

      <HeldOrdersDrawer
        open={heldDrawerOpen}
        heldOrders={db.heldOrders}
        onClose={() => setHeldDrawerOpen(false)}
        onRecall={handleRecallHeld}
        onDelete={deleteHeldOrder}
      />

      {shiftReady && settleIds.length > 0 && <SettleOrdersDialog orders={db.orders.filter((o) => settleIds.includes(o.id) && o.paid === false)}
        onClose={() => setSettleIds([])} onConfirm={(method, member) => {
          if (!hasTodayShift(db.shifts)) { setSettleIds([]); setWorkspaceMode('shifts'); showToast('請先完成今日開班'); return; }
          const orders = db.orders.filter((o) => settleIds.includes(o.id) && o.paid === false);
          for (const order of orders) {
            markOrderPaid(order.id, method, method === 'cash' ? order.total : undefined, member);
            if (order.status === 'pending') {
              updateOrderStatus(order.id, 'preparing');
              if (db.settings.printerIp) void printOrder({ ...order, paid: true, status: 'preparing' });
            }
          }
          if (method === 'cash' && db.settings.cashDrawerEnabled) void triggerCashDrawerPulse().catch(() => undefined);
          setSettleIds([]); showToast(`已完成 ${orders.length} 筆收款`);
        }} />}
      <CheckoutModal
        open={shiftReady && checkoutOpen}
        preorder={Boolean(preorderId)}
        phoneOrder={phoneMode}
        total={total}
        memberPhone={memberPhone}
        onMemberPhoneChange={handleMemberPhoneChange}
        memberNameInput={memberNameInput}
        onMemberNameInputChange={setMemberNameInput}
        matchedMemberName={matchedMember?.name}
        memberConfirmed={memberConfirmed}
        onConfirmMember={setMemberConfirmed}
        hasExistingMember={Boolean(matchedMember)}
        onClose={() => setCheckoutOpen(false)}
        onConfirmCheckout={handleConfirmCheckout}
      />

      <ReceiptModal
        order={completedReceipt?.order ?? null}
        linePreview={completedReceipt?.linePreview ?? null}
        defaultTab={completedReceipt?.defaultTab ?? 'kitchen'}
        onClose={() => setCompletedReceipt(null)}
      />
      </div>
    </div>
  );
}
