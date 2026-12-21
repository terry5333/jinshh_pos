'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, Banknote, CreditCard, Smartphone, CheckCircle2 } from 'lucide-react';
import { usePos } from '@/lib/store';
import { NumericInput } from '@/components/common/VirtualNumericKeypad';
import { MemberPhoneField } from '@/components/pos/MemberPhoneField';
import type { PaymentMethod } from '@/types/pos';

interface CheckoutModalProps {
  open: boolean;
  preorder?: boolean;
  phoneOrder?: boolean;
  total: number;
  memberPhone: string;
  onMemberPhoneChange: (phone: string) => void;
  memberNameInput: string;
  onMemberNameInputChange: (name: string) => void;
  matchedMemberName?: string;
  memberConfirmed: boolean;
  onConfirmMember: (confirmed: boolean) => void;
  hasExistingMember: boolean;
  onClose: () => void;
  onConfirmCheckout: (
    paymentMethod: PaymentMethod,
    cashReceived?: number,
    paid?: boolean
  ) => Promise<void>;
}

const CASH_PRESETS = [100, 500, 1000, 2000];

export function CheckoutModal({
  open,
  preorder = false,
  phoneOrder = false,
  total,
  memberPhone,
  onMemberPhoneChange,
  memberNameInput,
  onMemberNameInputChange,
  matchedMemberName,
  memberConfirmed,
  onConfirmMember,
  hasExistingMember,
  onClose,
  onConfirmCheckout,
}: CheckoutModalProps) {
  const { db } = usePos();
  const enabled = db.settings.enabledPayments;

  const availableMethods = useMemo(
    () =>
      [
        { id: 'cash' as const, label: '現金付款', icon: Banknote, ok: enabled.cash },
        { id: 'card' as const, label: '信用卡', icon: CreditCard, ok: enabled.card },
        { id: 'line_pay' as const, label: 'LINE Pay', icon: Smartphone, ok: enabled.line_pay },
      ].filter((m) => m.ok),
    [enabled.card, enabled.cash, enabled.line_pay]
  );

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [cashInput, setCashInput] = useState<string>(String(total));
  const [submitting, setSubmitting] = useState(false);
  const [joinMember, setJoinMember] = useState(false);
  const [memberError, setMemberError] = useState('');

  useEffect(() => {
    if (open) {
      setPaymentMethod(availableMethods[0]?.id ?? 'cash');
      setCashInput(String(total));
      setSubmitting(false);
      setMemberError('');
    }
  }, [availableMethods, open, total]);

  useEffect(() => {
    if (open) setJoinMember(Boolean(memberPhone));
  // Initialize the choice when checkout opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const cashReceivedNum = Number(cashInput) || 0;
  const changeDue = Math.max(0, cashReceivedNum - total);
  const isPayAfter = !preorder && (phoneOrder || db.settings.checkoutTiming === 'pay_after');
  const cashInsufficient = !isPayAfter && paymentMethod === 'cash' && cashReceivedNum < total;

  const handleSubmit = async (paidOverride?: boolean) => {
    const finalPaid = paidOverride ?? !isPayAfter;
    if ((finalPaid && paymentMethod === 'cash' && cashReceivedNum < total) || submitting) return;
    const useMember = db.settings.membershipEnabled !== false && joinMember;
    if (useMember && !/^09\d{8}$/.test(memberPhone)) { setMemberError('請輸入完整的 09 開頭手機號碼，或選擇此次略過。'); return; }
    if (useMember && hasExistingMember && !memberConfirmed) { setMemberError('請先核對並確認會員。'); return; }
    if (useMember && !hasExistingMember && !memberNameInput.trim()) { setMemberError('請填寫新會員稱呼。'); return; }
    setMemberError('');
    setSubmitting(true);
    try {
      await onConfirmCheckout(
        paymentMethod,
        finalPaid && paymentMethod === 'cash' ? cashReceivedNum : undefined,
        finalPaid
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/45 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-4xl bg-white shadow-glass border border-stone-200">
        <div className="px-6 py-5 bg-cream-100 border-b border-stone-200/70 flex items-center justify-between">
          <div>
            <h2 id="checkout-modal-title" className="text-xl font-bold text-espresso-900">
              {preorder ? '預點單結帳' : isPayAfter ? '確認出單（餐後結帳）' : '結帳收款'}
            </h2>
            <p className="text-xs text-espresso-500 mt-0.5">
              {preorder ? '收款將更新原訂單。' : '出單後將即時同步至廚房 KDS 並觸發 LINE 電子收據'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉結帳視窗"
            className="w-11 h-11 rounded-full bg-white text-espresso-500 hover:text-espresso-900 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75dvh] overflow-y-auto">
          <div className="rounded-3xl bg-cream-100/90 p-5 flex items-center justify-between">
            <span className="text-sm font-semibold text-espresso-700">應收總金額</span>
            <span className="text-3xl font-extrabold text-amberwarm-700 tabular-nums">
              NT${total.toLocaleString()}
            </span>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-bold text-espresso-900">付款方式</label>
            <div className="grid grid-cols-3 gap-2.5">
              {availableMethods.map((m) => {
                const Icon = m.icon;
                const active = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`min-h-[68px] p-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-espresso-900 border-espresso-900 text-white shadow-sm'
                        : 'bg-white border-stone-200 text-espresso-700 hover:bg-cream-50'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-xs font-bold">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {paymentMethod === 'cash' && (
            <div className="rounded-3xl bg-cream-50 border border-stone-200/80 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-bold text-espresso-900">
                  實收現金
                </span>
                <div className="w-48">
                  <NumericInput
                    value={cashInput}
                    onChangeValue={setCashInput}
                    title="輸入實收現金"
                    subtitle={`應收金額 NT$${total.toLocaleString()}`}
                    quickAmounts={[total, 100, 500, 1000]}
                    prefix="NT$"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCashInput(String(total))}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white border border-stone-200 text-xs font-bold text-espresso-800 hover:bg-amberwarm-50 cursor-pointer tabular-nums"
                >
                  剛好 ${total}
                </button>
                {CASH_PRESETS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCashInput(String(amt))}
                    className="min-h-[42px] px-3.5 rounded-xl bg-white border border-stone-200 text-xs font-bold text-espresso-800 hover:bg-amberwarm-50 cursor-pointer tabular-nums"
                  >
                    ${amt}
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-stone-200 flex items-center justify-between">
                <span className="text-sm font-semibold text-espresso-600">應找零金額</span>
                {cashReceivedNum < total ? (
                  <span className="text-sm font-bold text-red-600 tabular-nums">
                    尚差 NT${total - cashReceivedNum}
                  </span>
                ) : (
                  <span className="text-2xl font-extrabold text-emerald-700 tabular-nums">
                    NT${changeDue.toLocaleString()}
                  </span>
                )}
              </div>
            </div>
          )}

          {db.settings.membershipEnabled !== false && <div className="rounded-3xl bg-cream-50 border border-stone-200/80 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-espresso-800">
                會員集點與 LINE 電子收據（選填）
              </span>
              <span className="text-[11px] font-semibold text-amberwarm-700 tabular-nums">
                本筆可累積 {Math.floor(total / Math.max(1, db.settings.pointsEarnPerAmount))} 點
              </span>
            </div>
            <p className="text-sm font-bold text-espresso-900">是否加入會員或使用既有會員優惠？</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setJoinMember(true)} className={`rounded-xl px-3 py-2 text-xs font-bold ${joinMember ? 'bg-amberwarm-600 text-white' : 'bg-white border'}`}>加入／使用會員</button>
              <button type="button" onClick={() => { setJoinMember(false); onMemberPhoneChange(''); onMemberNameInputChange(''); }} className={`rounded-xl px-3 py-2 text-xs font-bold ${!joinMember ? 'bg-espresso-900 text-white' : 'bg-white border'}`}>此次略過</button>
            </div>
            {joinMember && <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <MemberPhoneField value={memberPhone} onChange={(value) => { onMemberPhoneChange(value); setMemberError(''); }} />
              {hasExistingMember && matchedMemberName ? (
                <div className="min-h-[46px] px-3.5 rounded-2xl bg-white border border-stone-200 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-espresso-900 truncate">
                    會員：{matchedMemberName}
                  </span>
                  <button
                    type="button"
                    onClick={() => onConfirmMember(!memberConfirmed)}
                    className={`px-2.5 py-1 rounded-xl font-bold cursor-pointer shrink-0 ${
                      memberConfirmed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amberwarm-100 text-amberwarm-700'
                    }`}
                  >
                    {memberConfirmed ? '已確認本人 ✓' : '點此確認'}
                  </button>
                </div>
              ) : (
                memberPhone.trim().length > 0 && (
                  <input
                    type="text"
                    value={memberNameInput}
                    onChange={(e) => onMemberNameInputChange(e.target.value)}
                    placeholder="新會員稱呼"
                    aria-label="新會員稱呼"
                    className="min-h-[46px] px-3.5 rounded-2xl bg-white border border-stone-200 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-amberwarm-600"
                  />
                )
              )}
            </div>}
            {memberError && <p role="alert" className="text-xs font-bold text-red-700">{memberError}</p>}
          </div>}
        </div>

        <div className="px-6 py-4 bg-cream-50 border-t border-stone-200/80 flex gap-3">
          {phoneOrder && <button type="button" disabled={submitting} onClick={() => handleSubmit(false)}
            className="w-full min-h-[52px] rounded-2xl bg-espresso-900 text-white font-bold">送出電話訂單（取餐時付款）</button>}
          {isPayAfter && !phoneOrder && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmit(false)}
              className="flex-1 min-h-[52px] px-4 rounded-2xl bg-espresso-900 text-white text-sm font-bold hover:bg-espresso-700 cursor-pointer"
            >
              先出餐（待餐後收款）
            </button>
          )}
          {!phoneOrder && <button
            type="button"
            disabled={(paymentMethod === 'cash' && cashReceivedNum < total) || submitting}
            onClick={() => handleSubmit(true)}
            className="flex-1 min-h-[52px] px-5 rounded-2xl bg-amberwarm-600 text-white text-base font-bold hover:bg-amberwarm-700 disabled:opacity-45 flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>{submitting ? '處理中...' : isPayAfter ? '立即收款並出單' : '確認結帳並出單'}</span>
          </button>}
        </div>
      </div>
    </div>
  );
}
