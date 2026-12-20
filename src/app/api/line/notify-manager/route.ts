import { NextResponse } from 'next/server';
import {
  buildDailyReportFlexMessage,
  buildLowStockFlexMessage,
  type DailyReportPayload,
} from '@/lib/lineFlex';
import { getLineAccessToken, type StoreLineCredentials } from '@/lib/lineServer';
import type { Product } from '@/types/pos';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      kind: 'low_stock' | 'daily_report';
      products?: Product[];
      report?: DailyReportPayload;
      lineConfig?: StoreLineCredentials;
      flexPayload?: Record<string, unknown>;
    };

    let flexPayload = body.flexPayload;
    if (!flexPayload) {
      if (body.kind === 'low_stock' && body.products) {
        flexPayload = buildLowStockFlexMessage(body.products);
      } else if (body.kind === 'daily_report' && body.report) {
        flexPayload = buildDailyReportFlexMessage(body.report);
      }
    }

    if (!flexPayload) {
      return NextResponse.json({ error: 'Invalid notification payload' }, { status: 400 });
    }

    const token = await getLineAccessToken(body.lineConfig);
    const managerUserId =
      body.lineConfig?.managerLineUserId?.trim() || process.env.LINE_MANAGER_USER_ID?.trim();

    if (token && managerUserId) {
      const lineRes = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          to: managerUserId,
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
      message: 'Mock mode active: manager notification Flex Message generated',
      flexPayload,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unexpected server error' },
      { status: 500 }
    );
  }
}
