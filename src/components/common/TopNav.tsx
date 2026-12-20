'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Coffee,
  ChefHat,
  Settings,
  AlertTriangle,
  Lock,
  RefreshCw,
  Wifi,
  ShieldCheck,
  UserCheck,
  QrCode,
} from 'lucide-react';
import { usePos } from '@/lib/store';

interface TopNavProps {
  onOpenShiftSwitch?: () => void;
  onOpenQrModal?: () => void;
}

export function TopNav({ onOpenShiftSwitch, onOpenQrModal }: TopNavProps) {
  const pathname = usePathname();
  const { db, currentEmployee, lockSystem, lowStockProducts, syncMode } = usePos();

  return (
    <header className="sticky top-0 z-30 glass-panel border-b border-stone-200/70 px-3 sm:px-5 py-2.5">
      <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
        {/* Brand + Sync Pill */}
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-amberwarm-600 rounded-2xl pr-2"
          >
            <div className="w-10 h-10 rounded-2xl bg-espresso-900 text-cream-50 flex items-center justify-center shadow-sm">
              <Coffee className="w-5 h-5" />
            </div>
            <div className="hidden sm:block">
              <div className="text-sm font-bold text-espresso-900 leading-tight">
                {db.settings.storeName}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-espresso-500">
                <Wifi className="w-3 h-3 text-emerald-600" />
                <span>
                  {syncMode === 'firebase'
                    ? 'Firebase 即時同步中'
                    : '多視窗即時同步'}
                </span>
              </div>
            </div>
          </Link>

          {lowStockProducts.length > 0 && (
            <Link
              href="/setting?tab=menu"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors min-h-[36px]"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">{lowStockProducts.length} 項低庫存</span>
            </Link>
          )}
        </div>

        {/* Minimal Primary Navigation: POS, KDS, QR Ordering, /setting */}
        <nav aria-label="主導覽列" className="flex items-center gap-1.5 bg-cream-200/70 p-1 rounded-2xl">
          <Link
            href="/"
            className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              pathname === '/'
                ? 'bg-white text-espresso-900 shadow-sm'
                : 'text-espresso-500 hover:text-espresso-900 hover:bg-white/50'
            }`}
          >
            <Coffee className="w-4 h-4 shrink-0" />
            <span>POS 收銀</span>
          </Link>

          <Link
            href="/kds"
            className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              pathname === '/kds'
                ? 'bg-white text-espresso-900 shadow-sm'
                : 'text-espresso-500 hover:text-espresso-900 hover:bg-white/50'
            }`}
          >
            <ChefHat className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">廚房 KDS</span>
          </Link>

          {onOpenQrModal ? (
            <button
              type="button"
              onClick={onOpenQrModal}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold text-espresso-600 hover:text-espresso-900 hover:bg-white/60 transition-all cursor-pointer"
            >
              <QrCode className="w-4 h-4 shrink-0 text-amberwarm-700" />
              <span className="hidden md:inline">掃碼點餐</span>
            </button>
          ) : (
            <Link
              href="/liff"
              className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                pathname === '/liff'
                  ? 'bg-white text-espresso-900 shadow-sm'
                  : 'text-espresso-500 hover:text-espresso-900 hover:bg-white/50'
              }`}
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">掃碼點餐</span>
            </Link>
          )}

          <Link
            href="/setting"
            className={`inline-flex items-center gap-1.5 px-3 sm:px-4 min-h-[40px] rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              pathname === '/setting' || pathname === '/admin'
                ? 'bg-espresso-900 text-white shadow-sm'
                : 'bg-amberwarm-100/80 text-amberwarm-700 hover:bg-amberwarm-100'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>設定</span>
          </Link>
        </nav>

        {/* Employee Shift Controls */}
        <div className="flex items-center gap-2">
          {currentEmployee ? (
            <>
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-white border border-stone-200/80">
                {currentEmployee.role === 'manager' ? (
                  <ShieldCheck className="w-4 h-4 text-amberwarm-600" />
                ) : (
                  <UserCheck className="w-4 h-4 text-espresso-500" />
                )}
                <div className="text-xs leading-tight">
                  <span className="font-bold text-espresso-900">{currentEmployee.name}</span>
                  <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-cream-200 text-[10px] font-semibold text-espresso-700">
                    {currentEmployee.role === 'manager' ? '店長' : '店員'}
                  </span>
                </div>
              </div>

              {onOpenShiftSwitch && (
                <button
                  type="button"
                  onClick={onOpenShiftSwitch}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-2xl bg-white border border-stone-200 text-xs font-semibold text-espresso-700 hover:bg-cream-200 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">換班</span>
                </button>
              )}

              <button
                type="button"
                onClick={lockSystem}
                aria-label="鎖定 POS 系統"
                className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] px-3 rounded-2xl bg-espresso-900 text-white text-xs font-semibold hover:bg-espresso-700 transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" />
              </button>
            </>
          ) : (
            onOpenShiftSwitch && (
              <button
                type="button"
                onClick={onOpenShiftSwitch}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-2xl bg-amberwarm-600 text-white text-xs font-semibold hover:bg-amberwarm-700 transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                圖形鎖登入
              </button>
            )
          )}
        </div>
      </div>
    </header>
  );
}
