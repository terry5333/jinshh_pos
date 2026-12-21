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
  Trash2,
  Store,
} from 'lucide-react';
import { usePos } from '@/lib/store';
import { FloorplanEditor } from '@/components/admin/FloorplanEditor';
import { StoreOperationsOverview } from '@/components/admin/StoreOperationsOverview';
import { RichMenuEditor } from '@/components/admin/RichMenuEditor';
import { MenuManagerPanel } from '@/components/setting/MenuManagerPanel';
import { NumericInput } from '@/components/common/VirtualNumericKeypad';
import type { Employee } from '@/types/pos';

type AdminTab = 'overview' | 'line_oa' | 'floorplan' | 'menu' | 'features';

export default function SuperAdminPage() {
  const {
    stores,
    activeStoreId,
    activeStore,
    hydrated,
    syncMode,
    syncError,
    syncAllLocalStoresToRemote,
    setActiveStoreId,
    createStoreTenant,
    deleteStoreTenant,
    updateStoreMeta,
    updateStoreLineConfig,
    updateStoreFloorplan,
    updateSettings,
    currentEmployee,
  } = usePos();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [newStoreForm, setNewStoreForm] = useState({
    id: '',
    storeName: '',
    storeCode: '',
    password: '',
  });

  const [lineDraft, setLineDraft] = useState({
    channelId: '',
    channelSecret: '',
    channelAccessToken: '',
    liffId: '',
    oaBasicId: '',
    managerLineUserId: '',
    preBindRichMenuJson: '',
    postBindRichMenuJson: '',
    preBindImageDataUrl: '',
    postBindImageDataUrl: '',
  });
  const [richMenuBusy, setRichMenuBusy] = useState(false);
  const [testLinkUid, setTestLinkUid] = useState('');
  const [testLinkBusy, setTestLinkBusy] = useState(false);
  const [lineDiagResult, setLineDiagResult] = useState<{
    ok: boolean;
    message: string;
    detail?: {
      defaultRichMenuId?: string | null;
      userRichMenuId?: string | null;
      userProfileName?: string;
      richMenus?: Array<{ richMenuId: string; name: string; chatBarText: string }>;
    };
  } | null>(null);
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
      preBindRichMenuJson: activeStore.lineConfig.preBindRichMenuJson || '',
      postBindRichMenuJson: activeStore.lineConfig.postBindRichMenuJson || '',
      preBindImageDataUrl: activeStore.lineConfig.preBindImageDataUrl || '',
      postBindImageDataUrl: activeStore.lineConfig.postBindImageDataUrl || '',
    });
    setMetaDraft({
      storeCode: activeStore.storeCode,
      password: activeStore.storePasswordHint || '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStore?.id]);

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
    });
    setActiveStoreId(created.id);
    setShowCreateModal(false);
    setNewStoreForm({
      id: '',
      storeName: '',
      storeCode: '',
      password: '',
    });
    notify(`已建立新店家「${created.db.settings.storeName}」(/${created.id}/pos)`);
  };

  const origin =
    typeof window !== 'undefined' && window.location.hostname === 'localhost'
      ? window.location.origin
      : 'https://pos.terry0215.com';

  const effectiveLiffId = lineDraft.liffId.trim();
  const liffOrderUrl = activeStore
    ? effectiveLiffId
      ? `https://liff.line.me/${effectiveLiffId}?storeId=${encodeURIComponent(activeStore.id)}&tab=order`
      : `${origin}/${encodeURIComponent(activeStore.id)}/liff?tab=order`
    : '';
  const liffMemberUrl = activeStore
    ? effectiveLiffId
      ? `https://liff.line.me/${effectiveLiffId}?storeId=${encodeURIComponent(activeStore.id)}&tab=member`
      : `${origin}/${encodeURIComponent(activeStore.id)}/liff?tab=member`
    : '';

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
          origin,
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
        const msg = `Rich Menu 部署失敗：${data.error || '未知錯誤'}`;
        setLineDiagResult({ ok: false, message: msg });
        notify(msg);
        return;
      }
      updateStoreLineConfig(activeStore.id, {
        ...lineDraft,
        preBindRichMenuId: data.preBindRichMenuId,
        postBindRichMenuId: data.postBindRichMenuId,
        richMenuSyncedAt: Date.now(),
      });
      const okMsg =
        data.mode === 'live'
          ? `已部署至 LINE OA！綁定前 ID：${data.preBindRichMenuId}｜綁定後 ID：${data.postBindRichMenuId}`
          : '目前為 Mock 模式（未填入真實 LINE Token / Secret），僅產生模擬 ID。';
      setLineDiagResult({ ok: data.mode === 'live', message: okMsg });
      notify(okMsg);
    } catch (err) {
      const msg = `部署失敗：${err instanceof Error ? err.message : '網路錯誤'}`;
      setLineDiagResult({ ok: false, message: msg });
      notify(msg);
    } finally {
      setRichMenuBusy(false);
    }
  };

  const copyText = (txt: string, label: string) => {
    navigator.clipboard?.writeText(txt);
    notify(`已複製${label}`);
  };

  const handleTestRichMenuLink = async (
    action: 'inspect' | 'link_post' | 'link_pre' | 'unlink'
  ) => {
    if (!activeStore) return;
    const uid = (testLinkUid || lineDraft.managerLineUserId).trim();
    if (action !== 'inspect' && !uid) {
      setLineDiagResult({ ok: false, message: '請先填入要測試的 LINE User ID' });
      notify('請先填入要測試的 LINE User ID');
      return;
    }
    setTestLinkBusy(true);
    try {
      const res = await fetch('/api/line/richmenu/test-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          lineUserId: uid,
          lineConfig: {
            ...activeStore.lineConfig,
            ...lineDraft,
          },
        }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
        status?: {
          defaultRichMenuId?: string | null;
          userRichMenuId?: string | null;
          userProfileName?: string;
          richMenus?: Array<{ richMenuId: string; name: string; chatBarText: string }>;
        };
      };
      if (!res.ok) {
        const errMsg = data.error || '圖文選單測試切換失敗';
        setLineDiagResult({ ok: false, message: errMsg });
        notify(errMsg);
        return;
      }
      setLineDiagResult({
        ok: true,
        message: data.message || '操作成功',
        detail: data.status,
      });
      notify(data.message || '操作成功');
    } catch (err) {
      const msg = `測試失敗：${err instanceof Error ? err.message : '網路錯誤'}`;
      setLineDiagResult({ ok: false, message: msg });
      notify(msg);
    } finally {
      setTestLinkBusy(false);
    }
  };

  if (!hydrated) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-cream-100 text-espresso-500 text-sm">
        載入總控台中...
      </div>
    );
  }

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
                管理所有加盟與自營門市 · 建檔 LINE OA 與圖文選單 · 拉桌位平面圖 · 菜單與設備選配
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {syncMode === 'firebase' && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await syncAllLocalStoresToRemote();
                    notify('已將本機所有門市同步上傳至 Firestore 雲端！');
                  } catch (err) {
                    notify(`雲端同步失敗：${err instanceof Error ? err.message : '未知錯誤'}`);
                  }
                }}
                className={`min-h-[42px] px-3.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
                  syncError
                    ? 'bg-red-50 border-red-300 text-red-700'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {syncError ? '雲端同步失敗（重試）' : '同步雲端資料'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="min-h-[42px] px-4 rounded-2xl bg-amberwarm-600 hover:bg-amberwarm-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              新建店家
            </button>
            {activeStore && (
              <Link
                href={`/${activeStore.id}/pos`}
                className="min-h-[42px] px-4 rounded-2xl bg-espresso-900 hover:bg-espresso-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5"
              >
                <span>開啟此店 POS</span>
                <ExternalLink className="w-4 h-4" />
              </Link>
            )}
          </div>
        </div>
      </header>

      {syncError && (
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 pt-4">
          <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800 font-semibold flex items-center justify-between gap-2">
            <span>Firebase 雲端同步異常：{syncError}</span>
          </div>
        </div>
      )}

      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <StoreOperationsOverview stores={stores} />
        {/* Left Sidebar: Store Roster */}
        <aside className="lg:col-span-3 space-y-3">
          <div className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-soft space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-espresso-500 uppercase tracking-wider">
                已建立店家（{stores.length}）
              </span>
            </div>

            {stores.length === 0 ? (
              <div className="rounded-2xl bg-cream-50 border border-dashed border-stone-300 p-5 text-center space-y-2">
                <Store className="w-7 h-7 text-espresso-400 mx-auto" />
                <div className="text-xs font-bold text-espresso-700">目前尚無任何店家</div>
                <p className="text-[11px] text-espresso-500">
                  所有預設資料已移除，請點擊上方「新建店家」建立第一間門市。
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {stores.map((st) => {
                  const selected = st.id === activeStore?.id;
                  const confirming = confirmDeleteId === st.id;
                  return (
                    <div
                      key={st.id}
                      className={`rounded-2xl border transition-all ${
                        selected
                          ? 'bg-espresso-900 text-white border-espresso-900 shadow-sm'
                          : 'bg-cream-50 hover:bg-cream-100 text-espresso-900 border-stone-200'
                      }`}
                    >
                      <div className="p-3.5 flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveStoreId(st.id)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold truncate">
                              {st.db.settings.storeName || st.id}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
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

                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteId(confirming ? null : st.id)
                          }
                          aria-label={`刪除店家 ${st.db.settings.storeName}`}
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                            selected
                              ? 'hover:bg-white/15 text-cream-200 hover:text-red-300'
                              : 'hover:bg-red-50 text-espresso-400 hover:text-red-600'
                          }`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {confirming && (
                        <div className="px-3.5 pb-3.5 pt-2 border-t border-white/15 flex items-center justify-between gap-2 text-[11px]">
                          <span className={selected ? 'text-amber-200' : 'text-red-700 font-bold'}>
                            確定永久刪除此店家？
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 rounded-lg bg-white/15 text-xs font-bold cursor-pointer"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteStoreTenant(st.id);
                                setConfirmDeleteId(null);
                                notify(`已刪除店家「${st.db.settings.storeName || st.id}」`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                            >
                              確認刪除
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Main Content */}
        <section className="lg:col-span-9 space-y-5">
          {!activeStore ? (
            <div className="rounded-4xl bg-white border border-stone-200/80 p-8 sm:p-12 text-center shadow-soft space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-amberwarm-100 text-amberwarm-700 flex items-center justify-center mx-auto">
                <Building2 className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-extrabold text-espresso-900">
                建立您的第一間門市，開始使用 WarmPOS
              </h2>
              <p className="text-sm text-espresso-500 max-w-lg mx-auto leading-relaxed">
                系統目前為乾淨空白狀態（無預設菜單、無預設員工、無預設會員與店家）。建立門市後，可自訂 LINE OA 圖文選單 JSON、拖曳桌位圖並建檔菜單。
              </p>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="min-h-[48px] px-6 rounded-2xl bg-espresso-900 hover:bg-espresso-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                立即建立第一間店家
              </button>
            </div>
          ) : (
            <>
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
                      門市獨立網址（/{activeStore.id}/...）
                    </h2>
                    <div className="space-y-2.5">
                      {[
                        { label: 'POS 收銀主畫面', path: `/${activeStore.id}/pos` },
                        { label: 'KDS 廚房看板', path: `/${activeStore.id}/kds` },
                        { label: '店家設定頁', path: `/${activeStore.id}/setting` },
                        { label: 'LINE 顧客外帶點餐', path: `/${activeStore.id}/liff?tab=order` },
                        { label: 'LINE 會員中心綁定', path: `/${activeStore.id}/liff?tab=member` },
                        { label: 'LINE Login Callback / LIFF Endpoint URL', path: '/liff' },
                        { label: 'LINE Messaging Webhook URL', path: '/api/line/webhook' },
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

              {/* TAB 2: LINE OA & Custom Rich Menu Designer */}
              {tab === 'line_oa' && (
                <div className="rounded-3xl bg-white border border-stone-200/80 p-5 sm:p-6 space-y-6 shadow-soft">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-espresso-900">
                        綁定門市 LINE OA 憑證 & 自訂雙圖文選單（含 JSON 編輯）
                      </h2>
                      <p className="text-xs text-espresso-500 mt-1">
                        填寫 LINE Channel 憑證並自訂「綁定前」與「綁定後」圖文選單版型與 JSON，點擊右側按鈕即可一鍵建立並上傳圖檔至 LINE。
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={richMenuBusy}
                      onClick={handleDeployRichMenu}
                      className="min-h-[44px] px-4 rounded-2xl bg-[#06C755] hover:opacity-90 disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer shadow-sm"
                    >
                      <Sparkles className="w-4 h-4" />
                      {richMenuBusy ? '部署圖文選單中...' : '儲存並部署至 LINE 圖文選單'}
                    </button>
                  </div>

                  {/* Quick Copy LINE Developers URLs */}
                  <div className="rounded-2xl bg-cream-50 border border-stone-200/90 p-4 space-y-2.5">
                    <div className="text-xs font-extrabold text-espresso-900">
                      LINE Developers Console 對應網址（一鍵複製）
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {[
                        {
                          label: 'LINE Login Callback URL',
                          hint: '貼至 LINE Login → Callback URL',
                          url: `${origin}/liff`,
                        },
                        {
                          label: 'LIFF Endpoint URL',
                          hint: '貼至 LINE Login → LIFF → Endpoint URL',
                          url: `${origin}/liff`,
                        },
                        {
                          label: 'Messaging API Webhook URL',
                          hint: '貼至 Messaging API → Webhook URL',
                          url: `${origin}/api/line/webhook`,
                        },
                      ].map((entry) => (
                        <div
                          key={entry.label}
                          className="p-3 rounded-xl bg-white border border-stone-200 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-espresso-900">
                              {entry.label}
                            </div>
                            <div className="text-[10px] text-espresso-400">{entry.hint}</div>
                            <div className="text-[11px] font-mono text-amberwarm-700 truncate mt-0.5">
                              {entry.url}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText(entry.url, entry.label)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-cream-100 hover:bg-cream-200 text-espresso-900 text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                            aria-label={`複製 ${entry.label}`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                            複製
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <NumericInput
                      label="Messaging API Channel ID"
                      value={lineDraft.channelId}
                      onChangeValue={(v) => setLineDraft((p) => ({ ...p, channelId: v }))}
                      placeholder="輸入 LINE Channel ID"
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
                        placeholder="例如：2013297665-xxxxxxxx"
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
                        placeholder="填入店長 LINE User ID (U 開頭)"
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

                  {/* Interactive Visual + JSON Rich Menu Editor */}
                  <RichMenuEditor
                    storeName={activeStore.db.settings.storeName}
                    liffOrderUrl={liffOrderUrl}
                    liffMemberUrl={liffMemberUrl}
                    preBindJson={lineDraft.preBindRichMenuJson}
                    postBindJson={lineDraft.postBindRichMenuJson}
                    preBindImage={lineDraft.preBindImageDataUrl}
                    postBindImage={lineDraft.postBindImageDataUrl}
                    onChange={(patch) => setLineDraft((p) => ({ ...p, ...patch }))}
                    onNotify={notify}
                  />

                  <div className="rounded-2xl bg-cream-50 border border-stone-200 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-espresso-900">已部署圖文選單 ID 狀態</div>
                        <div className="text-espresso-500 font-mono">
                          綁定前選單：
                          {activeStore.lineConfig.preBindRichMenuId || '尚未建立'}
                        </div>
                        <div className="text-espresso-500 font-mono">
                          綁定後選單：
                          {activeStore.lineConfig.postBindRichMenuId || '尚未建立'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          updateStoreLineConfig(activeStore.id, lineDraft);
                          notify('已儲存門市 LINE OA 與圖文選單設定');
                        }}
                        className="min-h-[42px] px-5 rounded-2xl bg-espresso-900 text-white text-xs font-bold cursor-pointer"
                      >
                        儲存 LINE OA 與 JSON 設定
                      </button>
                    </div>

                    <div className="pt-3 border-t border-stone-200/80 space-y-2.5">
                      <div className="text-xs font-bold text-espresso-900">
                        指定帳號測試切換／還原圖文選單（若綁定後選單沒切換，可在此立即測試 LINE 回應）
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={testLinkUid}
                          onChange={(e) => setTestLinkUid(e.target.value)}
                          placeholder={
                            lineDraft.managerLineUserId
                              ? `留空預設使用店長 UID (${lineDraft.managerLineUserId})`
                              : '貼上顧客或自己的 LINE User ID (U 開頭)'
                          }
                          className="flex-1 min-w-[220px] min-h-[40px] px-3 rounded-xl border border-stone-200 bg-white text-xs font-mono"
                        />
                        <button
                          type="button"
                          disabled={testLinkBusy}
                          onClick={() => void handleTestRichMenuLink('inspect')}
                          className="min-h-[40px] px-3.5 rounded-xl bg-espresso-900 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          查詢 LINE 目前選單狀態
                        </button>
                        <button
                          type="button"
                          disabled={testLinkBusy}
                          onClick={() => void handleTestRichMenuLink('link_post')}
                          className="min-h-[40px] px-3.5 rounded-xl bg-amberwarm-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          測試切換為「綁定後」
                        </button>
                        <button
                          type="button"
                          disabled={testLinkBusy}
                          onClick={() => void handleTestRichMenuLink('link_pre')}
                          className="min-h-[40px] px-3.5 rounded-xl bg-white border border-stone-200 text-espresso-900 text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          測試切換為「綁定前」
                        </button>
                        <button
                          type="button"
                          disabled={testLinkBusy}
                          onClick={() => void handleTestRichMenuLink('unlink')}
                          className="min-h-[40px] px-3.5 rounded-xl bg-stone-200 text-espresso-900 text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          重設為預設選單
                        </button>
                      </div>

                      {lineDiagResult && (
                        <div
                          className={`rounded-xl p-3 text-xs space-y-1.5 border ${
                            lineDiagResult.ok
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : 'bg-red-50 border-red-200 text-red-800'
                          }`}
                        >
                          <div className="font-bold leading-relaxed">{lineDiagResult.message}</div>
                          {lineDiagResult.detail?.richMenus && lineDiagResult.detail.richMenus.length > 0 && (
                            <div className="pt-1 border-t border-black/10 space-y-0.5 font-mono text-[11px]">
                              <div className="font-sans font-bold opacity-80">
                                LINE 官方帳號現有 Rich Menu 清單：
                              </div>
                              {lineDiagResult.detail.richMenus.map((rm) => (
                                <div key={rm.richMenuId} className="truncate">
                                  • {rm.richMenuId} | {rm.name} ({rm.chatBarText})
                                  {rm.richMenuId === lineDiagResult.detail?.defaultRichMenuId
                                    ? ' [預設]'
                                    : ''}
                                  {rm.richMenuId === lineDiagResult.detail?.userRichMenuId
                                    ? ' [該帳號目前顯示]'
                                    : ''}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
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
            </>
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
            <h2 className="text-lg font-extrabold text-espresso-900">新增合作店家（空白建檔）</h2>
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
                placeholder="請輸入店家正式名稱"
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
                  placeholder="例如：ST01"
                  className="w-full min-h-[44px] px-3.5 rounded-2xl border border-stone-200 bg-cream-50 text-sm font-mono"
                />
              </div>
              <NumericInput
                label="首次開通密碼"
                value={newStoreForm.password}
                onChangeValue={(v) => setNewStoreForm((p) => ({ ...p, password: v }))}
                placeholder="設定開通密碼"
                maxLength={12}
              />
            </div>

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
