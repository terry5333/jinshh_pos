'use client';

import React, { useState } from 'react';
import {
  KeyRound,
  UserCheck,
  Printer,
  Archive,
  MonitorCheck,
  Users,
  Plus,
  Trash2,
  ArrowRight,
  CheckCircle2,
  QrCode,
  Sparkles,
} from 'lucide-react';
import { usePos } from '@/lib/store';
import { PatternLock } from '@/components/auth/PatternLock';
import { NumericInput } from '@/components/common/VirtualNumericKeypad';
import { QrCodeCard } from '@/components/common/QrCodeCard';
import {
  connectThermalPrinter,
  isWebSerialSupported,
} from '@/services/hardwareService';

interface StaffDraft {
  name: string;
  title: string;
  pin: string;
  pattern: string;
  lineUserId: string;
  lineBindCode: string;
}

export function StoreOnboardingWizard() {
  const { activeStore, verifyStoreOnboardingLogin, completeStoreOnboarding } = usePos();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Store Code + Password
  const [storeCode, setStoreCode] = useState(activeStore?.storeCode || '');
  const [storePassword, setStorePassword] = useState('');

  // Step 2: Manager Setup
  const [mgrName, setMgrName] = useState('');
  const [mgrTitle, setMgrTitle] = useState('門市店長');
  const [mgrPin, setMgrPin] = useState('');
  const [mgrPattern, setMgrPattern] = useState('');
  const [mgrLineUserId, setMgrLineUserId] = useState(
    activeStore?.lineConfig.managerLineUserId || ''
  );
  const [mgrBindCode] = useState(
    () => `BIND-MGR-${(activeStore?.id || 'STORE').toUpperCase()}`
  );

  // Step 3: Hardware & KDS (skippable)
  const [kdsEnabled, setKdsEnabled] = useState(true);
  const [printerEnabled, setPrinterEnabled] = useState(false);
  const [printerName, setPrinterName] = useState('尚未連接出單機');
  const [cashDrawerEnabled, setCashDrawerEnabled] = useState(false);

  // Step 4: Staff Setup
  const [staffList, setStaffList] = useState<StaffDraft[]>([]);
  const [editingStaffIdx, setEditingStaffIdx] = useState(0);

  if (!activeStore) return null;

  const oaAddFriendUrl = activeStore.lineConfig.oaBasicId
    ? `https://line.me/R/ti/p/${encodeURIComponent(activeStore.lineConfig.oaBasicId)}`
    : typeof window !== 'undefined' && window.location.hostname === 'localhost'
    ? `${window.location.origin}/${activeStore.id}/liff?tab=member`
    : `https://pos.terry0215.com/${activeStore.id}/liff?tab=member`;

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyStoreOnboardingLogin(activeStore.id, storeCode, storePassword)) {
      setError('店家代碼或開通密碼錯誤，請向總管理員確認');
      return;
    }
    setError(null);
    setStep(2);
  };

  const handleStep2Next = () => {
    if (!mgrName.trim() || mgrPin.length < 4 || mgrPattern.split('-').length < 4) {
      setError('請填入店長姓名、至少 4 碼 PIN 碼，並設定至少 4 點的九宮格圖形鎖');
      return;
    }
    setError(null);
    setStep(3);
  };

  const handlePairPrinter = async () => {
    try {
      const res = await connectThermalPrinter(9600);
      setPrinterEnabled(true);
      setPrinterName(res.label);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '出單機連線失敗，可先略過稍後於設定連結');
    }
  };

  const handleFinishAll = () => {
    completeStoreOnboarding({
      manager: {
        name: mgrName,
        title: mgrTitle,
        pin: mgrPin,
        pattern: mgrPattern,
        lineUserId: mgrLineUserId.trim() || undefined,
        lineBindCode: mgrBindCode,
      },
      staff: staffList
        .filter((s) => s.name.trim().length > 0 && s.pin.trim().length >= 4 && s.pattern.split('-').length >= 4)
        .map((s) => ({
          name: s.name,
          title: s.title,
          pin: s.pin,
          pattern: s.pattern,
          lineUserId: s.lineUserId.trim() || undefined,
          lineBindCode: s.lineBindCode,
        })),
      hardware: {
        kdsEnabled,
        printerEnabled,
        printerName,
        cashDrawerEnabled,
      },
    });
  };

  const currentStaff = staffList[editingStaffIdx];

  return (
    <div className="fixed inset-0 z-50 bg-cream-100/95 backdrop-blur-xl overflow-y-auto p-4 sm:p-6 flex items-center justify-center">
      <div className="w-full max-w-2xl rounded-4xl bg-white shadow-glass border border-stone-200 p-6 sm:p-8 my-auto space-y-6">
        {/* Progress Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amberwarm-700">
              {activeStore.db.settings.storeName} · 首次開站精靈 ({step} / 4)
            </span>
            <h1 className="text-xl font-extrabold text-espresso-900 mt-0.5">
              {step === 1 && '驗證店家代碼與開通密碼'}
              {step === 2 && '設定店長帳號、PIN / 圖形鎖與 LINE 綁定'}
              {step === 3 && '硬體出單機、錢櫃與 KDS 模式（可略過）'}
              {step === 4 && '設定門市所有員工與每日業績推播綁定'}
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4].map((num) => (
              <span
                key={num}
                className={`w-8 h-8 rounded-full text-xs font-extrabold flex items-center justify-center tabular-nums ${
                  step === num
                    ? 'bg-espresso-900 text-white'
                    : step > num
                    ? 'bg-emerald-600 text-white'
                    : 'bg-cream-200 text-espresso-500'
                }`}
              >
                {num}
              </span>
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-700">
            {error}
          </div>
        )}

        {/* STEP 1: Store Code + Password */}
        {step === 1 && (
          <form onSubmit={handleStep1Submit} className="space-y-4">
            <div className="rounded-2xl bg-cream-50 border border-stone-200 p-4 text-xs text-espresso-600 space-y-1">
              <div className="font-bold text-espresso-900 flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-amberwarm-600" />
                請輸入由總控台（Admin）設定的門市代碼與密碼
              </div>
              <p>
                本門市代碼：<span className="font-mono font-bold">{activeStore.storeCode}</span>
                （請向管理員確認首次開通密碼）
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                店家代碼
              </label>
              <input
                type="text"
                value={storeCode}
                onChange={(e) => setStoreCode(e.target.value.toUpperCase())}
                placeholder="例如：JSH01"
                className="w-full min-h-[48px] px-4 rounded-2xl border border-stone-200 bg-white text-sm font-mono font-bold"
              />
            </div>

            <NumericInput
              label="門市開通數字密碼（內建數字鍵盤）"
              value={storePassword}
              onChangeValue={setStorePassword}
              maskInput
              maxLength={12}
              placeholder="點擊開啟優雅數字鍵盤"
            />

            <button
              type="submit"
              className="w-full min-h-[50px] rounded-2xl bg-espresso-900 hover:bg-espresso-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>驗證並設定店長資料</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* STEP 2: Manager Setup + Pattern + LINE Bind QR */}
        {step === 2 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                  店長姓名
                </label>
                <input
                  type="text"
                  value={mgrName}
                  onChange={(e) => setMgrName(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-2xl border border-stone-200 bg-cream-50 text-sm font-bold"
                />
              </div>
              <NumericInput
                label="店長 PIN 碼（至少 4 碼）"
                value={mgrPin}
                onChangeValue={setMgrPin}
                maskInput
                maxLength={8}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <div className="rounded-3xl bg-cream-50 border border-stone-200 p-4 space-y-2">
                <div className="text-xs font-bold text-espresso-900 text-center">
                  設定店長九宮格圖形鎖（目前：{mgrPattern}）
                </div>
                <PatternLock
                  onComplete={(p) => {
                    setMgrPattern(p);
                    setError(null);
                  }}
                />
              </div>

              <div className="rounded-3xl bg-cream-50 border border-stone-200 p-4 space-y-3">
                <div className="text-xs font-bold text-espresso-900 flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-[#06C755]" />
                  店長 LINE 綁定（掃碼加入 OA）
                </div>
                <QrCodeCard
                  url={oaAddFriendUrl}
                  title="店長掃碼綁定 LINE"
                  subtitle={`加入後請於 LINE 傳送「${mgrBindCode}」取得 User ID 接收每日店業績與個人報表`}
                  size={140}
                />
                <input
                  type="text"
                  value={mgrLineUserId}
                  onChange={(e) => setMgrLineUserId(e.target.value)}
                  placeholder="貼上店長 LINE User ID（可稍後補填）"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-stone-200 bg-white text-xs font-mono"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleStep2Next}
              className="w-full min-h-[50px] rounded-2xl bg-espresso-900 hover:bg-espresso-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>下一步：出單機與 KDS 設定</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 3: Printer, Cash Drawer, KDS (Skippable) */}
        {step === 3 && (
          <div className="space-y-4">
            <p className="text-xs text-espresso-500">
              以下出單機、錢櫃與 KDS 皆為選配，日後隨時可至「店家設定」頁面修改或重新連線。
            </p>

            <div className="space-y-3">
              <label className="p-4 rounded-3xl bg-cream-50 border border-stone-200 flex items-center justify-between gap-3 cursor-pointer">
                <div className="flex items-center gap-3">
                  <MonitorCheck className="w-5 h-5 text-amberwarm-600" />
                  <div>
                    <div className="text-sm font-bold text-espresso-900">啟用 KDS 廚房看板模式</div>
                    <div className="text-xs text-espresso-500">
                      結帳／送廚後即時同步至廚房平板看板
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={kdsEnabled}
                  onChange={(e) => setKdsEnabled(e.target.checked)}
                  className="w-5 h-5 accent-amberwarm-600"
                />
              </label>

              <div className="p-4 rounded-3xl bg-cream-50 border border-stone-200 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Printer className="w-5 h-5 text-amberwarm-600" />
                    <div>
                      <div className="text-sm font-bold text-espresso-900">連結熱感應出單機</div>
                      <div className="text-xs text-espresso-500">
                        狀態：{printerName}（支援 WebSerial ESC/POS）
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handlePairPrinter}
                    disabled={!isWebSerialSupported()}
                    className="min-h-[38px] px-3.5 rounded-xl bg-white border border-stone-200 text-xs font-bold text-espresso-900 hover:bg-cream-100 disabled:opacity-45 cursor-pointer"
                  >
                    {isWebSerialSupported() ? '配對出單機' : '使用瀏覽器列印'}
                  </button>
                </div>
              </div>

              <label className="p-4 rounded-3xl bg-cream-50 border border-stone-200 flex items-center justify-between gap-3 cursor-pointer">
                <div className="flex items-center gap-3">
                  <Archive className="w-5 h-5 text-amberwarm-600" />
                  <div>
                    <div className="text-sm font-bold text-espresso-900">啟用連動錢櫃</div>
                    <div className="text-xs text-espresso-500">現金結帳自動彈開電子錢櫃</div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={cashDrawerEnabled}
                  onChange={(e) => setCashDrawerEnabled(e.target.checked)}
                  className="w-5 h-5 accent-amberwarm-600"
                />
              </label>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(4)}
                className="flex-1 min-h-[48px] rounded-2xl bg-cream-200 hover:bg-cream-300 text-espresso-900 text-sm font-bold cursor-pointer"
              >
                先略過，稍後再設定
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="flex-1 min-h-[48px] rounded-2xl bg-espresso-900 hover:bg-espresso-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>下一步：設定員工</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Staff Accounts + Pattern + PIN + LINE Binding */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {staffList.map((st, idx) => (
                  <button
                    key={st.lineBindCode}
                    type="button"
                    onClick={() => setEditingStaffIdx(idx)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold cursor-pointer ${
                      editingStaffIdx === idx
                        ? 'bg-espresso-900 text-white'
                        : 'bg-cream-100 text-espresso-700'
                    }`}
                  >
                    {st.name || `店員 ${idx + 1}`}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const nextIdx = staffList.length + 1;
                  setStaffList((prev) => [
                    ...prev,
                    {
                      name: '',
                      title: '門市夥伴',
                      pin: '',
                      pattern: '',
                      lineUserId: '',
                      lineBindCode: `BIND-EMP${nextIdx}-${activeStore.id.toUpperCase()}`,
                    },
                  ]);
                  setEditingStaffIdx(staffList.length);
                }}
                className="min-h-[38px] px-3 rounded-xl bg-amberwarm-100 text-amberwarm-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                新增一位員工
              </button>
            </div>

                    {staffList.length === 0 ? (
              <div className="rounded-2xl bg-cream-50 border border-dashed border-stone-300 p-5 text-center text-xs text-espresso-500">
                尚未新增其他店員。可點擊右上方「新增一位員工」，或直接點擊下方按鈕完成開通（日後也可於「設定 → 員工與門市」新增）。
              </div>
            ) : currentStaff && (
              <div className="rounded-3xl bg-cream-50 border border-stone-200 p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-espresso-700 mb-1">
                      員工姓名
                    </label>
                    <input
                      type="text"
                      value={currentStaff.name}
                      onChange={(e) =>
                        setStaffList((prev) =>
                          prev.map((s, i) =>
                            i === editingStaffIdx ? { ...s, name: e.target.value } : s
                          )
                        )
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-2xl border border-stone-200 bg-white text-sm font-bold"
                    />
                  </div>
                  <NumericInput
                    label="員工登入 PIN 碼"
                    value={currentStaff.pin}
                    onChangeValue={(v) =>
                      setStaffList((prev) =>
                        prev.map((s, i) =>
                          i === editingStaffIdx ? { ...s, pin: v } : s
                        )
                      )
                    }
                    maskInput
                    maxLength={8}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-white border border-stone-200 p-3 space-y-1.5">
                    <div className="text-xs font-bold text-center text-espresso-800">
                      繪製員工圖形鎖（{currentStaff.pattern}）
                    </div>
                    <PatternLock
                      onComplete={(p) =>
                        setStaffList((prev) =>
                          prev.map((s, i) =>
                            i === editingStaffIdx ? { ...s, pattern: p } : s
                          )
                        )
                      }
                    />
                  </div>

                  <div className="rounded-2xl bg-white border border-stone-200 p-3 space-y-2.5">
                    <div className="text-xs font-bold text-espresso-900 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#06C755]" />
                      員工 LINE 綁定（每日個人 + 店業績推播）
                    </div>
                    <QrCodeCard
                      url={oaAddFriendUrl}
                      title={`${currentStaff.name} LINE 綁定`}
                      subtitle={`掃碼傳送「${currentStaff.lineBindCode}」即可取得 ID`}
                      size={125}
                    />
                    <input
                      type="text"
                      value={currentStaff.lineUserId}
                      onChange={(e) =>
                        setStaffList((prev) =>
                          prev.map((s, i) =>
                            i === editingStaffIdx ? { ...s, lineUserId: e.target.value } : s
                          )
                        )
                      }
                      placeholder="貼上此員工 LINE User ID（選填）"
                      className="w-full min-h-[38px] px-3 rounded-xl border border-stone-200 bg-cream-50 text-xs font-mono"
                    />
                    {staffList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setStaffList((prev) => prev.filter((_, i) => i !== editingStaffIdx));
                          setEditingStaffIdx(0);
                        }}
                        className="text-xs font-bold text-red-600 flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        移除此員工
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleFinishAll}
              className="w-full min-h-[52px] rounded-2xl bg-amberwarm-600 hover:bg-amberwarm-700 text-white text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>完成門市開通並進入 POS 系統</span>
              <Sparkles className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
