import assert from 'node:assert/strict';
import { test } from 'node:test';

const store = new Map<string, string>();
Object.assign(globalThis, { sessionStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value), removeItem: (key: string) => store.delete(key) } });

test('dil değişirken yazılan taslak yeni sayfada bir kez geri gelir', async () => {
  const { keepDrafts } = await import('../src/taslak.ts');
  keepDrafts([
    { value: 'Robotik', dataset: { koru: 'ad' } },
    { value: '', dataset: { koru: 'saat' } },
    { dataset: { koru: 'satirlar', deger: '["Satranç"]' } },
  ]);
  // Yenilenen sayfa modülü baştan yükler.
  const reloaded = '../src/taslak.ts?yeni';
  const { takeDraft } = (await import(reloaded)) as typeof import('../src/taslak.ts');
  assert.equal(takeDraft('ad'), 'Robotik');
  assert.equal(takeDraft('ad'), undefined);
  assert.equal(takeDraft('saat'), undefined);
  assert.equal(takeDraft('satirlar'), '["Satranç"]');
  assert.equal(store.size, 0);
});
