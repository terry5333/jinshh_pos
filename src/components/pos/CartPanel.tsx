'use client';

import React, { useState } from 'react';
import {
  Minus,
  Plus,
  Trash2,
  PauseCircle,
  CreditCard,
  Tag,
  ShoppingBag,
  UtensilsCrossed,
  Clock,
  Gift,
  UserCheck,
  ShieldAlert,
  X,
} from 'lucide-react';
import { calculateOrderTotals, usePos } from '@/lib/store';
import { NumericInput } from '@/components/common/VirtualNumericKeypad';
import { voucherIssue } from '@/lib/voucherRules';
import { normalizeMemberPhone } from '@/lib/memberPhone';
import { MemberPhoneField } from '@/components/pos/MemberPhoneField';
import type {
  DiscountConfig,
  Member,
  OrderItem,
  OrderType,
} from '@/types/pos';

interface CartPanelProps {
  preorder?: boolean;
  voucherAlreadyApplied?: boolean;
  items: OrderItem[];
  orderType: OrderType;
  tableNo: string;
  discountConfig: DiscountConfig;
  setDiscountConfig: (d: DiscountConfig) => void;
  memberPhone: string;
  onMemberPhoneChange: (p: string) => void;
  matchedMember?: Member;
  memberConfirmed: boolean;
  onConfirmMember: (confirmed: boolean) => void;
  pointsToRedeem: number;
  setPointsToRedeem: (pts: number) => void;
  appliedVoucherId?: string;
  onSelectVoucher?: (voucherId: string | undefined) => void;
  heldCount: number;
  onUpdateQty: (itemId: string, delta: number) => void;
  onToggleItemComp: (itemId: string) => void;
  onRemoveItem: (itemId: string) => void;
  onClearCart: () => void;
  onHoldOrder: (label: string) => void;
  onOpenHeldDrawer: () => void;
  onOpenCheckout: () => void;
}

