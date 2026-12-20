import { NextResponse } from 'next/server';
import { getLineAccessToken, verifyLineSignature } from '@/lib/lineServer';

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
  return NextResponse.json({ ok: true, service: 'WarmPOS LINE Webhook' });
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

    for (const ev of events) {
      if (ev.type === 'message' && ev.replyToken && ev.source?.userId) {
        const text = ev.message?.text?.trim() || '';
        const userId = ev.source.userId;

        const replyText =
          text.toLowerCase().includes('id') || text.includes('綁定') || text.includes('店長')
            ? `您的 LINE User ID 為：\n${userId}\n\n請將此 ID 填入系統環境變數 LINE_MANAGER_USER_ID 即可接收低庫存警報與打烊日報表。`
            : `已收到訊息！若要查詢店長推播綁定用的 User ID，請輸入「id」或「綁定」；目前您的 User ID 為：${userId}`;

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
