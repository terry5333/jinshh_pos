'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { formatPatternString } from '@/lib/crypto';
import { RotateCcw } from 'lucide-react';

interface PatternLockProps {
  onComplete: (patternString: string) => void;
  error?: string | null;
  disabled?: boolean;
  minNodes?: number;
  size?: number;
}

interface Point {
  x: number;
  y: number;
}

const NODE_COORDS: Point[] = [
  { x: 50, y: 50 },
  { x: 140, y: 50 },
  { x: 230, y: 50 },
  { x: 50, y: 140 },
  { x: 140, y: 140 },
  { x: 230, y: 140 },
  { x: 50, y: 230 },
  { x: 140, y: 230 },
  { x: 230, y: 230 },
];

const VIEWBOX_SIZE = 280;
const HIT_RADIUS = 32;

export function PatternLock({
  onComplete,
  error,
  disabled = false,
  minNodes = 4,
  size = 280,
}: PatternLockProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [pointerPos, setPointerPos] = useState<Point | null>(null);
  const [keyboardSeq, setKeyboardSeq] = useState('');

  // Reset drawn path briefly after error message appears
  useEffect(() => {
    if (error) {
      const timer = window.setTimeout(() => {
        setSelected([]);
        setPointerPos(null);
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [error]);

  const clientToSvgPoint = useCallback((clientX: number, clientY: number): Point | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * VIEWBOX_SIZE,
      y: ((clientY - rect.top) / rect.height) * VIEWBOX_SIZE,
    };
  }, []);

  const findHitNode = useCallback((pt: Point): number | null => {
    for (let i = 0; i < NODE_COORDS.length; i++) {
      const dx = pt.x - NODE_COORDS[i].x;
      const dy = pt.y - NODE_COORDS[i].y;
      if (Math.hypot(dx, dy) <= HIT_RADIUS) {
        return i;
      }
    }
    return null;
  }, []);

  const addNodeWithMidpoint = useCallback((current: number[], nextNode: number): number[] => {
    if (current.includes(nextNode)) return current;
    const prev = current[current.length - 1];
    if (prev !== undefined) {
      const prevRow = Math.floor(prev / 3);
      const prevCol = prev % 3;
      const nextRow = Math.floor(nextNode / 3);
      const nextCol = nextNode % 3;
      if (
        (prevRow + nextRow) % 2 === 0 &&
        (prevCol + nextCol) % 2 === 0
      ) {
        const mid = ((prevRow + nextRow) / 2) * 3 + (prevCol + nextCol) / 2;
        if (!current.includes(mid)) {
          return [...current, mid, nextNode];
        }
      }
    }
    return [...current, nextNode];
  }, []);

  const startDraw = useCallback(
    (clientX: number, clientY: number) => {
      if (disabled) return;
      const pt = clientToSvgPoint(clientX, clientY);
      if (!pt) return;
      const hit = findHitNode(pt);
      setIsDrawing(true);
      setPointerPos(pt);
      setSelected(hit !== null ? [hit] : []);
    },
    [clientToSvgPoint, disabled, findHitNode]
  );

  const moveDraw = useCallback(
    (clientX: number, clientY: number) => {
      if (!isDrawing || disabled) return;
      const pt = clientToSvgPoint(clientX, clientY);
      if (!pt) return;
      setPointerPos(pt);
      const hit = findHitNode(pt);
      if (hit !== null) {
        setSelected((prev) => addNodeWithMidpoint(prev, hit));
      }
    },
    [addNodeWithMidpoint, clientToSvgPoint, disabled, findHitNode, isDrawing]
  );

  const finishDraw = useCallback(() => {
    if (!isDrawing) return;
    setIsDrawing(false);
    setPointerPos(null);
    if (selected.length >= minNodes) {
      onComplete(formatPatternString(selected));
    } else if (selected.length > 0) {
      setSelected([]);
    }
  }, [isDrawing, minNodes, onComplete, selected]);

  const handleKeyboardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = keyboardSeq
      .replace(/[^0-8]/g, '')
      .split('')
      .map(Number);
    if (cleaned.length >= minNodes) {
      onComplete(formatPatternString(cleaned));
      setKeyboardSeq('');
    }
  };

  const hasError = Boolean(error);
  const strokeColor = hasError ? '#DC2626' : '#A16207';

  return (
    <div className="flex flex-col items-center gap-4 select-none">
      <div
        className={`relative rounded-3xl p-3 transition-transform duration-150 ${
          hasError
            ? 'bg-red-50/80 ring-2 ring-red-400'
            : 'bg-cream-100/90 ring-1 ring-stone-200/80'
        }`}
      >
        <svg
          ref={svgRef}
          width={size}
          height={size}
          viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
          className="touch-none cursor-pointer block"
          role="application"
          aria-label="九宮格滑動圖形鎖"
          onMouseDown={(e) => startDraw(e.clientX, e.clientY)}
          onMouseMove={(e) => moveDraw(e.clientX, e.clientY)}
          onMouseUp={finishDraw}
          onMouseLeave={finishDraw}
          onTouchStart={(e) => {
            if (e.touches[0]) {
              startDraw(e.touches[0].clientX, e.touches[0].clientY);
            }
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) {
              moveDraw(e.touches[0].clientX, e.touches[0].clientY);
            }
          }}
          onTouchEnd={finishDraw}
        >
          {/* Connection lines between selected nodes */}
          {selected.length > 1 &&
            selected.slice(0, -1).map((nodeIdx, i) => {
              const from = NODE_COORDS[nodeIdx];
              const to = NODE_COORDS[selected[i + 1]];
              return (
                <line
                  key={`line-${nodeIdx}-${selected[i + 1]}`}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={strokeColor}
                  strokeWidth={6}
                  strokeLinecap="round"
                  strokeOpacity={0.85}
                />
              );
            })}

          {/* Active trailing line following finger/cursor */}
          {isDrawing && selected.length > 0 && pointerPos && (
            <line
              x1={NODE_COORDS[selected[selected.length - 1]].x}
              y1={NODE_COORDS[selected[selected.length - 1]].y}
              x2={pointerPos.x}
              y2={pointerPos.y}
              stroke={strokeColor}
              strokeWidth={5}
              strokeLinecap="round"
              strokeOpacity={0.45}
              strokeDasharray="6 6"
            />
          )}

          {/* 3x3 Grid Nodes */}
          {NODE_COORDS.map((pt, idx) => {
            const activeIndex = selected.indexOf(idx);
            const isActive = activeIndex !== -1;
            return (
              <g key={idx}>
                {/* Outer touch target ring */}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={26}
                  fill={
                    isActive
                      ? hasError
                        ? 'rgba(220, 38, 38, 0.14)'
                        : 'rgba(161, 98, 7, 0.15)'
                      : 'rgba(255, 255, 255, 0.75)'
                  }
                  stroke={
                    isActive
                      ? strokeColor
                      : 'rgba(120, 102, 92, 0.25)'
                  }
                  strokeWidth={isActive ? 2.5 : 1.5}
                />
                {/* Inner dot */}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isActive ? 10 : 6}
                  fill={isActive ? strokeColor : '#9B8A80'}
                />
                {/* Subtle index label for accessibility & testing */}
                <text
                  x={pt.x}
                  y={pt.y + 39}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#9B8A80"
                  className="tabular-nums pointer-events-none"
                >
                  {idx}
                </text>
              </g>
            );
          })}
        </svg>

        {selected.length > 0 && !isDrawing && (
          <button
            type="button"
            onClick={() => setSelected([])}
            aria-label="清除目前圖形"
            className="absolute top-2 right-2 p-2 rounded-full bg-white/90 text-espresso-500 hover:text-espresso-900 shadow-sm cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Accessible single-pointer / keyboard alternative (WCAG 2.2) */}
      <form onSubmit={handleKeyboardSubmit} className="w-full max-w-[280px] flex gap-2">
        <input
          type="password"
          inputMode="numeric"
          value={keyboardSeq}
          onChange={(e) => setKeyboardSeq(e.target.value)}
          placeholder="或輸入節點密碼 (如 01258)"
          aria-label="鍵盤替代輸入圖形節點序列"
          className="flex-1 min-h-[44px] px-3.5 py-2 text-sm rounded-2xl bg-white border border-stone-200 text-espresso-900 placeholder:text-espresso-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amberwarm-600 tabular-nums"
        />
        <button
          type="submit"
          disabled={keyboardSeq.replace(/[^0-8]/g, '').length < minNodes}
          className="min-h-[44px] px-4 rounded-2xl bg-espresso-900 text-white text-sm font-medium disabled:opacity-40 cursor-pointer hover:bg-espresso-700 transition-colors"
        >
          解鎖
        </button>
      </form>
    </div>
  );
}
