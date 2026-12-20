'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Code2,
  ImagePlus,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Wand2,
  Trash2,
  LayoutTemplate,
  ChevronDown,
} from 'lucide-react';

interface RichMenuBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface RichMenuArea {
  bounds: RichMenuBounds;
  action: {
    type?: string;
    label?: string;
    uri?: string;
    text?: string;
    data?: string;
  };
}

interface ParsedRichMenu {
  size: { width: number; height: number };
  selected?: boolean;
  name?: string;
  chatBarText?: string;
  areas: RichMenuArea[];
}

export interface RichMenuEditorProps {
  storeName: string;
  liffOrderUrl: string;
  liffMemberUrl: string;
  preBindJson: string;
  postBindJson: string;
  preBindImage: string;
  postBindImage: string;
  onChange: (patch: {
    preBindRichMenuJson?: string;
    postBindRichMenuJson?: string;
    preBindImageDataUrl?: string;
    postBindImageDataUrl?: string;
  }) => void;
  onNotify: (msg: string) => void;
}

type MenuSlot = 'pre' | 'post';

function buildPresetJson(
  slot: MenuSlot,
  layout: 'compact-1' | 'compact-2' | 'compact-3' | 'large-4' | 'large-6',
  storeName: string,
  orderUrl: string,
  memberUrl: string
): string {
  const safeName = storeName.trim() || 'WarmPOS 門市';

  if (layout === 'compact-1') {
    return JSON.stringify(
      {
        size: { width: 2500, height: 843 },
        selected: true,
        name: `${safeName} - 加入會員選單`,
        chatBarText: slot === 'pre' ? '加入 LINE 會員' : '會員服務選單',
        areas: [
          {
            bounds: { x: 0, y: 0, width: 2500, height: 843 },
            action: {
              type: 'uri',
              label: '加入 LINE 會員綁定',
              uri: memberUrl,
            },
          },
        ],
      },
      null,
      2
    );
  }

  if (layout === 'compact-2') {
    return JSON.stringify(
      {
        size: { width: 2500, height: 843 },
        selected: true,
        name: `${safeName} - 外帶點餐與會員中心`,
        chatBarText: '外帶點餐｜會員中心',
        areas: [
          {
            bounds: { x: 0, y: 0, width: 1250, height: 843 },
            action: {
              type: 'uri',
              label: '外帶點餐',
              uri: orderUrl,
            },
          },
          {
            bounds: { x: 1250, y: 0, width: 1250, height: 843 },
            action: {
              type: 'uri',
              label: '會員中心',
              uri: memberUrl,
            },
          },
        ],
      },
      null,
      2
    );
  }

  if (layout === 'compact-3') {
    return JSON.stringify(
      {
        size: { width: 2500, height: 843 },
        selected: true,
        name: `${safeName} - 三格快捷選單`,
        chatBarText: '點餐與會員服務',
        areas: [
          {
            bounds: { x: 0, y: 0, width: 833, height: 843 },
            action: { type: 'uri', label: '立即點餐', uri: orderUrl },
          },
          {
            bounds: { x: 833, y: 0, width: 834, height: 843 },
            action: { type: 'uri', label: '會員中心', uri: memberUrl },
          },
          {
            bounds: { x: 1667, y: 0, width: 833, height: 843 },
            action: { type: 'message', label: '營業資訊', text: '查詢門市營業資訊' },
          },
        ],
      },
      null,
      2
    );
  }

  if (layout === 'large-4') {
    return JSON.stringify(
      {
        size: { width: 2500, height: 1686 },
        selected: true,
        name: `${safeName} - 四格旗艦選單`,
        chatBarText: '外帶點餐｜會員中心',
        areas: [
          {
            bounds: { x: 0, y: 0, width: 1250, height: 843 },
            action: { type: 'uri', label: '外帶點餐', uri: orderUrl },
          },
          {
            bounds: { x: 1250, y: 0, width: 1250, height: 843 },
            action: { type: 'uri', label: '會員中心', uri: memberUrl },
          },
          {
            bounds: { x: 0, y: 843, width: 1250, height: 843 },
            action: { type: 'uri', label: '我的點數', uri: memberUrl },
          },
          {
            bounds: { x: 1250, y: 843, width: 1250, height: 843 },
            action: { type: 'message', label: '最新活動', text: '查看品牌動態' },
          },
        ],
      },
      null,
      2
    );
  }

  // large-6
  const w = 833;
  const h = 843;
  const labels = [
    { label: '外帶點餐', type: 'uri', uri: orderUrl },
    { label: '內用掃碼', type: 'uri', uri: orderUrl },
    { label: '會員中心', type: 'uri', uri: memberUrl },
    { label: '點數兌換', type: 'uri', uri: memberUrl },
    { label: '品牌動態', type: 'message', text: '最新品牌動態' },
    { label: '門市資訊', type: 'message', text: '門市地址與營業時間' },
  ];
  return JSON.stringify(
    {
      size: { width: 2500, height: 1686 },
      selected: true,
      name: `${safeName} - 六宮格選單`,
      chatBarText: '點餐與會員專區',
      areas: labels.map((item, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const x = col === 0 ? 0 : col === 1 ? 833 : 1667;
        const width = col === 1 ? 834 : w;
        return {
          bounds: { x, y: row * h, width, height: h },
          action:
            item.type === 'uri'
              ? { type: 'uri', label: item.label, uri: item.uri }
              : { type: 'message', label: item.label, text: item.text },
        };
      }),
    },
    null,
    2
  );
}

