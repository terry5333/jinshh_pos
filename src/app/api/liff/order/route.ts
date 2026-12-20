import { NextResponse } from 'next/server';
import {
  getLineAccessToken,
  pushLineMessages,
  type StoreLineCredentials,
} from '@/lib/lineServer';
import type { OrderItem, OrderType } from '@/types/pos';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      storeName?: string;
      orderNumber?: string;
      type?: OrderType;
      tableNo?: string;
      items?: OrderItem[];
      total?: number;
      checkoutTiming?: 'pay_first' | 'pay_after';
      memberPhone?: string;
      memberName?: string;
      lineUserId?: string;
      lineConfig?: StoreLineCredentials;
    };

    if (!body.items || !Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: 'Order items required' }, { status: 400 });
    }

    const token = await getLineAccessToken(body.lineConfig);
    const uid = body.lineUserId?.trim() || '';
    const isRealLineUser = Boolean(
      uid && !uid.startsWith('U_MOCK_') && !uid.startsWith('U_LINE_') && !uid.startsWith('U_WEB_')
    );

    let linePushed = false;
    let linePushError: string | undefined;

    if (token && isRealLineUser) {
      const storeLabel = body.storeName || 'WarmPOS 門市';
      const orderNo = body.orderNumber ? `#${body.orderNumber}` : '';
      const modeLabel =
        body.type === 'dine-in'
          ? `內用（${body.tableNo || '桌位'}）`
          : '外帶自取';
      const itemsText = body.items
        .map(
          (i) =>
            `• ${i.productName} × ${i.quantity}（NT$${i.lineTotal}）`
        )
        .join('\n');
      const timingNote =
        body.checkoutTiming === 'pay_first'
          ? '※ 門市採先結帳模式：請前往櫃檯完成結帳後，廚房即開始製作。'
          : '※ 訂單已送至廚房開始製作，請於取餐或離席前至櫃檯結帳即可。';

      const msg = [
        `【${storeLabel}】訂單成立通知 ${orderNo}`,
        `類型：${modeLabel}`,
        itemsText,
        `合計：NT$${body.total ?? 0}`,
        timingNote,
      ].join('\n\n');

      const pushRes = await pushLineMessages(token, uid, [
        { type: 'text', text: msg },
      ]);
      linePushed = pushRes.ok;
      linePushError = pushRes.error;
    }

    return NextResponse.json({
      ok: true,
      acceptedAt: Date.now(),
      mode: token && isRealLineUser ? 'live' : 'mock',
      linePushed,
      linePushError,
      summary: {
        itemCount: body.items.reduce((s, i) => s + i.quantity, 0),
        type: body.type ?? 'takeout',
        tableNo: body.tableNo ?? '外帶',
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unexpected server error' },
      { status: 500 }
    );
  }
}
