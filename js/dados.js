// Carrega os dados preparados por analise/preparar.py (JSON e binários).
import { Efemerides, MDE, GradeHorizontes } from './motor.js';

const BASE = 'dados/processados/';
const bin = async (nome) => { const r = await fetch(BASE + nome); if (!r.ok) throw new Error(`Falha ao carregar ${nome}`); return r.arrayBuffer(); };
const json = async (nome) => { const r = await fetch(BASE + nome); if (!r.ok) throw new Error(`Falha ao carregar ${nome}`); return r.json(); };

let cache = null;
export function carregar({ grade = true, mde = true } = {}) {
  cache ??= {};
  const tarefas = {
    config: cache.config ??= json('config.json'),
    locais: cache.locais ??= json('locais.json'),
    validacao: cache.validacao ??= json('validacao.json'),
    efem: cache.efem ??= bin('efemerides.bin'),
  };
  if (mde) tarefas.mde = cache.mde ??= bin('mde_web.bin');
  if (grade) tarefas.grade = cache.grade ??= bin('horizontes_grade.bin');
  return Promise.all(Object.entries(tarefas).map(async ([k, p]) => [k, await p])).then((pares) => {
    const d = Object.fromEntries(pares), c = d.config;
    const out = { config: c, locais: d.locais, validacao: d.validacao, ef: new Efemerides(new Float32Array(d.efem), c.efemerides) };
    if (d.mde) out.mde = new MDE(new Int16Array(d.mde), c.mde_web.n, c.mde_web.escala_m, c.mde_web.centro_px);
    if (d.grade) out.grade = new GradeHorizontes(new Uint8Array(d.grade), c.grade, c.dominio_km);
    return out;
  });
}
