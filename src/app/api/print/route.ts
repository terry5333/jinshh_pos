import { NextResponse } from 'next/server';
import { Socket } from 'node:net';
import type { Order } from '@/types/pos';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const { ip, port = 9100, storeName, order } = await request.json() as {
      ip: string; port?: number; storeName: string; order?: Order;
    };
    const parts = typeof ip === 'string' ? ip.split('.').map(Number) : [];
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255) ||
      !(parts[0] === 10 || (parts[0] === 192 && parts[1] === 168) || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31)) ||
      !Number.isInteger(port) || port < 1 || port > 65535) {
      return NextResponse.json({ error: '請輸入有效的區域網路印表機 IP 與連接埠' }, { status: 400 });
    }
    const lines = order ? [
      storeName || '門市', '廚房出單', `單號 #${order.orderNumber}`,
      order.type === 'dine-in' ? `內用 ${order.tableNo}` : order.source === 'phone' ? `電話 ${order.customerName || ''} ${order.customerPhone || ''}` : '外帶',
      new Date(order.createdAt).toLocaleString('zh-TW'), '------------------------',
      ...order.items.map((i) => `${i.productName} x${i.quantity}\n${i.selectedModifiers.map((m) => m.optionName).join(' / ')} ${i.note || ''}`),
      '------------------------', `合計 NT$${order.total}`, '', '', '',
    ] : [storeName || '門市', 'IP 出單機測試', new Date().toLocaleString('zh-TW'), '', '', ''];
    const bytes = Buffer.concat([Buffer.from([0x1b, 0x40]), Buffer.from(lines.join('\n') + '\n', 'utf8'), Buffer.from([0x1d, 0x56, 0x41, 0x03])]);
    await new Promise<void>((resolve, reject) => {
      const socket = new Socket();
      socket.setTimeout(5000);
      socket.once('timeout', () => { socket.destroy(); reject(new Error('連線逾時')); });
      socket.once('error', reject);
      socket.connect(port, ip, () => socket.end(bytes, () => { socket.destroy(); resolve(); }));
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: '無法連線至出單機，請確認主機可連到印表機與連接埠' }, { status: 502 });
  }
}
