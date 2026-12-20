import { NextResponse } from 'next/server';
import { buildReceiptFlexMessage } from '@/lib/lineFlex';
import { getLineAccessToken, type StoreLineCredentials } from '@/lib/lineServer';
import type { Order } from '@/types/pos';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      order?: Order;
      memberPointsTotal?: number;
      lineUserId?: string;
      lineConfig?: StoreLineCredentials;
      flexPayload?: Record<string, unknown>;
    };

    if (!body.order) {
      return NextResponse.json({ error: 'Missing order payload' }, { status: 400 });
    }

    const flexPayload =
      body.flexPayload ?? buildReceiptFlexMessage(body.order, body.memberPointsTotal);

    const token = await getLineAccessToken(body.lineConfig);
    const recipientId = body.lineUserId;
    const canSendLive = Boolean(
      token && recipientId && !recipientId.startsWith('U_MOCK_') && !recipientId.startsWith('U_LINE_')
    );

    if (canSendLive) {
      const lineRes = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          to: recipientId,
          messages: [flexPayload],
        }),
      });

      if (!lineRes.ok) {
        const errText = await lineRes.text();
        return NextResponse.json(
          {
            ok: false,
            mode: 'live',
            error: `LINE Messaging API error: ${errText}`,
            flexPayload,
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        mode: 'live',
        flexPayload,
      });
    }

    return NextResponse.json({
      ok: true,
      mode: 'mock',
      message: 'Mock mode active: returning generated LINE Flex Message payload',
      flexPayload,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unexpected server error' },
      { status: 500 }
    );
  }
}
