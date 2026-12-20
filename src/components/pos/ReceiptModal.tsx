'use client';

import React, { useState } from 'react';
import { Printer, X, MessageSquare, Receipt } from 'lucide-react';
import { usePos } from '@/lib/store';
import { LineFlexPreviewCard } from '@/components/line/LineFlexPreviewCard';
import type { LineMessagePreview, Order } from '@/types/pos';

interface ReceiptModalProps {
  order: Order | null;
  linePreview: LineMessagePreview | null;
  onClose: () => void;
}

const PAYMENT_LABEL: Record<Order['paymentMethod'], string> = {
  cash: '現金',
  card: '信用卡',
  line_pay: 'LINE Pay',
};

export function ReceiptModal({ order, linePreview, onClose }: ReceiptModalProps) {
  const { db } = usePos();
  const [tab, setTab] = useState<'receipt' | 'line'>('receipt');

  if (!order) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="交易完成收據預覽"
    >
      <div className="w-full max-w-xl rounded-4xl bg-cream-100 shadow-glass border border-stone-200 overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-stone-200/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 bg-cream-100 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setTab('receipt')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                tab === 'receipt' ? 'bg-white text-espresso-900 shadow-xs' : 'text-espresso-500'
              }`}
            >
              <Receipt className="w-4 h-4" />
              熱感應紙收據
            </button>
            {linePreview && (
              <button
                type="button"
                onClick={() => setTab('line')}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  tab === 'line' ? 'bg-white text-espresso-900 shadow-xs' : 'text-espresso-500'
                }`}
              >
                <MessageSquare className="w-4 h-4 text-[#06C755]" />
                LINE 電子收據推播
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="關閉收據視窗"
            className="w-10 h-10 rounded-full bg-cream-100 text-espresso-700 hover:bg-cream-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 flex justify-center">
          {tab === 'receipt' ? (
            <div
              id="thermal-receipt-print"
              className="w-full max-w-[320px] bg-white text-neutral-900 p-5 rounded-xl shadow-soft border border-stone-200 font-mono text-xs leading-relaxed"
            >
              <div className="text-center border-b border-dashed border-neutral-400 pb-3 mb-3">
                <div className="text-base font-bold tracking-tight">{db.settings.storeName}</div>
                <div className="text-[11px] text-neutral-600 mt-0.5">{db.settings.storePhone}</div>
                <div className="mt-2 inline-block px-3 py-1 border border-neutral-900 font-bold text-sm tabular-nums">
                  取餐單號 #{order.orderNumber}
                </div>
              </div>

              <div className="space-y-0.5 text-[11px] border-b border-dashed border-neutral-400 pb-2.5 mb-2.5 tabular-nums">
                <div className="flex justify-between">
                  <span>類型 / 桌號</span>
                  <span className="font-bold">
                    {order.type === 'dine-in' ? `內用 ${order.tableNo}` : order.tableNo}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>交易時間</span>
                  <span>
                    {new Date(order.createdAt).toLocaleString('zh-TW', {
                      month: '2-digit',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>收銀人員</span>
                  <span>{order.staffName}</span>
                </div>
              </div>

              <div className="space-y-2 border-b border-dashed border-neutral-400 pb-3 mb-3">
                {order.items.map((item) => (
                  <div key={item.id}>
                    <div className="flex justify-between font-bold">
                      <span>
                        {item.productName} x{item.quantity}
                      </span>
                      <span className="tabular-nums">${item.lineTotal}</span>
                    </div>
                    {(item.selectedModifiers.length > 0 || item.note) && (
                      <div className="text-[10px] text-neutral-600 pl-2">
                        {item.selectedModifiers.map((m) => m.optionName).join(' / ')}
                        {item.note ? ` [${item.note}]` : ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-1 text-[11px] tabular-nums border-b border-dashed border-neutral-400 pb-3 mb-3">
                <div className="flex justify-between">
                  <span>小計</span>
                  <span>NT${order.subtotal}</span>
                </div>
                {order.discount > 0 && (
                  <div className="flex justify-between">
                    <span>整單折扣</span>
                    <span>-NT${order.discount}</span>
                  </div>
                )}
                {order.pointsUsed > 0 && (
                  <div className="flex justify-between">
                    <span>會員點數折抵</span>
                    <span>-NT${order.pointsUsed}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold pt-1">
                  <span>實付總額</span>
                  <span>NT${order.total}</span>
                </div>
                <div className="flex justify-between pt-1">
                  <span>付款方式</span>
                  <span>{PAYMENT_LABEL[order.paymentMethod]}</span>
                </div>
                {order.paymentMethod === 'cash' &&
                  typeof order.cashReceived === 'number' && (
                    <>
                      <div className="flex justify-between">
                        <span>實收現金</span>
                        <span>NT${order.cashReceived}</span>
                      </div>
                      <div className="flex justify-between font-bold">
                        <span>找零</span>
                        <span>NT${order.changeGiven ?? 0}</span>
                      </div>
                    </>
                  )}
              </div>

              {order.memberPhone && (
                <div className="text-[11px] text-center bg-neutral-100 py-1.5 px-2 rounded mb-3 tabular-nums">
                  會員 {order.memberName} · 本次累積 {order.pointsEarned} 點
                </div>
              )}

              <div className="text-center text-[10px] text-neutral-500 space-y-1">
                <div>{db.settings.receiptFooter}</div>
                <div className="tracking-widest">|||| ||| || |||| ||| ||||</div>
              </div>
            </div>
          ) : (
            linePreview && (
              <div className="w-full">
                <LineFlexPreviewCard preview={linePreview} />
              </div>
            )
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-white border-t border-stone-200/80 flex gap-3">
          <button
            type="button"
            onClick={() => {
              setTab('receipt');
              window.setTimeout(() => window.print(), 60);
            }}
            className="min-h-[48px] px-5 rounded-2xl bg-cream-200 text-espresso-900 font-bold text-sm hover:bg-cream-300 flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            列印熱感應收據
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] px-5 rounded-2xl bg-espresso-900 text-white font-bold text-sm hover:bg-espresso-700 cursor-pointer"
          >
            完成並開始下一單
          </button>
        </div>
      </div>
    </div>
  );
}
