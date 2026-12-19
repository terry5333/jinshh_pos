'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, Lock, KeyRound, RotateCcw, X, Coffee, ArrowLeft } from 'lucide-react';
import { PatternLock } from './PatternLock';
import { DEFAULT_PATTERNS, STORE_NAME } from '@/lib/seedData';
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
  const { unlockWithPattern, verifyManagerPattern, resetDemoData, currentEmployee } =
    usePos();
  const [error, setError] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(true);

  const handlePatternComplete = (pattern: string) => {
    if (mode === 'manager-elevate') {
      const manager = verifyManagerPattern(pattern);
      if (!manager) {
        setError('驗證失敗：此操作需要「店長權限」圖形鎖');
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-cream-100/85 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-4xl bg-white/95 shadow-glass border border-stone-200/80 p-6 sm:p-8 relative">
        {mode === 'manager-elevate' && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="關閉店長驗證視窗"
            className="absolute top-5 right-5 w-11 h-11 rounded-full flex items-center justify-center text-espresso-500 hover:bg-cream-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
        {mode === 'manager-elevate' && !onCancel && (
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-espresso-500 hover:text-espresso-900 mb-3"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回前台點餐
          </Link>
        )}

        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-3xl bg-amberwarm-100 text-amberwarm-700 flex items-center justify-center mb-3 shadow-sm">
            {mode === 'manager-elevate' ? (
              <ShieldCheck className="w-7 h-7" />
            ) : (
              <Coffee className="w-7 h-7" />
            )}
          </div>
          <p className="text-xs font-semibold tracking-wider uppercase text-amberwarm-600 mb-1">
            {STORE_NAME}
          </p>
          <h1 id="auth-modal-title" className="text-xl font-bold text-espresso-900">
            {title || (mode === 'manager-elevate' ? '店長權限雙重驗證' : '員工班別圖形解鎖')}
          </h1>
          <p className="text-sm text-espresso-500 mt-1">
            {subtitle ||
              (mode === 'manager-elevate'
                ? '此敏感操作須記錄店長稽核軌跡，請繪製店長圖形鎖'
                : currentEmployee
                ? `目前值班：${currentEmployee.name}，繪製新圖形即可切換交班`
                : '請沿著九宮格節點滑動（至少連接 4 個點）')}
          </p>
        </div>

        <PatternLock onComplete={handlePatternComplete} error={error} />

        {error && (
          <div
            role="alert"
            className="mt-4 px-4 py-2.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm text-center font-medium"
          >
            {error}
          </div>
        )}

        {/* Testing guide & demo reset */}
        <div className="mt-5 pt-4 border-t border-stone-200/70">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowHint((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-espresso-500 hover:text-espresso-900 py-2 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {showHint ? '隱藏測試圖形提示' : '顯示測試圖形提示'}
            </button>

            {mode === 'lockscreen' && (
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amberwarm-700 hover:text-amberwarm-600 py-2 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重置測試資料
              </button>
            )}
          </div>

          {showHint && (
            <div className="mt-2 rounded-2xl bg-cream-100 p-3.5 text-xs text-espresso-700 space-y-2">
              {mode === 'lockscreen' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-espresso-500" />
                    店員（林小晴 · 點餐/結帳）
                  </span>
                  <button
                    type="button"
                    onClick={() => handlePatternComplete(DEFAULT_PATTERNS.staff)}
                    className="px-2.5 py-1 rounded-xl bg-white border border-stone-200 font-mono font-semibold text-espresso-900 hover:bg-amberwarm-50 cursor-pointer tabular-nums"
                  >
                    {DEFAULT_PATTERNS.staff}
                  </button>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-amberwarm-600" />
                  店長（陳柏宇 · 全權限/作廢/後台）
                </span>
                <button
                  type="button"
                  onClick={() => handlePatternComplete(DEFAULT_PATTERNS.manager)}
                  className="px-2.5 py-1 rounded-xl bg-white border border-amberwarm-200 font-mono font-semibold text-amberwarm-700 hover:bg-amberwarm-50 cursor-pointer tabular-nums"
                >
                  {DEFAULT_PATTERNS.manager}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
