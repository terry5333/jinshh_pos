const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/lib/storeFingerprint.ts');
const compiled = new Module(filename, module);
compiled.filename = filename;
compiled._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
const { storeFingerprint } = compiled.exports;

test('remote field order and omitted undefined fields do not change the store fingerprint', () => {
  assert.equal(storeFingerprint({ shifts: [{ id: '1', endedAt: undefined }], settings: { isOpen: true } }),
    storeFingerprint({ settings: { isOpen: true }, shifts: [{ id: '1' }] }));
  assert.notEqual(storeFingerprint({ settings: { isOpen: true } }), storeFingerprint({ settings: { isOpen: false } }));
});
