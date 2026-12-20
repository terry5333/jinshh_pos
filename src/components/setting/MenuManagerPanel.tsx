'use client';

import React, { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Check, X, PackagePlus, SlidersHorizontal } from 'lucide-react';
import { usePos } from '@/lib/store';
import { NumericInput } from '@/components/common/VirtualNumericKeypad';
import type { Employee, ModifierGroup, ModifierOption, Product } from '@/types/pos';

interface MenuManagerPanelProps {
  manager: Employee;
  onNotify: (msg: string) => void;
}

export function MenuManagerPanel({ manager, onNotify }: MenuManagerPanelProps) {
  const {
    db,
    createProduct,
    updateProduct,
    deleteProduct,
    upsertCategory,
    deleteCategory,
    upsertModifierGroup,
    deleteModifierGroup,
  } = usePos();

  const [subTab, setSubTab] = useState<'products' | 'modifiers'>('products');
  const [filterCat, setFilterCat] = useState('all');

  // Category editor
  const [newCatName, setNewCatName] = useState('');

  // Product modal editor
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);
  const [prodForm, setProdForm] = useState({
    name: '',
    categoryId: '',
    description: '',
    imageUrl: '',
    price: 60,
    redeemPoints: 0,
    stock: 30,
    safetyStock: 8,
    available: true,
    modifierGroupIds: [] as string[],
  });

  // Modifier group editor
  const [editingMod, setEditingMod] = useState<ModifierGroup | null>(null);
  const [modForm, setModForm] = useState<{
    id: string;
    name: string;
    required: boolean;
    multiSelect: boolean;
    options: ModifierOption[];
  }>({
    id: '',
    name: '',
    required: false,
    multiSelect: false,
    options: [],
  });

  const sortedCategories = useMemo(
    () => [...db.categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [db.categories]
  );

  const visibleProducts = useMemo(
    () =>
      db.products.filter((p) => filterCat === 'all' || p.categoryId === filterCat),
    [db.products, filterCat]
  );

  const openCreateProduct = () => {
    setIsCreatingProduct(true);
    setEditingProduct(null);
    setProdForm({
      name: '',
      categoryId: sortedCategories[0]?.id || '',
      description: '',
      imageUrl: '',
      price: 60,
      redeemPoints: 0,
      stock: 50,
      safetyStock: 10,
      available: true,
      modifierGroupIds: [],
    });
  };

  const openEditProduct = (p: Product) => {
    setIsCreatingProduct(false);
    setEditingProduct(p);
    setProdForm({
      name: p.name,
      categoryId: p.categoryId,
      description: p.description || '',
      imageUrl: p.imageUrl || '',
      price: p.price,
      redeemPoints: p.redeemPoints || 0,
      stock: p.stock,
      safetyStock: p.safetyStock,
      available: p.available,
      modifierGroupIds: p.modifierGroupIds || p.modifiers.map((m) => m.id),
    });
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodForm.name.trim() || !prodForm.categoryId) return;
    if (isCreatingProduct) {
      createProduct(prodForm, manager);
      onNotify(`已新增菜單品項「${prodForm.name.trim()}」`);
    } else if (editingProduct) {
      updateProduct(editingProduct.id, prodForm, manager);
      onNotify(`已更新「${prodForm.name.trim()}」`);
    }
    setIsCreatingProduct(false);
    setEditingProduct(null);
  };

  const openCreateModifier = () => {
    setEditingMod({
      id: '',
      name: '',
      required: false,
      multiSelect: false,
      options: [{ id: `opt-${Date.now()}`, name: '', priceDelta: 0 }],
    });
    setModForm({
      id: '',
      name: '',
      required: false,
      multiSelect: false,
      options: [{ id: `opt-${Date.now()}`, name: '', priceDelta: 0 }],
    });
  };

  const openEditModifier = (g: ModifierGroup) => {
    setEditingMod(g);
    setModForm({
      id: g.id,
      name: g.name,
      required: g.required,
      multiSelect: g.multiSelect,
      options: g.options.map((o) => ({ ...o })),
    });
  };

  const handleSaveModifier = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOptions = modForm.options.filter((o) => o.name.trim().length > 0);
    if (!modForm.name.trim() || cleanedOptions.length === 0) return;
    upsertModifierGroup(
      {
        id: modForm.id || `mod-${Date.now().toString(36)}`,
        name: modForm.name.trim(),
        required: modForm.required,
        multiSelect: modForm.multiSelect,
        options: cleanedOptions.map((o) => ({
          id: o.id || `opt-${Math.random().toString(36).slice(2, 7)}`,
          name: o.name.trim(),
          priceDelta: Number(o.priceDelta) || 0,
        })),
      },
      manager
    );
    onNotify(`已儲存附加選項群組「${modForm.name.trim()}」`);
    setEditingMod(null);
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 bg-cream-200/70 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setSubTab('products')}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === 'products' ? 'bg-white text-espresso-900 shadow-xs' : 'text-espresso-600'
            }`}
          >
            菜單與分類編輯
          </button>
          <button
            type="button"
            onClick={() => setSubTab('modifiers')}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 ${
              subTab === 'modifiers' ? 'bg-white text-espresso-900 shadow-xs' : 'text-espresso-600'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            附加選項管理
          </button>
        </div>

        {subTab === 'products' ? (
          <button
            type="button"
            onClick={openCreateProduct}
            className="min-h-[44px] px-4 rounded-2xl bg-espresso-900 text-white text-xs sm:text-sm font-bold hover:bg-espresso-700 flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            新增菜單品項
          </button>
        ) : (
          <button
            type="button"
            onClick={openCreateModifier}
            className="min-h-[44px] px-4 rounded-2xl bg-espresso-900 text-white text-xs sm:text-sm font-bold hover:bg-espresso-700 flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            新增附加選項群組
          </button>
        )}
      </div>

      {subTab === 'products' ? (
        <>
          {/* Categories Management */}
          <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
            <h2 className="text-sm font-bold text-espresso-900">菜單分類設定</h2>
            <div className="flex flex-wrap items-center gap-2">
              {sortedCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-cream-100 border border-stone-200 text-xs font-bold text-espresso-800"
                >
                  <span>{cat.name}</span>
                  {db.products.every((p) => p.categoryId !== cat.id) && (
                    <button
                      type="button"
                      onClick={() => {
                        deleteCategory(cat.id, manager);
                        onNotify(`已刪除空白分類「${cat.name}」`);
                      }}
                      aria-label={`刪除分類 ${cat.name}`}
                      className="text-espresso-400 hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newCatName.trim()) return;
                  upsertCategory(
                    { name: newCatName.trim(), sortOrder: sortedCategories.length + 1 },
                    manager
                  );
                  onNotify(`已新增分類「${newCatName.trim()}」`);
                  setNewCatName('');
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="新分類名稱"
                  className="min-h-[36px] px-3 rounded-xl bg-cream-50 border border-stone-200 text-xs"
                />
                <button
                  type="submit"
                  className="min-h-[36px] px-3 rounded-xl bg-amberwarm-600 text-white text-xs font-bold cursor-pointer"
                >
                  + 分類
                </button>
              </form>
            </div>
          </section>

          {/* Filter Pills & Menu Table */}
          <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setFilterCat('all')}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold cursor-pointer ${
                  filterCat === 'all' ? 'bg-espresso-900 text-white' : 'bg-cream-100 text-espresso-700'
                }`}
              >
                全部 ({db.products.length})
              </button>
              {sortedCategories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setFilterCat(c.id)}
                  className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold cursor-pointer ${
                    filterCat === c.id ? 'bg-espresso-900 text-white' : 'bg-cream-100 text-espresso-700'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 text-xs text-espresso-500">
                    <th className="py-3 px-2">品項名稱 / 分類</th>
                    <th className="py-3 px-2">售價</th>
                    <th className="py-3 px-2">庫存 / 安全值</th>
                    <th className="py-3 px-2">狀態</th>
                    <th className="py-3 px-2 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {visibleProducts.map((prod) => {
                    const catName =
                      db.categories.find((c) => c.id === prod.categoryId)?.name || '未分類';
                    const isLow = prod.stock <= prod.safetyStock;
                    return (
                      <tr key={prod.id} className={isLow ? 'bg-amberwarm-50/50' : ''}>
                        <td className="py-3 px-2">
                          <div className="font-bold text-espresso-900">{prod.name}</div>
                          <div className="text-xs text-espresso-500">{catName}</div>
                        </td>
                        <td className="py-3 px-2 font-bold text-espresso-900 tabular-nums">
                          <div>NT${prod.price}</div>
                          {prod.redeemPoints && prod.redeemPoints > 0 && (
                            <div className="text-[11px] font-semibold text-amberwarm-700">
                              {prod.redeemPoints} 點可兌換
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-2 tabular-nums">
                          <span
                            className={`font-bold ${
                              prod.stock === 0
                                ? 'text-red-600'
                                : isLow
                                ? 'text-amberwarm-700'
                                : 'text-espresso-900'
                            }`}
                          >
                            {prod.stock}
                          </span>
                          <span className="text-xs text-espresso-400"> / {prod.safetyStock}</span>
                        </td>
                        <td className="py-3 px-2">
                          <button
                            type="button"
                            onClick={() => {
                              updateProduct(prod.id, { available: !prod.available }, manager);
                              onNotify(
                                `${prod.name} 已${!prod.available ? '上架' : '下架'}`
                              );
                            }}
                            className={`px-2.5 py-1 rounded-full text-xs font-bold cursor-pointer ${
                              prod.available
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-stone-200 text-stone-600'
                            }`}
                          >
                            {prod.available ? '販售中' : '已下架'}
                          </button>
                        </td>
                        <td className="py-3 px-2 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                updateProduct(
                                  prod.id,
                                  { stock: prod.stock + 10 },
                                  manager,
                                  'RESTOCK_PRODUCT'
                                );
                                onNotify(`${prod.name} 補貨 +10`);
                              }}
                              title="快速補貨 +10"
                              className="min-h-[36px] px-2.5 rounded-xl bg-cream-100 hover:bg-cream-200 text-espresso-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <PackagePlus className="w-3.5 h-3.5" />
                              +10
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditProduct(prod)}
                              className="min-h-[36px] px-3 rounded-xl bg-espresso-900 text-white text-xs font-bold hover:bg-espresso-700 flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              編輯
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteProduct(prod.id, manager);
                                onNotify(`已刪除「${prod.name}」`);
                              }}
                              aria-label={`刪除 ${prod.name}`}
                              className="min-h-[36px] px-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        /* Modifier Templates Editor */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {db.modifierTemplates.map((group) => (
            <div
              key={group.id}
              className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-espresso-900">{group.name}</h3>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-cream-100 text-[11px] font-bold text-espresso-700">
                      {group.multiSelect ? '複選' : '單選'}
                    </span>
                    {group.required && (
                      <span className="px-2 py-0.5 rounded-full bg-amberwarm-100 text-[11px] font-bold text-amberwarm-700">
                        必選
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {group.options.map((o) => (
                    <span
                      key={o.id}
                      className="px-2.5 py-1 rounded-xl bg-cream-50 border border-stone-200 text-xs font-medium text-espresso-800 tabular-nums"
                    >
                      {o.name}
                      {o.priceDelta > 0 ? ` (+$${o.priceDelta})` : ''}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => openEditModifier(group)}
                  className="flex-1 min-h-[38px] rounded-xl bg-espresso-900 text-white text-xs font-bold hover:bg-espresso-700 cursor-pointer"
                >
                  編輯選項
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteModifierGroup(group.id, manager);
                    onNotify(`已刪除選項群組「${group.name}」`);
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-red-50 text-red-600 text-xs font-bold hover:bg-red-100 cursor-pointer"
                >
                  刪除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Product Add/Edit Modal */}
      {(isCreatingProduct || editingProduct) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="菜單品項編輯"
        >
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-lg rounded-4xl bg-white p-6 shadow-glass border border-stone-200 space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-espresso-900">
                {isCreatingProduct ? '新增菜單品項' : `編輯「${editingProduct?.name}」`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsCreatingProduct(false);
                  setEditingProduct(null);
                }}
                className="w-9 h-9 rounded-full bg-cream-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-espresso-700 mb-1">品項名稱</label>
                <input
                  type="text"
                  required
                  value={prodForm.name}
                  onChange={(e) => setProdForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-espresso-700 mb-1">所屬分類</label>
                <select
                  value={prodForm.categoryId}
                  onChange={(e) => setProdForm((p) => ({ ...p, categoryId: e.target.value }))}
                  className="w-full min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-sm font-semibold"
                >
                  {sortedCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <NumericInput
                  label="售價 (NT$)"
                  value={prodForm.price}
                  onChangeValue={(v) =>
                    setProdForm((p) => ({ ...p, price: Number(v) || 0 }))
                  }
                  prefix="NT$"
                  maxLength={5}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <NumericInput
                  label="現有庫存"
                  value={prodForm.stock}
                  onChangeValue={(v) =>
                    setProdForm((p) => ({ ...p, stock: Number(v) || 0 }))
                  }
                  maxLength={4}
                />
                <NumericInput
                  label="安全庫存"
                  value={prodForm.safetyStock}
                  onChangeValue={(v) =>
                    setProdForm((p) => ({ ...p, safetyStock: Number(v) || 0 }))
                  }
                  maxLength={4}
                />
              </div>
            </div>

            <div>
              <NumericInput
                label="會員點數兌換門檻（點數，填 0 代表不開放兌換）"
                value={prodForm.redeemPoints}
                onChangeValue={(v) =>
                  setProdForm((p) => ({
                    ...p,
                    redeemPoints: Math.max(0, Number(v) || 0),
                  }))
                }
                placeholder="例如：30"
                maxLength={5}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-espresso-700 mb-1">商品介紹說明</label>
              <input
                type="text"
                value={prodForm.description}
                onChange={(e) => setProdForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="輸入商品口感、份量或特色說明..."
                className="w-full min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-espresso-700 mb-1">
                餐點照片網址（選填，用於顧客 LINE 點餐頁縮圖）
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={prodForm.imageUrl}
                  onChange={(e) => setProdForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder="https://... 或右側上傳壓縮圖片"
                  className="flex-1 min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs font-mono"
                />
                <label className="min-h-[42px] px-3 rounded-2xl bg-cream-100 hover:bg-cream-200 text-espresso-800 text-xs font-bold flex items-center cursor-pointer shrink-0">
                  上傳圖
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        const img = new Image();
                        img.onload = () => {
                          const c = document.createElement('canvas');
                          const max = 360;
                          const ratio = Math.min(max / img.width, max / img.height, 1);
                          c.width = Math.round(img.width * ratio);
                          c.height = Math.round(img.height * ratio);
                          c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
                          setProdForm((p) => ({
                            ...p,
                            imageUrl: c.toDataURL('image/jpeg', 0.78),
                          }));
                        };
                        img.src = String(reader.result);
                      };
                      reader.readAsDataURL(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-espresso-700 mb-2">套用附加客製化選項</div>
              <div className="flex flex-wrap gap-2">
                {db.modifierTemplates.map((tpl) => {
                  const checked = prodForm.modifierGroupIds.includes(tpl.id);
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        setProdForm((p) => ({
                          ...p,
                          modifierGroupIds: checked
                            ? p.modifierGroupIds.filter((id) => id !== tpl.id)
                            : [...p.modifierGroupIds, tpl.id],
                        }))
                      }
                      className={`px-3 min-h-[38px] rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                        checked
                          ? 'bg-espresso-900 border-espresso-900 text-white'
                          : 'bg-cream-50 border-stone-200 text-espresso-700'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                      {tpl.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsCreatingProduct(false);
                  setEditingProduct(null);
                }}
                className="min-h-[46px] px-4 rounded-2xl bg-cream-100 text-sm font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-2xl bg-espresso-900 text-white text-sm font-bold hover:bg-espresso-700 cursor-pointer"
              >
                儲存菜單品項
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modifier Group Add/Edit Modal */}
      {editingMod && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="附加選項群組編輯"
        >
          <form
            onSubmit={handleSaveModifier}
            className="w-full max-w-lg rounded-4xl bg-white p-6 shadow-glass border border-stone-200 space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-espresso-900">編輯附加選項群組</h3>
              <button
                type="button"
                onClick={() => setEditingMod(null)}
                className="w-9 h-9 rounded-full bg-cream-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-espresso-700 mb-1">群組名稱</label>
                <input
                  type="text"
                  required
                  value={modForm.name}
                  onChange={(e) => setModForm((m) => ({ ...m, name: e.target.value }))}
                  placeholder="例如：麵類選擇、辣度調整"
                  className="w-full min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-sm"
                />
              </div>

              <div className="flex gap-4 text-xs font-bold text-espresso-800">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={modForm.multiSelect}
                    onChange={(e) =>
                      setModForm((m) => ({ ...m, multiSelect: e.target.checked }))
                    }
                  />
                  允許複選
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={modForm.required}
                    onChange={(e) =>
                      setModForm((m) => ({ ...m, required: e.target.checked }))
                    }
                  />
                  顧客必選項目
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-espresso-700">子選項與加價金額</span>
                  <button
                    type="button"
                    onClick={() =>
                      setModForm((m) => ({
                        ...m,
                        options: [
                          ...m.options,
                          { id: `opt-${Date.now()}`, name: '', priceDelta: 0 },
                        ],
                      }))
                    }
                    className="text-xs font-bold text-amberwarm-700 hover:underline cursor-pointer"
                  >
                    + 新增子選項
                  </button>
                </div>

                {modForm.options.map((opt, idx) => (
                  <div key={opt.id || idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      value={opt.name}
                      onChange={(e) =>
                        setModForm((m) => ({
                          ...m,
                          options: m.options.map((o, i) =>
                            i === idx ? { ...o, name: e.target.value } : o
                          ),
                        }))
                      }
                      placeholder="選項名稱"
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-cream-50 border border-stone-200 text-xs"
                    />
                    <div className="w-28">
                      <NumericInput
                        value={opt.priceDelta}
                        onChangeValue={(v) =>
                          setModForm((m) => ({
                            ...m,
                            options: m.options.map((o, i) =>
                              i === idx ? { ...o, priceDelta: Number(v) || 0 } : o
                            ),
                          }))
                        }
                        placeholder="加價"
                        prefix="+"
                        maxLength={4}
                      />
                    </div>
                    {modForm.options.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setModForm((m) => ({
                            ...m,
                            options: m.options.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-2 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMod(null)}
                className="min-h-[46px] px-4 rounded-2xl bg-cream-100 text-sm font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-2xl bg-espresso-900 text-white text-sm font-bold hover:bg-espresso-700 cursor-pointer"
              >
                儲存選項群組
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
