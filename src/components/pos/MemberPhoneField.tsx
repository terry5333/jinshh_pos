'use client';

import { useState } from 'react';
import { Grid3X3 } from 'lucide-react';
import { VirtualNumericKeypad } from '@/components/common/VirtualNumericKeypad';

export function MemberPhoneField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [draft, setDraft] = useState('');
  return <>
    <div className="flex items-center gap-2 min-w-0">
      <input type="tel" inputMode="numeric" aria-label="會員手機號碼" placeholder="輸入 09 開頭手機" value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 10))}
        className="w-full min-w-0 min-h-[46px] rounded-2xl border border-stone-300 bg-white px-3 text-base text-espresso-900 focus:outline-none focus:ring-2 focus:ring-amberwarm-600" />
      <button type="button" aria-label="開啟數字鍵盤" onClick={() => { setDraft(value); setKeypadOpen(true); }}
        className="min-h-[46px] min-w-[46px] rounded-2xl border border-stone-300 bg-white flex items-center justify-center text-espresso-700"><Grid3X3 size={19} /></button>
    </div>
    {keypadOpen && <VirtualNumericKeypad title="會員手機號碼" value={draft} onChange={setDraft} maxLength={10}
      onClose={() => setKeypadOpen(false)} onSubmit={() => { onChange(draft); setKeypadOpen(false); }} />}
  </>;
}
