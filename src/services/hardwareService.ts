/**
 * WebSerial ESC/POS thermal receipt printer & RJ11 cash drawer service.
 * Provides hardware serial support when connected via USB/Bluetooth COM port,
 * and falls back smoothly to browser thermal print preview (`window.print()`).
 */

import type { Order } from '@/types/pos';

interface SerialPortLike {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  writable: WritableStream<Uint8Array> | null;
}

let activeSerialPort: SerialPortLike | null = null;

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export function hasConnectedSerialPrinter(): boolean {
  return activeSerialPort !== null;
}

export async function connectThermalPrinter(baudRate = 9600): Promise<{
  connected: boolean;
  label: string;
}> {
  if (!isWebSerialSupported()) {
    throw new Error('此瀏覽器不支援 WebSerial，將自動改用熱感應列印預覽');
  }
  const nav = navigator as unknown as {
    serial: {
      requestPort: () => Promise<SerialPortLike>;
    };
  };
  const port = await nav.serial.requestPort();
  await port.open({ baudRate });
  activeSerialPort = port;
  return {
    connected: true,
    label: `ESC/POS 序列埠出單機 (${baudRate} bps)`,
  };
}

export async function disconnectThermalPrinter(): Promise<void> {
  if (activeSerialPort) {
    try {
      await activeSerialPort.close();
    } catch {
      // ignore already-closed error
    }
    activeSerialPort = null;
  }
}

async function writeEscPosBytes(bytes: Uint8Array): Promise<void> {
  if (!activeSerialPort || !activeSerialPort.writable) {
    throw new Error('尚未連結實體出單機');
  }
  const writer = activeSerialPort.writable.getWriter();
  try {
    await writer.write(bytes);
  } finally {
    writer.releaseLock();
  }
}

/**
 * Sends ESC p m t1 t2 (0x1B 0x70 0x00 0x19 0xFA) to trigger RJ11 cash drawer kick.
 */
export async function triggerCashDrawerPulse(): Promise<{
  mode: 'hardware' | 'simulated';
  message: string;
}> {
  const pulseCmd = new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]);
  if (activeSerialPort && activeSerialPort.writable) {
    await writeEscPosBytes(pulseCmd);
    return { mode: 'hardware', message: '已透過 ESC/POS 出單機開啟錢櫃' };
  }
  return {
    mode: 'simulated',
    message: '錢櫃彈開訊號已模擬觸發（尚未連接實體 WebSerial 出單機）',
  };
}

export async function printEscPosReceipt(
  storeName: string,
  order: Order,
  openCashDrawer = false
): Promise<{ mode: 'hardware' | 'browser-print'; message: string }> {
  if (!activeSerialPort || !activeSerialPort.writable) {
    return {
      mode: 'browser-print',
      message: '未連接 WebSerial 序列埠，請使用熱感應紙視窗列印',
    };
  }

  const encoder = new TextEncoder();
  const lines = [
    storeName,
    `單號: #${order.orderNumber}  (${order.type === 'dine-in' ? order.tableNo : '外帶'})`,
    `時間: ${new Date(order.createdAt).toLocaleString('zh-TW')}`,
    '--------------------------------',
    ...order.items.map(
      (i) =>
        `${i.productName} x${i.quantity}   $${i.lineTotal}` +
        (i.selectedModifiers.length > 0
          ? `\n  (${i.selectedModifiers.map((m) => m.optionName).join(', ')})`
          : '')
    ),
    '--------------------------------',
    `合計: NT$${order.total}`,
    '\n\n\n',
  ].join('\n');

  const initCmd = new Uint8Array([0x1b, 0x40]); // ESC @ initialize
  const bodyBytes = encoder.encode(lines);
  const cutCmd = new Uint8Array([0x1d, 0x56, 0x41, 0x03]); // GS V A partial cut
  const drawerCmd = openCashDrawer
    ? new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa])
    : new Uint8Array([]);

  const payload = new Uint8Array(
    initCmd.length + bodyBytes.length + cutCmd.length + drawerCmd.length
  );
  let offset = 0;
  payload.set(initCmd, offset);
  offset += initCmd.length;
  payload.set(bodyBytes, offset);
  offset += bodyBytes.length;
  payload.set(cutCmd, offset);
  offset += cutCmd.length;
  if (drawerCmd.length > 0) {
    payload.set(drawerCmd, offset);
  }

  await writeEscPosBytes(payload);
  return {
    mode: 'hardware',
    message: openCashDrawer ? '已印出收據並開啟錢櫃' : '已印出實體熱感應收據',
  };
}
