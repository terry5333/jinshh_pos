'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Sparkles,
  ReceiptText,
  AlertCircle,
  CheckCircle2,
  UtensilsCrossed,
  ShoppingBag,
  Settings,
  Clock,
  Flame,
  Printer,
  Banknote,
  Utensils,
  LayoutGrid,
  Users,
} from 'lucide-react';
import { usePos, calculateOrderTotals } from '@/lib/store';
import { TopNav } from '@/components/common/TopNav';
import { AuthModal } from '@/components/auth/AuthModal';
import { StoreOnboardingWizard } from '@/components/pos/StoreOnboardingWizard';
import { ModifierModal } from '@/components/pos/ModifierModal';
import { CartPanel } from '@/components/pos/CartPanel';
import { HeldOrdersDrawer } from '@/components/pos/HeldOrdersDrawer';
import { CheckoutModal } from '@/components/pos/CheckoutModal';
import { ReceiptModal } from '@/components/pos/ReceiptModal';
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

type WorkspaceMode = 'tables' | 'pos' | 'orders';
type OrderFilter = 'all' | 'active' | 'unpaid' | 'completed' | 'voided';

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
    currentEmployee,
    checkoutOrder,
    holdOrder,
    deleteHeldOrder,
    updateOrderStatus,
    markOrderPaid,
    lookupMemberByPhone,
  } = usePos();

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('tables');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showShiftModal, setShowShiftModal] = useState(false);

  const activeTables = useMemo(
    () => db.tables.filter((t) => t.active),
    [db.tables]
  );
  const [orderType, setOrderType] = useState<OrderType>('dine-in');
  const [tableNo, setTableNo] = useState<string>('1桌');

  const [cartItems, setCartItems] = useState<OrderItem[]>([]);
  const [discountConfig, setDiscountConfig] = useState<DiscountConfig>({
    type: 'none',
    value: 0,
  });
  const [memberPhone, setMemberPhone] = useState('');
  const [memberNameInput, setMemberNameInput] = useState('');
  const [pointsToRedeem, setPointsToRedeem] = useState(0);
  const [appliedVoucherId, setAppliedVoucherId] = useState<string | undefined>(undefined);

  const [modifierProduct, setModifierProduct] = useState<Product | null>(null);
  const [heldDrawerOpen, setHeldDrawerOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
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
    const map = new Map<string, { active: number; unpaid: number; totalAmount: number }>();
    for (const o of db.orders) {
      if (o.status === 'voided') continue;
      const key = o.type === 'takeout' ? '__takeout__' : o.tableNo;
      const cur = map.get(key) ?? { active: 0, unpaid: 0, totalAmount: 0 };
      if (o.status === 'pending' || o.status === 'preparing') {
        cur.active += 1;
        cur.totalAmount += o.total;
      }
      if (o.paid === false) {
        cur.unpaid += 1;
        if (o.status === 'completed') cur.totalAmount += o.total;
      }
      map.set(key, cur);
    }
    return map;
  }, [db.orders]);

  const currentSelectionOrders = useMemo(() => {
    return db.orders.filter((o) => {
      if (o.status === 'voided') return false;
      if (orderType === 'takeout') return o.type === 'takeout' && o.status !== 'completed';
      return (
        o.type === 'dine-in' &&
        o.tableNo === tableNo &&
        (o.status !== 'completed' || o.paid === false)
      );
    });
  }, [db.orders, orderType, tableNo]);

  const filteredOrdersList = useMemo(() => {
    return db.orders.filter((o) => {
      if (orderFilter === 'active') return o.status === 'pending' || o.status === 'preparing';
      if (orderFilter === 'unpaid') return o.status !== 'voided' && o.paid === false;
      if (orderFilter === 'completed') return o.status === 'completed';
      if (orderFilter === 'voided') return o.status === 'voided';
      return true;
    });
  }, [db.orders, orderFilter]);

  const matchedMember = useMemo(
    () => lookupMemberByPhone(memberPhone),
    [lookupMemberByPhone, memberPhone]
  );

  const { total } = useMemo(
    () =>
      calculateOrderTotals(
        cartItems,
        discountConfig,
        pointsToRedeem,
        db.settings.pointsEarnPerAmount,
        db.settings.pointsRedeemValue
      ),
    [
      cartItems,
      db.settings.pointsEarnPerAmount,
      db.settings.pointsRedeemValue,
      discountConfig,
      pointsToRedeem,
    ]
  );

  const resetCart = () => {
    setCartItems([]);
    setDiscountConfig({ type: 'none', value: 0 });
    setMemberPhone('');
    setMemberNameInput('');
    setPointsToRedeem(0);
    setAppliedVoucherId(undefined);
  };

  const handleSelectTable = (name: string) => {
    setOrderType('dine-in');
    setTableNo(name);
    setWorkspaceMode('pos');
  };

  const handleSelectTakeout = () => {
    setOrderType('takeout');
    setWorkspaceMode('pos');
  };

  const handleUpdateQty = (itemId: string, delta: number) => {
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
    setMemberPhone(held.memberPhone || '');
    setPointsToRedeem(0);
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
    const result = await checkoutOrder({
      type: orderType,
      tableNo,
      items: cartItems,
      discountConfig,
      memberPhone: memberPhone.trim() || undefined,
      memberName: memberNameInput.trim() || undefined,
      pointsToRedeem,
      appliedVoucherId,
      paymentMethod,
      cashReceived,
      paid,
    });

    if (paid && paymentMethod === 'cash' && db.settings.cashDrawerEnabled) {
      void triggerCashDrawerPulse().catch(() => undefined);
    }

    setCheckoutOpen(false);
    resetCart();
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

  return (
    <div className="min-h-dvh flex flex-col bg-cream-100">
      <TopNav onOpenShiftSwitch={() => setShowShiftModal(true)} />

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

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-espresso-900 text-white text-sm font-semibold shadow-glass flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-amberwarm-100 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Mode Bar */}
      <div className="max-w-[1600px] w-full mx-auto px-3 sm:px-5 pt-3">
        <div className="rounded-3xl bg-white/95 border border-stone-200/80 p-2.5 shadow-soft flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setWorkspaceMode('tables')}
              className={`min-h-[44px] px-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                workspaceMode === 'tables'
                  ? 'bg-espresso-900 text-white shadow-sm'
                  : 'bg-cream-100 text-espresso-800 hover:bg-cream-200'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>桌位圖</span>
            </button>

            <button
              type="button"
              onClick={() => setWorkspaceMode('pos')}
              className={`min-h-[44px] px-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                workspaceMode === 'pos' && orderType === 'dine-in'
                  ? 'bg-espresso-900 text-white shadow-sm'
                  : 'bg-cream-100 text-espresso-800 hover:bg-cream-200'
              }`}
            >
              <UtensilsCrossed className="w-4 h-4" />
              <span>點餐畫面 ({orderType === 'dine-in' ? tableNo : '切換內用'})</span>
            </button>

            {db.settings.takeoutEnabled && (
              <button
                type="button"
                onClick={handleSelectTakeout}
                className={`min-h-[44px] px-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  workspaceMode === 'pos' && orderType === 'takeout'
                    ? 'bg-amberwarm-600 text-white shadow-sm'
                    : 'bg-cream-100 text-espresso-800 hover:bg-cream-200'
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>外帶點餐</span>
                {(tableStats.get('__takeout__')?.active ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-espresso-900 text-white text-[10px] tabular-nums">
                    {tableStats.get('__takeout__')?.active}
                  </span>
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setWorkspaceMode('orders')}
              className={`min-h-[44px] px-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                workspaceMode === 'orders'
                  ? 'bg-espresso-900 text-white shadow-sm'
                  : 'bg-cream-100 text-espresso-800 hover:bg-cream-200'
              }`}
            >
              <ReceiptText className="w-4 h-4" />
              <span>訂單管理</span>
              <span className="px-1.5 py-0.5 rounded-full bg-white text-espresso-900 text-[11px] tabular-nums">
                {db.orders.length}
              </span>
            </button>

            <Link
              href={`/${activeStoreId}/setting`}
              className="min-h-[44px] px-4 rounded-2xl bg-amberwarm-100 text-amberwarm-700 hover:bg-amberwarm-50 border border-amberwarm-200 text-xs sm:text-sm font-bold flex items-center gap-1.5"
            >
              <Settings className="w-4 h-4" />
              <span>設定</span>
            </Link>
          </div>
        </div>
      </div>

      {/* MODE 1: INTERACTIVE FLOORPLAN TABLE MAP (PDF Page 1) */}
      {workspaceMode === 'tables' && (
        <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-5 flex flex-col gap-4">
          <div className="rounded-3xl bg-white/95 border border-stone-200/80 p-4 flex flex-wrap items-center justify-between gap-3 shadow-soft">
            <div>
              <h1 className="text-lg font-extrabold text-espresso-900">
                門市桌位平面圖（點擊桌號立即入座點餐）
              </h1>
              <p className="text-xs text-espresso-500">
                暖琥珀標示為進行中／待收款桌位，白色為空桌；如需調整桌位擺設可至「總後台 → 拉桌位圖設計」拖曳配置
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream-100 text-espresso-700">
                <span className="w-2.5 h-2.5 rounded-full bg-stone-300" /> 空桌
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amberwarm-100 text-amberwarm-700">
                <span className="w-2.5 h-2.5 rounded-full bg-amberwarm-600" /> 用餐／待收款
              </span>
            </div>
          </div>

          <div
            className="relative flex-1 min-h-[460px] sm:min-h-[540px] rounded-4xl bg-white/85 border border-stone-200/90 shadow-soft overflow-hidden"
            style={{
              backgroundImage:
                'radial-gradient(circle, rgba(168,162,158,0.28) 1px, transparent 1px)',
              backgroundSize: '26px 26px',
            }}
          >
            {activeTables.map((tbl) => {
              const stat = tableStats.get(tbl.name);
              const busy = Boolean(stat && (stat.active > 0 || stat.unpaid > 0));
              const isCircle = tbl.shape === 'circle';
              return (
                <button
                  key={tbl.id}
                  type="button"
                  onClick={() => handleSelectTable(tbl.name)}
                  style={{
                    left: `${tbl.x ?? 8}%`,
                    top: `${tbl.y ?? 10}%`,
                    width: `${tbl.width ?? 17}%`,
                    height: `${tbl.height ?? 22}%`,
                  }}
                  className={`absolute flex flex-col items-center justify-center p-2 border-2 transition-all hover:-translate-y-0.5 active:scale-95 cursor-pointer ${
                    isCircle ? 'rounded-full' : 'rounded-3xl'
                  } ${
                    busy
                      ? 'bg-amberwarm-50 border-amberwarm-500 text-espresso-900 shadow-md'
                      : 'bg-white border-stone-300 hover:border-espresso-900 text-espresso-900 shadow-soft'
                  }`}
                >
                  <span className="text-base sm:text-xl font-extrabold leading-tight">
                    {tbl.name}
                  </span>
                  <span className="text-[11px] font-semibold text-espresso-500 flex items-center gap-1 mt-0.5 tabular-nums">
                    <Users className="w-3 h-3" />
                    {tbl.seats}人
                  </span>
                  {busy && stat && (
                    <span className="mt-1 px-2 py-0.5 rounded-full bg-amberwarm-600 text-white text-[10px] font-extrabold tabular-nums">
                      {stat.active + stat.unpaid} 單 · ${stat.totalAmount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </main>
      )}

      {/* MODE 2: DUDU-STYLE ORDERING UI (PDF Page 2) */}
      {workspaceMode === 'pos' && (
        <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 lg:h-[calc(100dvh-134px)]">
          {/* Left Menu Area (3-col product cards) */}
          <section aria-label="商品目錄" className="lg:col-span-8 flex flex-col min-h-0 gap-3.5">
            {currentSelectionOrders.length > 0 && (
              <div className="rounded-2xl bg-amberwarm-50 border border-amberwarm-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-espresso-800 font-semibold">
                  <Clock className="w-4 h-4 text-amberwarm-700" />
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
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('orders')}
                  className="font-bold text-amberwarm-700 hover:underline cursor-pointer"
                >
                  前往訂單管理處理 →
                </button>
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

            {/* 3-Column Product Grid matching Page 2 Wireframe */}
            <div className="flex-1 overflow-y-auto pr-1">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 pb-4">
                {filteredProducts.map((product) => {
                  const soldOut = product.stock <= 0;
                  const lowStock = !soldOut && product.stock <= product.safetyStock;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={soldOut}
                      onClick={() => setModifierProduct(product)}
                      className={`group text-left rounded-3xl p-4 border transition-all flex flex-col justify-between min-h-[146px] ${
                        soldOut
                          ? 'bg-stone-200/60 border-stone-300/60 opacity-60 cursor-not-allowed'
                          : 'bg-white/95 border-stone-200/80 shadow-soft hover:border-amberwarm-500 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer'
                      }`}
                    >
                      <div className="space-y-1.5">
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

            {/* Bottom Quick Table Switch Bar (Page 2 bottom wireframes) */}
            <div className="rounded-3xl bg-white/90 border border-stone-200/80 p-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
              {activeTables.map((tbl) => (
                <button
                  key={tbl.id}
                  type="button"
                  onClick={() => handleSelectTable(tbl.name)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                    orderType === 'dine-in' && tableNo === tbl.name
                      ? 'bg-espresso-900 text-white'
                      : 'bg-cream-100 text-espresso-700 hover:bg-cream-200'
                  }`}
                >
                  {tbl.name}
                </button>
              ))}
            </div>
          </section>

          {/* Right Cart Panel */}
          <section className="lg:col-span-4 lg:h-full min-h-[460px]">
            <CartPanel
              items={cartItems}
              orderType={orderType}
              tableNo={tableNo}
              discountConfig={discountConfig}
              setDiscountConfig={setDiscountConfig}
              memberPhone={memberPhone}
              setMemberPhone={setMemberPhone}
              matchedMember={matchedMember}
              pointsToRedeem={pointsToRedeem}
              setPointsToRedeem={setPointsToRedeem}
              appliedVoucherId={appliedVoucherId}
              onSelectVoucher={setAppliedVoucherId}
              heldCount={db.heldOrders.length}
              onUpdateQty={handleUpdateQty}
              onRemoveItem={(id) =>
                setCartItems((prev) => prev.filter((item) => item.id !== id))
              }
              onClearCart={resetCart}
              onHoldOrder={handleHoldOrder}
              onOpenHeldDrawer={() => setHeldDrawerOpen(true)}
              onOpenCheckout={() => setCheckoutOpen(true)}
            />
          </section>
        </main>
      )}

      {/* MODE 3: ORDER MANAGEMENT */}
      {workspaceMode === 'orders' && (
        <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-5 space-y-4">
          <div className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-soft flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-espresso-900">即時訂單管理中心</h1>
              <p className="text-xs text-espresso-500">
                可查看內用各桌、外帶與 LINE 線上點餐訂單、推進出餐狀態、補收款或列印廚房單/收據
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 bg-cream-100 p-1 rounded-2xl">
              {[
                { id: 'all' as const, label: `全部 (${db.orders.length})` },
                {
                  id: 'active' as const,
                  label: `製作中/待做 (${db.orders.filter((o) => o.status === 'pending' || o.status === 'preparing').length})`,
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

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredOrdersList.map((ord) => (
              <div
                key={ord.id}
                className={`rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft flex flex-col justify-between gap-4 ${
                  ord.status === 'voided' ? 'opacity-60' : ''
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
                        <span className="px-2 py-0.5 rounded-full bg-[#06C755]/15 text-[#059643] text-[11px] font-bold">
                          LINE 線上點餐
                        </span>
                      )}
                      {ord.paid === false && ord.status !== 'voided' && (
                        <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">
                          尚未收款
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

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100">
                  {ord.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => updateOrderStatus(ord.id, 'preparing')}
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
                        markOrderPaid(ord.id, 'cash', ord.total);
                        showToast(`單號 #${ord.orderNumber} 已完成收款 NT$${ord.total}`);
                      }}
                      className="flex-1 min-h-[42px] px-3 rounded-2xl bg-espresso-900 text-white text-xs font-bold hover:bg-espresso-700 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Banknote className="w-3.5 h-3.5" />
                      完成收款
                    </button>
                  )}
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
                </div>
              </div>
            ))}
          </div>
        </main>
      )}

      {/* POS Modals */}
      <ModifierModal
        product={modifierProduct}
        onClose={() => setModifierProduct(null)}
        onConfirm={(item) => setCartItems((prev) => [...prev, item])}
      />

      <HeldOrdersDrawer
        open={heldDrawerOpen}
        heldOrders={db.heldOrders}
        onClose={() => setHeldDrawerOpen(false)}
        onRecall={handleRecallHeld}
        onDelete={deleteHeldOrder}
      />

      <CheckoutModal
        open={checkoutOpen}
        total={total}
        memberPhone={memberPhone}
        onMemberPhoneChange={setMemberPhone}
        memberNameInput={memberNameInput}
        onMemberNameInputChange={setMemberNameInput}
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
  );
}
