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
    const userId = body.lineUserId?.trim() || '';
    const memberName = body.name?.trim() || '貴賓';
    const phone = body.phone?.trim() || '';

    const token = await getLineAccessToken(body.lineConfig);
    const isSyntheticUid =
      !userId ||
      userId.startsWith('U_MOCK_') ||
      userId.startsWith('U_LINE_') ||
      userId.startsWith('U_WEB_');

    if (!token) {
      return NextResponse.json({
        ok: true,
        mode: 'mock',
        switchedRichMenu: false,
        reason: '未設定門市 LINE Channel Access Token 或 Secret，僅以 Mock 模式儲存會員。',
      });
    }

    if (isSyntheticUid) {
      return NextResponse.json({
        ok: true,
        mode: 'mock',
        switchedRichMenu: false,
        reason:
          '未偵測到真實 LINE User ID（目前為一般網頁暫時 ID）。請從 LINE 內以 https://liff.line.me/... 連結開啟，並確認 LIFF Scope 已勾選 profile。',
      });
    }

    const postMenuId = body.lineConfig?.postBindRichMenuId?.trim() || '';
    let switchedRichMenu = false;
    let switchError: string | undefined;

    if (!postMenuId || postMenuId.startsWith('richmenu-mock-')) {
      switchError = '此門市尚未部署真實的「綁定後圖文選單」，請先至 /admin 點擊部署圖文選單。';
    } else {
      const linkRes = await linkUserRichMenu(token, userId, postMenuId);
      switchedRichMenu = linkRes.ok;
      if (!linkRes.ok) {
        switchError = linkRes.error || 'LINE linkUserRichMenu 失敗';
      }
    }

    const pushRes = await pushLineMessages(token, userId, [
      {
        type: 'text',
        text: `恭喜 ${memberName} 綁定「${storeName}」LINE 會員成功！\n手機號碼：${phone}\n\n下方圖文選單已為您解鎖「外帶點餐」與「會員中心」快捷功能，下次消費即可自動累積並兌換點數。`,
      },
    ]);

    return NextResponse.json({
      ok: true,
      mode: 'live',
      switchedRichMenu,
      switchError,
      pushed: pushRes.ok,
      pushError: pushRes.error,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Member bind notification failed' },
      { status: 500 }
    );
  }
}
