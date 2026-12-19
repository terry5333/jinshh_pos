'use client';

import React, { useState } from 'react';
import {
  Minus,
  Plus,
  Trash2,
  PauseCircle,
  CreditCard,
  Tag,
  UserSearch,
  ShoppingBag,
  UtensilsCrossed,
  Clock,
} from 'lucide-react';
import { calculateOrderTotals } from '@/lib/store';
import type {
  DiscountConfig,
  Member,
  OrderItem,
  OrderType,
} from '@/types/pos';

const TABLES = ['A1', 'A2', 'A3', 'A4', 'A5', 'B1', 'B2', 'B3'];

interface CartPanelProps {
  items: OrderItem[];
  orderType: OrderType;
  setOrderType: (t: OrderType) => void;
  tableNo: string;
  setTableNo: (table: string) => void;
  discountConfig: DiscountConfig;
  setDiscountConfig: (d: DiscountConfig) => void;
  memberPhone: string;
  setMemberPhone: (p: string) => void;
  matchedMember?: Member;
  pointsToRedeem: number;
  setPointsToRedeem: (pts: number) => void;
  heldCount: number;
  onUpdateQty: (itemId: string, delta: number) => void;
  onRemoveItem: (itemId: string) => void;
  onClearCart: () => void;
  onHoldOrder: (label: string) => void;
  onOpenHeldDrawer: () => void;
  onOpenCheckout: () => void;
}