function exportCompactJpeg(canvas: HTMLCanvasElement, maxChars = 220_000): string {
  for (const q of [0.76, 0.62, 0.48, 0.35]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= maxChars) return url;
  }
  return canvas.toDataURL('image/jpeg', 0.3);
}

function renderRichMenuCanvas(parsed: ParsedRichMenu, storeName: string): string {
  const targetW = parsed.size.width || 2500;
  const targetH = parsed.size.height || 843;
  // Scale down to 1200px wide for lightweight storage while preserving exact aspect ratio,
  // or keep 1200x405 / 2500x843 exact size? LINE allows 800-2500px width, and exact match with JSON size!
  // Let's draw at exact JSON size and export JPEG 0.85 so file size stays tiny (~120KB) while matching JSON dimensions 1:1.
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Base warm espresso backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, targetW, targetH);
  bgGrad.addColorStop(0, '#231D1A');
  bgGrad.addColorStop(1, '#332A25');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, targetW, targetH);

  const palette = [
    { bg: '#B45309', accent: '#FDE68A', text: '#FFFFFF' },
    { bg: '#2B2420', accent: '#F59E0B', text: '#FAF8F5' },
    { bg: '#3F3530', accent: '#FCD34D', text: '#FAF8F5' },
    { bg: '#78350F', accent: '#FDE68A', text: '#FFFFFF' },
    { bg: '#1F1A17', accent: '#F59E0B', text: '#FAF8F5' },
    { bg: '#453A34', accent: '#FDE68A', text: '#FFFFFF' },
  ];

  parsed.areas.forEach((area, idx) => {
    const { x, y, width, height } = area.bounds;
    const style = palette[idx % palette.length];
    const pad = Math.round(Math.min(targetW, targetH) * 0.025);

    ctx.fillStyle = style.bg;
    ctx.fillRect(x, y, width, height);

    // Subtle inner frame
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = Math.max(4, Math.round(targetW * 0.004));
    ctx.strokeRect(x + pad, y + pad, Math.max(10, width - pad * 2), Math.max(10, height - pad * 2));

    // Top-left store badge on first tile
    if (idx === 0 && storeName.trim()) {
      ctx.fillStyle = style.accent;
      const badgeFont = Math.max(24, Math.round(height * 0.08));
      ctx.font = `700 ${badgeFont}px "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(storeName.trim(), x + width / 2, y + height * 0.28);
    }

    // Main title
    const title = area.action?.label?.trim() || `功能按鈕 ${idx + 1}`;
    const mainFont = Math.max(38, Math.round(Math.min(width, height) * 0.16));
    ctx.fillStyle = style.text;
    ctx.font = `800 ${mainFont}px "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, x + width / 2, y + height * (idx === 0 && storeName.trim() ? 0.54 : 0.46));

    // Subtitle action hint
    const sub =
      area.action?.type === 'uri'
        ? '點擊立即開啟'
        : area.action?.text || '點擊查看詳情';
    const subFont = Math.max(22, Math.round(mainFont * 0.42));
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = `600 ${subFont}px "Noto Sans TC", sans-serif`;
    ctx.fillText(sub.slice(0, 18), x + width / 2, y + height * 0.72);
  });

  // Grid dividers
  ctx.strokeStyle = '#FAF8F5';
  ctx.lineWidth = Math.max(6, Math.round(targetW * 0.005));
  parsed.areas.forEach((area) => {
    ctx.strokeRect(area.bounds.x, area.bounds.y, area.bounds.width, area.bounds.height);
  });

  return exportCompactJpeg(canvas);
}

