'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Plus,
  ExternalLink,
  MessageSquare,
  LayoutGrid,
  UtensilsCrossed,
  Sliders,
  CheckCircle2,
  Copy,
  Sparkles,
  KeyRound,
  RefreshCw,
  MonitorCheck,
  Printer,
  Archive,
} from 'lucide-react';
import { usePos } from '@/lib/store';
import { FloorplanEditor } from '@/components/admin/FloorplanEditor';
import { MenuManagerPanel } from '@/components/setting/MenuManagerPanel';
import { NumericInput } from '@/components/common/VirtualNumericKeypad';
import type { Employee } from '@/types/pos';

type AdminTab = 'overview' | 'line_oa' | 'floorplan' | 'menu' | 'features';

export default function SuperAdminPage() {
  const {
    stores,
    activeStoreId,
    activeStore,
    setActiveStoreId,
    createStoreTenant,
    updateStoreMeta,
    updateStoreLineConfig,
    updateStoreFloorplan,
    updateSettings,
    currentEmployee,
  } = usePos();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newStoreForm, setNewStoreForm] = useState({
    id: '',
    storeName: '',
    storeCode: '',
    password: '',
    copyDefaultMenu: true,
  });

  const [lineDraft, setLineDraft] = useState({
    channelId: '',
    channelSecret: '',
    channelAccessToken: '',
    liffId: '',
    oaBasicId: '',
    managerLineUserId: '',
  });
  const [richMenuBusy, setRichMenuBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [metaDraft, setMetaDraft] = useState({
    storeCode: '',
    password: '',
  });

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    if (!activeStore) return;
    setLineDraft({
      channelId: activeStore.lineConfig.channelId || '',
      channelSecret: activeStore.lineConfig.channelSecret || '',
      channelAccessToken: activeStore.lineConfig.channelAccessToken || '',
      liffId: activeStore.lineConfig.liffId || '',
      oaBasicId: activeStore.lineConfig.oaBasicId || '',
      managerLineUserId: activeStore.lineConfig.managerLineUserId || '',
    });
    setMetaDraft({
      storeCode: activeStore.storeCode,
      password: activeStore.storePasswordHint || '1234',
    });
  }, [activeStore]);

  const adminActor: Employee = currentEmployee ??
    activeStore?.db.employees[0] ?? {
      id: 'super-admin',
      name: '平台系統管理員',
      title: 'Super Admin',
      role: 'manager',
      patternHash: '',
      active: true,
    };

  const handleCreateStore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStoreForm.storeName.trim()) {
      notify('請輸入新店家名稱');
      return;
    }
    const created = createStoreTenant({
      id: newStoreForm.id.trim() || `store-${stores.length + 1}`,
      storeName: newStoreForm.storeName,
      storeCode: newStoreForm.storeCode || `ST0${stores.length + 1}`,
      password: newStoreForm.password || '1234',
      copyDefaultMenu: newStoreForm.copyDefaultMenu,
    });
    setActiveStoreId(created.id);
    setShowCreateModal(false);
    setNewStoreForm({
      id: '',
      storeName: '',
      storeCode: '',
      password: '',
      copyDefaultMenu: true,
    });
    notify(`已建立新店家「${created.db.settings.storeName}」(/${created.id}/pos)`);
  };

  const handleDeployRichMenu = async () => {
    if (!activeStore) return;
    setRichMenuBusy(true);
    try {
      updateStoreLineConfig(activeStore.id, lineDraft);
      const res = await fetch('/api/line/richmenu/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeId: activeStore.id,
          storeName: activeStore.db.settings.storeName,
          lineConfig: lineDraft,
          origin: window.location.origin,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        mode?: string;
        preBindRichMenuId?: string;
        postBindRichMenuId?: string;
        error?: string;
      };
      if (!res.ok) {
        notify(`Rich Menu 部署失敗：${data.error || '未知錯誤'}`);
        return;
      }
      updateStoreLineConfig(activeStore.id, {
        ...lineDraft,
        preBindRichMenuId: data.preBindRichMenuId,
        postBindRichMenuId: data.postBindRichMenuId,
        richMenuSyncedAt: Date.now(),
      });
      notify(
        data.mode === 'live'
          ? '已透過 LINE Messaging API 建立並部署雙組圖文選單！'
          : '已產生 Mock 圖文選單組（加入真實 Token 後點擊可同步至 LINE OA）'
      );
    } catch (err) {
      notify(`部署失敗：${err instanceof Error ? err.message : '網路錯誤'}`);
    } finally {
      setRichMenuBusy(false);
    }
  };

  const copyText = (txt: string, label: string) => {
    navigator.clipboard?.writeText(txt);
    notify(`已複製${label}`);
  };

  if (!activeStore) return null;
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://pos.terry0215.com';

  return (
    <div className="min-h-dvh bg-cream-100 text-espresso-900">
      {/* Admin Header */}
      <header className="sticky top-0 z-30 glass-panel border-b border-stone-200/80 px-4 sm:px-6 py-3">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-espresso-900 text-white flex items-center justify-center shadow-sm">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-espresso-900">
                WarmPOS 多門市總控台（Super Admin）
              </h1>
              <p className="text-xs text-espresso-500">
                管理所有加盟與自營門市 · 建檔 LINE OA · 拉桌位平面圖 · 菜單與設備選配
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="min-h-[42px] px-4 rounded-2xl bg-amberwarm-600 hover:bg-amberwarm-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              新建店家
            </button>
            <Link
              href={`/${activeStore.id}/pos`}
              className="min-h-[42px] px-4 rounded-2xl bg-espresso-900 hover:bg-espresso-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5"
            >
              <span>開啟此店 POS</span>
              <ExternalLink className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Sidebar: Store Roster */}
        <aside className="lg:col-span-3 space-y-3">
          <div className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-soft space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-espresso-500 uppercase tracking-wider">
                已建立店家（{stores.length}）
              </span>
            </div>

            <div className="space-y-2">
              {stores.map((st) => {
                const selected = st.id === activeStore.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setActiveStoreId(st.id)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                      selected
                        ? 'bg-espresso-900 text-white border-espresso-900 shadow-sm'
                        : 'bg-cream-50 hover:bg-cream-100 text-espresso-900 border-stone-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold truncate">
                        {st.db.settings.storeName}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          st.onboardingCompleted
                            ? selected
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : 'bg-emerald-50 text-emerald-700'
                            : selected
                            ? 'bg-amber-400/20 text-amber-200'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {st.onboardingCompleted ? '已開站' : '待首次設定'}
                      </span>
                    </div>
                    <div
                      className={`mt-1 text-[11px] font-mono ${
                        selected ? 'text-cream-200' : 'text-espresso-500'
                      }`}
                    >
                      /{st.id}/pos · 代碼 {st.storeCode}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Main Content */}
        <section className="lg:col-span-9 space-y-5">
          {/* Sub-navigation Tabs */}
          <div className="flex flex-wrap gap-1.5 bg-white/80 p-1.5 rounded-3xl border border-stone-200/80 shadow-soft">
            {[
              { id: 'overview' as const, label: '店家網址與帳號', icon: KeyRound },
              { id: 'line_oa' as const, label: 'LINE OA 與圖文選單', icon: MessageSquare },
              { id: 'floorplan' as const, label: '拉桌位圖設計', icon: LayoutGrid },
              { id: 'menu' as const, label: '店家菜單建檔', icon: UtensilsCrossed },
              { id: 'features' as const, label: '功能模組開關', icon: Sliders },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[42px] px-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    active
                      ? 'bg-espresso-900 text-white shadow-sm'
                      : 'text-espresso-600 hover:bg-cream-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: Overview & Access */}
          {tab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-3xl bg-white border border-stone-200/80 p-5 space-y-4 shadow-soft">
                <h2 className="text-base font-bold text-espresso-900">
                  門市獨立網址（支援 pos.terry0215/{activeStore.id}/...）
                </h2>
                <div className="space-y-2.5">
                  {[
                    { label: 'POS 收銀主畫面', path: `/${activeStore.id}/pos` },
                    { label: 'KDS 廚房看板', path: `/${activeStore.id}/kds` },
                    { label: '店家設定頁', path: `/${activeStore.id}/setting` },
                    { label: 'LINE 顧客外帶點餐', path: `/${activeStore.id}/liff?tab=order` },
                    { label: 'LINE 會員中心綁定', path: `/${activeStore.id}/liff?tab=member` },
                  ].map((item) => (
                    <div
                      key={item.path}
                      className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-cream-50 border border-stone-200/80"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-espresso-900">{item.label}</div>
                        <div className="text-[11px] font-mono text-espresso-500 truncate">
                          {origin}
                          {item.path}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyText(`${origin}${item.path}`, item.label)}
                          className="w-9 h-9 rounded-xl bg-white border border-stone-200 text-espresso-700 hover:bg-cream-100 flex items-center justify-center cursor-pointer"
                          aria-label={`複製 ${item.label}`}
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <Link
                          href={item.path}
                          className="w-9 h-9 rounded-xl bg-espresso-900 text-white flex items-center justify-center"
                          aria-label={`前往 ${item.label}`}
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl bg-white border border-stone-200/80 p-5 space-y-4 shadow-soft">
                <h2 className="text-base font-bold text-espresso-900">
                  首次進入 POS 驗證碼與開站設定
                </h2>
                <p className="text-xs text-espresso-500">
                  店家第一次進入 <code className="font-mono">/{activeStore.id}/pos</code>{' '}
                  時，需輸入下列店家代碼與數字密碼，接著依序建立店長、出單機/KDS 與店員資料。
                </p>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                      店家代碼（Store Code）
                    </label>
                    <input
                      type="text"
                      value={metaDraft.storeCode}
                      onChange={(e) =>
                        setMetaDraft((p) => ({ ...p, storeCode: e.target.value.toUpperCase() }))
                      }
                      className="w-full min-h-[46px] px-3.5 rounded-2xl border border-stone-200 bg-cream-50 text-sm font-mono font-bold text-espresso-900"
                    />
                  </div>

                  <NumericInput
                    label="店家首次開通數字密碼"
                    value={metaDraft.password}
                    onChangeValue={(v) => setMetaDraft((p) => ({ ...p, password: v }))}
                    maxLength={12}
                    title="設定開通密碼"
                  />

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        updateStoreMeta(activeStore.id, {
                          storeCode: metaDraft.storeCode,
                          password: metaDraft.password,
                        });
                        notify('已儲存店家代碼與密碼');
                      }}
                      className="min-h-[44px] px-4 rounded-2xl bg-espresso-900 text-white text-xs font-bold cursor-pointer"
                    >
                      更新代碼與密碼
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        updateStoreMeta(activeStore.id, {
                          onboardingCompleted: !activeStore.onboardingCompleted,
                        });
                        notify(
                          activeStore.onboardingCompleted
                            ? '已重設為待開站模式（下次開啟 POS 將顯示導引精靈）'
                            : '已標記為完成開站'
                        );
                      }}
                      className="min-h-[44px] px-4 rounded-2xl bg-cream-100 hover:bg-cream-200 text-espresso-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {activeStore.onboardingCompleted
                        ? '重新觸發首次開站精靈'
                        : '標記為已開站'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LINE OA & Rich Menu */}
          {tab === 'line_oa' && (
            <div className="rounded-3xl bg-white border border-stone-200/80 p-5 sm:p-6 space-y-5 shadow-soft">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-espresso-900">
                    綁定門市 LINE OA 憑證 & 自動部署雙圖文選單
                  </h2>
                  <p className="text-xs text-espresso-500 mt-1">
                    填寫後系統可自動建立「加入會員（單鍵）」與「外帶點餐 ｜ 會員中心（雙鍵）」圖文選單，並在顧客綁定後即時切換。
                  </p>
                </div>

                <button
                  type="button"
                  disabled={richMenuBusy}
                  onClick={handleDeployRichMenu}
                  className="min-h-[44px] px-4 rounded-2xl bg-[#06C755] hover:opacity-90 disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  {richMenuBusy ? '部署圖文選單中...' : '一鍵建立並部署 LINE 圖文選單'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <NumericInput
                  label="Messaging API Channel ID"
                  value={lineDraft.channelId}
                  onChangeValue={(v) => setLineDraft((p) => ({ ...p, channelId: v }))}
                  placeholder="例如：2013297575"
                  maxLength={20}
                />
                <div>
                  <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                    Messaging API Channel Secret
                  </label>
                  <input
                    type="text"
                    value={lineDraft.channelSecret}
                    onChange={(e) =>
                      setLineDraft((p) => ({ ...p, channelSecret: e.target.value }))
                    }
                    placeholder="填入 LINE Messaging API Channel Secret"
                    className="w-full min-h-[46px] px-3.5 rounded-2xl border border-stone-200 bg-white text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                    LIFF ID
                  </label>
                  <input
                    type="text"
                    value={lineDraft.liffId}
                    onChange={(e) =>
                      setLineDraft((p) => ({ ...p, liffId: e.target.value }))
                    }
                    placeholder="例如：2013297665-QsCWKIfI"
                    className="w-full min-h-[46px] px-3.5 rounded-2xl border border-stone-200 bg-white text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                    預設店長 LINE User ID
                  </label>
                  <input
                    type="text"
                    value={lineDraft.managerLineUserId}
                    onChange={(e) =>
                      setLineDraft((p) => ({ ...p, managerLineUserId: e.target.value }))
                    }
                    placeholder="例如：U4eb19e77081da176374f8548c893ba08"
                    className="w-full min-h-[46px] px-3.5 rounded-2xl border border-stone-200 bg-white text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                  Channel Access Token (選填：若有填 Secret 也可由系統自動簽發)
                </label>
                <input
                  type="text"
                  value={lineDraft.channelAccessToken}
                  onChange={(e) =>
                    setLineDraft((p) => ({ ...p, channelAccessToken: e.target.value }))
                  }
                  placeholder="可留空，或貼上長期 Channel Access Token"
                  className="w-full min-h-[46px] px-3.5 rounded-2xl border border-stone-200 bg-white text-xs font-mono"
                />
              </div>

              <div className="rounded-2xl bg-cream-50 border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-espresso-900">圖文選單狀態</div>
                  <div className="text-espresso-500 font-mono">
                    綁定前選單（加入會員）：
                    {activeStore.lineConfig.preBindRichMenuId || '尚未建立'}
                  </div>
                  <div className="text-espresso-500 font-mono">
                    綁定後選單（外帶點餐 ｜ 會員中心）：
                    {activeStore.lineConfig.postBindRichMenuId || '尚未建立'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateStoreLineConfig(activeStore.id, lineDraft);
                    notify('已儲存門市 LINE OA 設定');
                  }}
                  className="min-h-[42px] px-5 rounded-2xl bg-espresso-900 text-white text-xs font-bold cursor-pointer"
                >
                  儲存 LINE OA 設定
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: Drag Floorplan */}
          {tab === 'floorplan' && (
            <div className="rounded-3xl bg-white border border-stone-200/80 p-5 sm:p-6 shadow-soft">
              <FloorplanEditor
                tables={activeStore.db.tables}
                onSave={(nextTables) => {
                  updateStoreFloorplan(nextTables, adminActor);
                  notify(`已儲存「${activeStore.db.settings.storeName}」桌位平面圖`);
                }}
              />
            </div>
          )}

          {/* TAB 4: Menu Builder */}
          {tab === 'menu' && (
            <div className="rounded-3xl bg-white border border-stone-200/80 p-5 sm:p-6 shadow-soft">
              <MenuManagerPanel manager={adminActor} onNotify={notify} />
            </div>
          )}

          {/* TAB 5: Optional Hardware & Feature Toggles */}
          {tab === 'features' && (
            <div className="rounded-3xl bg-white border border-stone-200/80 p-5 sm:p-6 space-y-4 shadow-soft">
              <h2 className="text-base font-bold text-espresso-900">
                門市所需功能與硬體選配（KDS / 出單機 / 錢櫃）
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="p-4 rounded-3xl bg-cream-50 border border-stone-200 flex flex-col justify-between gap-3 cursor-pointer">
                  <div className="flex items-start justify-between">
                    <MonitorCheck className="w-6 h-6 text-amberwarm-600" />
                    <input
                      type="checkbox"
                      checked={activeStore.db.settings.kdsEnabled !== false}
                      onChange={(e) => {
                        updateSettings({ kdsEnabled: e.target.checked }, adminActor);
                        notify(`KDS 廚房看板已${e.target.checked ? '開啟' : '關閉'}`);
                      }}
                      className="w-5 h-5 accent-amberwarm-600"
                    />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-espresso-900">KDS 廚房顯示看板</div>
                    <p className="text-xs text-espresso-500 mt-0.5">
                      開啟後導覽列顯示「KDS 廚房」分頁，支援同步製作狀態與逾時提醒。
                    </p>
                  </div>
                </label>

                <label className="p-4 rounded-3xl bg-cream-50 border border-stone-200 flex flex-col justify-between gap-3 cursor-pointer">
                  <div className="flex items-start justify-between">
                    <Printer className="w-6 h-6 text-amberwarm-600" />
                    <input
                      type="checkbox"
                      checked={Boolean(activeStore.db.settings.printerEnabled)}
                      onChange={(e) => {
                        updateSettings({ printerEnabled: e.target.checked }, adminActor);
                        notify(`熱感應出單機已${e.target.checked ? '啟用' : '停用'}`);
                      }}
                      className="w-5 h-5 accent-amberwarm-600"
                    />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-espresso-900">實體熱感應出單機</div>
                    <p className="text-xs text-espresso-500 mt-0.5">
                      選配功能。支援 WebSerial ESC/POS 直連，未配對時自動使用瀏覽器預覽列印。
                    </p>
                  </div>
                </label>

                <label className="p-4 rounded-3xl bg-cream-50 border border-stone-200 flex flex-col justify-between gap-3 cursor-pointer">
                  <div className="flex items-start justify-between">
                    <Archive className="w-6 h-6 text-amberwarm-600" />
                    <input
                      type="checkbox"
                      checked={Boolean(activeStore.db.settings.cashDrawerEnabled)}
                      onChange={(e) => {
                        updateSettings({ cashDrawerEnabled: e.target.checked }, adminActor);
                        notify(`連動錢櫃已${e.target.checked ? '啟用' : '停用'}`);
                      }}
                      className="w-5 h-5 accent-amberwarm-600"
                    />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-espresso-900">POS 連動電子錢櫃</div>
                    <p className="text-xs text-espresso-500 mt-0.5">
                      選配功能。現金結帳完成後自動透過出單機 RJ11 訊號彈開錢櫃。
                    </p>
                  </div>
                </label>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Create New Store Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateStore}
            className="w-full max-w-md rounded-4xl bg-white p-6 space-y-4 shadow-glass border border-stone-200"
          >
            <h2 className="text-lg font-extrabold text-espresso-900">新增合作店家</h2>
            <div>
              <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                網址代碼 ID（英文小寫/數字）
              </label>
              <input
                type="text"
                value={newStoreForm.id}
                onChange={(e) => setNewStoreForm((p) => ({ ...p, id: e.target.value }))}
                placeholder="例如：taipei01（網址將是 /taipei01/pos）"
                className="w-full min-h-[44px] px-3.5 rounded-2xl border border-stone-200 bg-cream-50 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                店家名稱
              </label>
              <input
                type="text"
                required
                value={newStoreForm.storeName}
                onChange={(e) =>
                  setNewStoreForm((p) => ({ ...p, storeName: e.target.value }))
                }
                placeholder="例如：台北大安概念店"
                className="w-full min-h-[44px] px-3.5 rounded-2xl border border-stone-200 bg-cream-50 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                  首次開通代碼
                </label>
                <input
                  type="text"
                  value={newStoreForm.storeCode}
                  onChange={(e) =>
                    setNewStoreForm((p) => ({
                      ...p,
                      storeCode: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="例如：TP01"
                  className="w-full min-h-[44px] px-3.5 rounded-2xl border border-stone-200 bg-cream-50 text-sm font-mono"
                />
              </div>
              <NumericInput
                label="首次開通密碼"
                value={newStoreForm.password}
                onChangeValue={(v) => setNewStoreForm((p) => ({ ...p, password: v }))}
                placeholder="預設 1234"
                maxLength={12}
              />
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-cream-50 border border-stone-200 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={newStoreForm.copyDefaultMenu}
                onChange={(e) =>
                  setNewStoreForm((p) => ({ ...p, copyDefaultMenu: e.target.checked }))
                }
                className="w-4 h-4 accent-amberwarm-600"
              />
              複製標準範本菜單與 10 桌預設平面圖（可於建立後修改）
            </label>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="flex-1 min-h-[44px] rounded-2xl bg-cream-100 text-espresso-800 text-sm font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-2xl bg-espresso-900 text-white text-sm font-bold cursor-pointer"
              >
                建立店家
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-espresso-900 text-white text-sm font-semibold shadow-glass flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}
    </div>
  );
}
