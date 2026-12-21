'use client';

import { useState } from 'react';
import { usePos } from '@/lib/store';
import type { Employee } from '@/types/pos';

export function StoreExperiencePanel({ manager, onNotify }: { manager: Employee; onNotify: (message: string) => void }) {
  const { db, updateSettings } = usePos();
  const [announcement, setAnnouncement] = useState(db.settings.storeAnnouncement ?? '');
  const [questions, setQuestions] = useState(db.settings.takeoutQuestions ?? []);
  const [error, setError] = useState('');
  const save = () => {
    if (questions.some((q) => !q.label.trim() || new Set(q.options.map((o) => o.trim()).filter(Boolean)).size < 2)) {
      setError('每個問題需有題目及至少兩個選項。'); return;
    }
    updateSettings({ storeAnnouncement: announcement.trim(), takeoutQuestions: questions.map((q) => ({ ...q, label: q.label.trim(), options: [...new Set(q.options.map((o) => o.trim()).filter(Boolean))] })) }, manager);
    setError(''); onNotify('已儲存顧客點餐設定');
  };
  return <section className="rounded-3xl bg-white border border-stone-200 p-5 shadow-soft space-y-4">
    <h2 className="text-lg font-extrabold text-espresso-900">顧客點餐設定</h2>
    <label className="flex items-center gap-3 font-bold"><input type="checkbox" checked={db.settings.membershipEnabled !== false} onChange={(e) => { updateSettings({ membershipEnabled: e.target.checked }, manager); onNotify('已更新會員功能設定'); }} /> 開啟會員系統</label>
    <label className="block text-sm font-bold">店家公告
      <textarea value={announcement} onChange={(e) => setAnnouncement(e.target.value)} placeholder="顯示於顧客點餐頁" className="block mt-2 w-full rounded-xl border border-stone-300 p-3 font-normal" />
    </label>
    <div className="space-y-3"><h3 className="font-bold">外帶確認問題</h3>
      {questions.map((q, index) => <div key={q.id} className="rounded-2xl bg-cream-50 border border-stone-200 p-3 space-y-2">
        <label className="block text-xs font-bold">題目<input value={q.label} placeholder="例如：是否參加活動？" onChange={(e) => setQuestions((prev) => prev.map((x, i) => i === index ? { ...x, label: e.target.value } : x))} className="block w-full mt-1 rounded-xl border p-2 text-sm" /></label>
        <label className="block text-xs font-bold">選項（以逗號分隔）<input value={q.options.join(',')} onChange={(e) => setQuestions((prev) => prev.map((x, i) => i === index ? { ...x, options: e.target.value.split(/[,，]/) } : x))} className="block w-full mt-1 rounded-xl border p-2 text-sm" /></label>
        <div className="flex justify-between items-center text-sm"><label className="flex gap-2 items-center"><input type="checkbox" checked={q.required} onChange={(e) => setQuestions((prev) => prev.map((x, i) => i === index ? { ...x, required: e.target.checked } : x))} /> 必答</label><button type="button" className="text-red-700 font-bold" onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== index))}>刪除</button></div>
      </div>)}
      <button type="button" className="rounded-xl border border-stone-300 px-4 py-2 font-bold text-sm" onClick={() => setQuestions((prev) => [...prev, { id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, label: '', options: ['要', '不要'], required: true }])}>新增問題</button>
    </div>
    {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
    <button type="button" onClick={save} className="rounded-xl bg-espresso-900 text-white px-5 py-3 font-bold">儲存公告與問題</button>
  </section>;
}
