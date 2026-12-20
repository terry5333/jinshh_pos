'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Utensils,
  QrCode,
  Armchair,
  Award,
  BarChart3,
  ShieldCheck,
  Store,
  CheckCircle2,
  ArrowLeft,
  Plus,
  Trash2,
  Send,
  X,
} from 'lucide-react';
import { TopNav } from '@/components/common/TopNav';
import { AuthModal } from '@/components/auth/AuthModal';
import { PatternLock } from '@/components/auth/PatternLock';
import { QrCodeCard } from '@/components/common/QrCodeCard';
import { LineFlexPreviewCard } from '@/components/line/LineFlexPreviewCard';
import { MenuManagerPanel } from '@/components/setting/MenuManagerPanel';
import { MemberCenterPanel } from '@/components/setting/MemberCenterPanel';
import { usePos } from '@/lib/store';
import type { Employee, EmployeeRole, Order } from '@/types/pos';

type SettingSection =
  | 'menu'
  | 'orders_kds'
  | 'tables'
  | 'members'
  | 'checkout_reports'
  | 'staff_store';

const PAYMENT_LABELS: Record<Order['paymentMethod'], string> = {
  cash: '現金',
  card: '信用卡',
  line_pay: 'LINE Pay',
};

export default function SettingPage() {
  const {
    db,
    hydrated,
    currentEmployee,
    lowStockProducts,
    updateSettings,
    upsertTable,
    deleteTable,
    voidOrder,
    updateEmployeePattern,
    createEmployee,
    triggerDailyReportLine,
    triggerLowStockLine,
  } = usePos();

  const [elevatedManager, setElevatedManager] = useState<Employee | null>(null);
  const [section, setSection] = useState<SettingSection>('menu');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Quick Note input
  const [newQuickNote, setNewQuickNote] = useState('');
  // Table input
  const [newTableForm, setNewTableForm] = useState({ name: '', seats: 4 });
  // Void modal
  const [voidTarget, setVoidTarget] = useState<Order | null>(null);
  const [voidReason, setVoidReason] = useState('');
  // Employee pattern edit
  const [editingEmpPattern, setEditingEmpPattern] = useState<Employee | null>(null);
  const [newEmpForm, setNewEmpForm] = useState<{
    name: string;
    title: string;
    role: EmployeeRole;
    pattern: string;
  }>({ name: '', title: '', role: 'staff', pattern: '' });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (
      tab === 'menu' ||
      tab === 'orders_kds' ||
      tab === 'tables' ||
      tab === 'members' ||
      tab === 'checkout_reports' ||
      tab === 'staff_store'
    ) {
      setSection(tab);
    } else if (tab === 'inventory') {
      setSection('menu');
    } else if (tab === 'line') {
      setSection('staff_store');
    } else if (tab === 'dashboard' || tab === 'orders') {
      setSection('checkout_reports');
    }
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3000);
  };

  const activeManager =
    currentEmployee?.role === 'manager' ? currentEmployee : elevatedManager;

  const qrBaseUrl = useMemo(() => {
    const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
    if (liffId) return `https://liff.line.me/${liffId}`;
    if (typeof window !== 'undefined') return `${window.location.origin}/liff`;
    return 'https://jinshh-pos.vercel.app/liff';
  }, []);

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
        設定中心載入中...
      </div>
    );
  }

  if (!activeManager) {
    return (
      <div className="min-h-dvh bg-cream-100">
        <TopNav />
        <AuthModal
          mode="manager-elevate"
          title="門市設定中心（需店長權限）"
          subtitle="請繪製店長圖形鎖（預設 0-3-6-7-8）以解鎖菜單編輯、桌位、會員與系統設定"
          onSuccess={(mgr) => setElevatedManager(mgr)}
        />
      </div>
    );
  }

  const sidebarGroups: Array<{
    group: string;
    items: Array<{ id: SettingSection; label: string; icon: React.ComponentType<{ className?: string }> }>;
  }> = [
    {
      group: '菜單管理',
      items: [{ id: 'menu', label: '菜單與附加選項編輯', icon: Utensils }],
    },
    {
      group: '接單與出餐',
      items: [{ id: 'orders_kds', label: '營業・掃碼 QR・出餐備註', icon: QrCode }],
    },
    {
      group: '內用桌位',
      items: [{ id: 'tables', label: '桌況與桌位管理', icon: Armchair }],
    },
    {
      group: '會員生態系',
      items: [{ id: 'members', label: '會員點數與會員中心', icon: Award }],
    },
    {
      group: '收銀與報表',
      items: [{ id: 'checkout_reports', label: '收款・交易紀錄・報表', icon: BarChart3 }],
    },
    {
      group: '人員與店家',
      items: [{ id: 'staff_store', label: '圖形鎖・操作日誌・LINE', icon: Store }],
    },
  ];

  const handleConfirmVoid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget || !voidReason.trim()) return;
    voidOrder(voidTarget.id, voidReason.trim(), activeManager);
    showToast(`已作廢單號 #${voidTarget.orderNumber} 並自動回補庫存`);
    setVoidTarget(null);
    setVoidReason('');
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

      <main className="flex-1 max-w-[1520px] w-full mx-auto p-3 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Sidebar Navigation */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="rounded-4xl bg-white/95 border border-stone-200/80 p-5 shadow-soft space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200/70">
              <div>
                <div className="text-base font-extrabold text-espresso-900">
                  {db.settings.storeName}
                </div>
                <div className="text-xs text-espresso-500 mt-0.5 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-amberwarm-600" />
                  授權店長：{activeManager.name}
                </div>
              </div>
              <Link
                href="/"
                className="min-h-[36px] px-3 rounded-xl bg-cream-100 hover:bg-cream-200 text-xs font-bold text-espresso-800 inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                回 POS
              </Link>
            </div>

            <nav aria-label="設定功能導覽" className="space-y-4">
              {sidebarGroups.map((g) => (
                <div key={g.group} className="space-y-1.5">
                  <div className="px-2 text-[11px] font-bold tracking-wider uppercase text-espresso-400">
                    {g.group}
                  </div>
                  {g.items.map((item) => {
                    const Icon = item.icon;
                    const active = section === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSection(item.id)}
                        className={`w-full min-h-[46px] px-3.5 rounded-2xl text-left text-sm font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                          active
                            ? 'bg-espresso-900 text-white shadow-sm'
                            : 'text-espresso-700 hover:bg-cream-100'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
          </div>
        </aside>

        {/* Right Content Workspace */}
        <section className="lg:col-span-9 space-y-5">
          {/* 1. MENU & MODIFIER EDITOR */}
          {section === 'menu' && (
            <MenuManagerPanel manager={activeManager} onNotify={showToast} />
          )}

          {/* 2. HOURS, QR ORDERING, TAKEOUT, QUICK NOTES & KDS */}
          {section === 'orders_kds' && (
            <div className="space-y-5">
              {/* Business Hours & Takeout */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
                  <h2 className="text-base font-bold text-espresso-900">營業時間與接單狀態</h2>
                  <label className="flex items-center justify-between p-3 rounded-2xl bg-cream-50 border border-stone-200/70 cursor-pointer">
                    <span className="text-sm font-bold text-espresso-900">
                      門市營業中（接受點餐）
                    </span>
                    <input
                      type="checkbox"
                      checked={db.settings.isOpen}
                      onChange={(e) => {
                        updateSettings({ isOpen: e.target.checked }, activeManager);
                        showToast(e.target.checked ? '已設為營業中' : '已暫停接單');
                      }}
                      className="w-5 h-5 accent-amberwarm-600"
                    />
                  </label>
                  <div>
                    <label className="block text-xs font-bold text-espresso-600 mb-1">
                      營業時段顯示文字
                    </label>
                    <input
                      type="text"
                      value={db.settings.businessHoursText}
                      onChange={(e) =>
                        updateSettings({ businessHoursText: e.target.value }, activeManager)
                      }
                      className="w-full min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-sm"
                    />
                  </div>
                </section>

                <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
                  <h2 className="text-base font-bold text-espresso-900">外帶與 KDS 出餐設定</h2>
                  <label className="flex items-center justify-between p-3 rounded-2xl bg-cream-50 border border-stone-200/70 cursor-pointer">
                    <span className="text-sm font-bold text-espresso-900">啟用外帶自取分頁</span>
                    <input
                      type="checkbox"
                      checked={db.settings.takeoutEnabled}
                      onChange={(e) => {
                        updateSettings({ takeoutEnabled: e.target.checked }, activeManager);
                        showToast('已更新外帶功能設定');
                      }}
                      className="w-5 h-5 accent-amberwarm-600"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-bold text-espresso-600 mb-1">
                        KDS 逾時提醒 (分鐘)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={db.settings.kdsWarnMinutes}
                        onChange={(e) =>
                          updateSettings(
                            { kdsWarnMinutes: Math.max(1, Number(e.target.value) || 5) },
                            activeManager
                          )
                        }
                        className="w-full min-h-[40px] px-3 rounded-xl bg-cream-50 border border-stone-200 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-espresso-600 mb-1">
                        外帶預估時間 (分鐘)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={db.settings.takeoutPrepMinutes}
                        onChange={(e) =>
                          updateSettings(
                            { takeoutPrepMinutes: Math.max(1, Number(e.target.value) || 10) },
                            activeManager
                          )
                        }
                        className="w-full min-h-[40px] px-3 rounded-xl bg-cream-50 border border-stone-200 text-sm tabular-nums"
                      />
                    </div>
                  </div>
                </section>
              </div>

              {/* POS Quick Notes */}
              <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
                <h2 className="text-base font-bold text-espresso-900">POS 常用備註標籤</h2>
                <div className="flex flex-wrap gap-2">
                  {db.settings.quickNotes.map((note) => (
                    <span
                      key={note}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-cream-100 border border-stone-200 text-xs font-bold text-espresso-800"
                    >
                      {note}
                      <button
                        type="button"
                        onClick={() => {
                          updateSettings(
                            {
                              quickNotes: db.settings.quickNotes.filter((n) => n !== note),
                            },
                            activeManager
                          );
                          showToast(`已移除備註「${note}」`);
                        }}
                        className="text-espresso-400 hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newQuickNote.trim()) return;
                      updateSettings(
                        { quickNotes: [...db.settings.quickNotes, newQuickNote.trim()] },
                        activeManager
                      );
                      setNewQuickNote('');
                      showToast('已新增常用備註');
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={newQuickNote}
                      onChange={(e) => setNewQuickNote(e.target.value)}
                      placeholder="新增備註 (如：加醋)"
                      className="min-h-[36px] px-3 rounded-xl bg-cream-50 border border-stone-200 text-xs"
                    />
                    <button
                      type="submit"
                      className="min-h-[36px] px-3 rounded-xl bg-espresso-900 text-white text-xs font-bold cursor-pointer"
                    >
                      新增
                    </button>
                  </form>
                </div>
              </section>

              {/* QR Codes & Ordering URLs */}
              <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-4">
                <div>
                  <h2 className="text-base font-bold text-espresso-900">點餐 QR Code 與顧客點餐網址</h2>
                  <p className="text-xs text-espresso-500 mt-0.5">
                    掃碼後自動導入 LINE LIFF 點餐頁並綁定對應桌號
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <QrCodeCard
                    title="外帶專屬 QR Code"
                    subtitle="直接開啟外帶點餐與會員中心"
                    url={`${qrBaseUrl}?type=takeout`}
                    size={150}
                  />
                  {db.tables
                    .filter((t) => t.active)
                    .map((tbl) => (
                      <QrCodeCard
                        key={tbl.id}
                        title={`內用 ${tbl.name}`}
                        subtitle={`${tbl.seats} 人座 · 掃碼帶入桌號`}
                        url={`${qrBaseUrl}?type=dine-in&table=${encodeURIComponent(tbl.name)}`}
                        size={150}
                      />
                    ))}
                </div>
              </section>
            </div>
          )}

          {/* 3. DINING TABLES MANAGEMENT */}
          {section === 'tables' && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newTableForm.name.trim()) return;
                  upsertTable(
                    {
                      id: `tbl-${Date.now().toString(36)}`,
                      name: newTableForm.name.trim(),
                      seats: Math.max(1, newTableForm.seats),
                      active: true,
                    },
                    activeManager
                  );
                  showToast(`已新增桌位「${newTableForm.name.trim()}」`);
                  setNewTableForm({ name: '', seats: 4 });
                }}
                className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft flex flex-wrap items-end gap-3"
              >
                <div className="flex-1 min-w-[180px]">
                  <label className="block text-xs font-bold text-espresso-700 mb-1">桌位名稱</label>
                  <input
                    type="text"
                    required
                    value={newTableForm.name}
                    onChange={(e) => setNewTableForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="例如：7桌、包廂A"
                    className="w-full min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-sm"
                  />
                </div>
                <div className="w-28">
                  <label className="block text-xs font-bold text-espresso-700 mb-1">座位數</label>
                  <input
                    type="number"
                    min={1}
                    value={newTableForm.seats}
                    onChange={(e) =>
                      setNewTableForm((p) => ({ ...p, seats: Number(e.target.value) || 2 }))
                    }
                    className="w-full min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-sm tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-2xl bg-espresso-900 text-white text-sm font-bold hover:bg-espresso-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  新增桌位
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {db.tables.map((tbl) => {
                  const activeCount = db.orders.filter(
                    (o) =>
                      o.status !== 'voided' &&
                      o.tableNo === tbl.name &&
                      (o.status === 'pending' || o.status === 'preparing' || o.paid === false)
                  ).length;
                  return (
                    <div
                      key={tbl.id}
                      className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-lg font-extrabold text-espresso-900">{tbl.name}</div>
                          <div className="text-xs text-espresso-500 tabular-nums">
                            {tbl.seats} 人座 ·{' '}
                            {activeCount > 0 ? (
                              <span className="text-amberwarm-700 font-bold">
                                用餐中 ({activeCount} 單)
                              </span>
                            ) : (
                              '空桌待機'
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            upsertTable({ ...tbl, active: !tbl.active }, activeManager);
                            showToast(`${tbl.name} 已${!tbl.active ? '啟用' : '停用'}`);
                          }}
                          className={`px-2.5 py-1 rounded-full text-xs font-bold cursor-pointer ${
                            tbl.active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {tbl.active ? '啟用中' : '已停用'}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          deleteTable(tbl.id, activeManager);
                          showToast(`已刪除桌位「${tbl.name}」`);
                        }}
                        className="min-h-[38px] rounded-xl bg-red-50 text-red-600 text-xs font-bold hover:bg-red-100 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        移除桌位
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. MEMBER POINTS & MEMBER CENTER */}
          {section === 'members' && (
            <MemberCenterPanel manager={activeManager} onNotify={showToast} />
          )}

          {/* 5. CHECKOUT SETTINGS, TRANSACTIONS & ANALYTICS */}
          {section === 'checkout_reports' && (
            <div className="space-y-5">
              {/* Checkout timing & payment methods */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
                  <h2 className="text-base font-bold text-espresso-900">結帳時機設定</h2>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'pay_first' as const, label: '點餐即先結帳' },
                      { id: 'pay_after' as const, label: '餐後結帳（先出單）' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          updateSettings({ checkoutTiming: opt.id }, activeManager);
                          showToast(`已切換為「${opt.label}」`);
                        }}
                        className={`min-h-[46px] px-3 rounded-2xl border text-xs font-bold cursor-pointer ${
                          db.settings.checkoutTiming === opt.id
                            ? 'bg-espresso-900 border-espresso-900 text-white'
                            : 'bg-cream-50 border-stone-200 text-espresso-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
                  <h2 className="text-base font-bold text-espresso-900">收款方式開關</h2>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'cash', label: '現金收款' },
                        { id: 'card', label: '信用卡' },
                        { id: 'line_pay', label: 'LINE Pay' },
                      ] as const
                    ).map((m) => {
                      const active = db.settings.enabledPayments[m.id];
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            updateSettings(
                              {
                                enabledPayments: {
                                  ...db.settings.enabledPayments,
                                  [m.id]: !active,
                                },
                              },
                              activeManager
                            );
                            showToast(`已更新收款方式設定`);
                          }}
                          className={`min-h-[44px] px-4 rounded-2xl border text-xs font-bold cursor-pointer ${
                            active
                              ? 'bg-amberwarm-600 border-amberwarm-600 text-white'
                              : 'bg-cream-50 border-stone-200 text-espresso-500'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>

              {/* KPI & Daily Report Button */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-espresso-900">今日營運分析報表</h2>
                <button
                  type="button"
                  onClick={async () => {
                    await triggerDailyReportLine(activeManager);
                    showToast('已發送今日打烊日報表至店長 LINE');
                  }}
                  className="min-h-[44px] px-4 rounded-2xl bg-[#06C755] text-white text-xs sm:text-sm font-bold hover:brightness-95 flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  一鍵推播今日打烊日報表（LINE）
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: '實收營業額',
                    value: `NT$${analytics.totalRevenue.toLocaleString()}`,
                    accent: 'text-amberwarm-700',
                  },
                  {
                    label: '有效單數',
                    value: `${analytics.orderCount} 單`,
                    accent: 'text-espresso-900',
                  },
                  {
                    label: '平均客單價',
                    value: `NT$${analytics.avgOrderValue.toLocaleString()}`,
                    accent: 'text-espresso-900',
                  },
                  {
                    label: '作廢退貨',
                    value: `${analytics.voidCount} 筆 ($${analytics.voidAmount})`,
                    accent: 'text-red-600',
                  },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-soft"
                  >
                    <div className="text-xs text-espresso-500 font-semibold">{k.label}</div>
                    <div className={`text-2xl font-extrabold mt-1.5 tabular-nums ${k.accent}`}>
                      {k.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Payment & Top Products */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
                  <h3 className="text-sm font-bold text-espresso-900">付款佔比</h3>
                  {(['cash', 'line_pay', 'card'] as const).map((m) => {
                    const amount = analytics.paymentMap[m];
                    const pct =
                      analytics.totalRevenue > 0
                        ? Math.round((amount / analytics.totalRevenue) * 100)
                        : 0;
                    return (
                      <div key={m} className="space-y-1 text-xs">
                        <div className="flex justify-between font-bold">
                          <span>{PAYMENT_LABELS[m]}</span>
                          <span className="tabular-nums">
                            NT${amount.toLocaleString()} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-cream-100 overflow-hidden">
                          <div
                            className="h-full bg-amberwarm-600 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
                  <h3 className="text-sm font-bold text-espresso-900">熱銷品項排行</h3>
                  {analytics.topProducts.slice(0, 5).map((item, idx) => (
                    <div key={item.name} className="flex justify-between text-xs font-semibold">
                      <span>
                        {idx + 1}. {item.name}
                      </span>
                      <span className="tabular-nums text-espresso-700">
                        {item.qty} 份 · NT${item.revenue}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Transaction History + Void */}
              <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
                <h3 className="text-base font-bold text-espresso-900">交易紀錄與退貨作廢</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200 text-espresso-500">
                        <th className="py-2.5 px-2">單號 / 桌別</th>
                        <th className="py-2.5 px-2">品項</th>
                        <th className="py-2.5 px-2">金額</th>
                        <th className="py-2.5 px-2 text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {db.orders.map((ord) => (
                        <tr key={ord.id} className={ord.status === 'voided' ? 'opacity-50' : ''}>
                          <td className="py-3 px-2 font-bold tabular-nums">
                            #{ord.orderNumber} · {ord.tableNo}
                          </td>
                          <td className="py-3 px-2">
                            {ord.items.map((i) => `${i.productName}×${i.quantity}`).join('、')}
                            {ord.voidReason && (
                              <span className="ml-2 text-red-600 font-bold">
                                (作廢：{ord.voidReason})
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-2 font-bold tabular-nums">NT${ord.total}</td>
                          <td className="py-3 px-2 text-right">
                            {ord.status !== 'voided' && (
                              <button
                                type="button"
                                onClick={() => setVoidTarget(ord)}
                                className="px-3 py-1.5 rounded-xl bg-red-50 text-red-700 font-bold hover:bg-red-100 cursor-pointer"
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
              </section>
            </div>
          )}

          {/* 6. STAFF, AUDIT LOGS, STORE INFO & LINE CONSOLE */}
          {section === 'staff_store' && (
            <div className="space-y-5">
              {/* Store Info */}
              <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
                <h2 className="text-base font-bold text-espresso-900">店家基本資料與收據頁尾</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-espresso-600 mb-1">店名</label>
                    <input
                      type="text"
                      value={db.settings.storeName}
                      onChange={(e) => updateSettings({ storeName: e.target.value }, activeManager)}
                      className="w-full min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-espresso-600 mb-1">聯絡電話</label>
                    <input
                      type="text"
                      value={db.settings.storePhone}
                      onChange={(e) => updateSettings({ storePhone: e.target.value }, activeManager)}
                      className="w-full min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-sm tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-espresso-600 mb-1">門市地址</label>
                    <input
                      type="text"
                      value={db.settings.storeAddress}
                      onChange={(e) =>
                        updateSettings({ storeAddress: e.target.value }, activeManager)
                      }
                      className="w-full min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-espresso-600 mb-1">
                      熱感應收據頁尾訊息
                    </label>
                    <input
                      type="text"
                      value={db.settings.receiptFooter}
                      onChange={(e) =>
                        updateSettings({ receiptFooter: e.target.value }, activeManager)
                      }
                      className="w-full min-h-[42px] px-3 rounded-2xl bg-cream-50 border border-stone-200 text-sm"
                    />
                  </div>
                </div>
              </section>

              {/* Staff Pattern Locks & Audit Logs */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 space-y-4">
                  <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
                    <h3 className="text-sm font-bold text-espresso-900">員工圖形鎖管理</h3>
                    {db.employees.map((emp) => (
                      <div
                        key={emp.id}
                        className="p-3 rounded-2xl bg-cream-50 border border-stone-200/70 flex items-center justify-between"
                      >
                        <div>
                          <div className="text-sm font-bold text-espresso-900">
                            {emp.name} ({emp.role === 'manager' ? '店長' : '店員'})
                          </div>
                          <div className="text-xs text-espresso-500">{emp.title}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingEmpPattern(emp)}
                          className="min-h-[36px] px-3 rounded-xl bg-white border border-stone-200 text-xs font-bold cursor-pointer"
                        >
                          重設圖形鎖
                        </button>
                      </div>
                    ))}
                  </section>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newEmpForm.name.trim() || newEmpForm.pattern.trim().length < 7) {
                        showToast('請輸入姓名並設定至少 4 碼圖形序列（如 1-4-7-8）');
                        return;
                      }
                      createEmployee(newEmpForm, activeManager);
                      setNewEmpForm({ name: '', title: '', role: 'staff', pattern: '' });
                      showToast('已新增員工帳號');
                    }}
                    className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-2.5"
                  >
                    <h3 className="text-sm font-bold text-espresso-900">新增員工</h3>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={newEmpForm.name}
                        onChange={(e) => setNewEmpForm((p) => ({ ...p, name: e.target.value }))}
                        placeholder="姓名"
                        className="min-h-[40px] px-3 rounded-xl bg-cream-50 border border-stone-200 text-xs"
                      />
                      <input
                        type="text"
                        value={newEmpForm.title}
                        onChange={(e) => setNewEmpForm((p) => ({ ...p, title: e.target.value }))}
                        placeholder="職稱"
                        className="min-h-[40px] px-3 rounded-xl bg-cream-50 border border-stone-200 text-xs"
                      />
                      <select
                        value={newEmpForm.role}
                        onChange={(e) =>
                          setNewEmpForm((p) => ({ ...p, role: e.target.value as EmployeeRole }))
                        }
                        className="min-h-[40px] px-3 rounded-xl bg-cream-50 border border-stone-200 text-xs font-bold"
                      >
                        <option value="staff">店員</option>
                        <option value="manager">店長</option>
                      </select>
                      <input
                        type="text"
                        required
                        value={newEmpForm.pattern}
                        onChange={(e) => setNewEmpForm((p) => ({ ...p, pattern: e.target.value }))}
                        placeholder="圖形 (例 1-4-7-8)"
                        className="min-h-[40px] px-3 rounded-xl bg-cream-50 border border-stone-200 text-xs tabular-nums"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full min-h-[40px] rounded-xl bg-espresso-900 text-white text-xs font-bold cursor-pointer"
                    >
                      新增帳號
                    </button>
                  </form>
                </div>

                <section className="lg:col-span-7 rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-3">
                  <h3 className="text-sm font-bold text-espresso-900">操作稽核日誌</h3>
                  <div className="max-h-[400px] overflow-y-auto divide-y divide-stone-100">
                    {db.auditLogs.map((log) => (
                      <div key={log.id} className="py-2.5 flex justify-between gap-2 text-xs">
                        <div>
                          <span className="px-2 py-0.5 rounded bg-cream-200 font-mono text-[10px] font-bold mr-2">
                            {log.action}
                          </span>
                          <span className="font-bold">{log.staffName}</span>
                          <div className="text-espresso-600 mt-0.5">{log.detail}</div>
                        </div>
                        <span className="text-espresso-400 tabular-nums shrink-0">
                          {new Date(log.timestamp).toLocaleTimeString('zh-TW', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* LINE Push Test & Previews */}
              <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-espresso-900">LINE 推播中心</h3>
                    <p className="text-xs text-espresso-500">
                      低庫存品項目前共有 {lowStockProducts.length} 項
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await triggerLowStockLine(activeManager);
                        showToast(res ? '已發送低庫存警報' : '目前無低庫存商品');
                      }}
                      className="min-h-[40px] px-4 rounded-2xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                    >
                      測試低庫存警報
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await triggerDailyReportLine(activeManager);
                        showToast('已發送打烊日報表');
                      }}
                      className="min-h-[40px] px-4 rounded-2xl bg-[#06C755] text-white text-xs font-bold cursor-pointer"
                    >
                      發送打烊日報表
                    </button>
                  </div>
                </div>

                {db.linePreviews.length > 0 && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {db.linePreviews.slice(0, 4).map((pv) => (
                      <LineFlexPreviewCard key={pv.id} preview={pv} />
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </section>
      </main>

      {/* Void Order Modal */}
      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmVoid}
            className="w-full max-w-md rounded-4xl bg-white p-6 shadow-glass border border-stone-200 space-y-4"
          >
            <h3 className="text-lg font-bold text-espresso-900">
              作廢訂單 #{voidTarget.orderNumber}
            </h3>
            <input
              type="text"
              required
              autoFocus
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="輸入作廢 / 退貨原因（必填）"
              className="w-full min-h-[46px] px-4 rounded-2xl bg-cream-50 border border-stone-200 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="min-h-[46px] px-4 rounded-2xl bg-cream-100 text-sm font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-2xl bg-red-600 text-white text-sm font-bold cursor-pointer"
              >
                確認作廢並回補庫存
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Employee Pattern Lock Modal */}
      {editingEmpPattern && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-4xl bg-white p-6 shadow-glass border border-stone-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-espresso-900">
                重設「{editingEmpPattern.name}」的圖形鎖
              </h3>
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
