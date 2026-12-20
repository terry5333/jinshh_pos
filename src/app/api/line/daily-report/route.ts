import { NextResponse } from 'next/server';
import {
  buildDailyReportFlexMessage,
  type DailyReportPayload,
} from '@/lib/lineFlex';
import {
  getLineAccessToken,
  pushLineMessages,
  type StoreLineCredentials,
} from '@/lib/lineServer';

interface StaffSalesSummary {
  staffId: string;
  staffName: string;
  lineUserId?: string;
  orderCount: number;
  revenue: number;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      storeName?: string;
      report?: DailyReportPayload;
      staffSummaries?: StaffSalesSummary[];
      lineConfig?: StoreLineCredentials;
      flexPayload?: Record<string, unknown>;
    };

    if (!body.report && !body.flexPayload) {
      return NextResponse.json({ error: 'Missing daily report payload' }, { status: 400 });
    }

    const storeFlex =
      body.flexPayload ?? buildDailyReportFlexMessage(body.report as DailyReportPayload);
    const token = await getLineAccessToken(body.lineConfig);
    const managerUserId =
      body.lineConfig?.managerLineUserId?.trim() || process.env.LINE_MANAGER_USER_ID?.trim();

    if (!token) {
      return NextResponse.json({
        ok: true,
        mode: 'mock',
        sentCount: body.staffSummaries?.filter((s) => Boolean(s.lineUserId)).length ?? 0,
        flexPayload: storeFlex,
      });
    }

    const sentTargets = new Set<string>();
    const errors: string[] = [];

    if (managerUserId && !managerUserId.startsWith('U_MOCK_')) {
      const res = await pushLineMessages(token, managerUserId, [storeFlex]);
      if (res.ok) sentTargets.add(managerUserId);
      else if (res.error) errors.push(res.error);
    }

    // Also push store report + personal daily performance to every LINE-bound employee
    for (const staff of body.staffSummaries ?? []) {
      const uid = staff.lineUserId?.trim();
      if (!uid || uid.startsWith('U_MOCK_') || uid.startsWith('U_LINE_')) continue;
      const personalMsg = {
        type: 'text',
        text: `【${body.storeName || '門市'} 每日個人業績回報】\n夥伴：${staff.staffName}\n今日經手單數：${staff.orderCount} 單\n今日累計業績：NT$${staff.revenue.toLocaleString()}\n感謝您今日的辛勤付出！`,
      };
      const messages = sentTargets.has(uid) ? [personalMsg] : [storeFlex, personalMsg];
      const res = await pushLineMessages(token, uid, messages);
      if (res.ok) sentTargets.add(uid);
      else if (res.error) errors.push(res.error);
    }

    return NextResponse.json({
      ok: sentTargets.size > 0 || errors.length === 0,
      mode: 'live',
      sentCount: sentTargets.size,
      errors: errors.length > 0 ? errors : undefined,
      flexPayload: storeFlex,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Daily report error' },
      { status: 500 }
    );
  }
}
