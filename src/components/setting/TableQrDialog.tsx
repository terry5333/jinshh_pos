'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, X } from 'lucide-react';
import { QrCodeCard } from '@/components/common/QrCodeCard';
import type { DiningTable } from '@/types/pos';

interface TableQrDialogProps {
  table: DiningTable;
  storeId: string;
  storeName: string;
  baseUrl: string;
  onClose: () => void;
}

export function TableQrDialog({ table, storeId, storeName, baseUrl, onClose }: TableQrDialogProps) {
  const [downloadUrl, setDownloadUrl] = useState('');
  const [error, setError] = useState('');
  const url = new URL(baseUrl);
  url.searchParams.set('storeId', storeId);
  url.searchParams.set('tab', 'order');
  url.searchParams.set('table', table.name);
  const orderUrl = url.toString();

  useEffect(() => {
    let active = true;
    setDownloadUrl('');
    setError('');
    const createCard = async () => {
      try {
        const qr = await QRCode.toDataURL(orderUrl, { width: 640, margin: 4, errorCorrectionLevel: 'M' });
        const image = new Image();
        image.src = qr;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 720;
        canvas.height = 840;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, 720, 840);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#29241f';
        ctx.font = 'bold 34px sans-serif';
        ctx.fillText(storeName || '門市點餐', 360, 48, 670);
        ctx.font = 'bold 42px sans-serif';
        ctx.fillText(`${table.name} · 掃碼點餐`, 360, 102, 670);
        ctx.drawImage(image, 40, 116, 640, 640);
        ctx.font = '24px sans-serif';
        ctx.fillText('開啟相機或 LINE 掃描 QR Code', 360, 805, 670);
        if (active) setDownloadUrl(canvas.toDataURL('image/png'));
      } catch {
        if (active) setError('桌位圖卡產生失敗，請關閉後重試。');
      }
    };
    void createCard();
    return () => { active = false; };
  }, [orderUrl, storeName, table.name]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog"
    aria-modal="true" aria-labelledby="table-qr-title" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-3xl bg-white p-5 space-y-4 shadow-xl">
      <div className="flex items-center justify-between gap-3">
        <h2 id="table-qr-title" className="text-lg font-bold text-espresso-900">桌邊點餐 QR Code</h2>
        <button type="button" onClick={onClose} aria-label="關閉" className="rounded-full bg-cream-100 p-2"><X size={18} /></button>
      </div>
      <QrCodeCard title={`${storeName} · ${table.name}`} subtitle="掃描後直接開啟此桌的內用菜單" url={orderUrl} size={180} />
      <p className="text-xs text-espresso-500 break-all">{orderUrl}</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <a href={downloadUrl || undefined} download={`${storeId}-${table.name}-QR.png`}
        aria-disabled={!downloadUrl} className={`flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold ${downloadUrl ? 'bg-espresso-900 text-white' : 'bg-stone-200 text-stone-500'}`}>
        <Download size={17} /> 下載桌位圖卡 PNG
      </a>
    </div>
  </div>;
}
