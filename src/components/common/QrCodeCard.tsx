'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Check, ExternalLink } from 'lucide-react';

interface QrCodeCardProps {
  title: string;
  subtitle?: string;
  url: string;
  size?: number;
}

export function QrCodeCard({ title, subtitle, url, size = 180 }: QrCodeCardProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      width: size * 2,
      margin: 2,
      color: { dark: '#2C221E', light: '#FFFFFF' },
    })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [url, size]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-stone-200/80 p-4 shadow-soft flex flex-col items-center text-center gap-3">
      <div>
        <div className="text-sm font-bold text-espresso-900">{title}</div>
        {subtitle && <div className="text-xs text-espresso-500 mt-0.5">{subtitle}</div>}
      </div>

      <div className="rounded-2xl bg-cream-50 p-2.5 border border-stone-200/60">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`${title} 掃碼點餐 QR Code`}
            width={size}
            height={size}
            className="rounded-xl block"
          />
        ) : (
          <div
            style={{ width: size, height: size }}
            className="flex items-center justify-center text-xs text-espresso-400"
          >
            產生 QR 中...
          </div>
        )}
      </div>

      <div className="w-full flex items-center gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="flex-1 min-h-[38px] px-3 rounded-xl bg-cream-100 hover:bg-cream-200 text-espresso-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? '已複製網址' : '複製點餐網址'}</span>
        </button>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`開啟 ${title} 點餐頁`}
          className="min-h-[38px] px-3 rounded-xl bg-espresso-900 text-white text-xs font-bold hover:bg-espresso-700 flex items-center justify-center"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}
