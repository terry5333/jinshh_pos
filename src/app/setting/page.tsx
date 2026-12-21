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
import { printToIp } from '@/services/ipPrinter';
import { TableQrDialog } from '@/components/setting/TableQrDialog';
import { LineFlexPreviewCard } from '@/components/line/LineFlexPreviewCard';
import { MenuManagerPanel } from '@/components/setting/MenuManagerPanel';
import { MemberCenterPanel } from '@/components/setting/MemberCenterPanel';
import { StoreExperiencePanel } from '@/components/setting/StoreExperiencePanel';
import { NumericInput } from '@/components/common/VirtualNumericKeypad';
import { hashPattern } from '@/lib/crypto';
import {
  connectThermalPrinter,
  hasConnectedSerialPrinter,
  isWebSerialSupported,
  triggerCashDrawerPulse,
} from '@/services/hardwareService';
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
    activeStoreId,
    activeStore,
    hydrated,
    currentEmployee,
    lowStockProducts,
    updateSettings,
    upsertTable,
    deleteTable,
    voidOrder,
    updateEmployeePattern,
    updateEmployeeDetails,
    createEmployee,
    triggerDailyReportLine,
    triggerLowStockLine,
  } = usePos();

  const [section, setSection] = useState<SettingSection>('menu');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [pinDraftEmp, setPinDraftEmp] = useState<{ id: string; name: string; pin: string } | null>(
    null
  );

  // Quick Note input
  const [newQuickNote, setNewQuickNote] = useState('');
  // Table input
  const [newTableForm, setNewTableForm] = useState({ name: '', seats: 4 });
  const [tableQrId, setTableQrId] = useState<string | null>(null);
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
    currentEmployee ??
    (db.employees.length === 0 && activeStore
      ? {
          id: 'store-bootstrap',
          name: '門市初始化管理員',
          title: 'Setup',
          role: 'manager' as const,
          patternHash: '',
          active: true,
        }
      : null);

  const qrBaseUrl = useMemo(() => {
    const liffId = activeStore?.lineConfig.liffId || process.env.NEXT_PUBLIC_LIFF_ID;
    if (liffId) return `https://liff.line.me/${liffId}`;
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/${activeStoreId}/liff`;
    }
    return `https://pos.terry0215.com/${activeStoreId}/liff`;
  }, [activeStore?.lineConfig.liffId, activeStoreId]);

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

  if (!activeStore) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-cream-100 p-6 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-espresso-900">尚未建立任何門市</h1>
        <p className="text-sm text-espresso-500">請先前往總控台建立門市資料。</p>
        <Link
          href="/admin"
          className="min-h-[44px] px-5 rounded-2xl bg-espresso-900 text-white text-sm font-bold inline-flex items-center"
        >
          前往總控台
        </Link>
      </div>
    );
  }

  if (!activeManager) {
    return (
      <div className="min-h-dvh bg-cream-100">
        <TopNav />
        <AuthModal
          mode="lockscreen"
          title="員工驗證進入設定中心"
          subtitle="繪製任一員工圖形鎖即可進入設定菜單、桌位、會員點數與系統參數"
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
                  值班人員：{activeManager.name}（全權限）
                </div>
              </div>
              <Link
                href={`/${activeStoreId}/pos`}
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
                    <NumericInput
                      label="KDS 逾時提醒 (分鐘)"
                      value={db.settings.kdsWarnMinutes}
                      onChangeValue={(v) =>
                        updateSettings(
                          { kdsWarnMinutes: Math.max(1, Number(v) || 5) },
                          activeManager
                        )
                      }
                      maxLength={3}
                    />
                    <NumericInput
                      label="外帶預估時間 (分鐘)"
                      value={db.settings.takeoutPrepMinutes}
                      onChangeValue={(v) =>
                        updateSettings(
                          { takeoutPrepMinutes: Math.max(1, Number(v) || 10) },
                          activeManager
                        )
                      }
                      maxLength={3}
                    />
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

              {/* Hardware: Printer, Cash Drawer & KDS Toggle (Editable Anytime) */}
              <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-4">
                <div>
                  <h2 className="text-base font-bold text-espresso-900">
                    出單機・錢櫃・KDS 設備選配（開站後隨時可調整）
                  </h2>
                  <p className="text-xs text-espresso-500 mt-0.5">
                    開啟後自動整合 WebSerial ESC/POS 熱感應出單與現金結帳彈開錢櫃
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="p-3.5 rounded-2xl bg-cream-50 border border-stone-200 flex items-center justify-between gap-2 cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-espresso-900">KDS 廚房看板</div>
                      <div className="text-[11px] text-espresso-500">顯示廚房即時製作畫面</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={db.settings.kdsEnabled !== false}
                      onChange={(e) => {
                        updateSettings({ kdsEnabled: e.target.checked }, activeManager);
                        showToast(`KDS 模式已${e.target.checked ? '開啟' : '關閉'}`);
                      }}
                      className="w-5 h-5 accent-amberwarm-600"
                    />
                  </label>

                  <div className="p-3.5 rounded-2xl bg-cream-50 border border-stone-200 space-y-2">
                    <div className="font-bold text-sm">IP 網路出單機（RAW TCP）</div>
                    <div className="flex flex-wrap gap-2">
                      <input aria-label="出單機 IP" placeholder="192.168.1.100" value={db.settings.printerIp || ''}
                        onChange={(e) => updateSettings({ printerIp: e.target.value.trim() }, activeManager)} className="min-h-[40px] flex-1 min-w-[140px] rounded-xl border px-3 text-sm" />
                      <input aria-label="連接埠" type="number" min={1} max={65535} value={db.settings.printerPort || 9100}
                        onChange={(e) => updateSettings({ printerPort: Number(e.target.value) || 9100 }, activeManager)} className="w-24 rounded-xl border px-3 text-sm" />
                      <button type="button" disabled={!db.settings.printerIp} onClick={async () => {
                        try { await printToIp(db.settings.printerIp || '', db.settings.printerPort || 9100, db.settings.storeName); showToast('測試單已送至出單機'); }
                        catch (error) { showToast(error instanceof Error ? error.message : '測試出單失敗'); }
                      }} className="rounded-xl bg-espresso-900 text-white px-3 text-xs font-bold disabled:opacity-40">測試列印</button>
                    </div>
                    <p className="text-xs text-espresso-500">由執行 Next.js 的主機連線至出單機。需支援 RAW ESC/POS。</p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-cream-50 border border-stone-200 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-espresso-900 truncate">
                        出單機：{hasConnectedSerialPrinter() ? '已連線' : db.settings.printerName || '未配對'}
                      </div>
                      <div className="text-[11px] text-espresso-500">WebSerial / 熱感應列印</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!isWebSerialSupported()) {
                          updateSettings({ printerEnabled: !db.settings.printerEnabled }, activeManager);
                          showToast('此裝置不支援 WebSerial，已切換瀏覽器熱感應列印設定');
                          return;
                        }
                        try {
                          const res = await connectThermalPrinter(9600);
                          updateSettings(
                            { printerEnabled: true, printerName: res.label },
                            activeManager
                          );
                          showToast(`出單機配對成功：${res.label}`);
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : '出單機連線取消');
                        }
                      }}
                      className="min-h-[34px] px-3 rounded-xl bg-white border border-stone-200 text-xs font-bold cursor-pointer shrink-0"
                    >
                      配對
                    </button>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-cream-50 border border-stone-200 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-espresso-900">連動錢櫃</div>
                      <div className="text-[11px] text-espresso-500">現金結帳自動彈開</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await triggerCashDrawerPulse();
                          showToast(res.message);
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg bg-white border border-stone-200 text-[11px] font-bold cursor-pointer"
                      >
                        測試
                      </button>
                      <input
                        type="checkbox"
                        checked={Boolean(db.settings.cashDrawerEnabled)}
                        onChange={(e) => {
                          updateSettings({ cashDrawerEnabled: e.target.checked }, activeManager);
                          showToast(`連動錢櫃已${e.target.checked ? '開啟' : '關閉'}`);
                        }}
                        className="w-5 h-5 accent-amberwarm-600 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* LINE Rich Menu LIFF URLs & QR Codes */}
              <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft space-y-4">
                <div>
                  <h2 className="text-base font-bold text-espresso-900">
                    LINE 圖文選單（Rich Menu）專用連結與 QR Code
                  </h2>
                  <p className="text-xs text-espresso-500 mt-0.5">
                    將下方兩個 LIFF 連結設定至 LINE 官方帳號圖文選單，顧客點擊會自動帶入 User ID 並先引導註冊會員
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <QrCodeCard
                    title="圖文選單按鈕 1：外帶點餐"
                    subtitle="自動帶入 LINE User ID → 註冊後直接外帶點餐"
                    url={`${qrBaseUrl}?tab=order&type=takeout`}
                    size={150}
                  />
                  <QrCodeCard
                    title="圖文選單按鈕 2：會員中心"
                    subtitle="自動帶入 LINE User ID → 查看點數與兌換商品"
                    url={`${qrBaseUrl}?tab=member`}
                    size={150}
                  />
                </div>
              </section>
            </div>
          )}

          {/* 3. DINING TABLES MANAGEMENT */}
          {section === 'tables' && (
            <div className="space-y-5">
              <section className="rounded-3xl bg-white border border-stone-200/80 p-5 shadow-soft flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-espresso-900">桌邊掃碼點餐</h2>
                  <p className="text-xs text-espresso-500 mt-1">啟用後，顧客可掃描各桌 QR Code 直接送出內用訂單。</p>
                </div>
                <label className="flex items-center gap-2 text-sm font-bold text-espresso-700">
                  <input type="checkbox" checked={db.settings.qrOrderingEnabled}
                    onChange={(e) => {
                      updateSettings({ qrOrderingEnabled: e.target.checked }, activeManager);
                      showToast(`桌邊掃碼點餐已${e.target.checked ? '啟用' : '暫停'}`);
                    }} className="w-5 h-5 accent-amberwarm-600" />
                  {db.settings.qrOrderingEnabled ? '接單中' : '已暫停'}
                </label>
              </section>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newTableForm.name.trim()) return;
                  if (db.tables.some((t) => t.name.trim() === newTableForm.name.trim())) {
                    showToast('桌位名稱已存在，請使用不同桌號');
                    return;
                  }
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
                <div className="w-36">
                  <NumericInput
                    label="座位數"
                    value={newTableForm.seats}
                    onChangeValue={(v) =>
                      setNewTableForm((p) => ({ ...p, seats: Number(v) || 2 }))
                    }
                    maxLength={2}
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

                      <button type="button" disabled={!tbl.active} onClick={() => setTableQrId(tbl.id)}
                        className="min-h-[40px] rounded-xl bg-espresso-900 text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40">
                        <QrCode size={16} /> 桌邊點餐 QR Code
                      </button>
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
              {tableQrId && (() => {
                const table = db.tables.find((t) => t.id === tableQrId && t.active);
                return table ? <TableQrDialog table={table} storeId={activeStoreId}
                  storeName={db.settings.storeName}
                  baseUrl={`${window.location.origin}/${encodeURIComponent(activeStoreId)}/liff`}
                  onClose={() => setTableQrId(null)} /> : null;
              })()}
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
              <StoreExperiencePanel manager={activeManager} onNotify={showToast} />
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
                    <h3 className="text-sm font-bold text-espresso-900">員工圖形鎖、PIN 碼與 LINE 業績推播綁定</h3>
                    {db.employees.map((emp) => (
                      <div
                        key={emp.id}
                        className="p-3 rounded-2xl bg-cream-50 border border-stone-200/70 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-espresso-900">
                              {emp.name} ({emp.role === 'manager' ? '店長' : '店員'})
                            </div>
                            <div className="text-xs text-espresso-500">{emp.title}</div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPinDraftEmp({ id: emp.id, name: emp.name, pin: '' })
                              }
                              className="min-h-[34px] px-2.5 rounded-xl bg-white border border-stone-200 text-xs font-bold cursor-pointer"
                            >
                              改 PIN
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingEmpPattern(emp)}
                              className="min-h-[34px] px-2.5 rounded-xl bg-white border border-stone-200 text-xs font-bold cursor-pointer"
                            >
                              重設圖形
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={emp.lineUserId || ''}
                          onChange={(e) =>
                            updateEmployeeDetails(emp.id, { lineUserId: e.target.value.trim() })
                          }
                          placeholder={`LINE User ID（推播代碼：${emp.lineBindCode || emp.id}）`}
                          className="w-full min-h-[36px] px-3 rounded-xl bg-white border border-stone-200 text-[11px] font-mono"
                        />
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

      {/* Employee PIN Modal */}
      {pinDraftEmp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-4xl bg-white p-6 shadow-glass border border-stone-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-espresso-900">
                設定「{pinDraftEmp.name}」的 PIN 碼
              </h3>
              <button
                type="button"
                onClick={() => setPinDraftEmp(null)}
                className="w-9 h-9 rounded-full bg-cream-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <NumericInput
              label="新 PIN 碼（至少 4 碼）"
              value={pinDraftEmp.pin}
              onChangeValue={(v) => setPinDraftEmp((p) => (p ? { ...p, pin: v } : p))}
              maskInput
              maxLength={8}
            />
            <button
              type="button"
              onClick={() => {
                if (pinDraftEmp.pin.length < 4) {
                  showToast('PIN 碼至少需要 4 碼數字');
                  return;
                }
                updateEmployeeDetails(pinDraftEmp.id, {
                  pinHash: hashPattern(pinDraftEmp.pin),
                });
                showToast(`已更新「${pinDraftEmp.name}」PIN 碼`);
                setPinDraftEmp(null);
              }}
              className="w-full min-h-[44px] rounded-2xl bg-espresso-900 text-white text-sm font-bold cursor-pointer"
            >
              儲存 PIN 碼
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
