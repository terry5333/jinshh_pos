const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const filename = path.resolve(__dirname, '../src/lib/voucherRules.ts');
const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const compiled = new Module(filename, module);
compiled.filename = filename;
compiled._compile(source, filename);
const { applyVoucher, voucherIssue } = compiled.exports;
const items = [{ id: 'a', productId: 'tea', productName: '茶', unitPrice: 100, quantity: 2, lineTotal: 200, selectedModifiers: [] }];
const products = [{ id: 'side', name: '小菜', price: 50, stock: 3, available: true }];
const voucher = { id: 'v1', title: '優惠', status: 'available', expiresAt: Date.now() + 60000, rewardType: 'fixed_discount', rewardValue: 30 };

test('fixed and percentage discounts use the configured values', () => {
  assert.equal(applyVoucher(voucher, items, products).discount.value, 30);
  assert.deepEqual(applyVoucher({ ...voucher, rewardType: 'percent_discount', rewardValue: 10 }, items, products).discount,
    { type: 'percent', value: 10, reason: '優惠券：優惠' });
});
test('gift is added once and removed when switching coupons', () => {
  const gift = applyVoucher({ ...voucher, rewardType: 'free_item', freeProductId: 'side' }, items, products);
  assert.equal(gift.items.length, 2);
  assert.equal(gift.items[1].lineTotal, 0);
  assert.equal(applyVoucher(voucher, gift.items, products).items.length, 1);
});
test('expired, used, below minimum and unavailable gifts are rejected', () => {
  assert.ok(voucherIssue({ ...voucher, expiresAt: 0 }, items, products));
  assert.ok(voucherIssue({ ...voucher, status: 'used' }, items, products));
  assert.ok(voucherIssue({ ...voucher, minSpend: 201 }, items, products));
  assert.ok(voucherIssue({ ...voucher, rewardType: 'free_item', freeProductId: 'side' }, items, [{ ...products[0], stock: 0 }]));
});
