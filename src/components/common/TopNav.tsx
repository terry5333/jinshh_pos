'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Coffee,
  ChefHat,
  BarChart3,
  Smartphone,
  AlertTriangle,
  Lock,
  RefreshCw,
  Wifi,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { usePos } from '@/lib/store';
import { STORE_NAME } from '@/lib/seedData';

interface TopNavProps {
  onOpenShiftSwitch?: () => void;
}

export function TopNav({ onOpenShiftSwitch }: TopNavProps) {
  const pathname = usePathname();
  const { currentEmployee, lockSystem, lowStockProducts, syncMode } = usePos();

  const navItems = [
    { href: '/', label: '前台點餐', icon: Coffee },
    { href: '/kds', label: '廚房 KDS', icon: ChefHat },
    { href: '/admin', label: '營運後台', icon: BarChart3 },
    { href: '/liff', label: 'LIFF 線上點', icon: Smartphone },
  ];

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
                {STORE_NAME}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-espresso-500">
                <Wifi className="w-3 h-3 text-emerald-600" />
                <span>
                  {syncMode === 'firebase'
                    ? 'Firebase 即時同步中'
                    : '多視窗即時同步 (Local Demo)'}
                </span>
              </div>
            </div>
          </Link>

          {lowStockProducts.length > 0 && (
            <Link
              href="/admin?tab=inventory"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors min-h-[36px]"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">{lowStockProducts.length} 項低庫存</span>
            </Link>
          )}
        </div>

        {/* Route Switcher */}
        <nav aria-label="主導覽列" className="flex items-center gap-1.5 bg-cream-200/70 p-1 rounded-2xl">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-espresso-900 shadow-sm'
                    : 'text-espresso-500 hover:text-espresso-900 hover:bg-white/50'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="hidden md:inline">{item.label}</span>
              </Link>
            );
          })}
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
                  <span className="hidden sm:inline">切換交班</span>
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
