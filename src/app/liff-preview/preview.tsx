'use client';

import React, { useMemo, useState } from 'react';
import { LiffMenu } from '@/components/liff/LiffMenu';
import type { OrderType, Product } from '@/types/pos';

const categories = [{ id: 'meals', name: '人氣主餐', sortOrder: 1 }, { id: 'sides', name: '小點', sortOrder: 2 }, { id: 'drinks', name: '飲品', sortOrder: 3 }];
const products: Product[] = [
  { id: '1', categoryId: 'meals', name: '香煎雞肉時蔬飯', description: '香煎雞肉搭配新鮮蔬菜與米飯', price: 185, imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800&q=85' },
  { id: '2', categoryId: 'meals', name: '番茄奶油義大利麵', description: '番茄與奶油醬汁，佐帕瑪森起司', price: 210, imageUrl: 'https://images.unsplash.com/photo-1473093295043-cdd812d0e601?w=800&q=85' },
  { id: '3', categoryId: 'sides', name: '季節蔬菜沙拉', description: '搭配清爽油醋醬', price: 95, imageUrl: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800&q=85' },
  { id: '4', categoryId: 'drinks', name: '拿鐵咖啡', description: '濃縮咖啡與香醇牛奶', price: 120, imageUrl: 'https://images.unsplash.com/photo-1541167760496-1628856ab772?w=800&q=85' },
].map((p) => ({ ...p, stock: 50, safetyStock: 0, modifiers: [], available: true }));

export function LiffPreview() {
  const [category, setCategory] = useState('all');
  const [type, setType] = useState<OrderType>('takeout');
  const [table, setTable] = useState('外帶自取');
  const [quantities, setQuantities] = useState<Map<string, number>>(new Map());
  const [message, setMessage] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const visible = useMemo(() => products.filter((p) => category === 'all' || p.categoryId === category), [category]);
  const qty = [...quantities.values()].reduce((a, b) => a + b, 0);
  const total = products.reduce((sum, p) => sum + p.price * (quantities.get(p.id) || 0), 0);
  return <>
    <div className="bg-[#29241f] text-white text-center py-1 text-xs">設計預覽 · 示範資料</div>
    <LiffMenu storeTitle="暖日食堂" settings={{ isOpen: true, takeoutPrepMinutes: 15, qrWelcomeNote: '好好吃一餐，從這裡開始。' }}
      categories={categories} products={visible} activeCat={category} setActiveCat={setCategory}
      orderType={type} setOrderType={setType} tableNo={table} setTableNo={setTable} tables={[{ id: '1', name: '1桌', active: true }]}
      quantities={quantities} totalQty={qty} totalAmount={total}
      onMember={() => setMessage('此處會開啟會員中心。')}
      onProduct={(p) => { setQuantities((prev) => new Map(prev).set(p.id, (prev.get(p.id) || 0) + 1)); setMessage(`已加入 ${p.name}`); }}
      onCart={() => setCartOpen(true)} />
    {message && <button type="button" onClick={() => setMessage('')} className="fixed top-12 right-4 z-40 rounded-xl bg-[#29241f] text-white px-4 py-3 text-sm">{message} · 關閉</button>}
    {cartOpen && <div className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-t-3xl bg-white p-6 space-y-3">
        <h2 className="text-lg font-bold">購物車預覽</h2>
        {products.filter((p) => quantities.has(p.id)).map((p) => <p key={p.id}>{p.name} × {quantities.get(p.id)}</p>)}
        <p className="font-bold">合計 NT$ {total}</p>
        <button type="button" className="rounded-xl bg-[#b9462b] text-white px-4 py-2" onClick={() => setCartOpen(false)}>關閉</button>
      </div>
    </div>}
  </>;
}
