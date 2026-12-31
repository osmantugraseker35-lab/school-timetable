import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { setDil, t } from '../src/dil.ts';
import { emptyDoc } from '../src/edit.ts';
import { en } from '../src/en.ts';
import { Engine } from '../src/engine.ts';
import { branchOf, KINDS, lessonsOf, short } from '../src/mufredat.ts';
import { COLORS, TYPES, WEEK } from '../src/ogrenci.ts';

const src = new URL('../src/', import.meta.url);
const code = readdirSync(src)
  .filter((name) => /\.tsx?$/.test(name) && !['en.ts', 'mufredatEn.ts'].includes(name))
  .map((name) => readFileSync(new URL(name, src), 'utf8'))
  .join('\n');

test('koddaki her metnin İngilizcesi var', () => {
  const used = [...code.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map((match) => match[1]!.replace(/\\t/g, '\t').replace(/\\n/g, '\n'));
  assert.deepEqual(
    used.filter((text) => !Object.hasOwn(en, text)),
    [],
  );
});

test('veriden gelen adların İngilizcesi var', () => {
  const names = [...WEEK, ...COLORS, ...Object.values(TYPES)];
  for (const kind of Object.values(KINDS)) {
    names.push(kind.ad, kind.karar, ...kind.dersler.map(([ad]) => ad), ...Object.keys(kind.alanlar ?? {}));
    names.push(...Object.values(kind.alanlar ?? {}).flatMap((grades) => Object.values(grades).flatMap((list) => list.map(([ad]) => ad))));
    if (kind.not) names.push(kind.not);
  }
  assert.deepEqual(
    [...new Set(names)].filter((name) => !Object.hasOwn(en, name)),
    [],
  );
});

test('sözlükte kullanılmayan metin kalmaz', () => {
  const dynamic = new Set([...Object.keys(en).filter((key) => code.includes(`'${key}'`)), ...WEEK, ...Object.keys(KINDS)]);
  const example = readFileSync(new URL('../../ornekler/lise.json', import.meta.url), 'utf8');
  const spare = Object.keys(en).filter((key) => !dynamic.has(key) && !example.includes(`"${key}"`) && !/[{}\t\n]/.test(key));
  // Müfredattaki adlar tablodan okunur, kodda tırnak içinde geçmez.
  const curriculum = readFileSync(new URL('mufredatEn.ts', src), 'utf8');
  assert.deepEqual(
    spare.filter((key) => !curriculum.includes(key)),
    [],
  );
});

test('İngilizcede yeni liste İngilizce gelir, branşı da uyar', () => {
  setDil('en');
  try {
    const names = lessonsOf('anadolu', 11, 'Sayısal').map(([ad]) => ad);
    assert.ok(names.includes('Turkish Language and Literature'));
    assert.ok(names.includes('Elective Mathematics'));
    assert.equal(branchOf('Elective Mathematics', 'anadolu'), 'Mathematics');
    assert.equal(branchOf('Science', 'ilkokul'), 'Homeroom');
    assert.equal(branchOf('Elective 2', 'anadolu'), null);
    assert.equal(short('Elective Physics'), 'E.Phy');
    assert.equal(t('{0} saat', 1), '1 hour');
    assert.equal(t('{0} saat', 3), '3 hours');
  } finally {
    setDil('tr');
  }
  assert.equal(t('{0} saat', 3), '3 saat');
});

test('çözücü cümlelerini istenen dilde kurar', () => {
  const wasm = new WebAssembly.Module(readFileSync(new URL('../src/cizelge.wasm', import.meta.url)));
  const engine = new Engine(new WebAssembly.Instance(wasm));
  const school = { ...emptyDoc.okul, siniflar: [{ ad: '9-A', kapali: [0] }], ogretmenler: [], dersler: [{ ad: 'Matematik', siniflar: ['9-A'], ogretmenler: [], dagilim: [2] }] };
  const first = (lang: 'tr' | 'en') => {
    engine.setSchool(school, lang);
    return engine.check([{ ders: 0, yer: 0, boy: 2 }]).ihlaller.map((found) => found.metin).join('\n');
  };
  assert.match(first('tr'), /kapalı: Pazartesi 1\. ders/);
  assert.match(first('en'), /closed: Monday period 1/);
  assert.throws(() => engine.setSchool({ ...school, gunler: [] }, 'en'), /A week has 1-7 days/);
});
