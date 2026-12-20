import { NextResponse } from 'next/server';
import {
  getLineAccessToken,
  linkUserRichMenu,
  unlinkUserRichMenu,
  type StoreLineCredentials,
} from '@/lib/lineServer';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action: 'link_pre' | 'link_post' | 'unlink';
      lineUserId?: string;
      lineConfig?: StoreLineCredentials;
    };

    const userId = body.lineUserId?.trim();
    if (!userId) {
      return NextResponse.json({ error: '請填入要測試的 LINE User ID' }, { status: 400 });
    }

    const token = await getLineAccessToken(body.lineConfig);
    if (!token) {
      return NextResponse.json(
        { error: '尚未填入 LINE Channel Access Token 或 Channel ID + Secret' },
        { status: 400 }
      );
    }

    if (body.action === 'unlink') {
      const res = await unlinkUserRichMenu(token, userId);
      if (!res.ok) {
        return NextResponse.json({ error: res.error || '解除個人選單失敗' }, { status: 500 });
      }
      return NextResponse.json({ ok: true, message: '已解除該帳號的個人圖文選單，恢復為官方帳號預設（綁定前）選單' });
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

    return NextResponse.json({
      ok: true,
      message:
        body.action === 'link_post'
          ? `已成功將 ${userId} 切換為「綁定後選單」(${targetMenuId})`
          : `已成功將 ${userId} 切換為「綁定前選單」(${targetMenuId})`,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Rich menu link failed' },
      { status: 500 }
    );
  }
}
