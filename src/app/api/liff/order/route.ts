import { NextResponse } from 'next/server';
import type { OrderItem, OrderType } from '@/types/pos';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      type?: OrderType;
      tableNo?: string;
      items?: OrderItem[];
      memberPhone?: string;
      memberName?: string;
    };

    if (!body.items || !Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ error: 'Order items required' }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      acceptedAt: Date.now(),
      mode: process.env.NEXT_PUBLIC_LIFF_ID ? 'live' : 'mock',
      summary: {
        itemCount: body.items.reduce((s, i) => s + i.quantity, 0),
        type: body.type ?? 'takeout',
        tableNo: body.tableNo ?? '外帶',
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unexpected server error' },
      { status: 500 }
    );
  }
}
