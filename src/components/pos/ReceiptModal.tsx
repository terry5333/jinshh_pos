'use client';

import React, { useEffect, useState } from 'react';
import { Printer, X, MessageSquare, Receipt, Utensils } from 'lucide-react';
import { usePos } from '@/lib/store';
import { LineFlexPreviewCard } from '@/components/line/LineFlexPreviewCard';
import {
  hasConnectedSerialPrinter,
  printEscPosReceipt,
} from '@/services/hardwareService';
import type { LineMessagePreview, Order } from '@/types/pos';

interface ReceiptModalProps {
  order: Order | null;
  linePreview: LineMessagePreview | null;
  defaultTab?: 'receipt' | 'kitchen' | 'line';
  onClose: () => void;
}

const PAYMENT_LABEL: Record<Order['paymentMethod'], string> = {
  cash: '現金',
  card: '信用卡',
  line_pay: 'LINE Pay',
};

export function ReceiptModal({
  order,
  linePreview,
  defaultTab = 'kitchen',
  onClose,
}: ReceiptModalProps) {
  const { db } = usePos();
  const [tab, setTab] = useState<'receipt' | 'kitchen' | 'line'>(defaultTab);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab, order]);

  if (!order) return null;

  const triggerPrint = async (targetTab: 'receipt' | 'kitchen') => {
    setTab(targetTab);
    if (
      targetTab === 'receipt' &&
      db.settings.printerEnabled &&
      hasConnectedSerialPrinter()
    ) {
      try {
        await printEscPosReceipt(
          db.settings.storeName,
          order,
          Boolean(db.settings.cashDrawerEnabled && order.paymentMethod === 'cash')
        );
        return;
      } catch {
        // Fallback to browser thermal preview print
      }
    }
    window.setTimeout(() => window.print(), 80);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="出單與收據預覽"
    >
      <div className="w-full max-w-xl rounded-4xl bg-cream-100 shadow-glass border border-stone-200 overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header Tabs */}
        <div className="px-6 py-4 bg-white border-b border-stone-200/80 flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-cream-100 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setTab('kitchen')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                tab === 'kitchen' ? 'bg-espresso-900 text-white shadow-xs' : 'text-espresso-600'
              }`}
            >
              <Utensils className="w-4 h-4" />
              廚房出單
            </button>
            <button
              type="button"
              onClick={() => setTab('receipt')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                tab === 'receipt' ? 'bg-white text-espresso-900 shadow-xs' : 'text-espresso-500'
              }`}
            >
              <Receipt className="w-4 h-4" />
              顧客收據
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
                LINE 收據
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="關閉出單視窗"
            className="w-10 h-10 rounded-full bg-cream-100 text-espresso-700 hover:bg-cream-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 flex justify-center">
          {tab === 'kitchen' ? (
            /* 80mm Thermal Kitchen Order Ticket */
            <div
              id="thermal-receipt-print"
              className="w-full max-w-[320px] bg-white text-neutral-900 p-5 rounded-xl shadow-soft border border-stone-200 font-mono text-xs leading-relaxed"
            >
              <div className="text-center border-b-2 border-neutral-900 pb-3 mb-3">
                <div className="text-xs font-bold tracking-widest uppercase">
                  *** 廚房製作聯 ***
                </div>
                <div className="mt-1.5 text-2xl font-extrabold tabular-nums">
                  #{order.orderNumber} ·{' '}
                  {order.type === 'dine-in' ? `內用 ${order.tableNo}` : order.tableNo}
                </div>
                <div className="text-[11px] text-neutral-600 mt-1 tabular-nums">
                  出單時間：
                  {new Date(order.createdAt).toLocaleString('zh-TW', {
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </div>
              </div>

              <div className="space-y-3 border-b-2 border-dashed border-neutral-400 pb-3 mb-3">
                {order.items.map((item) => (
                  <div key={item.id} className="border-b border-dotted border-neutral-300 pb-2 last:border-b-0 last:pb-0">
                    <div className="flex justify-between items-start gap-2 text-sm font-extrabold">
                      <span>{item.productName}</span>
                      <span className="tabular-nums text-base shrink-0">×{item.quantity}</span>
                    </div>
                    {item.selectedModifiers.length > 0 && (
                      <div className="text-xs font-bold text-neutral-800 mt-1 pl-2">
                        ▸ {item.selectedModifiers.map((m) => m.optionName).join(' / ')}
                      </div>
                    )}
                    {item.note && (
                      <div className="text-xs font-extrabold bg-neutral-100 px-2 py-1 mt-1 border-l-2 border-neutral-900">
                        備註：{item.note}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-between text-[11px] text-neutral-600 tabular-nums">
                <span>來源：{order.source === 'liff' ? 'LINE 外帶點餐' : '門市櫃台'}</span>
                <span>經手：{order.staffName}</span>
              </div>
            </div>
          ) : tab === 'receipt' ? (
            /* 80mm Customer Thermal Receipt */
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
                    <span>點數折抵 / 兌換</span>
                    <span>{order.pointsUsed} 點</span>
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
        <div className="px-6 py-4 bg-white border-t border-stone-200/80 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => triggerPrint('kitchen')}
            className="min-h-[48px] px-4 rounded-2xl bg-amberwarm-600 text-white font-bold text-sm hover:bg-amberwarm-700 flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            列印廚房單
          </button>
          <button
            type="button"
            onClick={() => triggerPrint('receipt')}
            className="min-h-[48px] px-4 rounded-2xl bg-cream-200 text-espresso-900 font-bold text-sm hover:bg-cream-300 flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            列印收據
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] px-5 rounded-2xl bg-espresso-900 text-white font-bold text-sm hover:bg-espresso-700 cursor-pointer"
          >
            完成下一單
          </button>
        </div>
      </div>
    </div>
  );
}