export function RichMenuEditor({
  storeName,
  liffOrderUrl,
  liffMemberUrl,
  preBindJson,
  postBindJson,
  preBindImage,
  postBindImage,
  onChange,
  onNotify,
}: RichMenuEditorProps) {
  const [slot, setSlot] = useState<MenuSlot>('post');
  const [showHotspots, setShowHotspots] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeJson =
    slot === 'pre'
      ? preBindJson || buildPresetJson('pre', 'compact-1', storeName, liffOrderUrl, liffMemberUrl)
      : postBindJson || buildPresetJson('post', 'compact-2', storeName, liffOrderUrl, liffMemberUrl);

  const activeImage = slot === 'pre' ? preBindImage : postBindImage;

  const setActiveJson = (nextJson: string) => {
    if (slot === 'pre') {
      onChange({ preBindRichMenuJson: nextJson });
    } else {
      onChange({ postBindRichMenuJson: nextJson });
    }
  };

  const setActiveImage = (dataUrl: string) => {
    if (slot === 'pre') {
      onChange({ preBindImageDataUrl: dataUrl });
    } else {
      onChange({ postBindImageDataUrl: dataUrl });
    }
  };

  const parsedResult = useMemo(() => {
    try {
      const replaced = activeJson
        .replaceAll('{{LIFF_ORDER_URL}}', liffOrderUrl)
        .replaceAll('{{LIFF_MEMBER_URL}}', liffMemberUrl);
      const obj = JSON.parse(replaced) as ParsedRichMenu;
      if (!obj || typeof obj !== 'object' || !obj.size?.width || !obj.size?.height) {
        return { ok: false as const, error: 'JSON 缺少 size.width / size.height' };
      }
      if (!Array.isArray(obj.areas) || obj.areas.length === 0) {
        return { ok: false as const, error: 'JSON 至少需有 1 個 areas 區域' };
      }
      return { ok: true as const, data: obj };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : 'JSON 格式錯誤',
      };
    }
  }, [activeJson, liffMemberUrl, liffOrderUrl]);

  const chatBarLen = parsedResult.ok ? (parsedResult.data.chatBarText || '').length : 0;

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const targetW = parsedResult.ok ? parsedResult.data.size.width : 2500;
        const targetH = parsedResult.ok ? parsedResult.data.size.height : 843;
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        // Draw cover-fit so image matches LINE exact declared size
        const scale = Math.max(targetW / img.width, targetH / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        ctx.drawImage(img, (targetW - drawW) / 2, (targetH - drawH) / 2, drawW, drawH);
        const compressed = exportCompactJpeg(canvas);
        setActiveImage(compressed);
        onNotify(`已上傳並自動裁切圖片為 ${targetW}×${targetH}`);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleGenerateImage = () => {
    if (!parsedResult.ok) {
      onNotify('請先修正 JSON 格式再產生圖片');
      return;
    }
    const url = renderRichMenuCanvas(parsedResult.data, storeName);
    if (url) {
      setActiveImage(url);
      onNotify('已依目前 JSON 版型自動產生圖文選單底圖');
    }
  };

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(activeJson);
      setActiveJson(JSON.stringify(parsed, null, 2));
      onNotify('已格式化 JSON');
    } catch {
      onNotify('JSON 語法有誤，無法格式化');
    }
  };

  return (
    <div className="rounded-3xl bg-cream-50/90 border border-stone-200 p-4 sm:p-5 space-y-5">
      {/* Header + Slot Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-espresso-900 flex items-center gap-1.5">
            <LayoutTemplate className="w-4 h-4 text-amberwarm-600" />
            LINE 圖文選單版型與 JSON 編輯器
          </h3>
          <p className="text-xs text-espresso-500 mt-0.5">
            比照 LINE OA 後台操作：選擇版型或直接貼上 LINE Rich Menu JSON，並可上傳自訂圖檔或自動繪製底圖。
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-white p-1 rounded-2xl border border-stone-200">
          <button
            type="button"
            onClick={() => setSlot('pre')}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              slot === 'pre'
                ? 'bg-espresso-900 text-white shadow-xs'
                : 'text-espresso-600 hover:bg-cream-100'
            }`}
          >
            綁定前（加入會員）
          </button>
          <button
            type="button"
            onClick={() => setSlot('post')}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
              slot === 'post'
                ? 'bg-espresso-900 text-white shadow-xs'
                : 'text-espresso-600 hover:bg-cream-100'
            }`}
          >
            綁定後（點餐｜會員）
          </button>
        </div>
      </div>

      {/* LINE OA Style Quick Layout Templates */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-espresso-700">快速套用 LINE OA 官方版型</div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {[
            { id: 'compact-1' as const, name: '小型 1 格', desc: '2500×843' },
            { id: 'compact-2' as const, name: '小型 2 格', desc: '2500×843' },
            { id: 'compact-3' as const, name: '小型 3 格', desc: '2500×843' },
            { id: 'large-4' as const, name: '大型 4 格', desc: '2500×1686' },
            { id: 'large-6' as const, name: '大型 6 格', desc: '2500×1686' },
          ].map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setActiveJson(
                  buildPresetJson(slot, tpl.id, storeName, liffOrderUrl, liffMemberUrl)
                );
                onNotify(`已套用「${tpl.name}」範本 JSON`);
              }}
              className="p-2.5 rounded-2xl bg-white border border-stone-200 hover:border-amberwarm-600 text-left transition-all cursor-pointer group"
            >
              <div className="text-xs font-extrabold text-espresso-900 group-hover:text-amberwarm-700">
                {tpl.name}
              </div>
              <div className="text-[10px] font-mono text-espresso-400 tabular-nums">{tpl.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Two-Column Visual Preview + JSON Editor */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: LINE Phone Rich Menu Preview */}
        <div className="xl:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-espresso-800">LINE 聊天室即時預覽</span>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-espresso-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showHotspots}
                onChange={(e) => setShowHotspots(e.target.checked)}
                className="accent-amberwarm-600"
              />
              顯示熱區範圍框
            </label>
          </div>

          <div className="rounded-3xl bg-[#8CABD9] p-3 border border-stone-300 shadow-inner">
            <div className="rounded-2xl overflow-hidden bg-[#231D1A] shadow-md border border-black/15">
              {/* Rich Menu Graphic Canvas Container */}
              <div
                className="relative w-full overflow-hidden"
                style={{
                  aspectRatio: parsedResult.ok
                    ? `${parsedResult.data.size.width} / ${parsedResult.data.size.height}`
                    : '2500 / 843',
                }}
              >
                {activeImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeImage}
                    alt="LINE Rich Menu Preview"
                    className="w-full h-full object-cover block"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#231D1A] to-[#3B302A] flex items-center justify-center text-[11px] text-cream-200/70">
                    尚未上傳自訂圖片（部署時將自動繪製）
                  </div>
                )}

                {parsedResult.ok &&
                  showHotspots &&
                  parsedResult.data.areas.map((area, idx) => {
                    const left = (area.bounds.x / parsedResult.data.size.width) * 100;
                    const top = (area.bounds.y / parsedResult.data.size.height) * 100;
                    const width = (area.bounds.width / parsedResult.data.size.width) * 100;
                    const height = (area.bounds.height / parsedResult.data.size.height) * 100;
                    return (
                      <div
                        key={idx}
                        style={{
                          left: `${left}%`,
                          top: `${top}%`,
                          width: `${width}%`,
                          height: `${height}%`,
                        }}
                        className="absolute border-2 border-dashed border-amber-300/85 bg-black/25 flex flex-col items-center justify-center p-1 text-center"
                      >
                        <span className="px-1.5 py-0.5 rounded bg-amber-400 text-espresso-900 text-[10px] font-extrabold">
                          #{idx + 1} {area.action?.label || area.action?.type || '區域'}
                        </span>
                        <span className="text-[9px] text-white/90 font-mono truncate max-w-full mt-0.5">
                          {area.action?.type === 'uri'
                            ? 'URI 連結'
                            : area.action?.text || area.action?.data || ''}
                        </span>
                      </div>
                    );
                  })}
              </div>

              {/* LINE Chat Bar Footer */}
              <div className="bg-white border-t border-stone-200 py-2 px-4 flex items-center justify-center gap-1 text-xs font-bold text-stone-700">
                <span>{parsedResult.ok ? parsedResult.data.chatBarText || '選單' : '選單'}</span>
                <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
              </div>
            </div>
          </div>

          {/* Image Controls */}
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/jpg"
              onChange={handleUploadImage}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 min-h-[42px] px-3 rounded-2xl bg-white border border-stone-200 hover:bg-cream-100 text-xs font-bold text-espresso-900 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ImagePlus className="w-4 h-4 text-amberwarm-600" />
              上傳圖文圖片
            </button>
            <button
              type="button"
              onClick={handleGenerateImage}
              className="flex-1 min-h-[42px] px-3 rounded-2xl bg-amberwarm-100 hover:bg-amberwarm-50 border border-amberwarm-200 text-xs font-bold text-amberwarm-700 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Wand2 className="w-4 h-4" />
              依版型產生底圖
            </button>
            {activeImage && (
              <button
                type="button"
                onClick={() => setActiveImage('')}
                className="min-h-[42px] px-3 rounded-2xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-bold flex items-center justify-center cursor-pointer"
                aria-label="清除自訂圖片"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Right: Raw LINE Rich Menu JSON Editor */}
        <div className="xl:col-span-7 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Code2 className="w-4 h-4 text-espresso-700" />
              <span className="text-xs font-bold text-espresso-900">
                LINE Messaging API Rich Menu JSON（可直接貼上修改）
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleFormatJson}
                className="min-h-[34px] px-3 rounded-xl bg-white border border-stone-200 text-[11px] font-bold text-espresso-700 hover:bg-cream-100 flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                格式化
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeJson);
                  onNotify('已複製圖文選單 JSON');
                }}
                className="min-h-[34px] px-3 rounded-xl bg-white border border-stone-200 text-[11px] font-bold text-espresso-700 hover:bg-cream-100 flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                複製 JSON
              </button>
            </div>
          </div>

          <textarea
            value={activeJson}
            onChange={(e) => setActiveJson(e.target.value)}
            spellCheck={false}
            rows={15}
            aria-label="LINE Rich Menu JSON 編輯器"
            className="w-full p-3.5 rounded-2xl bg-[#1E1A17] text-amber-100 font-mono text-xs leading-relaxed border border-stone-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-amberwarm-600"
          />

          {/* Status & Hints */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {parsedResult.ok ? (
              <div className="flex flex-wrap items-center gap-2 text-emerald-700 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  JSON 有效 · {parsedResult.data.size.width}×{parsedResult.data.size.height} ·{' '}
                  {parsedResult.data.areas.length} 個熱區
                </span>
                {chatBarLen > 14 && (
                  <span className="inline-flex items-center gap-1 text-amberwarm-700 bg-amberwarm-100 px-2 py-0.5 rounded-full">
                    <AlertTriangle className="w-3 h-3" />
                    chatBarText ({chatBarLen}字) 超過 14 字限制，部署時將自動截斷
                  </span>
                )}
              </div>
            ) : (
              <div className="inline-flex items-center gap-1 text-red-600 font-bold">
                <AlertTriangle className="w-3.5 h-3.5" />
                {parsedResult.error}
              </div>
            )}

            <span className="text-[11px] text-espresso-500 font-mono">
              支援變數：{'{{LIFF_ORDER_URL}}'} / {'{{LIFF_MEMBER_URL}}'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
