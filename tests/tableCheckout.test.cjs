const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/lib/tableCheckout.ts');
const source = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const compiled = new Module(filename, module);
compiled.filename = filename;
compiled._compile(source, filename);
const { isUnpaidDineOrder } = compiled.exports;

test('paid orders never keep a table red even while kitchen is preparing', () => {
  assert.equal(isUnpaidDineOrder({ type: 'dine-in', status: 'preparing', paid: true }), false);
  assert.equal(isUnpaidDineOrder({ type: 'dine-in', status: 'pending', paid: true }), false);
});
test('unpaid dine orders remain visible until paid or voided', () => {
  assert.equal(isUnpaidDineOrder({ type: 'dine-in', status: 'completed', paid: false }), true);
  assert.equal(isUnpaidDineOrder({ type: 'dine-in', status: 'voided', paid: false }), false);
  assert.equal(isUnpaidDineOrder({ type: 'takeout', status: 'pending', paid: false }), false);
});
