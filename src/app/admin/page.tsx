'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Package,
  Ban,
  ShieldCheck,
  MessageSquare,
  Send,
  AlertTriangle,
  Plus,
  UserPlus,
  FileClock,
  CheckCircle2,
  X,
} from 'lucide-react';
import { TopNav } from '@/components/common/TopNav';
import { AuthModal } from '@/components/auth/AuthModal';
import { PatternLock } from '@/components/auth/PatternLock';
import { LineFlexPreviewCard } from '@/components/line/LineFlexPreviewCard';
import { usePos } from '@/lib/store';
import type { Employee, EmployeeRole, Order, Product } from '@/types/pos';

type AdminTab = 'dashboard' | 'orders' | 'inventory' | 'staff' | 'line';

const PAYMENT_LABELS: Record<Order['paymentMethod'], string> = {
  cash: '現金',
  card: '信用卡',
  line_pay: 'LINE Pay',
};

export default function AdminPage() {
  const {
    db,
    hydrated,
    currentEmployee,
    lowStockProducts,
    voidOrder,
    updateProduct,
    updateEmployeePattern,
    createEmployee,
    triggerDailyReportLine,
    triggerLowStockLine,
  } = usePos();

  const [elevatedManager, setElevatedManager] = useState<Employee | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (
      tab === 'dashboard' ||
      tab === 'orders' ||
      tab === 'inventory' ||
      tab === 'staff' ||
      tab === 'line'
    ) {
      setActiveTab(tab);
    }
  }, []);

  // Void Modal state
  const [voidTarget, setVoidTarget] = useState<Order | null>(null);
  const [voidReason, setVoidReason] = useState('');

  // Employee Pattern Modal state
  const [editingEmpPattern, setEditingEmpPattern] = useState<Employee | null>(null);
  const [newEmpForm, setNewEmpForm] = useState<{
    name: string;
    title: string;
    role: EmployeeRole;
    pattern: string;
  }>({ name: '', title: '', role: 'staff', pattern: '' });

  const activeManager =
    currentEmployee?.role === 'manager' ? currentEmployee : elevatedManager;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3200);
  };

  // Analytics Computations
  const analytics = useMemo(() => {
    const validOrders = db.orders.filter((o) => o.status !== 'voided');
    const voidOrders = db.orders.filter((o) => o.status === 'voided');
    const totalRevenue = validOrders.reduce((s, o) => s + o.total, 0);
    const orderCount = validOrders.length;
    const avgOrderValue = orderCount > 0 ? Math.round(totalRevenue / orderCount) : 0;
    const voidAmount = voidOrders.reduce((s, o) => s + o.total, 0);

    const paymentMap: Record<Order['paymentMethod'], number> = {
      cash: 0,
      card: 0,
      line_pay: 0,
    };
    for (const o of validOrders) {
      paymentMap[o.paymentMethod] += o.total;
    }

    const productSales = new Map<
      string,
      { name: string; qty: number; revenue: number }
    >();
    for (const o of validOrders) {
      for (const item of o.items) {
        const cur = productSales.get(item.productId) ?? {
          name: item.productName,
          qty: 0,
          revenue: 0,
        };
        cur.qty += item.quantity;
        cur.revenue += item.lineTotal;
        productSales.set(item.productId, cur);
      }
    }
    const topProducts = Array.from(productSales.values()).sort(
      (a, b) => b.qty - a.qty
    );

    return {
      totalRevenue,
      orderCount,
      avgOrderValue,
      voidCount: voidOrders.length,
      voidAmount,
      paymentMap,
      topProducts,
    };
  }, [db.orders]);

  if (!hydrated) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-cream-100 text-espresso-500 text-sm">
        後台載入中...
      </div>
    );
  }

  // Manager Permission Gate
  if (!activeManager) {
    return (
      <div className="min-h-dvh bg-cream-100">
        <TopNav />
        <AuthModal
          mode="manager-elevate"
          title="營運後台需店長圖形鎖驗證"
          subtitle="請繪製店長圖形鎖（預設 0-3-6-7-8）以解鎖報表、退貨作廢、庫存與權限管理"
          onSuccess={(mgr) => setElevatedManager(mgr)}
        />
      </div>
    );
  }

  const handleConfirmVoid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget || !voidReason.trim()) return;
    voidOrder(voidTarget.id, voidReason.trim(), activeManager);
    showToast(`已作廢單號 #${voidTarget.orderNumber} 並回補商品庫存`);
    setVoidTarget(null);
    setVoidReason('');
  };

  const handleSendDailyReport = async () => {
    await triggerDailyReportLine(activeManager);
    showToast('已發送今日打烊日報表 Flex Message（可於 LINE 預覽中心檢視）');
    setActiveTab('line');
  };

  const handleSendLowStock = async () => {
    const res = await triggerLowStockLine(activeManager);
    if (!res) {
      showToast('目前所有商品皆高於安全庫存，無須發送警報');
      return;
    }
    showToast('已推播低庫存警報至店長 LINE');
    setActiveTab('line');
  };

  const handleProductFieldChange = (
    product: Product,
    patch: Partial<Pick<Product, 'price' | 'stock' | 'safetyStock' | 'available'>>
  ) => {
    updateProduct(
      product.id,
      patch,
      activeManager,
      typeof patch.stock === 'number' && patch.stock > product.stock
        ? 'RESTOCK_PRODUCT'
        : 'UPDATE_PRODUCT'
    );
    showToast(`已更新「${product.name}」並寫入稽核日誌`);
  };

  return (
    <div className="min-h-dvh flex flex-col bg-cream-100">
      <TopNav />

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-espresso-900 text-white text-sm font-semibold shadow-glass flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-amberwarm-100" />
          <span>{toastMsg}</span>
        </div>
      )}

      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6 space-y-5">
        {/* Admin Header + Tabs */}
        <div className="rounded-3xl bg-white/95 border border-stone-200/80 p-4 shadow-soft flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amberwarm-100 text-amberwarm-700 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-espresso-900">
                門市營運管理後台
              </h1>
              <p className="text-xs text-espresso-500">
                授權店長：{activeManager.name} · 所有異動皆自動寫入操作稽核日誌
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 bg-cream-100 p-1 rounded-2xl">
            {[
              { id: 'dashboard' as const, label: '營收儀表板', icon: BarChart3 },
              { id: 'orders' as const, label: '訂單與作廢', icon: Ban },
              { id: 'inventory' as const, label: '商品與庫存', icon: Package },
              { id: 'staff' as const, label: '圖形鎖與日誌', icon: FileClock },
              { id: 'line' as const, label: 'LINE 推播中心', icon: MessageSquare },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    active
                      ? 'bg-white text-espresso-900 shadow-xs'
                      : 'text-espresso-500 hover:text-espresso-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.id === 'inventory' && lowStockProducts.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] tabular-nums">
                      {lowStockProducts.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-espresso-900">今日即時營運概況</h2>
              <button
                type="button"
                onClick={handleSendDailyReport}
                className="min-h-[46px] px-5 rounded-2xl bg-[#06C755] text-white text-sm font-bold hover:brightness-95 flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Send className="w-4 h-4" />
                <span>一鍵發送今日打烊日報表（LINE）</span>
              </button>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: '今日實收營業額',
                  value: `NT$${analytics.totalRevenue.toLocaleString()}`,
                  sub: '已扣除作廢訂單',
                  accent: 'text-amberwarm-700',
                },
                {
                  label: '有效訂單總數',
                  value: `${analytics.orderCount} 單`,
                  sub: '含門市 POS 與 LIFF',
                  accent: 'text-espresso-900',
                },
                {
                  label: '平均客單價',
                  value: `NT$${analytics.avgOrderValue.toLocaleString()}`,
                  sub: '每筆有效交易平均',
                  accent: 'text-espresso-900',
                },
                {
                  label: '作廢 / 退貨統計',
                  value: `${analytics.voidCount} 筆`,
                  sub: `合計 NT$${analytics.voidAmount.toLocaleString()}`,
                  accent: 'text-red-600',
                },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft"
                >
                  <div className="text-xs font-semibold text-espresso-500">{kpi.label}</div>
                  <div className={`text-2xl sm:text-3xl font-extrabold mt-2 tabular-nums ${kpi.accent}`}>
                    {kpi.value}
                  </div>
                  <div className="text-xs text-espresso-400 mt-1">{kpi.sub}</div>
                </div>
              ))}
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Payment Method Breakdown */}
              <div className="rounded-3xl bg-white border border-stone-200/80 p-6 shadow-soft space-y-4">
                <h3 className="text-base font-bold text-espresso-900">付款方式佔比分析</h3>
                <div className="space-y-3.5">
                  {(['cash', 'line_pay', 'card'] as const).map((method) => {
                    const amount = analytics.paymentMap[method];
                    const pct =
                      analytics.totalRevenue > 0
                        ? Math.round((amount / analytics.totalRevenue) * 100)
                        : 0;
                    const barColor =
                      method === 'line_pay'
                        ? 'bg-[#06C755]'
                        : method === 'card'
                        ? 'bg-espresso-900'
                        : 'bg-amberwarm-600';
                    return (
                      <div key={method} className="space-y-1.5">
                        <div className="flex justify-between text-sm">
                          <span className="font-semibold text-espresso-800">
                            {PAYMENT_LABELS[method]}
                          </span>
                          <span className="font-bold text-espresso-900 tabular-nums">
                            NT${amount.toLocaleString()} ({pct}%)
                          </span>
                        </div>
                        <div className="h-3 rounded-full bg-cream-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Top Selling Products */}
              <div className="rounded-3xl bg-white border border-stone-200/80 p-6 shadow-soft space-y-4">
                <h3 className="text-base font-bold text-espresso-900">熱銷商品排行榜</h3>
                {analytics.topProducts.length === 0 ? (
                  <p className="text-sm text-espresso-400">尚無銷售數據</p>
                ) : (
                  <div className="space-y-3">
                    {analytics.topProducts.slice(0, 5).map((item, idx) => {
                      const maxQty = analytics.topProducts[0].qty || 1;
                      const widthPct = Math.round((item.qty / maxQty) * 100);
                      return (
                        <div key={item.name} className="space-y-1">
                          <div className="flex justify-between text-sm">
                            <span className="font-semibold text-espresso-900">
                              {idx + 1}. {item.name}
                            </span>
                            <span className="text-xs font-bold text-espresso-600 tabular-nums">
                              {item.qty} 份 · NT${item.revenue.toLocaleString()}
                            </span>
                          </div>
                          <div className="h-2.5 rounded-full bg-cream-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-amberwarm-500"
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ORDERS & VOID */}
        {activeTab === 'orders' && (
          <div className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-4">
            <h2 className="text-base font-bold text-espresso-900">
              訂單明細與退貨作廢（作廢自動回補庫存）
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 text-xs text-espresso-500">
                    <th className="py-3 px-3">單號 / 來源</th>
                    <th className="py-3 px-3">品項摘要</th>
                    <th className="py-3 px-3">金額 / 付款</th>
                    <th className="py-3 px-3">狀態</th>
                    <th className="py-3 px-3 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {db.orders.map((ord) => (
                    <tr key={ord.id} className={ord.status === 'voided' ? 'bg-red-50/40' : ''}>
                      <td className="py-3.5 px-3 align-top">
                        <div className="font-bold text-espresso-900 tabular-nums">
                          #{ord.orderNumber} · {ord.tableNo}
                        </div>
                        <div className="text-xs text-espresso-500 tabular-nums">
                          {new Date(ord.createdAt).toLocaleTimeString('zh-TW', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          · {ord.staffName}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-top text-xs text-espresso-700 max-w-xs">
                        {ord.items.map((i) => `${i.productName}×${i.quantity}`).join('、')}
                        {ord.voidReason && (
                          <div className="mt-1 text-red-600 font-semibold">
                            作廢原因：{ord.voidReason}（{ord.voidedBy}）
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 align-top tabular-nums">
                        <div className="font-bold text-espresso-900">NT${ord.total}</div>
                        <div className="text-xs text-espresso-500">
                          {PAYMENT_LABELS[ord.paymentMethod]}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-top">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${
                            ord.status === 'voided'
                              ? 'bg-red-100 text-red-700'
                              : ord.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amberwarm-100 text-amberwarm-700'
                          }`}
                        >
                          {ord.status === 'voided'
                            ? '已作廢'
                            : ord.status === 'completed'
                            ? '已完成'
                            : ord.status === 'preparing'
                            ? '製作中'
                            : '待製作'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 align-top text-right">
                        {ord.status !== 'voided' && (
                          <button
                            type="button"
                            onClick={() => setVoidTarget(ord)}
                            className="min-h-[38px] px-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold hover:bg-red-100 cursor-pointer"
                          >
                            作廢退貨
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: INVENTORY & PRICING */}
        {activeTab === 'inventory' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-espresso-900">
                <AlertTriangle className="w-4 h-4 text-amberwarm-600" />
                <span>目前有 {lowStockProducts.length} 項商品低於安全庫存水位</span>
              </div>
              <button
                type="button"
                onClick={handleSendLowStock}
                className="min-h-[44px] px-4 rounded-2xl bg-red-600 text-white text-xs sm:text-sm font-bold hover:bg-red-700 flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>發送低庫存警報至店長 LINE</span>
              </button>
            </div>

            <div className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 text-xs text-espresso-500">
                    <th className="py-3 px-3">商品名稱</th>
                    <th className="py-3 px-3">售價 (NT$)</th>
                    <th className="py-3 px-3">現有庫存</th>
                    <th className="py-3 px-3">安全庫存</th>
                    <th className="py-3 px-3 text-right">快速補貨</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {db.products.map((prod) => {
                    const isLow = prod.stock <= prod.safetyStock;
                    return (
                      <tr key={prod.id} className={isLow ? 'bg-amberwarm-50/60' : ''}>
                        <td className="py-3 px-3 font-bold text-espresso-900">
                          {prod.name}
                          {isLow && (
                            <span className="ml-2 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">
                              {prod.stock === 0 ? '已歸零' : '低庫存'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="number"
                            min={0}
                            defaultValue={prod.price}
                            onBlur={(e) => {
                              const val = Number(e.target.value);
                              if (!Number.isNaN(val) && val >= 0 && val !== prod.price) {
                                handleProductFieldChange(prod, { price: val });
                              }
                            }}
                            aria-label={`${prod.name} 價格`}
                            className="w-24 min-h-[38px] px-3 rounded-xl bg-cream-50 border border-stone-200 font-bold tabular-nums"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="number"
                            min={0}
                            value={prod.stock}
                            onChange={(e) =>
                              handleProductFieldChange(prod, {
                                stock: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            aria-label={`${prod.name} 庫存`}
                            className="w-20 min-h-[38px] px-3 rounded-xl bg-cream-50 border border-stone-200 font-bold tabular-nums"
                          />
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="number"
                            min={0}
                            defaultValue={prod.safetyStock}
                            onBlur={(e) => {
                              const val = Number(e.target.value);
                              if (!Number.isNaN(val) && val >= 0 && val !== prod.safetyStock) {
                                handleProductFieldChange(prod, { safetyStock: val });
                              }
                            }}
                            aria-label={`${prod.name} 安全庫存`}
                            className="w-20 min-h-[38px] px-3 rounded-xl bg-cream-50 border border-stone-200 tabular-nums"
                          />
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              handleProductFieldChange(prod, { stock: prod.stock + 10 })
                            }
                            className="min-h-[38px] px-3 rounded-xl bg-espresso-900 text-white text-xs font-bold hover:bg-espresso-700 inline-flex items-center gap-1 cursor-pointer tabular-nums"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            +10 補貨
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: STAFF PATTERN LOCKS & AUDIT LOGS */}
        {activeTab === 'staff' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
                <h2 className="text-base font-bold text-espresso-900">員工與圖形鎖權限管理</h2>
                {db.employees.map((emp) => (
                  <div
                    key={emp.id}
                    className="p-3.5 rounded-2xl bg-cream-50 border border-stone-200/70 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-bold text-espresso-900">
                        {emp.name}{' '}
                        <span className="ml-1 px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[11px]">
                          {emp.role === 'manager' ? '店長' : '店員'}
                        </span>
                      </div>
                      <div className="text-xs text-espresso-500">{emp.title}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingEmpPattern(emp)}
                      className="min-h-[38px] px-3 rounded-xl bg-white border border-stone-200 text-xs font-bold text-espresso-800 hover:bg-amberwarm-50 cursor-pointer"
                    >
                      重設圖形鎖
                    </button>
                  </div>
                ))}
              </div>

              {/* Add Employee */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newEmpForm.name.trim() || newEmpForm.pattern.trim().length < 7) {
                    showToast('請輸入姓名並設定至少 4 碼圖形序列（如 1-4-7-8）');
                    return;
                  }
                  createEmployee(newEmpForm, activeManager);
                  setNewEmpForm({ name: '', title: '', role: 'staff', pattern: '' });
                  showToast('已新增員工帳號並寫入稽核日誌');
                }}
                className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3"
              >
                <h3 className="text-sm font-bold text-espresso-900 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-amberwarm-600" />
                  新增員工帳號
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={newEmpForm.name}
                    onChange={(e) => setNewEmpForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="員工姓名"
                    className="min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs"
                  />
                  <input
                    type="text"
                    value={newEmpForm.title}
                    onChange={(e) => setNewEmpForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="職稱 (如：早班夥伴)"
                    className="min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs"
                  />
                  <select
                    value={newEmpForm.role}
                    onChange={(e) =>
                      setNewEmpForm((p) => ({ ...p, role: e.target.value as EmployeeRole }))
                    }
                    className="min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs font-semibold"
                  >
                    <option value="staff">店員權限</option>
                    <option value="manager">店長權限</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={newEmpForm.pattern}
                    onChange={(e) => setNewEmpForm((p) => ({ ...p, pattern: e.target.value }))}
                    placeholder="圖形序列 (例 1-4-7-8)"
                    className="min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-2xl bg-espresso-900 text-white text-xs font-bold hover:bg-espresso-700 cursor-pointer"
                >
                  建立員工與雜湊圖形鎖
                </button>
              </form>
            </div>

            {/* Audit Logs */}
            <div className="lg:col-span-7 rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
              <h2 className="text-base font-bold text-espresso-900">敏感操作稽核日誌（Audit Logs）</h2>
              <div className="max-h-[520px] overflow-y-auto divide-y divide-stone-100">
                {db.auditLogs.map((log) => (
                  <div key={log.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-cream-200 text-espresso-900 font-mono font-bold text-[10px]">
                          {log.action}
                        </span>
                        <span className="font-bold text-espresso-900">{log.staffName}</span>
                      </div>
                      <p className="text-espresso-600">{log.detail}</p>
                    </div>
                    <span className="text-espresso-400 tabular-nums shrink-0">
                      {new Date(log.timestamp).toLocaleString('zh-TW', {
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: LINE FLEX MESSAGE PREVIEW CONSOLE */}
        {activeTab === 'line' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-espresso-900">
                  LINE Messaging API Flex Message 推播紀錄與模擬預覽
                </h2>
                <p className="text-xs text-espresso-500 mt-0.5">
                  未填入 LINE_CHANNEL_ACCESS_TOKEN 前皆會於此處顯示完整 Flex Message 卡片與 JSON 結構
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleSendLowStock}
                  className="min-h-[42px] px-4 rounded-2xl bg-amberwarm-100 text-amberwarm-700 text-xs font-bold hover:bg-amberwarm-200 cursor-pointer"
                >
                  測試低庫存警報
                </button>
                <button
                  type="button"
                  onClick={handleSendDailyReport}
                  className="min-h-[42px] px-4 rounded-2xl bg-[#06C755] text-white text-xs font-bold hover:brightness-95 cursor-pointer"
                >
                  測試打烊日報表
                </button>
              </div>
            </div>

            {db.linePreviews.length === 0 ? (
              <div className="rounded-3xl bg-white border border-stone-200/80 p-10 text-center text-sm text-espresso-500">
                尚未產生任何 LINE 推播紀錄。請點擊上方測試按鈕，或至前台結帳一筆訂單。
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {db.linePreviews.map((pv) => (
                  <LineFlexPreviewCard key={pv.id} preview={pv} />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Void Order Reason Modal */}
      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="作廢訂單原因輸入"
        >
          <form
            onSubmit={handleConfirmVoid}
            className="w-full max-w-md rounded-4xl bg-white p-6 shadow-glass border border-stone-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-espresso-900">
                作廢訂單 #{voidTarget.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="w-9 h-9 rounded-full bg-cream-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-espresso-600">
              作廢後將自動加回訂單內所有商品庫存，並記錄店長（{activeManager.name}）操作日誌。
            </p>
            <div>
              <label htmlFor="void-reason-input" className="block text-xs font-bold text-espresso-900 mb-1.5">
                作廢 / 退貨原因（必填）
              </label>
              <input
                id="void-reason-input"
                type="text"
                required
                autoFocus
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="例如：顧客改單、點餐誤按、製程異常退費..."
                className="w-full min-h-[46px] px-4 rounded-2xl bg-cream-50 border border-stone-200 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="min-h-[46px] px-4 rounded-2xl bg-cream-100 text-sm font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-2xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 cursor-pointer"
              >
                確認作廢並回補庫存
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Re-draw Employee Pattern Lock Modal */}
      {editingEmpPattern && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="重設員工圖形鎖"
        >
          <div className="w-full max-w-md rounded-4xl bg-white p-6 shadow-glass border border-stone-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-espresso-900">
                  重設「{editingEmpPattern.name}」的圖形鎖
                </h3>
                <p className="text-xs text-espresso-500">請繪製至少 4 個節點的新解鎖圖形</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingEmpPattern(null)}
                className="w-9 h-9 rounded-full bg-cream-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <PatternLock
              onComplete={(pattern) => {
                updateEmployeePattern(editingEmpPattern.id, pattern, activeManager);
                showToast(`已更新「${editingEmpPattern.name}」的新圖形鎖`);
                setEditingEmpPattern(null);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
