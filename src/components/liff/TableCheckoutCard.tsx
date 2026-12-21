'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { Order } from '@/types/pos';
import { tableCheckoutCode } from '@/lib/tableCheckout';

export function TableCheckoutCard({ order, storeId }: { order: Order; storeId: string }) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    let current = true;
    void QRCode.toDataURL(tableCheckoutCode(storeId, order.tableNo), { width: 320, margin: 3 })
      .then((data) => { if (current) setQr(data); });
    return () => { current = false; };
  }, [storeId, order.tableNo]);
  return <section role="status" className="mb-4 rounded-3xl bg-white border border-emerald-200 p-5 text-center space-y-3">
    <p className="text-xs font-bold text-emerald-700">訂單已送出</p>
    <h2 className="text-2xl font-extrabold text-[#29241f]">請至櫃檯結帳</h2>
    {qr && <img src={qr} alt="桌位結帳 QR Code" className="mx-auto w-48 h-48" />}
    <p className="text-xs text-stone-600">請出示此 QR Code 供櫃檯掃描</p>
    <div className="text-left border-t border-stone-200 pt-3 space-y-2">
      <h3 className="font-bold">內用訂單資訊 · {order.tableNo} · #{order.orderNumber}</h3>
      {order.items.map((item) => <div key={item.id} className="flex justify-between text-sm">
        <span>{item.productName} × {item.quantity}</span><span>NT${item.lineTotal}</span>
      </div>)}
      <p className="text-right font-extrabold">合計 NT${order.total.toLocaleString()}</p>
    </div>
  </section>;
}
