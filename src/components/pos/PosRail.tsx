'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BarChart3, Building2, ChefHat, ClipboardList, Clock, LayoutGrid, PackageOpen, Settings, Smartphone, Wrench, X } from 'lucide-react';
import styles from './pos-workspace.module.css';
import { TopNav } from '@/components/common/TopNav';

export function PosRail({ storeId, storeName, active, onTables, onHeld, onOrders, onLine, onReports, onShifts, kdsEnabled, lineCount = 0, onlineAccepting, onToggleOnline, onSwitchEmployee }: {
  storeId: string; storeName: string; active: string; onTables: () => void; onHeld: () => void;
  onOrders: () => void; onLine: () => void; onReports: () => void; onShifts: () => void; kdsEnabled: boolean; lineCount?: number;
  onlineAccepting: boolean; onToggleOnline: () => void; onSwitchEmployee: () => void;
}) {
  const [now, setNow] = useState<Date | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  useEffect(() => {
    const update = () => setNow(new Date());
    update(); const timer = window.setInterval(update, 30000);
    return () => window.clearInterval(timer);
  }, []);
  const tools = [
    { label: '暫存訂單', icon: PackageOpen, action: onHeld },
    { label: `線上訂單${lineCount ? ` (${lineCount})` : ''}`, icon: Smartphone, action: onLine },
    { label: '開班收班', icon: Clock, action: onShifts },
    { label: '營業報表', icon: BarChart3, action: onReports },
  ];
  return <aside className={styles.rail}>
    <div className={styles.railClock}><span>{now ? now.toLocaleDateString('zh-TW', { month: '2-digit', day: '2-digit' }) : '門市'}</span><strong>{now ? now.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—'}</strong></div>
    <nav aria-label="POS 功能" className={styles.railNav}>
      <button type="button" onClick={onTables} className={active === 'tables' ? styles.railActive : ''}><LayoutGrid size={23} /><span>點餐收單</span></button>
      <button type="button" onClick={onOrders} className={active === 'orders' || active === 'line' ? styles.railActive : ''}><ClipboardList size={23} /><span>交易記錄</span></button>
      <button type="button" onClick={() => setToolsOpen(true)} aria-expanded={toolsOpen} className={active === 'reports' || active === 'shifts' ? styles.railActive : ''}><Wrench size={23} /><span>工具箱</span></button>
    </nav>
    <div className={styles.railStore}>{storeName}</div>
    {toolsOpen && <div className="fixed inset-0 z-[80] bg-espresso-900/40 flex items-center justify-center p-4" onClick={() => setToolsOpen(false)}>
      <section role="dialog" aria-modal="true" aria-label="工具箱" className="w-full max-w-lg rounded-3xl bg-cream-50 p-5 shadow-glass" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between mb-4"><h2 className="text-xl font-extrabold">工具箱</h2><button type="button" aria-label="關閉工具箱" onClick={() => setToolsOpen(false)} className="p-2"><X size={20} /></button></header>
        <div className="grid grid-cols-2 gap-3">
          {tools.map(({ label, icon: Icon, action }) => <button type="button" key={label} onClick={() => { setToolsOpen(false); action(); }} className="rounded-2xl bg-white border border-stone-200 p-4 text-left font-bold flex items-center gap-3"><Icon size={20} className="text-amberwarm-700" />{label}</button>)}
          {kdsEnabled && <Link onClick={() => setToolsOpen(false)} href={`/${encodeURIComponent(storeId)}/kds`} className="rounded-2xl bg-white border border-stone-200 p-4 font-bold flex items-center gap-3"><ChefHat size={20} />廚房 KDS</Link>}
          <Link onClick={() => setToolsOpen(false)} href={`/${encodeURIComponent(storeId)}/setting`} className="rounded-2xl bg-white border border-stone-200 p-4 font-bold flex items-center gap-3"><Settings size={20} />門市設定</Link>
          <Link onClick={() => setToolsOpen(false)} href={`/${encodeURIComponent(storeId)}/setting?tab=staff_store`} className="rounded-2xl bg-white border border-stone-200 p-4 font-bold">顧客點餐設定</Link>
          <Link onClick={() => setToolsOpen(false)} href="/admin" className="rounded-2xl bg-white border border-stone-200 p-4 font-bold flex items-center gap-3"><Building2 size={20} />總後台</Link>
          <Link onClick={() => setToolsOpen(false)} href={`/${encodeURIComponent(storeId)}/liff?tab=order`} target="_blank" className="rounded-2xl bg-white border border-stone-200 p-4 font-bold">顧客點餐頁</Link>
          <button type="button" onClick={onToggleOnline} className="rounded-2xl bg-white border border-stone-200 p-4 font-bold">{onlineAccepting ? '暫停線上接單' : '開啟線上接單'}</button>
        </div>
        <div className="mt-4 border-t border-stone-200 pt-3"><TopNav compact onOpenShiftSwitch={() => { setToolsOpen(false); onSwitchEmployee(); }} /></div>
      </section>
    </div>}
  </aside>;
}
