'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  Sparkles,
  ReceiptText,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';
import { usePos } from '@/lib/store';
import { TopNav } from '@/components/common/TopNav';
import { AuthModal } from '@/components/auth/AuthModal';
import { ModifierModal } from '@/components/pos/ModifierModal';
import { CartPanel } from '@/components/pos/CartPanel';
import { HeldOrdersDrawer } from '@/components/pos/HeldOrdersDrawer';
import { CheckoutModal } from '@/components/pos/CheckoutModal';
import { ReceiptModal } from '@/components/pos/ReceiptModal';
import { calculateOrderTotals } from '@/lib/store';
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

export default function PosPage() {
  const {
    db,
    hydrated,
    currentEmployee,
    checkoutOrder,
    holdOrder,
    deleteHeldOrder,
    lookupMemberByPhone,
  } = usePos();

  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showShiftModal, setShowShiftModal] = useState(false);

  // Cart State
  const [cartItems, setCartItems] = useState<OrderItem[]>([]);
  const [orderType, setOrderType] = useState<OrderType>('dine-in');
  const [tableNo, setTableNo] = useState<string>('A1');
  const [discountConfig, setDiscountConfig] = useState<DiscountConfig>({
    type: 'none',
    value: 0,
  });
  const [memberPhone, setMemberPhone] = useState('');
  const [memberNameInput, setMemberNameInput] = useState('');
  const [pointsToRedeem, setPointsToRedeem] = useState(0);

  // Modals / Drawers
  const [modifierProduct, setModifierProduct] = useState<Product | null>(null);
  const [heldDrawerOpen, setHeldDrawerOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [todayOrdersOpen, setTodayOrdersOpen] = useState(false);
  const [completedReceipt, setCompletedReceipt] = useState<{
    order: Order;
    linePreview: LineMessagePreview | null;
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
      if (q && !p.name.toLowerCase().includes(q) && !(p.description || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [activeCategoryId, db.products, searchQuery]);

  const matchedMember = useMemo(
    () => lookupMemberByPhone(memberPhone),
    [lookupMemberByPhone, memberPhone]
  );

  const { total } = useMemo(
    () => calculateOrderTotals(cartItems, discountConfig, pointsToRedeem),
    [cartItems, discountConfig, pointsToRedeem]
  );

  const resetCart = () => {
    setCartItems([]);
    setDiscountConfig({ type: 'none', value: 0 });
    setMemberPhone('');
    setMemberNameInput('');
    setPointsToRedeem(0);
  };

  const handleAddItem = (item: OrderItem) => {
    setCartItems((prev) => [...prev, item]);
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
    showToast(`已叫回掛單：${held.label}`);
  };

  const handleConfirmCheckout = async (
    paymentMethod: PaymentMethod,
    cashReceived?: number
  ) => {
    const result = await checkoutOrder({
      type: orderType,
      tableNo,
      items: cartItems,
      discountConfig,
      memberPhone: memberPhone.trim() || undefined,
      memberName: memberNameInput.trim() || undefined,
      pointsToRedeem,
      paymentMethod,
      cashReceived,
    });

    setCheckoutOpen(false);
    resetCart();
    setCompletedReceipt({
      order: result.order,
      linePreview: result.linePreview,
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

  return (
    <div className="min-h-dvh flex flex-col bg-cream-100">
      <TopNav onOpenShiftSwitch={() => setShowShiftModal(true)} />

      {/* Require Pattern Lock when not unlocked */}
      {!currentEmployee && <AuthModal mode="lockscreen" />}

      {/* Shift Switch Modal */}
      {currentEmployee && showShiftModal && (
        <AuthModal
          mode="lockscreen"
          title="切換班別與員工驗證"
          subtitle={`目前值班：${currentEmployee.name} · 繪製其他員工圖形即可交班`}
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

      {/* Main Split Workspace (Tablet Landscape & Desktop first) */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 lg:h-[calc(100dvh-68px)]">
        {/* Left/Center Menu Catalog */}
        <section
          aria-label="商品目錄"
          className="lg:col-span-8 flex flex-col min-h-0 gap-4"
        >
          {/* Search + Today's Orders Quick Action */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-espresso-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜尋餐點、飲品名稱..."
                aria-label="搜尋餐點"
                className="w-full min-h-[48px] pl-11 pr-4 rounded-3xl bg-white/90 border border-stone-200/80 text-sm text-espresso-900 placeholder:text-espresso-400 shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-amberwarm-600"
              />
            </div>
            <button
              type="button"
              onClick={() => setTodayOrdersOpen(true)}
              className="min-h-[48px] px-4 rounded-3xl bg-white border border-stone-200/80 text-xs sm:text-sm font-bold text-espresso-800 hover:bg-cream-50 flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <ReceiptText className="w-4 h-4 text-amberwarm-600" />
              <span>當日訂單</span>
              <span className="px-2 py-0.5 rounded-full bg-cream-200 text-espresso-900 text-xs tabular-nums">
                {db.orders.length}
              </span>
            </button>
          </div>

          {/* Category Pills */}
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
              className={`min-h-[44px] px-4 rounded-2xl text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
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
                className={`min-h-[44px] px-4 rounded-2xl text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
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
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 pb-4">
              {filteredProducts.map((product) => {
                const soldOut = product.stock <= 0;
                const lowStock = !soldOut && product.stock <= product.safetyStock;
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={soldOut}
                    onClick={() => setModifierProduct(product)}
                    className={`group text-left rounded-3xl p-4 border transition-all flex flex-col justify-between min-h-[152px] ${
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
                            可客製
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
        </section>

        {/* Right Cart Panel */}
        <section className="lg:col-span-4 lg:h-full min-h-[460px]">
          <CartPanel
            items={cartItems}
            orderType={orderType}
            setOrderType={setOrderType}
            tableNo={tableNo}
            setTableNo={setTableNo}
            discountConfig={discountConfig}
            setDiscountConfig={setDiscountConfig}
            memberPhone={memberPhone}
            setMemberPhone={setMemberPhone}
            matchedMember={matchedMember}
            pointsToRedeem={pointsToRedeem}
            setPointsToRedeem={setPointsToRedeem}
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

      {/* Modals */}
      <ModifierModal
        product={modifierProduct}
        onClose={() => setModifierProduct(null)}
        onConfirm={handleAddItem}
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
        onClose={() => setCompletedReceipt(null)}
      />

      {/* Staff Today's Orders Quick Drawer */}
      {todayOrdersOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-espresso-900/35 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="當日訂單列表"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTodayOrdersOpen(false);
          }}
        >
          <div className="w-full max-w-md h-full bg-cream-100 border-l border-stone-200 shadow-glass flex flex-col">
            <div className="px-6 py-5 bg-white border-b border-stone-200/80 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-espresso-900">當日訂單紀錄</h2>
                <p className="text-xs text-espresso-500 mt-0.5 tabular-nums">
                  共 {db.orders.length} 筆（如需退貨作廢請至營運後台驗證店長權限）
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTodayOrdersOpen(false)}
                aria-label="關閉當日訂單"
                className="w-10 h-10 rounded-full bg-cream-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {db.orders.map((ord) => (
                <div
                  key={ord.id}
                  className={`rounded-3xl p-4 bg-white border border-stone-200/80 space-y-2 ${
                    ord.status === 'voided' ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-espresso-900 tabular-nums">
                        #{ord.orderNumber}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-cream-200 text-espresso-700 font-semibold">
                        {ord.type === 'dine-in' ? `內用 ${ord.tableNo}` : ord.tableNo}
                      </span>
                      {ord.source === 'liff' && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                          LIFF
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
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
                  <div className="text-xs text-espresso-600">
                    {ord.items.map((i) => `${i.productName}×${i.quantity}`).join('、')}
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-stone-100">
                    <span className="text-espresso-400 tabular-nums">
                      {new Date(ord.createdAt).toLocaleTimeString('zh-TW', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setTodayOrdersOpen(false);
                        setCompletedReceipt({ order: ord, linePreview: null });
                      }}
                      className="font-bold text-amberwarm-700 hover:underline cursor-pointer tabular-nums"
                    >
                      NT${ord.total} · 查看收據
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
