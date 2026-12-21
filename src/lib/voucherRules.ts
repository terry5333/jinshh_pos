import type { DiscountConfig, GiftVoucher, OrderItem, Product } from '@/types/pos';

export function voucherIssue(voucher: GiftVoucher, items: OrderItem[], products: Product[], now = Date.now()): string | null {
  if (voucher.status !== 'available' || voucher.expiresAt <= now) return '優惠券已使用或已到期';
  const subtotal = items.filter((i) => !i.voucherId).reduce((n, i) => n + i.lineTotal, 0);
  if (subtotal < (voucher.minSpend ?? 0)) return `需滿 NT$${voucher.minSpend}`;
  if (voucher.rewardType === 'free_item') {
    const product = products.find((p) => p.id === voucher.freeProductId && p.available);
    const qty = items.filter((i) => !i.voucherId && i.productId === product?.id).reduce((n, i) => n + i.quantity, 0);
    if (!product || product.stock <= qty) return '指定贈菜已停售或庫存不足';
  }
  if (voucher.rewardType !== 'free_item' && !(voucher.rewardValue && voucher.rewardValue > 0)) return '優惠券折抵設定無效';
  return null;
}

export function applyVoucher(voucher: GiftVoucher, items: OrderItem[], products: Product[]): { items: OrderItem[]; discount: DiscountConfig } {
  const issue = voucherIssue(voucher, items, products);
  if (issue) throw new Error(issue);
  const next = items.filter((i) => !i.voucherId);
  const discount: DiscountConfig = { type: 'none', value: 0 };
  if (voucher.rewardType === 'free_item') {
    const product = products.find((p) => p.id === voucher.freeProductId)!;
    next.push({ id: `voucher-${voucher.id}`, voucherId: voucher.id, productId: product.id, productName: product.name,
      unitPrice: 0, originalUnitPrice: product.price, quantity: 1, selectedModifiers: [], lineTotal: 0, isComplimentary: true });
  } else {
    discount.type = voucher.rewardType === 'percent_discount' ? 'percent' : 'fixed';
    discount.value = voucher.rewardType === 'percent_discount' ? Math.min(100, voucher.rewardValue ?? 0) : voucher.rewardValue ?? 0;
    discount.reason = `優惠券：${voucher.title}`;
  }
  return { items: next, discount };
}
