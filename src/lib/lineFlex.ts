import type { Order, Product } from '@/types/pos';
import { STORE_NAME } from './seedData';

export function buildReceiptFlexMessage(
  order: Order,
  memberPointsTotal?: number
): Record<string, unknown> {
  const itemRows = order.items.map((item) => {
    const mods = item.selectedModifiers.map((m) => m.optionName).join(' / ');
    return {
      type: 'box',
      layout: 'vertical',
      margin: 'sm',
      contents: [
        {
          type: 'box',
          layout: 'horizontal',
          contents: [
            {
              type: 'text',
              text: `${item.productName} x${item.quantity}`,
              size: 'sm',
              color: '#2C221E',
              weight: 'bold',
              flex: 3,
              wrap: true,
            },
            {
              type: 'text',
              text: `NT$${item.lineTotal}`,
              size: 'sm',
              color: '#2C221E',
              align: 'end',
              flex: 1,
            },
          ],
        },
        ...(mods || item.note
          ? [
              {
                type: 'text',
                text: [mods, item.note ? `備註:${item.note}` : ''].filter(Boolean).join(' · '),
                size: 'xs',
                color: '#78665C',
                wrap: true,
              },
            ]
          : []),
      ],
    };
  });

  return {
    type: 'flex',
    altText: `${STORE_NAME} 電子收據 #${order.orderNumber} - NT$${order.total}`,
    contents: {
      type: 'bubble',
      styles: {
        header: { backgroundColor: '#F8F5F0' },
        footer: { backgroundColor: '#FDFCFA' },
      },
      header: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'text',
            text: STORE_NAME,
            weight: 'bold',
            size: 'md',
            color: '#2C221E',
          },
          {
            type: 'text',
            text: `電子收據 #${order.orderNumber} · ${order.type === 'dine-in' ? `內用 ${order.tableNo}` : order.tableNo}`,
            size: 'xs',
            color: '#A16207',
            weight: 'bold',
            margin: 'xs',
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        contents: [
          ...itemRows,
          { type: 'separator', margin: 'md' },
          {
            type: 'box',
            layout: 'horizontal',
            margin: 'md',
            contents: [
              { type: 'text', text: '小計', size: 'xs', color: '#78665C' },
              { type: 'text', text: `NT$${order.subtotal}`, size: 'xs', color: '#2C221E', align: 'end' },
            ],
          },
          ...(order.discount > 0
            ? [
                {
                  type: 'box',
                  layout: 'horizontal',
                  contents: [
                    { type: 'text', text: '整單折扣', size: 'xs', color: '#78665C' },
                    { type: 'text', text: `-NT$${order.discount}`, size: 'xs', color: '#B45309', align: 'end' },
                  ],
                },
              ]
            : []),
          ...(order.pointsUsed > 0
            ? [
                {
                  type: 'box',
                  layout: 'horizontal',
                  contents: [
                    { type: 'text', text: '點數折抵', size: 'xs', color: '#78665C' },
                    { type: 'text', text: `-NT$${order.pointsUsed}`, size: 'xs', color: '#B45309', align: 'end' },
                  ],
                },
              ]
            : []),
          {
            type: 'box',
            layout: 'horizontal',
            margin: 'sm',
            contents: [
              { type: 'text', text: '實付總額', size: 'md', weight: 'bold', color: '#2C221E' },
              { type: 'text', text: `NT$${order.total}`, size: 'lg', weight: 'bold', color: '#A16207', align: 'end' },
            ],
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'text',
            text:
              typeof memberPointsTotal === 'number'
                ? `本次獲得 ${order.pointsEarned} 點 · 累積會員點數：${memberPointsTotal} 點`
                : '綁定會員手機即可累積消費點數',
            size: 'xs',
            color: '#5C4D44',
            wrap: true,
          },
        ],
      },
    },
  };
}

export function buildLowStockFlexMessage(lowStockProducts: Product[]): Record<string, unknown> {
  return {
    type: 'flex',
    altText: `庫存警報：${lowStockProducts.length} 項商品低於安全庫存`,
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#FEF2F2',
        contents: [
          {
            type: 'text',
            text: '低庫存即時警報',
            weight: 'bold',
            size: 'md',
            color: '#B91C1C',
          },
          {
            type: 'text',
            text: STORE_NAME,
            size: 'xs',
            color: '#7F1D1D',
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        contents: lowStockProducts.map((p) => ({
          type: 'box',
          layout: 'horizontal',
          contents: [
            { type: 'text', text: p.name, size: 'sm', color: '#2C221E', flex: 3, wrap: true },
            {
              type: 'text',
              text: `剩 ${p.stock} (安全 ${p.safetyStock})`,
              size: 'sm',
              weight: 'bold',
              color: p.stock === 0 ? '#DC2626' : '#B45309',
              align: 'end',
              flex: 2,
            },
          ],
        })),
      },
    },
  };
}

export interface DailyReportPayload {
  dateLabel: string;
  totalRevenue: number;
  orderCount: number;
  avgOrderValue: number;
  voidCount: number;
  voidAmount: number;
  topProducts: Array<{ name: string; qty: number; revenue: number }>;
}

export function buildDailyReportFlexMessage(report: DailyReportPayload): Record<string, unknown> {
  return {
    type: 'flex',
    altText: `${STORE_NAME} 打烊日報表 (${report.dateLabel})：NT$${report.totalRevenue}`,
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#F8F5F0',
        contents: [
          {
            type: 'text',
            text: `打烊營運日報表 · ${report.dateLabel}`,
            weight: 'bold',
            size: 'md',
            color: '#2C221E',
          },
          {
            type: 'text',
            text: STORE_NAME,
            size: 'xs',
            color: '#78665C',
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        contents: [
          {
            type: 'box',
            layout: 'horizontal',
            contents: [
              { type: 'text', text: '今日實收營業額', size: 'sm', color: '#5C4D44' },
              {
                type: 'text',
                text: `NT$${report.totalRevenue.toLocaleString()}`,
                size: 'lg',
                weight: 'bold',
                color: '#A16207',
                align: 'end',
              },
            ],
          },
          {
            type: 'box',
            layout: 'horizontal',
            contents: [
              { type: 'text', text: '有效訂單 / 客單價', size: 'xs', color: '#78665C' },
              {
                type: 'text',
                text: `${report.orderCount} 單 / NT$${report.avgOrderValue}`,
                size: 'xs',
                color: '#2C221E',
                align: 'end',
              },
            ],
          },
          {
            type: 'box',
            layout: 'horizontal',
            contents: [
              { type: 'text', text: '作廢退貨統計', size: 'xs', color: '#78665C' },
              {
                type: 'text',
                text: `${report.voidCount} 筆 (NT$${report.voidAmount})`,
                size: 'xs',
                color: '#DC2626',
                align: 'end',
              },
            ],
          },
          { type: 'separator', margin: 'md' },
          {
            type: 'text',
            text: '今日熱銷前三名',
            size: 'xs',
            weight: 'bold',
            color: '#5C4D44',
            margin: 'sm',
          },
          ...(report.topProducts.length > 0
            ? report.topProducts.slice(0, 3).map((tp, idx) => ({
                type: 'box',
                layout: 'horizontal',
                contents: [
                  { type: 'text', text: `${idx + 1}. ${tp.name}`, size: 'xs', color: '#2C221E', flex: 3 },
                  { type: 'text', text: `${tp.qty} 份`, size: 'xs', color: '#78665C', align: 'end', flex: 1 },
                ],
              }))
            : [{ type: 'text', text: '尚無銷售紀錄', size: 'xs', color: '#9B8A80' }]),
        ],
      },
    },
  };
}
