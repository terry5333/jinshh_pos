import { NextResponse } from 'next/server';
import {
  getLineAccessToken,
  linkUserRichMenu,
  verifyLineSignature,
} from '@/lib/lineServer';

interface LineWebhookEvent {
  type: string;
  replyToken?: string;
  source?: {
    type?: string;
    userId?: string;
    groupId?: string;
    roomId?: string;
  };
  message?: {
    type?: string;
    text?: string;
  };
}

export async function GET() {
  return NextResponse.json({ ok: true, service: 'WarmPOS Multi-Store LINE Webhook' });
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-line-signature');

    if (process.env.LINE_CHANNEL_SECRET && !verifyLineSignature(rawBody, signature)) {
      return NextResponse.json({ error: 'Invalid LINE signature' }, { status: 401 });
    }

    const payload = JSON.parse(rawBody || '{}') as { events?: LineWebhookEvent[] };
    const events = payload.events ?? [];

    // LINE Webhook "Verify" sends an empty events array and expects HTTP 200
    if (events.length === 0) {
      return NextResponse.json({ ok: true, verified: true });
    }

    const token = await getLineAccessToken();
    if (!token) {
      return NextResponse.json({ ok: true, mode: 'mock', eventsCount: events.length });
    }

    const preBindMenuId = process.env.LINE_PRE_BIND_RICH_MENU_ID?.trim();

    for (const ev of events) {
      const userId = ev.source?.userId;
      if (ev.type === 'follow' && ev.replyToken) {
        if (userId && preBindMenuId) {
          await linkUserRichMenu(token, userId, preBindMenuId);
        }
        await fetch('https://api.line.me/v2/bot/message/reply', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            replyToken: ev.replyToken,
            messages: [
              {
                type: 'text',
                text: '歡迎加入！請點擊下方「加入會員」選單輸入姓名與手機號碼完成 LINE 會員綁定，即可開啟外帶線上點餐與會員集點中心！',
              },
            ],
          }),
        });
        continue;
      }

      if (ev.type === 'message' && ev.replyToken && userId) {
        const text = ev.message?.text?.trim() || '';
        const replyText =
          text.toUpperCase().startsWith('BIND-')
            ? `已收到您的員工綁定代碼（${text.toUpperCase()}）\n您的 LINE User ID 為：\n${userId}\n\n請將此 ID 填入 POS 首次設定或「設定 → 員工與圖形鎖」欄位，即可每日接收個人業績與店業績日報！`
            : text.toLowerCase().includes('id') || text.includes('綁定') || text.includes('店長')
            ? `您的 LINE User ID 為：\n${userId}\n\n請將此 ID 填入門市設定的 LINE User ID 欄位即可接收低庫存警報與每日業績報表。`
            : `已收到訊息！若要查詢員工或會員綁定用的 User ID，請輸入「id」或「綁定」；您的 User ID 為：${userId}`;

        await fetch('https://api.line.me/v2/bot/message/reply', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            replyToken: ev.replyToken,
            messages: [{ type: 'text', text: replyText }],
          }),
        });
      }
    }

    return NextResponse.json({ ok: true, handled: events.length });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Webhook error' },
      { status: 500 }
    );
  }
}
