'use client';

import { useEffect, useRef, useState } from 'react';
import { readTableCheckoutCode } from '@/lib/tableCheckout';

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorWindow = Window & { BarcodeDetector?: new (options: { formats: string[] }) => Detector };

type CheckoutCode = NonNullable<ReturnType<typeof readTableCheckoutCode>>;
export function TableScanner({ storeId, onOrder }: { storeId: string; onOrder: (code: CheckoutCode) => boolean }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [camera, setCamera] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const callback = useRef(onOrder);
  useEffect(() => { callback.current = onOrder; }, [onOrder]);
  const accept = (code: string) => {
    const order = readTableCheckoutCode(code, storeId);
    if (order && callback.current(order)) { setValue(''); setError(''); setCamera(false); return true; }
    setError('無法開啟此筆待結帳訂單，請確認結帳碼。');
    return false;
  };
  useEffect(() => {
    if (!camera) return;
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const start = async () => {
      try {
        const Constructor = (window as DetectorWindow).BarcodeDetector;
        if (!Constructor || !navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
        const detector = new Constructor({ formats: ['qr_code'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stopped) { stream.getTracks().forEach((track) => track.stop()); return; }
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const scan = async () => {
          if (stopped || !video.current) return;
          try {
            const codes = await detector.detect(video.current);
            if (codes.length) {
              const order = readTableCheckoutCode(codes[0].rawValue, storeId);
              if (order && callback.current(order)) { setCamera(false); setError(''); return; }
              setError('無法開啟此筆待結帳訂單，請確認結帳碼。');
            }
          } catch { /* Wait for the next video frame. */ }
          if (!stopped) timer = window.setTimeout(() => void scan(), 400);
        };
        void scan();
      } catch {
        if (!stopped) { setError('此瀏覽器無法使用相機掃碼，請使用 USB 掃碼器或貼上結帳碼。'); setCamera(false); }
      }
    };
    void start();
    return () => { stopped = true; if (timer) window.clearTimeout(timer); stream?.getTracks().forEach((track) => track.stop()); };
  }, [camera, storeId]);
  return <section className="rounded-2xl bg-white border border-stone-200 p-3 space-y-2">
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); accept(value); }}>
      <label className="text-sm font-bold" htmlFor="table-code">桌位結帳掃碼</label>
      <input id="table-code" value={value} onChange={(e) => setValue(e.target.value)} placeholder="掃描器輸入或貼上結帳碼" className="flex-1 min-w-[150px] rounded-xl border p-2 text-sm" />
      <button className="rounded-xl bg-espresso-900 text-white px-3 py-2 text-sm font-bold" type="submit">開啟桌單</button>
      <button className="rounded-xl border px-3 py-2 text-sm" type="button" onClick={() => { setError(''); setCamera(!camera); }}>{camera ? '關閉相機' : '相機掃碼'}</button>
    </form>
    {camera && <video ref={video} muted playsInline className="w-full max-w-xs rounded-xl" />}
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
  </section>;
}
