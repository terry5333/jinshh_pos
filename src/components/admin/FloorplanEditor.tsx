'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Square,
  Circle,
  Save,
  Trash2,
  Move,
  Grid,
  Users,
} from 'lucide-react';
import { NumericInput } from '@/components/common/VirtualNumericKeypad';
import type { DiningTable } from '@/types/pos';

interface FloorplanEditorProps {
  tables: DiningTable[];
  onSave: (tables: DiningTable[]) => void;
}

export function FloorplanEditor({ tables, onSave }: FloorplanEditorProps) {
  const [draft, setDraft] = useState<DiningTable[]>(() => tables);
  const [selectedId, setSelectedId] = useState<string | null>(tables[0]?.id ?? null);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    setDraft(tables);
  }, [tables]);

  const selectedTable = draft.find((t) => t.id === selectedId) ?? null;

  const handlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    table: DiningTable
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelectedId(table.id);
    dragRef.current = {
      id: table.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: table.x ?? 10,
      origY: table.y ?? 10,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = dragRef.current;
    const canvas = canvasRef.current;
    if (!active || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const deltaX = ((e.clientX - active.startX) / rect.width) * 100;
    const deltaY = ((e.clientY - active.startY) / rect.height) * 100;

    setDraft((prev) =>
      prev.map((t) => {
        if (t.id !== active.id) return t;
        const maxX = Math.max(0, 100 - (t.width ?? 16));
        const maxY = Math.max(0, 100 - (t.height ?? 20));
        let nextX = Math.min(maxX, Math.max(0, active.origX + deltaX));
        let nextY = Math.min(maxY, Math.max(0, active.origY + deltaY));
        if (snapToGrid) {
          nextX = Math.round(nextX / 2) * 2;
          nextY = Math.round(nextY / 2) * 2;
        }
        return {
          ...t,
          x: Math.round(nextX),
          y: Math.round(nextY),
        };
      })
    );
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const addTable = (shape: 'square' | 'circle') => {
    const nextNum = draft.length + 1;
    const col = (draft.length % 4) * 22 + 6;
    const row = (Math.floor(draft.length / 4) % 3) * 28 + 8;
    const newTbl: DiningTable = {
      id: `tbl-${Date.now().toString(36)}`,
      name: `${nextNum}桌`,
      seats: 4,
      active: true,
      shape,
      x: Math.min(78, col),
      y: Math.min(72, row),
      width: 17,
      height: 22,
    };
    setDraft((prev) => [...prev, newTbl]);
    setSelectedId(newTbl.id);
  };

  const updateSelected = (patch: Partial<DiningTable>) => {
    if (!selectedId) return;
    setDraft((prev) =>
      prev.map((t) => (t.id === selectedId ? { ...t, ...patch } : t))
    );
  };

  const removeSelected = () => {
    if (!selectedId) return;
    const next = draft.filter((t) => t.id !== selectedId);
    setDraft(next);
    setSelectedId(next[0]?.id ?? null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => addTable('square')}
            className="min-h-[42px] px-3.5 rounded-2xl bg-white border border-stone-200 hover:bg-cream-50 text-xs font-bold text-espresso-900 flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amberwarm-600" />
            <Square className="w-3.5 h-3.5" />
            新增方桌
          </button>
          <button
            type="button"
            onClick={() => addTable('circle')}
            className="min-h-[42px] px-3.5 rounded-2xl bg-white border border-stone-200 hover:bg-cream-50 text-xs font-bold text-espresso-900 flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amberwarm-600" />
            <Circle className="w-3.5 h-3.5" />
            新增圓桌
          </button>
          <button
            type="button"
            onClick={() => setSnapToGrid((v) => !v)}
            className={`min-h-[42px] px-3.5 rounded-2xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              snapToGrid
                ? 'bg-amberwarm-50 border-amberwarm-300 text-amberwarm-700'
                : 'bg-white border-stone-200 text-espresso-600'
            }`}
          >
            <Grid className="w-4 h-4" />
            格線對齊：{snapToGrid ? '開啟' : '關閉'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSave(draft)}
          className="min-h-[44px] px-5 rounded-2xl bg-espresso-900 hover:bg-espresso-700 text-white text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer shadow-sm"
        >
          <Save className="w-4 h-4" />
          儲存桌位圖配置
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Draggable 2D Canvas */}
        <div className="lg:col-span-8">
          <div
            ref={canvasRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative w-full h-[420px] sm:h-[480px] rounded-4xl border-2 border-dashed border-stone-300 bg-cream-50 overflow-hidden touch-none select-none shadow-inner"
            style={{
              backgroundImage:
                'radial-gradient(circle, rgba(168,162,158,0.35) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          >
            <div className="absolute top-3 left-4 text-[11px] font-semibold text-espresso-400 flex items-center gap-1.5 pointer-events-none">
              <Move className="w-3.5 h-3.5" />
              直接拖曳桌位卡片以調整店內擺設位置（右側可調整圓桌/方桌與人數）
            </div>

            {draft.map((tbl) => {
              const isSelected = tbl.id === selectedId;
              const isCircle = tbl.shape === 'circle';
              return (
                <button
                  key={tbl.id}
                  type="button"
                  onPointerDown={(e) => handlePointerDown(e, tbl)}
                  style={{
                    left: `${tbl.x ?? 10}%`,
                    top: `${tbl.y ?? 10}%`,
                    width: `${tbl.width ?? 17}%`,
                    height: `${tbl.height ?? 22}%`,
                  }}
                  className={`absolute flex flex-col items-center justify-center p-2 transition-shadow cursor-grab active:cursor-grabbing border-2 ${
                    isCircle ? 'rounded-full' : 'rounded-3xl'
                  } ${
                    !tbl.active
                      ? 'bg-stone-100 border-stone-300 text-stone-400 opacity-70'
                      : isSelected
                      ? 'bg-amberwarm-100 border-amberwarm-600 text-espresso-900 shadow-lg ring-4 ring-amberwarm-600/20'
                      : 'bg-white border-stone-300 text-espresso-900 shadow-soft hover:border-amberwarm-500'
                  }`}
                >
                  <span className="text-sm sm:text-base font-extrabold leading-tight">
                    {tbl.name}
                  </span>
                  <span className="text-[11px] text-espresso-500 font-semibold flex items-center gap-0.5 mt-0.5 tabular-nums">
                    <Users className="w-3 h-3" />
                    {tbl.seats}人
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Table Inspector */}
        <div className="lg:col-span-4 rounded-3xl bg-white border border-stone-200/80 p-5 space-y-4 shadow-soft">
          {selectedTable ? (
            <>
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h3 className="text-base font-bold text-espresso-900">
                  編輯桌位：{selectedTable.name}
                </h3>
                <button
                  type="button"
                  onClick={removeSelected}
                  className="w-9 h-9 rounded-xl text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                  aria-label="刪除桌位"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                  桌號名稱
                </label>
                <input
                  type="text"
                  value={selectedTable.name}
                  onChange={(e) => updateSelected({ name: e.target.value })}
                  className="w-full min-h-[44px] px-3.5 rounded-2xl border border-stone-200 bg-cream-50 text-sm font-bold text-espresso-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
                  桌子形狀
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateSelected({ shape: 'square' })}
                    className={`min-h-[42px] rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      (selectedTable.shape ?? 'square') === 'square'
                        ? 'bg-espresso-900 text-white border-espresso-900'
                        : 'bg-cream-50 text-espresso-700 border-stone-200'
                    }`}
                  >
                    <Square className="w-3.5 h-3.5" />
                    圓角方桌
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSelected({ shape: 'circle' })}
                    className={`min-h-[42px] rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      selectedTable.shape === 'circle'
                        ? 'bg-espresso-900 text-white border-espresso-900'
                        : 'bg-cream-50 text-espresso-700 border-stone-200'
                    }`}
                  >
                    <Circle className="w-3.5 h-3.5" />
                    經典圓桌
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <NumericInput
                  label="容納人數"
                  value={selectedTable.seats}
                  onChangeValue={(v) =>
                    updateSelected({ seats: Math.max(1, Number(v) || 1) })
                  }
                  maxLength={2}
                />
                <NumericInput
                  label="桌寬比例 (%)"
                  value={selectedTable.width ?? 17}
                  onChangeValue={(v) =>
                    updateSelected({
                      width: Math.min(40, Math.max(10, Number(v) || 16)),
                    })
                  }
                  maxLength={2}
                />
              </div>

              <label className="flex items-center justify-between p-3 rounded-2xl bg-cream-50 border border-stone-200 cursor-pointer">
                <span className="text-xs font-bold text-espresso-900">前台顯示啟用此桌</span>
                <input
                  type="checkbox"
                  checked={selectedTable.active}
                  onChange={(e) => updateSelected({ active: e.target.checked })}
                  className="w-5 h-5 accent-amberwarm-600"
                />
              </label>
            </>
          ) : (
            <div className="text-center py-12 text-xs text-espresso-400">
              請點擊左側畫布上的任一桌位卡片進行編輯，或點擊上方「新增方桌 / 圓桌」。
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
