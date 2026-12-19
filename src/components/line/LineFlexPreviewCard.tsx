'use client';

import React, { useState } from 'react';
import { MessageSquare, Code2, CheckCircle2 } from 'lucide-react';
import type { LineMessagePreview } from '@/types/pos';

interface LineFlexPreviewCardProps {
  preview: LineMessagePreview;
}

export function LineFlexPreviewCard({ preview }: LineFlexPreviewCardProps) {
  const [showJson, setShowJson] = useState(false);

  const contents = (preview.flexPayload as { contents?: Record<string, unknown> })?.contents;
  const headerBox = contents?.header as { contents?: Array<{ text?: string }> } | undefined;
  const bodyBox = contents?.body as { contents?: Array<Record<string, unknown>> } | undefined;
  const footerBox = contents?.footer as { contents?: Array<{ text?: string }> } | undefined;

  const headerTitle = headerBox?.contents?.[0]?.text || 'LINE Flex Message';
  const headerSub = headerBox?.contents?.[1]?.text || '';
  const footerText = footerBox?.contents?.[0]?.text || '';

  return (
    <div className="rounded-3xl bg-[#8CABD9]/25 border border-[#8CABD9]/40 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#06C755] text-white text-[11px] font-bold">
            <MessageSquare className="w-3 h-3" />
            LINE {preview.mode === 'live' ? 'Live 推播' : 'Mock 預覽'}
          </span>
          <span className="text-xs font-medium text-espresso-700">
            收件對象：{preview.recipient}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowJson((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/80 text-xs font-medium text-espresso-700 hover:bg-white cursor-pointer"
        >
          <Code2 className="w-3.5 h-3.5" />
          {showJson ? '視覺卡片' : 'Flex JSON'}
        </button>
      </div>

      {showJson ? (
        <pre className="rounded-2xl bg-espresso-900 text-cream-100 p-3.5 text-[11px] overflow-x-auto max-h-64 leading-relaxed">
          {JSON.stringify(preview.flexPayload, null, 2)}
        </pre>
      ) : (
        <div className="max-w-sm rounded-3xl bg-white shadow-sm border border-stone-200/80 overflow-hidden">
          <div className="bg-cream-100 px-4 py-3 border-b border-stone-200/60">
            <div className="text-sm font-bold text-espresso-900">{headerTitle}</div>
            {headerSub && (
              <div className="text-xs font-semibold text-amberwarm-700 mt-0.5">{headerSub}</div>
            )}
          </div>
          <div className="px-4 py-3 space-y-2 text-xs">
            {(bodyBox?.contents || []).map((row, idx) => {
              if (row.type === 'separator') {
                return <hr key={idx} className="border-stone-200 my-1" />;
              }
              if (row.type === 'text') {
                return (
                  <div key={idx} className="text-espresso-700 font-medium">
                    {String(row.text || '')}
                  </div>
                );
              }
              if (row.type === 'box' && Array.isArray(row.contents)) {
                // Handle nested item box vs horizontal key-value row
                const first = row.contents[0] as Record<string, unknown> | undefined;
                if (first?.type === 'box' && Array.isArray(first.contents)) {
                  const left = (first.contents[0] as { text?: string })?.text;
                  const right = (first.contents[1] as { text?: string })?.text;
                  const sub = (row.contents[1] as { text?: string } | undefined)?.text;
                  return (
                    <div key={idx} className="py-0.5">
                      <div className="flex justify-between gap-2 font-semibold text-espresso-900">
                        <span>{left}</span>
                        <span className="tabular-nums shrink-0">{right}</span>
                      </div>
                      {sub && <div className="text-[11px] text-espresso-500">{sub}</div>}
                    </div>
                  );
                }
                const leftText = (row.contents[0] as { text?: string })?.text;
                const rightText = (row.contents[1] as { text?: string })?.text;
                return (
                  <div key={idx} className="flex justify-between gap-2">
                    <span className="text-espresso-500">{leftText}</span>
                    <span className="font-bold text-espresso-900 tabular-nums">{rightText}</span>
                  </div>
                );
              }
              return null;
            })}
          </div>
          {footerText && (
            <div className="bg-cream-50 px-4 py-2.5 border-t border-stone-100 flex items-center gap-1.5 text-[11px] text-espresso-700">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#06C755] shrink-0" />
              <span>{footerText}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