export function CartPanel({
  items,
  orderType,
  setOrderType,
  tableNo,
  setTableNo,
  discountConfig,
  setDiscountConfig,
  memberPhone,
  setMemberPhone,
  matchedMember,
  pointsToRedeem,
  setPointsToRedeem,
  heldCount,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onHoldOrder,
  onOpenHeldDrawer,
  onOpenCheckout,
}: CartPanelProps) {
  const [showHoldPrompt, setShowHoldPrompt] = useState(false);
  const [holdLabel, setHoldLabel] = useState('');
  const [showDiscountBox, setShowDiscountBox] = useState(false);

  const { subtotal, discount, pointsUsed, total } = calculateOrderTotals(
    items,
    discountConfig,
    pointsToRedeem
  );

  const totalQty = items.reduce((s, i) => s + i.quantity, 0);

  const submitHold = (e: React.FormEvent) => {
    e.preventDefault();
    onHoldOrder(
      holdLabel.trim() || (orderType === 'dine-in' ? `桌號 ${tableNo}` : '外帶暫存')
    );
    setHoldLabel('');
    setShowHoldPrompt(false);
  };

  return (
    <aside
      aria-label="結帳購物車"
      className="flex flex-col h-full rounded-4xl bg-white/95 backdrop-blur-md border border-stone-200/80 shadow-soft overflow-hidden"
    >
      {/* Top Bar: Order Type & Held Orders */}
      <div className="p-4 border-b border-stone-200/70 space-y-3 bg-cream-50/70">
        <div className="flex items-center justify-between gap-2">
          <div className="flex p-1 rounded-2xl bg-cream-200/80 flex-1">
            <button
              type="button"
              onClick={() => setOrderType('dine-in')}
              className={`flex-1 min-h-[42px] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                orderType === 'dine-in'
                  ? 'bg-white text-espresso-900 shadow-xs'
                  : 'text-espresso-500 hover:text-espresso-900'
              }`}
            >
              <UtensilsCrossed className="w-4 h-4" />
              內用
            </button>
            <button
              type="button"
              onClick={() => setOrderType('takeout')}
              className={`flex-1 min-h-[42px] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                orderType === 'takeout'
                  ? 'bg-white text-espresso-900 shadow-xs'
                  : 'text-espresso-500 hover:text-espresso-900'
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              外帶
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenHeldDrawer}
            className="relative min-h-[44px] px-3.5 rounded-2xl bg-white border border-stone-200 text-xs font-bold text-espresso-800 hover:bg-cream-100 flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Clock className="w-4 h-4 text-amberwarm-600" />
            <span>掛單</span>
            {heldCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amberwarm-600 text-white text-[11px] tabular-nums">
                {heldCount}
              </span>
            )}
          </button>
        </div>

        {orderType === 'dine-in' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-xs font-semibold text-espresso-500 shrink-0 mr-1">桌號</span>
            {TABLES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTableNo(t)}
                className={`min-w-[40px] min-h-[36px] px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer tabular-nums ${
                  tableNo === t
                    ? 'bg-espresso-900 text-white'
                    : 'bg-white border border-stone-200 text-espresso-700 hover:bg-cream-100'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Cart Items List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {items.length === 0 ? (
          <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center text-espresso-400 px-4">
            <ShoppingBag className="w-10 h-10 mb-2.5 opacity-45" />
            <p className="text-sm font-semibold text-espresso-500">尚未加入任何品項</p>
            <p className="text-xs mt-1">請從左側點選商品並選擇客製化規格</p>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="rounded-3xl bg-cream-50/90 border border-stone-200/70 p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-espresso-900 leading-snug">
                    {item.productName}
                  </div>
                  {(item.selectedModifiers.length > 0 || item.note) && (
                    <div className="text-xs text-espresso-500 mt-0.5 leading-relaxed">
                      {item.selectedModifiers.map((m) => m.optionName).join(' · ')}
                      {item.note && (
                        <span className="ml-1.5 text-amberwarm-700 font-medium">
                          ({item.note})
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-espresso-900 tabular-nums">
                    NT${item.lineTotal}
                  </div>
                  <div className="text-[11px] text-espresso-400 tabular-nums">
                    單價 ${item.unitPrice}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => onRemoveItem(item.id)}
                  aria-label={`移除 ${item.productName}`}
                  className="w-9 h-9 rounded-xl text-espresso-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-1.5 bg-white rounded-2xl p-1 border border-stone-200">
                  <button
                    type="button"
                    onClick={() => onUpdateQty(item.id, -1)}
                    aria-label={`減少 ${item.productName} 數量`}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-espresso-900 hover:bg-cream-100 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-7 text-center text-sm font-bold tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateQty(item.id, 1)}
                    aria-label={`增加 ${item.productName} 數量`}
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-espresso-900 hover:bg-cream-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Member Lookup & Discount Tools */}
      {items.length > 0 && (
        <div className="px-4 py-3 border-t border-stone-200/70 bg-cream-50/50 space-y-2.5">
          {/* Member Phone Quick Lookup */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <UserSearch className="w-4 h-4 text-espresso-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="tel"
                value={memberPhone}
                onChange={(e) => {
                  setMemberPhone(e.target.value);
                  setPointsToRedeem(0);
                }}
                placeholder="會員手機 (例: 0912345678)"
                aria-label="會員手機號碼查詢"
                className="w-full min-h-[40px] pl-9 pr-3 rounded-2xl bg-white border border-stone-200 text-xs text-espresso-900 placeholder:text-espresso-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amberwarm-600 tabular-nums"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowDiscountBox((v) => !v)}
              className={`min-h-[40px] px-3 rounded-2xl border text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 ${
                discount > 0
                  ? 'bg-amberwarm-50 border-amberwarm-400 text-amberwarm-700'
                  : 'bg-white border-stone-200 text-espresso-700 hover:bg-cream-100'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              折扣
            </button>
          </div>

          {matchedMember && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-amberwarm-50 border border-amberwarm-200 text-xs">
              <div>
                <span className="font-bold text-espresso-900">{matchedMember.name}</span>
                <span className="ml-2 text-amberwarm-700 font-semibold tabular-nums">
                  可用 {matchedMember.points} 點
                </span>
              </div>
              {matchedMember.points > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setPointsToRedeem(
                      pointsToRedeem > 0 ? 0 : Math.min(matchedMember.points, subtotal - discount)
                    )
                  }
                  className={`px-2.5 py-1 rounded-xl font-bold cursor-pointer transition-colors ${
                    pointsToRedeem > 0
                      ? 'bg-espresso-900 text-white'
                      : 'bg-white border border-amberwarm-300 text-amberwarm-700 hover:bg-amberwarm-100'
                  }`}
                >
                  {pointsToRedeem > 0 ? `已折 $${pointsUsed}` : '全額折抵'}
                </button>
              )}
            </div>
          )}

          {showDiscountBox && (
            <div className="p-3 rounded-2xl bg-white border border-stone-200 space-y-2">
              <div className="flex items-center gap-1.5">
                {[
                  { label: '無折扣', type: 'none' as const, val: 0 },
                  { label: '9 折', type: 'percent' as const, val: 10 },
                  { label: '85 折', type: 'percent' as const, val: 15 },
                  { label: '折 $50', type: 'fixed' as const, val: 50 },
                ].map((preset) => {
                  const active =
                    discountConfig.type === preset.type && discountConfig.value === preset.val;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setDiscountConfig({ type: preset.type, value: preset.val })
                      }
                      className={`flex-1 min-h-[34px] rounded-xl text-xs font-semibold cursor-pointer ${
                        active
                          ? 'bg-espresso-900 text-white'
                          : 'bg-cream-100 text-espresso-700 hover:bg-cream-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="折扣類型"
                  value={discountConfig.type}
                  onChange={(e) =>
                    setDiscountConfig({
                      type: e.target.value as DiscountConfig['type'],
                      value: e.target.value === 'none' ? 0 : discountConfig.value || 10,
                    })
                  }
                  className="min-h-[36px] px-2.5 rounded-xl bg-cream-50 border border-stone-200 text-xs font-medium"
                >
                  <option value="none">無折扣</option>
                  <option value="percent">折扣 %</option>
                  <option value="fixed">折讓金額 $</option>
                </select>
                {discountConfig.type !== 'none' && (
                  <input
                    type="number"
                    min={0}
                    max={discountConfig.type === 'percent' ? 100 : subtotal}
                    value={discountConfig.value}
                    onChange={(e) =>
                      setDiscountConfig({
                        ...discountConfig,
                        value: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="flex-1 min-h-[36px] px-3 rounded-xl bg-cream-50 border border-stone-200 text-xs tabular-nums"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Totals & Primary CTAs */}
      <div className="p-4 bg-white border-t border-stone-200/80 space-y-3">
        <div className="space-y-1 text-xs text-espresso-500">
          <div className="flex justify-between">
            <span>小計（共 {totalQty} 件）</span>
            <span className="tabular-nums font-medium text-espresso-800">NT${subtotal}</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-amberwarm-700">
              <span>整單折扣</span>
              <span className="tabular-nums font-semibold">-NT${discount}</span>
            </div>
          )}
          {pointsUsed > 0 && (
            <div className="flex justify-between text-amberwarm-700">
              <span>會員點數折抵</span>
              <span className="tabular-nums font-semibold">-NT${pointsUsed}</span>
            </div>
          )}
          <div className="flex justify-between items-baseline pt-1 text-base font-bold text-espresso-900">
            <span>應收總額</span>
            <span className="text-2xl tabular-nums text-amberwarm-700">NT${total}</span>
          </div>
        </div>

        {showHoldPrompt ? (
          <form onSubmit={submitHold} className="flex gap-2">
            <input
              type="text"
              autoFocus
              value={holdLabel}
              onChange={(e) => setHoldLabel(e.target.value)}
              placeholder="輸入桌號 / 號碼牌 / 顧客稱呼"
              className="flex-1 min-h-[48px] px-3.5 rounded-2xl bg-cream-50 border border-stone-300 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-amberwarm-600"
            />
            <button
              type="submit"
              className="min-h-[48px] px-4 rounded-2xl bg-amberwarm-600 text-white text-sm font-bold cursor-pointer"
            >
              確認掛單
            </button>
            <button
              type="button"
              onClick={() => setShowHoldPrompt(false)}
              className="min-h-[48px] px-3 rounded-2xl bg-cream-200 text-espresso-700 text-sm font-semibold cursor-pointer"
            >
              取消
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={onClearCart}
                  aria-label="清空購物車"
                  className="min-h-[52px] px-3.5 rounded-2xl border border-stone-200 text-espresso-500 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowHoldPrompt(true)}
                  className="min-h-[52px] px-4 rounded-2xl bg-cream-200 text-espresso-900 text-sm font-bold hover:bg-cream-300 flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <PauseCircle className="w-4 h-4" />
                  <span>掛單</span>
                </button>
              </>
            )}
            <button
              type="button"
              disabled={items.length === 0}
              onClick={onOpenCheckout}
              className="flex-1 min-h-[52px] px-5 rounded-2xl bg-espresso-900 text-white font-bold text-base hover:bg-espresso-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
            >
              <CreditCard className="w-5 h-5" />
              <span>前往結帳</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
