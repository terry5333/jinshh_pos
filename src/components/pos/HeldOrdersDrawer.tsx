'use client';

import React from 'react';
import { X, Clock, Trash2, ArrowUpRight } from 'lucide-react';
import type { HeldOrder } from '@/types/pos';

interface HeldOrdersDrawerProps {
  open: boolean;
  heldOrders: HeldOrder[];
  onClose: () => void;
  onRecall: (held: HeldOrder) => void;
  onDelete: (heldId: string) => void;
}

export function HeldOrdersDrawer({
  open,
  heldOrders,
  onClose,
  onRecall,
  onDelete,
}: HeldOrdersDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-espresso-900/35 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="暫存掛單列表"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md h-full bg-cream-100 shadow-glass border-l border-stone-200 flex flex-col">
        <div className="px-6 py-5 bg-white border-b border-stone-200/80 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-espresso-900">暫存掛單佇列</h2>
            <p className="text-xs text-espresso-500 mt-0.5 tabular-nums">
              目前共有 {heldOrders.length} 筆待結帳掛單
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉掛單側欄"
            className="w-11 h-11 rounded-full bg-cream-100 text-espresso-700 hover:bg-cream-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {heldOrders.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-espresso-400 p-8">
              <Clock className="w-10 h-10 mb-3 opacity-60" />
              <p className="text-sm font-medium text-espresso-500">目前沒有暫存掛單</p>
              <p className="text-xs mt-1">點餐後點擊購物車下方的「掛單暫存」即可保留客人的點單</p>
            </div>
          ) : (
            heldOrders.map((held) => {
              const subtotal = held.items.reduce((s, i) => s + i.lineTotal, 0);
              const qtyTotal = held.items.reduce((s, i) => s + i.quantity, 0);
              return (
                <div
                  key={held.id}
                  className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-soft space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-amberwarm-100 text-amberwarm-700">
                        {held.label}
                      </span>
                      <div className="text-xs text-espresso-500 mt-1.5 tabular-nums">
                        {new Date(held.heldAt).toLocaleTimeString('zh-TW', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · 經手：{held.staffName}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-base font-bold text-espresso-900 tabular-nums">
                        NT${subtotal}
                      </div>
                      <div className="text-xs text-espresso-500 tabular-nums">{qtyTotal} 件商品</div>
                    </div>
                  </div>

                  <div className="text-xs text-espresso-700 space-y-1 bg-cream-50 rounded-2xl p-3">
                    {held.items.map((item) => (
                      <div key={item.id} className="flex justify-between gap-2">
                        <span className="truncate">
                          {item.productName} × {item.quantity}
                        </span>
                        <span className="tabular-nums shrink-0">NT${item.lineTotal}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onDelete(held.id)}
                      aria-label={`刪除掛單 ${held.label}`}
                      className="min-h-[44px] px-3.5 rounded-2xl border border-stone-200 text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRecall(held)}
                      className="flex-1 min-h-[44px] px-4 rounded-2xl bg-espresso-900 text-white text-sm font-bold hover:bg-espresso-700 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>叫回此單繼續點餐</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
