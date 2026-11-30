import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  Efemerides, MDE, GradeHorizontes, baseLocal, azEl, latlonParaXY, xyParaLatLon, horizonte, series, metricas,
  fracaoDisco, ranking, atende, explicar, assistente, melhoresDatas, incerteza,
} from '../js/motor.js';

const P = new URL('../dados/processados/', import.meta.url);
const cfg = JSON.parse(readFileSync(new URL('config.json', P)));
const locais = JSON.parse(readFileSync(new URL('locais.json', P)));
const val = JSON.parse(readFileSync(new URL('validacao.json', P)));
const buf = (n) => { const b = readFileSync(new URL(n, P)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const ef = new Efemerides(new Float32Array(buf('efemerides.bin')), cfg.efemerides);
const mde = new MDE(new Int16Array(buf('mde_web.bin')), cfg.mde_web.n, cfg.mde_web.escala_m, cfg.mde_web.centro_px);
const local = (l, alt = '2') => ({ ...l, nome: l.nome, h0: l.altura_solo_m, elev: l.horizontes[alt].elev, dist_km: l.horizontes[alt].dist_km, alturaObs: +alt });

test('projeção polar: ida e volta', () => {
  for (const [lat, lon] of [[-89.5, 10], [-86, 200], [-88.1, 359]]) {
    const [x, y] = latlonParaXY(lat, lon); const [la, lo] = xyParaLatLon(x, y);
    assert.ok(Math.abs(la - lat) < 1e-9 && Math.abs(lo - lon) < 1e-9);
  }
});

test('geometria do Sol e da Terra confere com o JPL Horizons topocêntrico (< 0,02°)', () => {
  assert.ok(val.referencia_testes.length > 20);
  for (const r of val.referencia_testes) {
    const v = r.alvo === 'sol' ? ef.sol(r.indice) : ef.terra(r.indice);
    const [az, el] = azEl(baseLocal(r.lat, r.lon), 0, v);
    const daz = ((az - r.az + 540) % 360) - 180;
    assert.ok(Math.abs(daz) < 0.02, `az ${az} vs ${r.az}`);
    assert.ok(Math.abs(el - r.el) < 0.02, `el ${el} vs ${r.el}`);
  }
});

test('Sol no polo sul fica sempre perto do horizonte geométrico', () => {
  const [x, y] = latlonParaXY(-89.9, 0);
  const s = series({ lat: -89.9, lon: 0, h0: 0, elev: new Array(360).fill(-5) }, ef, 0, ef.n - 1, { passo: 6 });
  assert.ok(Math.max(...s.elSol) < 1.8 && Math.min(...s.elSol) > -1.8);
  assert.ok(Math.hypot(x, y) < 7000);
});

test('fração do disco solar', () => {
  assert.equal(fracaoDisco(1, 0, 0.27), 1);
  assert.equal(fracaoDisco(-1, 0, 0.27), 0);
  assert.ok(Math.abs(fracaoDisco(0, 0, 0.27) - 0.5) < 1e-12);
});

test('horizonte no MDE do navegador fica próximo do horizonte de alta resolução', () => {
  for (const l of locais.slice(0, 4)) {
    const h = horizonte(l.x, l.y, mde, { nAz: 720, alturaObs: 2 });
    const fino = l.horizontes['2'].elev;
    const rms = Math.sqrt(h.elev.reduce((a, v, k) => a + (v - fino[k]) ** 2, 0) / 720);
    assert.ok(rms < 3, `${l.id}: rms ${rms}`); // MDE web de 720 m suaviza bordas próximas
    assert.ok(Math.abs(h.h0 - l.altura_solo_m) < 400);
  }
});

test('indicadores, ranking, restrições e explicações', () => {
  const i0 = ef.indice('2027-03-01T00:00Z'), i1 = i0 + 24 * 30;
  const itens = locais.map((l) => { const L = local(l); const s = series(L, ef, i0, i1); return { nome: l.nome, local: L, s, m: metricas(s) }; });
  for (const it of itens) {
    assert.ok(it.m.pctLuz >= 0 && it.m.pctLuz <= 100);
    assert.ok(it.m.maiorSombraH <= it.m.horas);
    assert.ok(it.m.bateriaWh >= 0);
  }
  const r = ranking(itens, { pctLuz: 1, pctTerra: 1 });
  assert.ok(r[0].nota >= r.at(-1).nota);
  assert.ok(atende(itens[0].m, { minLuz: 0 }).ok);
  assert.equal(atende(itens[0].m, { minLuz: 101 }).ok, false);
  const ex = explicar(itens[0].local, itens[1].local, itens[0].m, itens[1].m, itens[0].s, itens[1].s);
  assert.ok(ex.length >= 3);
  assert.match(assistente('Qual local tem mais luz solar?', { itens }), /Mais luz solar/);
  const datas = melhoresDatas(itens[0].local, ef, i0, i1, 72, {}, { passoBusca: 48 });
  assert.ok(datas.length > 0);
  const inc = incerteza(itens[0].local, ef, i0, i0 + 24 * 7, {}, 0.3, 2);
  assert.ok(inc.pctLuz[0] <= inc.pctLuz[1]);
});

test('aumentar a altura do observador nunca piora a iluminação', () => {
  const i0 = ef.indice('2027-06-01T00:00Z'), i1 = i0 + 24 * 29;
  for (const l of locais) {
    const a = metricas(series(local(l, '2'), ef, i0, i1, { passo: 2 }));
    const b = metricas(series(local(l, '10'), ef, i0, i1, { passo: 2 }));
    assert.ok(b.mediaDisco >= a.mediaDisco - 0.5, `${l.id}: ${a.mediaDisco} → ${b.mediaDisco}`);
  }
});

test('grade de horizontes do mapa', () => {
  const g = new GradeHorizontes(new Uint8Array(buf('horizontes_grade.bin')), cfg.grade, cfg.dominio_km);
  const l = locais[0], c = g.celulaDe(l.x, l.y);
  assert.ok(c !== null);
  const i0 = ef.indice('2027-01-01T00:00Z');
  const cam = g.camada(ef, i0, i0 + 24 * 3, 'luz', { passo: 6 });
  assert.equal(cam.length, g.n * g.n);
  assert.ok(cam.every((v) => v >= 0 && v <= 1));
});
