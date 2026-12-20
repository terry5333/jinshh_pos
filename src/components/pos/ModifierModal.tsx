'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, Minus, Plus, Check } from 'lucide-react';
import { usePos } from '@/lib/store';
import type { OrderItem, Product, SelectedModifier } from '@/types/pos';

interface ModifierModalProps {
  product: Product | null;
  onClose: () => void;
  onConfirm: (item: OrderItem) => void;
  customerMode?: boolean;
  readOnly?: boolean;
}

export function ModifierModal({
  product,
  onClose,
  onConfirm,
  customerMode = false,
  readOnly = false,
}: ModifierModalProps) {
  const { db, resolveProductModifiers } = usePos();
  const [selectedMap, setSelectedMap] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');

  const modifierGroups = useMemo(
    () => (product ? resolveProductModifiers(product) : []),
    [product, resolveProductModifiers]
  );

  useEffect(() => {
    if (!product) return;
    const initial: Record<string, string[]> = {};
    for (const group of modifierGroups) {
      if (group.required && !group.multiSelect && group.options.length > 0) {
        initial[group.id] = [group.options[0].id];
      } else {
        initial[group.id] = [];
      }
    }
    setSelectedMap(initial);
    setQuantity(1);
    setNote('');
  }, [modifierGroups, product]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, product]);

  const selectedModifiers: SelectedModifier[] = useMemo(() => {
    if (!product) return [];
    const list: SelectedModifier[] = [];
    for (const group of modifierGroups) {
      const chosenIds = selectedMap[group.id] || [];
      for (const opt of group.options) {
        if (chosenIds.includes(opt.id)) {
          list.push({
            groupId: group.id,
            groupName: group.name,
            optionId: opt.id,
            optionName: opt.name,
            priceDelta: opt.priceDelta,
          });
        }
      }
    }
    return list;
  }, [modifierGroups, product, selectedMap]);

  if (!product) return null;

  const extraPrice = selectedModifiers.reduce((s, m) => s + m.priceDelta, 0);
  const unitPrice = product.price + extraPrice;
  const lineTotal = unitPrice * quantity;
  const maxQty = Math.max(1, product.stock);

  const toggleOption = (groupId: string, optionId: string, multiSelect: boolean) => {
    setSelectedMap((prev) => {
      const cur = prev[groupId] || [];
      if (!multiSelect) {
        return { ...prev, [groupId]: [optionId] };
      }
      if (cur.includes(optionId)) {
        return { ...prev, [groupId]: cur.filter((id) => id !== optionId) };
      }
      return { ...prev, [groupId]: [...cur, optionId] };
    });
  };

  const toggleQuickNote = (chip: string) => {
    setNote((prev) => {
      const parts = prev
        .split('、')
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.includes(chip)) {
        return parts.filter((s) => s !== chip).join('、');
      }
      return [...parts, chip].join('、');
    });
  };

  const handleConfirm = () => {
    if (readOnly) return;
    onConfirm({
      id: `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      productId: product.id,
      productName: product.name,
      unitPrice,
      quantity,
      selectedModifiers,
      note: note.trim() || undefined,
      lineTotal,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-espresso-900/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modifier-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-4xl sm:rounded-4xl bg-white shadow-glass border border-stone-200 overflow-hidden">
        {/* Header */}
        <div
          className={`px-6 py-5 border-b border-stone-200/70 flex items-start justify-between gap-4 ${
            customerMode ? 'bg-[#f8f1e8]' : 'bg-cream-100/80'
          }`}
        >
          <div>
            <h2 id="modifier-modal-title" className="text-xl font-bold text-espresso-900">
              {product.name}
            </h2>
            <p className="text-sm text-espresso-500 mt-0.5">
              基本售價 <span className="tabular-nums font-semibold">NT${product.price}</span> · 剩餘庫存{' '}
              <span className="tabular-nums font-semibold">{product.stock}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉客製化視窗"
            className="w-11 h-11 rounded-full bg-white text-espresso-500 hover:text-espresso-900 flex items-center justify-center shadow-sm cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Modifiers */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {product.description && (
            <p className="text-sm text-espresso-600 leading-relaxed">{product.description}</p>
          )}
          {modifierGroups.length === 0 ? (
            <p className="text-sm text-espresso-500">此商品無額外客製化規格，可直接調整數量或備註。</p>
          ) : (
            modifierGroups.map((group) => {
              const chosen = selectedMap[group.id] || [];
              return (
                <fieldset key={group.id} className="space-y-2.5" disabled={readOnly}>
                  <legend className="flex items-center gap-2 text-sm font-bold text-espresso-900">
                    <span>{group.name}</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-cream-200 text-espresso-700">
                      {group.multiSelect ? '可複選' : group.required ? '必選' : '單選'}
                    </span>
                  </legend>
                  <div className="grid grid-cols-2 gap-2.5">
                    {group.options.map((opt) => {
                      const active = chosen.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={readOnly}
                          onClick={() => toggleOption(group.id, opt.id, group.multiSelect)}
                          className={`min-h-[48px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all ${
                            readOnly ? 'cursor-default opacity-80' : 'cursor-pointer'
                          } ${
                            active
                              ? customerMode
                                ? 'bg-[#fff0e7] border-[#b9462b] text-[#8f341f] ring-1 ring-[#b9462b]'
                                : 'bg-amberwarm-50 border-amberwarm-600 text-espresso-900 ring-1 ring-amberwarm-600'
                              : 'bg-white border-stone-200 text-espresso-700 hover:bg-cream-50'
                          }`}
                        >
                          <span className="text-sm font-medium flex items-center gap-1.5">
                            {active && <Check className="w-4 h-4 text-amberwarm-700 shrink-0" />}
                            {opt.name}
                          </span>
                          {opt.priceDelta > 0 && (
                            <span className="text-xs font-semibold text-amberwarm-700 tabular-nums shrink-0">
                              +NT${opt.priceDelta}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })
          )}

          {!readOnly && (
            <div className="space-y-2">
              <label htmlFor="item-note-input" className="block text-sm font-bold text-espresso-900">
                廚房製作備註
              </label>
              {db.settings.quickNotes.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {db.settings.quickNotes.map((chip) => {
                    const selected = note.includes(chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => toggleQuickNote(chip)}
                        className={`px-3 min-h-[34px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-espresso-900 border-espresso-900 text-white'
                            : 'bg-cream-100 border-stone-200 text-espresso-700 hover:bg-cream-200'
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
              )}
              <input
                id="item-note-input"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="輸入其他客製備註..."
                className="w-full min-h-[46px] px-4 rounded-2xl bg-cream-50 border border-stone-200 text-sm text-espresso-900 placeholder:text-espresso-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amberwarm-600"
              />
            </div>
          )}
        </div>

        {/* Footer Quantity + Add Button */}
        <div className="px-6 py-4 bg-cream-50 border-t border-stone-200/80 flex items-center justify-between gap-4">
          {readOnly ? (
            <div className="w-full min-h-[48px] px-4 rounded-2xl bg-stone-200 text-espresso-700 font-bold text-sm flex items-center justify-center">
              目前僅供瀏覽菜單，暫不開放線上送單
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 bg-white rounded-2xl p-1 border border-stone-200">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="減少數量"
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-espresso-900 hover:bg-cream-100 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-8 text-center font-bold text-base tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                  aria-label="增加數量"
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-espresso-900 hover:bg-cream-100 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleConfirm}
                className={`flex-1 min-h-[52px] px-5 rounded-2xl text-white font-bold text-base active:scale-[0.99] transition-all flex items-center justify-between cursor-pointer shadow-sm ${
                  customerMode
                    ? 'bg-[#b9462b] hover:bg-[#a83d27]'
                    : 'bg-espresso-900 hover:bg-espresso-700'
                }`}
              >
                <span>加入點餐單</span>
                <span className="tabular-nums">NT${lineTotal}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
