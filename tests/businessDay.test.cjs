const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/lib/businessDay.ts');
const compiled = new Module(filename, module);
compiled.filename = filename;
compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { hasTodayShift } = compiled.exports;

test('a shift must be open on the current Taipei business date', () => {
  const start = Date.parse('2026-12-20T23:30:00+08:00');
  assert.equal(hasTodayShift([{ startedAt: start }], Date.parse('2026-12-20T23:59:00+08:00')), true);
  assert.equal(hasTodayShift([{ startedAt: start }], Date.parse('2026-12-21T00:01:00+08:00')), false);
  assert.equal(hasTodayShift([{ startedAt: start, endedAt: start + 1000 }], start + 2000), false);
  assert.equal(hasTodayShift(undefined, start), false);
});
