import { NextResponse } from 'next/server';
import {
  getLineAccessToken,
  setupStoreRichMenus,
  type StoreLineCredentials,
} from '@/lib/lineServer';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      storeId?: string;
      storeName?: string;
      lineConfig?: StoreLineCredentials;
      origin?: string;
    };

    const storeId = body.storeId || 'store';
    const storeName = body.storeName || 'WarmPOS 門市';
    const liffId = body.lineConfig?.liffId?.trim() || process.env.NEXT_PUBLIC_LIFF_ID?.trim();
    const baseAppUrl =
      body.origin && !body.origin.includes('vercel.app')
        ? body.origin
        : 'https://pos.terry0215.com';

    const liffOrderUrl = liffId
      ? `https://liff.line.me/${liffId}?storeId=${encodeURIComponent(storeId)}&tab=order`
      : `${baseAppUrl}/${encodeURIComponent(storeId)}/liff?tab=order`;
    const liffMemberUrl = liffId
      ? `https://liff.line.me/${liffId}?storeId=${encodeURIComponent(storeId)}&tab=member`
      : `${baseAppUrl}/${encodeURIComponent(storeId)}/liff?tab=member`;

    const token = await getLineAccessToken(body.lineConfig);
    if (!token) {
      return NextResponse.json({
        ok: true,
        mode: 'mock',
        preBindRichMenuId: `richmenu-mock-pre-${storeId}`,
        postBindRichMenuId: `richmenu-mock-post-${storeId}`,
        urls: { liffOrderUrl, liffMemberUrl },
        message: '目前為 Mock 預覽模式（尚未填入 LINE Channel Access Token 或 Secret）',
      });
    }

    const result = await setupStoreRichMenus({
      token,
      storeName,
      liffOrderUrl,
      liffMemberUrl,
      preBindRichMenuJson: body.lineConfig?.preBindRichMenuJson,
      postBindRichMenuJson: body.lineConfig?.postBindRichMenuJson,
      preBindImageDataUrl: body.lineConfig?.preBindImageDataUrl,
      postBindImageDataUrl: body.lineConfig?.postBindImageDataUrl,
    });

    return NextResponse.json({
      ok: true,
      mode: 'live',
      preBindRichMenuId: result.preBindRichMenuId,
      postBindRichMenuId: result.postBindRichMenuId,
      urls: { liffOrderUrl, liffMemberUrl },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Rich menu setup failed' },
      { status: 500 }
    );
  }
}
