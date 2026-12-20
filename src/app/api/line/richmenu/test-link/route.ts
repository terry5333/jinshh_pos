import { NextResponse } from 'next/server';
import {
  getLineAccessToken,
  inspectLineRichMenus,
  linkUserRichMenu,
  unlinkUserRichMenu,
  type StoreLineCredentials,
} from '@/lib/lineServer';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action: 'inspect' | 'link_pre' | 'link_post' | 'unlink';
      lineUserId?: string;
      lineConfig?: StoreLineCredentials;
    };

    const token = await getLineAccessToken(body.lineConfig);
    if (!token) {
      return NextResponse.json(
        { error: '尚未填入 LINE Channel Access Token 或 Channel ID + Secret' },
        { status: 400 }
      );
    }

    const userId = body.lineUserId?.trim() || '';

    if (body.action === 'inspect') {
      const status = await inspectLineRichMenus(token, userId || undefined);
      return NextResponse.json({
        ok: true,
        status,
        message: userId
          ? status.userProfileError
            ? `查無此 User ID（${status.userProfileError}）。請確認 User ID 與此官方帳號屬於同一個 LINE Provider 且已加為好友！`
            : `帳號「${status.userProfileName || userId}」目前個人綁定選單：${
                status.userRichMenuId || '（無個人選單，使用預設選單）'
              }｜全體預設選單：${status.defaultRichMenuId || '無'}｜OA 選單總數：${status.richMenus.length}`
          : `OA 全體預設選單：${status.defaultRichMenuId || '無'}｜已建立選單數：${status.richMenus.length}`,
      });
    }

    if (!userId) {
      return NextResponse.json({ error: '請填入要測試的 LINE User ID' }, { status: 400 });
    }

    if (body.action === 'unlink') {
      const res = await unlinkUserRichMenu(token, userId);
      if (!res.ok) {
        return NextResponse.json({ error: res.error || '解除個人選單失敗' }, { status: 500 });
      }
      const status = await inspectLineRichMenus(token, userId);
      return NextResponse.json({
        ok: true,
        status,
        message: `已解除 ${userId} 的個人圖文選單，目前將套用全體預設選單：${status.defaultRichMenuId || '無'}`,
      });
    }

    const targetMenuId =
      body.action === 'link_post'
        ? body.lineConfig?.postBindRichMenuId?.trim()
        : body.lineConfig?.preBindRichMenuId?.trim();

    if (!targetMenuId || targetMenuId.startsWith('richmenu-mock-')) {
      return NextResponse.json(
        { error: '尚未部署對應的真實圖文選單 ID，請先點擊上方「儲存並部署至 LINE 圖文選單」' },
        { status: 400 }
      );
    }

    const res = await linkUserRichMenu(token, userId, targetMenuId);
    if (!res.ok) {
      return NextResponse.json(
        {
          error: `切換失敗：${res.error}（請確認該 User ID 屬於同一個 LINE Provider 下的官方帳號且已加好友）`,
        },
        { status: 500 }
      );
    }

    const status = await inspectLineRichMenus(token, userId);
    return NextResponse.json({
      ok: true,
      status,
      message:
        body.action === 'link_post'
          ? `LINE 伺服器確認已切換為「綁定後選單」(${status.userRichMenuId || targetMenuId})！若手機 LINE 畫面沒變，請退出該官方帳號聊天室再重新點進去。`
          : `LINE 伺服器確認已切換為「綁定前選單」(${status.userRichMenuId || targetMenuId})！若手機 LINE 畫面沒變，請退出聊天室再重新點進去。`,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Rich menu link failed' },
      { status: 500 }
    );
  }
}
