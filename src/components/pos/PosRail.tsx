'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BarChart3, Building2, ChefHat, ClipboardList, Clock, LayoutGrid, PackageOpen, Settings, Smartphone } from 'lucide-react';
import styles from './pos-workspace.module.css';

export function PosRail({ storeId, storeName, active, onTables, onHeld, onOrders, onLine, onReports, onShifts, kdsEnabled, lineCount = 0 }: {
  storeId: string; storeName: string; active: string; onTables: () => void; onHeld: () => void;
  onOrders: () => void; onLine: () => void; onReports: () => void; onShifts: () => void; kdsEnabled: boolean; lineCount?: number;
}) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const update = () => setNow(new Date());
    update(); const timer = window.setInterval(update, 30000);
    return () => window.clearInterval(timer);
  }, []);
  const entries = [
    { id: 'tables', label: '點餐', icon: LayoutGrid, action: onTables },
    { id: 'held', label: '暫存訂單', icon: PackageOpen, action: onHeld },
    { id: 'line', label: '線上訂單', icon: Smartphone, action: onLine },
    { id: 'orders', label: '訂單管理', icon: ClipboardList, action: onOrders },
    { id: 'shifts', label: '開班收班', icon: Clock, action: onShifts },
    { id: 'reports', label: '營業報表', icon: BarChart3, action: onReports },
  ];
  return <aside className={styles.rail}>
    <div className={styles.railClock}><span>{now ? now.toLocaleDateString('zh-TW', { month: '2-digit', day: '2-digit' }) : '門市'}</span><strong>{now ? now.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—'}</strong></div>
    <nav aria-label="POS 功能" className={styles.railNav}>
      {entries.map(({ id, label, icon: Icon, action }) => <button key={id} type="button" onClick={action} className={active === id ? styles.railActive : ''}><Icon size={23} strokeWidth={1.8} /><span>{label}{id === 'line' && lineCount > 0 ? ` (${lineCount})` : ''}</span></button>)}
      {kdsEnabled && <Link href={`/${encodeURIComponent(storeId)}/kds`}><ChefHat size={23} /><span>廚房 KDS</span></Link>}
      <Link href={`/${encodeURIComponent(storeId)}/setting`}><Settings size={23} /><span>設定</span></Link>
      <Link href="/admin"><Building2 size={23} /><span>總後台</span></Link>
    </nav>
    <div className={styles.railStore}>{storeName}</div>
  </aside>;
}
