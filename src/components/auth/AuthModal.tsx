'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, X, Coffee, ArrowLeft, Grid3X3, Hash, UserPlus } from 'lucide-react';
import { PatternLock } from './PatternLock';
import { VirtualNumericKeypad } from '@/components/common/VirtualNumericKeypad';
import { usePos } from '@/lib/store';
import type { Employee } from '@/types/pos';

interface AuthModalProps {
  mode: 'lockscreen' | 'manager-elevate';
  title?: string;
  subtitle?: string;
  onSuccess?: (employee: Employee) => void;
  onCancel?: () => void;
}

export function AuthModal({
  mode,
  title,
  subtitle,
  onSuccess,
  onCancel,
}: AuthModalProps) {
  const {
    db,
    activeStoreId,
    unlockWithPattern,
    unlockWithPin,
    verifyManagerPattern,
    currentEmployee,
  } = usePos();
  const [unlockMethod, setUnlockMethod] = useState<'pattern' | 'pin'>('pattern');
  const [pinDraft, setPinDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const activeEmployees = db.employees.filter((e) => e.active);

  const handlePatternComplete = (pattern: string) => {
    if (mode === 'manager-elevate') {
      const manager = verifyManagerPattern(pattern);
      if (!manager) {
        setError('驗證失敗：圖形路徑不相符');
        return;
      }
      setError(null);
      onSuccess?.(manager);
      return;
    }

    const emp = unlockWithPattern(pattern);
    if (!emp) {
      setError('圖形鎖路徑不相符，請重新繪製');
      return;
    }
    setError(null);
    onSuccess?.(emp);
  };

  const handlePinSubmit = (overridePin?: string) => {
    const code = (overridePin ?? pinDraft).trim();
    if (!code) return;
    const emp = unlockWithPin(code);
    if (!emp) {
      setError('PIN 碼不相符，請重新輸入');
      setPinDraft('');
      return;
    }
    setError(null);
    setPinDraft('');
    onSuccess?.(emp);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-cream-100/85 backdrop-blur-xl overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-4xl bg-white/95 shadow-glass border border-stone-200/80 p-6 sm:p-8 relative my-auto">
        {mode === 'manager-elevate' && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="關閉驗證視窗"
            className="absolute top-5 right-5 w-11 h-11 rounded-full flex items-center justify-center text-espresso-500 hover:bg-cream-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
        {mode === 'manager-elevate' && !onCancel && activeStoreId && (
          <Link
            href={`/${activeStoreId}/pos`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-espresso-500 hover:text-espresso-900 mb-3"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回前台點餐
          </Link>
        )}

        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-14 h-14 rounded-3xl bg-amberwarm-100 text-amberwarm-700 flex items-center justify-center mb-3 shadow-sm">
            {mode === 'manager-elevate' ? (
              <ShieldCheck className="w-7 h-7" />
            ) : (
              <Coffee className="w-7 h-7" />
            )}
          </div>
          {db.settings.storeName && (
            <p className="text-xs font-semibold tracking-wider uppercase text-amberwarm-600 mb-1">
              {db.settings.storeName}
            </p>
          )}
          <h1 id="auth-modal-title" className="text-xl font-bold text-espresso-900">
            {title || (mode === 'manager-elevate' ? '員工雙重驗證' : '員工班別解鎖')}
          </h1>
          <p className="text-sm text-espresso-500 mt-1">
            {subtitle ||
              (currentEmployee
                ? `目前值班：${currentEmployee.name}，驗證新身分即可切換交班`
                : '請繪製九宮格圖形或使用內建數字鍵盤輸入 PIN 碼')}
          </p>
        </div>

        {activeEmployees.length === 0 ? (
          <div className="rounded-3xl bg-cream-50 border border-stone-200 p-5 text-center space-y-3">
            <UserPlus className="w-8 h-8 text-amberwarm-600 mx-auto" />
            <div className="text-sm font-bold text-espresso-900">尚無可用的員工帳號</div>
            <p className="text-xs text-espresso-500">
              請先至店家設定新增店長或門市員工帳號，即可使用圖形鎖與 PIN 碼登入。
            </p>
            {activeStoreId && (
              <Link
                href={`/${activeStoreId}/setting?tab=staff_store`}
                className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-2xl bg-espresso-900 text-white text-xs font-bold"
              >
                前往設定建立員工
              </Link>
            )}
          </div>
        ) : (
          <>
            {mode === 'lockscreen' && (
              <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-cream-100 mb-4">
                <button
                  type="button"
                  onClick={() => {
                    setUnlockMethod('pattern');
                    setError(null);
                  }}
                  className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    unlockMethod === 'pattern'
                      ? 'bg-white text-espresso-900 shadow-xs'
                      : 'text-espresso-500'
                  }`}
                >
                  <Grid3X3 className="w-4 h-4" />
                  圖形鎖解鎖
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnlockMethod('pin');
                    setError(null);
                  }}
                  className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    unlockMethod === 'pin'
                      ? 'bg-white text-espresso-900 shadow-xs'
                      : 'text-espresso-500'
                  }`}
                >
                  <Hash className="w-4 h-4" />
                  PIN 碼輸入
                </button>
              </div>
            )}

            {unlockMethod === 'pattern' || mode === 'manager-elevate' ? (
              <PatternLock onComplete={handlePatternComplete} error={error} />
            ) : (
              <div className="flex justify-center">
                <VirtualNumericKeypad
                  inline
                  value={pinDraft}
                  onChange={setPinDraft}
                  onSubmit={() => handlePinSubmit()}
                  maskInput
                  maxLength={8}
                  title="輸入員工 PIN 碼"
                  submitLabel="確認解鎖打卡"
                />
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 px-4 py-2.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm text-center font-medium"
              >
                {error}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