export function CartPanel({
  preorder = false,
  voucherAlreadyApplied = false,
  items,
  orderType,
  tableNo,
  discountConfig,
  setDiscountConfig,
  memberPhone,
  onMemberPhoneChange,
  matchedMember,
  memberConfirmed,
  onConfirmMember,
  pointsToRedeem,
  setPointsToRedeem,
  appliedVoucherId,
  onSelectVoucher,
  heldCount,
  onUpdateQty,
  onToggleItemComp,
  onRemoveItem,
  onClearCart,
  onHoldOrder,
  onOpenHeldDrawer,
  onOpenCheckout,
}: CartPanelProps) {
  const { db, upsertMember, currentEmployee } = usePos();
  const [showHoldPrompt, setShowHoldPrompt] = useState(false);
  const [holdLabel, setHoldLabel] = useState('');
  const [showDiscountBox, setShowDiscountBox] = useState(false);
  const [memberPanelOpen, setMemberPanelOpen] = useState(false);
  const [creatingMember, setCreatingMember] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [memberMessage, setMemberMessage] = useState('');

  const { subtotal, discount, pointsDiscountAmount, total } = calculateOrderTotals(
    items,
    discountConfig,
    memberConfirmed ? pointsToRedeem : 0,
    db.settings.pointsEarnPerAmount,
    db.settings.pointsRedeemValue
  );

  const totalQty = items.reduce((s, i) => s + i.quantity, 0);

  const submitHold = (e: React.FormEvent) => {
    e.preventDefault();
    onHoldOrder(
      holdLabel.trim() || (orderType === 'dine-in' ? tableNo : '現場外帶')
    );
    setHoldLabel('');
    setShowHoldPrompt(false);
  };

  return (
    <aside
      aria-label="結帳購物車"
      className="flex flex-col h-full rounded-4xl bg-white/95 backdrop-blur-md border border-stone-200/80 shadow-soft overflow-hidden"
    >
      {/* Top Bar: Active Table / Takeout Indicator & Held Orders */}
      <div className="p-4 border-b border-stone-200/70 flex items-center justify-between gap-2 bg-cream-50/70">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              orderType === 'dine-in'
                ? 'bg-espresso-900 text-white'
                : 'bg-amberwarm-600 text-white'
            }`}
          >
            {orderType === 'dine-in' ? (
              <UtensilsCrossed className="w-4 h-4" />
            ) : (
              <ShoppingBag className="w-4 h-4" />
            )}
          </div>
          <div>
            <div className="text-sm font-bold text-espresso-900">
              {orderType === 'dine-in' ? `內用 · ${tableNo}` : '現場外帶點餐'}
            </div>
            <div className="text-[11px] text-espresso-500">
              {db.settings.checkoutTiming === 'pay_after'
                ? '餐後結帳模式（先送廚後收款）'
                : '點餐即結帳模式'}
            </div>
          </div>
        </div>

        {!preorder && <button
          type="button"
          onClick={onOpenHeldDrawer}
          className="relative min-h-[42px] px-3.5 rounded-2xl bg-white border border-stone-200 text-xs font-bold text-espresso-800 hover:bg-cream-100 flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Clock className="w-4 h-4 text-amberwarm-600" />
          <span>掛單</span>
          {heldCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amberwarm-600 text-white text-[11px] tabular-nums">
              {heldCount}
            </span>
          )}
        </button>}
      </div>

      {/* Cart Items List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {items.length === 0 ? (
          <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center text-espresso-400 px-4">
            <ShoppingBag className="w-10 h-10 mb-2.5 opacity-45" />
            <p className="text-sm font-semibold text-espresso-500">
              {orderType === 'dine-in' ? `${tableNo} 尚未點選餐點` : '現場外帶單尚未加入品項'}
            </p>
            <p className="text-xs mt-1">請從左側點選菜單品項加入</p>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className={`rounded-3xl border p-3.5 space-y-2.5 ${
                item.isComplimentary
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-cream-50/90 border-stone-200/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-sm font-bold text-espresso-900 leading-snug">
                      {item.productName}
                    </span>
                    {item.isComplimentary && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">
                        贈菜 $0
                      </span>
                    )}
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
                  {item.isComplimentary && item.originalUnitPrice ? (
                    <div className="text-[11px] text-espresso-400 line-through tabular-nums">
                      原價 ${item.originalUnitPrice * item.quantity}
                    </div>
                  ) : (
                    <div className="text-[11px] text-espresso-400 tabular-nums">
                      單價 ${item.unitPrice}
                    </div>
                  )}
                </div>
              </div>

              {item.voucherId ? <p className="text-xs font-bold text-emerald-700">優惠券贈菜</p> : <div className="flex items-center justify-between pt-1 gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    aria-label={`移除 ${item.productName}`}
                    className="w-9 h-9 rounded-xl text-espresso-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleItemComp(item.id)}
                    className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                      item.isComplimentary
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white border border-stone-200 text-espresso-700 hover:bg-amberwarm-50'
                    }`}
                  >
                    <Gift className="w-3 h-3" />
                    {item.isComplimentary ? '恢復原價' : '贈菜($0)'}
                  </button>
                </div>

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
              </div>}
            </div>
          ))
        )}
      </div>

      {/* Member Lookup (Requires Name Confirmation) & Discount Tools */}
      {items.length > 0 && (
        <div className="px-4 py-3 border-t border-stone-200/70 bg-cream-50/50 space-y-2.5">
          <div className="flex items-center gap-2">
            {db.settings.membershipEnabled !== false && <button type="button" onClick={() => { if (memberPanelOpen || memberPhone) { setMemberPanelOpen(false); onMemberPhoneChange(''); } else setMemberPanelOpen(true); setCreatingMember(false); setMemberMessage(''); }}
              aria-expanded={memberPanelOpen || Boolean(memberPhone)}
              className="flex-1 min-h-[44px] px-3 rounded-2xl border border-amberwarm-200 bg-white text-espresso-900 text-sm font-bold flex items-center gap-2">
              <UserCheck size={17} /> {memberConfirmed && matchedMember ? matchedMember.name : '會員查詢／加入'}
            </button>}

            <button
              type="button"
              onClick={() => setShowDiscountBox((v) => !v)}
              className={`min-h-[44px] px-3 rounded-2xl border text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 ${
                discount > 0 || discountConfig.type === 'comp'
                  ? 'bg-amberwarm-600 border-amberwarm-600 text-white'
                  : 'bg-white border-stone-200 text-espresso-700 hover:bg-cream-100'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              折扣/招待
            </button>
          </div>

          {db.settings.membershipEnabled !== false && (memberPanelOpen || Boolean(memberPhone)) && <div className="rounded-2xl border border-amberwarm-200 bg-white p-3 space-y-2">
            <p className="text-xs font-bold text-espresso-700">會員手機號碼</p>
            <MemberPhoneField value={memberPhone} onChange={(value) => { onMemberPhoneChange(value); setCreatingMember(false); setMemberMessage(''); }} />
            {!matchedMember && normalizeMemberPhone(memberPhone).length === 10 && /^09\d{8}$/.test(normalizeMemberPhone(memberPhone)) && <>
              {!creatingMember ? <button type="button" className="text-sm font-bold text-amberwarm-700 underline" onClick={() => setCreatingMember(true)}>建立新會員</button> : <div className="space-y-2">
                <label className="block text-xs font-bold">會員稱呼
                  <input value={newMemberName} onChange={(e) => setNewMemberName(e.target.value)} placeholder="輸入顧客稱呼" className="mt-1 w-full rounded-xl border border-stone-300 p-3 text-sm" />
                </label>
                <button type="button" className="rounded-xl bg-espresso-900 text-white px-4 py-2 text-sm font-bold" onClick={() => {
                  if (!newMemberName.trim()) { setMemberMessage('請填寫會員稱呼'); return; }
                  upsertMember({ phone: normalizeMemberPhone(memberPhone), name: newMemberName.trim() }, currentEmployee ?? undefined);
                  setCreatingMember(false); setNewMemberName(''); setMemberMessage('已建立會員，請核對稱呼後確認。');
                }}>建立會員</button>
              </div>}
            </>}
            {memberMessage && <p role="status" className="text-xs text-espresso-700">{memberMessage}</p>}
          </div>}

          {/* Step 2: Member Name Confirmation before Redeeming / Earning */}
          {db.settings.membershipEnabled !== false && memberPhone.trim().length > 0 && (
            matchedMember ? (
              !memberConfirmed ? (
                <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <ShieldAlert className="w-4 h-4 text-amberwarm-600 shrink-0" />
                      <span>請向顧客核對會員本名：</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onMemberPhoneChange('')}
                      aria-label="清除手機號碼"
                      className="text-espresso-400 hover:text-espresso-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-amber-200">
                    <div>
                      <div className="text-sm font-extrabold text-espresso-900">
                        {matchedMember.name}
                      </div>
                      <div className="text-[11px] text-espresso-500 tabular-nums">
                        {matchedMember.phone} · 現有 {matchedMember.points} 點 ·{' '}
                        {matchedMember.vouchers?.filter((v) => v.status === 'available').length ?? 0}{' '}
                        張可用券
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onConfirmMember(true)}
                      className="min-h-[38px] px-3 rounded-xl bg-espresso-900 hover:bg-espresso-700 text-white text-xs font-bold cursor-pointer shrink-0"
                    >
                      確認本人
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                      <div className="truncate">
                        <span className="font-extrabold text-espresso-900">
                          {matchedMember.name}
                        </span>
                        <span className="ml-1.5 text-emerald-700 font-semibold tabular-nums">
                          已確認 · {matchedMember.points} 點
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {matchedMember.points > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPointsToRedeem(
                              pointsToRedeem > 0
                                ? 0
                                : Math.min(
                                    matchedMember.points,
                                    Math.floor(
                                      (subtotal - discount) /
                                        Math.max(1, db.settings.pointsRedeemValue)
                                    )
                                  )
                            )
                          }
                          className={`px-2.5 py-1 rounded-xl font-bold cursor-pointer transition-colors ${
                            pointsToRedeem > 0
                              ? 'bg-espresso-900 text-white'
                              : 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          {pointsToRedeem > 0 ? `已折 $${pointsDiscountAmount}` : '點數折抵'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onConfirmMember(false)}
                        className="px-2 py-1 rounded-lg bg-white border border-stone-200 text-[11px] font-semibold text-espresso-500 cursor-pointer"
                      >
                        重選
                      </button>
                    </div>
                  </div>

                  {voucherAlreadyApplied && <p className="text-xs font-bold text-emerald-700">此預點單已使用優惠券</p>}
                  {!voucherAlreadyApplied && (matchedMember.vouchers?.filter((v) => v.status === 'available').length ?? 0) >
                    0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {matchedMember.vouchers
                        ?.filter((v) => v.status === 'available')
                        .map((v) => {
                          const issue = voucherIssue(v, items, db.products);
                          const eligible = !issue;
                          const active = appliedVoucherId === v.id;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              disabled={!eligible}
                              onClick={() => {
                                onSelectVoucher?.(active ? undefined : v.id);
                              }}
                              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all text-left ${
                                !eligible
                                  ? 'bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed'
                                  : active
                                  ? 'bg-espresso-900 border-espresso-900 text-white cursor-pointer'
                                  : 'bg-white border-amberwarm-300 text-amberwarm-800 hover:bg-amberwarm-50 cursor-pointer'
                              }`}
                            >
                              {v.title} · {v.rewardType === 'free_item' ? `贈 ${db.products.find((p) => p.id === v.freeProductId)?.name ?? '指定商品'}` : v.rewardType === 'percent_discount' ? `折 ${v.rewardValue}%` : `折 NT$${v.rewardValue ?? 0}`}
                              {issue && `（${issue}）`}
                              {active && ' ✓'}
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              )
            ) : (
              <div className="px-3 py-2 rounded-2xl bg-cream-100 border border-stone-200 text-[11px] text-espresso-600">
                {memberPhone.length < 10 ? '請輸入完整手機號碼查詢' : '查無此手機號碼會員，可在上方建立新會員。'}
              </div>
            )
          )}

          {/* Discount / Friends & Family Comp Panel */}
          {showDiscountBox && (
            <div className="p-3 rounded-2xl bg-white border border-stone-200 space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: '無折扣', type: 'none' as const, val: 0 },
                  { label: '9 折', type: 'percent' as const, val: 10 },
                  { label: '85 折', type: 'percent' as const, val: 15 },
                  { label: '8 折', type: 'percent' as const, val: 20 },
                  { label: '親友 5 折', type: 'percent' as const, val: 50 },
                ].map((preset) => {
                  const active =
                    discountConfig.type === preset.type && discountConfig.value === preset.val;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        onSelectVoucher?.(undefined);
                        setDiscountConfig({
                          type: preset.type,
                          value: preset.val,
                          reason: preset.type === 'none' ? undefined : `店員折扣 (${preset.label})`,
                        });
                      }}
                      className={`min-h-[34px] px-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        active
                          ? 'bg-espresso-900 text-white'
                          : 'bg-cream-100 text-espresso-700 hover:bg-cream-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    onSelectVoucher?.(undefined);
                    setDiscountConfig({
                      type: 'comp',
                      value: 100,
                      reason: '親友招待 / 整單豁免',
                    });
                  }}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-bold cursor-pointer ${
                    discountConfig.type === 'comp'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  整單豁免 ($0 招待)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <NumericInput
                  value={discountConfig.type === 'percent' ? discountConfig.value : ''}
                  onChangeValue={(v) => {
                    onSelectVoucher?.(undefined);
                    const pct = Math.min(99, Math.max(0, Number(v) || 0));
                    setDiscountConfig(
                      pct > 0
                        ? { type: 'percent', value: pct, reason: `自訂折扣 ${100 - pct}%` }
                        : { type: 'none', value: 0 }
                    );
                  }}
                  placeholder="自訂折讓 %"
                  suffix="% off"
                  maxLength={2}
                />
                <NumericInput
                  value={discountConfig.type === 'fixed' ? discountConfig.value : ''}
                  onChangeValue={(v) => {
                    onSelectVoucher?.(undefined);
                    const amt = Math.max(0, Number(v) || 0);
                    setDiscountConfig(
                      amt > 0
                        ? { type: 'fixed', value: amt, reason: `自訂折抵 NT$${amt}` }
                        : { type: 'none', value: 0 }
                    );
                  }}
                  placeholder="自訂減價金額"
                  prefix="-NT$"
                  maxLength={5}
                />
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
          {(discount > 0 || discountConfig.type === 'comp') && (
            <div className="flex justify-between text-amberwarm-700">
              <span>{discountConfig.reason || '整單折扣'}</span>
              <span className="tabular-nums font-semibold">-NT${discount}</span>
            </div>
          )}
          {memberConfirmed && pointsDiscountAmount > 0 && (
            <div className="flex justify-between text-amberwarm-700">
              <span>會員點數折抵</span>
              <span className="tabular-nums font-semibold">-NT${pointsDiscountAmount}</span>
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
            {items.length > 0 && !preorder && (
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
              <span>
                {preorder ? '結帳原預點單' : db.settings.checkoutTiming === 'pay_after' ? '送出至廚房 (餐後結)' : '前往結帳'}
              </span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
