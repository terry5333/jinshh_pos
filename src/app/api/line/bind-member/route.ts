import { NextResponse } from 'next/server';
import {
  getLineAccessToken,
  linkUserRichMenu,
  pushLineMessages,
  type StoreLineCredentials,
} from '@/lib/lineServer';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      storeName?: string;
      lineUserId?: string;
      name?: string;
      phone?: string;
      lineConfig?: StoreLineCredentials;
    };

    const storeName = body.storeName || 'WarmPOS 門市';
    const userId = body.lineUserId?.trim();
    const memberName = body.name?.trim() || '貴賓';
    const phone = body.phone?.trim() || '';

    const token = await getLineAccessToken(body.lineConfig);
    const isRealLineUser = Boolean(
      userId && !userId.startsWith('U_MOCK_') && !userId.startsWith('U_LINE_')
    );

    if (!token || !isRealLineUser || !userId) {
      return NextResponse.json({
        ok: true,
        mode: 'mock',
        switchedRichMenu: Boolean(body.lineConfig?.postBindRichMenuId),
        message: '已完成會員綁定（Mock 模式：圖文選單已切換為左「外帶點餐」/ 右「會員中心」）',
      });
    }

    let switchedRichMenu = false;
    if (body.lineConfig?.postBindRichMenuId) {
      const linkRes = await linkUserRichMenu(
        token,
        userId,
        body.lineConfig.postBindRichMenuId
      );
      switchedRichMenu = linkRes.ok;
    }

    await pushLineMessages(token, userId, [
      {
        type: 'text',
        text: `恭喜 ${memberName} 綁定「${storeName}」LINE 會員成功！\n手機號碼：${phone}\n\n下方圖文選單已為您解鎖「外帶點餐」與「會員中心」快捷功能，下次消費即可自動累積並兌換點數。`,
      },
    ]);

    return NextResponse.json({
      ok: true,
      mode: 'live',
      switchedRichMenu,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Member bind notification failed' },
      { status: 500 }
    );
  }
}
