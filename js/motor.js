// Núcleo científico do LunarSite Explorer (navegador e Node).
// Mesmas convenções de analise/modelo.py: referencial MOON_ME, esfera R = 1737,4 km,
// projeção estereográfica polar sul dos produtos LOLA, azimute a partir do norte local.

export const R_LUA = 1737400;
export const UA_KM = 149597870.7;
export const RAIO_SOL_1UA = 0.26656;
export const SOLAR_1UA = 1361; // W/m², irradiância solar total média a 1 UA
const RAD = Math.PI / 180;

// ------------------------------------------------------------ projeção
export function latlonParaXY(lat, lon) {
  const r = 2 * R_LUA * Math.tan(((90 - Math.abs(lat)) * RAD) / 2);
  return [r * Math.sin(lon * RAD), r * Math.cos(lon * RAD)];
}
export function xyParaLatLon(x, y) {
  const r = Math.hypot(x, y);
  return [-90 + (2 * Math.atan(r / (2 * R_LUA))) / RAD, ((Math.atan2(x, y) / RAD) % 360 + 360) % 360];
}

// ------------------------------------------------------------ geometria
export function unitario(lat, lon) {
  const la = lat * RAD, lo = lon * RAD;
  return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
}
export function baseLocal(lat, lon) {
  const la = lat * RAD, lo = lon * RAD;
  return {
    leste: [-Math.sin(lo), Math.cos(lo), 0],
    norte: [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)],
    zenite: [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)],
  };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function azEl(base, alturaM, v) {
  const z0 = R_LUA + alturaM;
  const rel = [v[0] - z0 * base.zenite[0], v[1] - z0 * base.zenite[1], v[2] - z0 * base.zenite[2]];
  const e = dot(rel, base.leste), n = dot(rel, base.norte), z = dot(rel, base.zenite);
  return [((Math.atan2(e, n) / RAD) % 360 + 360) % 360, Math.atan2(z, Math.hypot(e, n)) / RAD];
}

// ------------------------------------------------------------ efemérides (JPL Horizons)
export class Efemerides {
  constructor(tabela, meta) {
    this.t = tabela; this.n = meta.n; this.passoH = meta.passo_h;
    this.inicio = Date.parse(meta.inicio_utc);
  }
  data(i) { return new Date(this.inicio + i * this.passoH * 3600e3); }
  indice(data) { return Math.round((+new Date(data) - this.inicio) / (this.passoH * 3600e3)); }
  limitar(i) { return Math.max(0, Math.min(this.n - 1, i)); }
  sol(i) { const k = i * 6, t = this.t, d = t[k + 2] * UA_KM * 1e3, u = unitario(t[k + 1], t[k]); return [u[0] * d, u[1] * d, u[2] * d]; }
  terra(i) { const k = i * 6, t = this.t, d = t[k + 5] * 1e3, u = unitario(t[k + 4], t[k + 3]); return [u[0] * d, u[1] * d, u[2] * d]; }
  distSolUA(i) { return this.t[i * 6 + 2]; }
  subTerra(i) { return [this.t[i * 6 + 4], this.t[i * 6 + 3]]; }
}

// ------------------------------------------------------------ relevo (LOLA)
export class MDE {
  constructor(alturas, n, escala, centro) { this.h = alturas; this.n = n; this.escala = escala; this.centro = centro; }
  amostrar(x, y) {
    const c = x / this.escala + this.centro, l = -y / this.escala + this.centro;
    const c0 = Math.floor(c), l0 = Math.floor(l), n = this.n;
    if (c0 < 0 || l0 < 0 || c0 >= n - 1 || l0 >= n - 1) return NaN;
    const fc = c - c0, fl = l - l0, h = this.h, k = l0 * n + c0;
    return h[k] * (1 - fc) * (1 - fl) + h[k + 1] * fc * (1 - fl) + h[k + n] * (1 - fc) * fl + h[k + n + 1] * fc * fl;
  }
}

export function horizonte(x, y, mde, { nAz = 360, alturaObs = 2, alcance = 200e3, cresc = 0.02 } = {}) {
  const [, lon] = xyParaLatLon(x, y);
  const h0 = mde.amostrar(x, y);
  const lo = lon * RAD, nx = Math.sin(lo), ny = Math.cos(lo), ex = Math.cos(lo), ey = -Math.sin(lo);
  const ds = [];
  for (let d = mde.escala / 2; d < alcance; d += Math.max(mde.escala, d * cresc)) ds.push(d);
  const r0 = R_LUA + h0 + alturaObs;
  const elev = new Float64Array(nAz), dist = new Float64Array(nAz);
  for (let k = 0; k < nAz; k++) {
    const a = (k * 360 * RAD) / nAz, dx = Math.cos(a) * nx + Math.sin(a) * ex, dy = Math.cos(a) * ny + Math.sin(a) * ey;
    let melhor = -90, dm = 0;
    for (const d of ds) {
      const h = mde.amostrar(x + dx * d, y + dy * d);
      if (Number.isNaN(h)) break;
      const t = d / R_LUA, rr = R_LUA + h;
      const ang = Math.atan2(rr * Math.cos(t) - r0, rr * Math.sin(t)) / RAD;
      if (ang > melhor) { melhor = ang; dm = d; }
    }
    elev[k] = melhor; dist[k] = dm / 1e3;
  }
  return { elev: Array.from(elev), dist_km: Array.from(dist), h0 };
}

export function interpHorizonte(elev, az) {
  const n = elev.length, p = ((((az % 360) + 360) % 360) / 360) * n, i0 = Math.floor(p) % n, f = p - Math.floor(p);
  return elev[i0] * (1 - f) + elev[(i0 + 1) % n] * f;
}

export function fracaoDisco(elSol, elHor, raio) {
  const u = Math.max(-1, Math.min(1, (elSol - elHor) / raio));
  return (Math.acos(-u) + u * Math.sqrt(1 - u * u)) / Math.PI;
}

// ------------------------------------------------------------ séries temporais
// local: { lat, lon, h0, elev (horizonte), alturaObs }
export function series(local, ef, i0, i1, { passo = 1, ajusteHorizonte = 0 } = {}) {
  const base = baseLocal(local.lat, local.lon), alt = local.h0 + (local.alturaObs ?? 2);
  const s = { idx: [], azSol: [], elSol: [], horSol: [], azTerra: [], elTerra: [], horTerra: [], luz: [], margemTerra: [], distSol: [] };
  for (let i = i0; i <= i1; i += passo) {
    const [as, es] = azEl(base, alt, ef.sol(i));
    const [at, et] = azEl(base, alt, ef.terra(i));
    const hs = interpHorizonte(local.elev, as) + ajusteHorizonte, ht = interpHorizonte(local.elev, at) + ajusteHorizonte;
    const du = ef.distSolUA(i);
    s.idx.push(i); s.azSol.push(as); s.elSol.push(es); s.horSol.push(hs); s.azTerra.push(at); s.elTerra.push(et); s.horTerra.push(ht);
    s.luz.push(fracaoDisco(es, hs, RAIO_SOL_1UA / du)); s.margemTerra.push(et - ht); s.distSol.push(du);
  }
  s.passoH = passo * ef.passoH;
  return s;
}

function sequencias(mask) {
  const runs = []; let ini = -1;
  mask.forEach((v, k) => { if (v && ini < 0) ini = k; if (!v && ini >= 0) { runs.push([ini, k - 1]); ini = -1; } });
  if (ini >= 0) runs.push([ini, mask.length - 1]);
  return runs;
}

export const PAINEIS = {
  vertical_rastreio: { nome: 'Vertical com rastreio em azimute', fator: (el) => Math.cos(el * RAD) },
  vertical_fixo: { nome: 'Vertical fixo (orientação escolhida)', fator: (el, az, o) => Math.cos(el * RAD) * Math.max(0, Math.cos((az - o) * RAD)) },
  horizontal: { nome: 'Horizontal (deitado no solo)', fator: (el) => Math.max(0, Math.sin(el * RAD)) },
};

// Indicadores operacionais de um local num intervalo.
export function metricas(s, { margem = 1, limiarLuz = 0.5, painel = 'vertical_rastreio', orientacao = 0, area = 4, eficiencia = 0.28, cargaW = 150 } = {}) {
  const n = s.idx.length, dt = s.passoH;
  const luz = s.luz.map((f) => f >= limiarLuz), com = s.margemTerra.map((m) => m >= margem), ambos = luz.map((v, k) => v && com[k]);
  const runsLuz = sequencias(luz), runsSombra = sequencias(luz.map((v) => !v));
  const runsCom = sequencias(com), runsSemCom = sequencias(com.map((v) => !v));
  const maior = (runs) => runs.reduce((m, [a, b]) => Math.max(m, (b - a + 1) * dt), 0);
  const prox = (mask, k0 = 0) => { if (!mask[k0]) return 0; const k = mask.indexOf(false, k0); return (k < 0 ? n - k0 : k - k0) * dt; };
  const fp = PAINEIS[painel] ?? PAINEIS.vertical_rastreio;
  let saldo = 0, pico = 0, bateria = 0, energia = 0;
  const potencia = [];
  for (let k = 0; k < n; k++) {
    const p = (SOLAR_1UA / (s.distSol[k] ** 2)) * area * eficiencia * s.luz[k] * fp.fator(s.elSol[k], s.azSol[k], orientacao);
    potencia.push(p); energia += p * dt;
    saldo += (p - cargaW) * dt; pico = Math.max(pico, saldo); bateria = Math.max(bateria, pico - saldo);
  }
  const dias = (n * dt) / 24;
  const mediaLuz = s.luz.reduce((a, b) => a + b, 0) / n;
  return {
    horas: n * dt,
    pctLuz: (100 * luz.filter(Boolean).length) / n,
    mediaDisco: 100 * mediaLuz,
    pctTerra: (100 * com.filter(Boolean).length) / n,
    pctAmbos: (100 * ambos.filter(Boolean).length) / n,
    maiorLuzH: maior(runsLuz), maiorSombraH: maior(runsSombra), sombras: runsSombra.length,
    maiorComH: maior(runsCom), maiorSemComH: maior(runsSemCom),
    proxPerdaLuzH: prox(luz), proxPerdaComH: prox(com),
    elSolMax: Math.max(...s.elSol), elSolMin: Math.min(...s.elSol), elTerraMax: Math.max(...s.elTerra), elTerraMin: Math.min(...s.elTerra),
    energiaDiaWh: energia / dias, potenciaMediaW: energia / (n * dt), bateriaWh: bateria, balancoWh: energia - cargaW * n * dt,
    potencia, runsSombra, runsSemCom, mascaraLuz: luz, mascaraCom: com,
  };
}

// Sensibilidade: deslocamento uniforme do horizonte em ±delta graus.
export function incerteza(local, ef, i0, i1, opcoes, delta = 0.3, passo = 1) {
  const r = [-delta, 0, delta].map((d) => metricas(series(local, ef, i0, i1, { passo, ajusteHorizonte: d }), opcoes));
  const faixa = (k) => [Math.min(...r.map((m) => m[k])), Math.max(...r.map((m) => m[k]))];
  return { pctLuz: faixa('pctLuz'), pctTerra: faixa('pctTerra'), maiorSombraH: faixa('maiorSombraH'), bateriaWh: faixa('bateriaWh'), energiaDiaWh: faixa('energiaDiaWh') };
}

// ------------------------------------------------------------ comparação, ranking e explicações
export const CRITERIOS = {
  pctLuz: { nome: 'Tempo com iluminação', sentido: 1, unidade: '%' },
  pctTerra: { nome: 'Tempo com a Terra visível (com margem)', sentido: 1, unidade: '%' },
  pctAmbos: { nome: 'Luz e Terra ao mesmo tempo', sentido: 1, unidade: '%' },
  maiorSombraH: { nome: 'Maior sombra contínua', sentido: -1, unidade: 'h' },
  maiorSemComH: { nome: 'Maior lacuna de comunicação', sentido: -1, unidade: 'h' },
  energiaDiaWh: { nome: 'Energia estimada por dia', sentido: 1, unidade: 'Wh' },
};

export function ranking(itens, pesos) {
  const chaves = Object.keys(pesos).filter((k) => pesos[k] > 0 && CRITERIOS[k]);
  const soma = chaves.reduce((a, k) => a + pesos[k], 0) || 1;
  const lim = Object.fromEntries(chaves.map((k) => { const v = itens.map((it) => it.m[k]); return [k, [Math.min(...v), Math.max(...v)]]; }));
  return itens.map((it) => {
    const contrib = {};
    for (const k of chaves) {
      const [a, b] = lim[k], nrm = b > a ? (it.m[k] - a) / (b - a) : 1;
      contrib[k] = (100 * (pesos[k] / soma) * (CRITERIOS[k].sentido > 0 ? nrm : 1 - nrm));
    }
    return { ...it, nota: Object.values(contrib).reduce((a, b) => a + b, 0), contrib };
  }).sort((a, b) => b.nota - a.nota);
}

const f1 = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const f0 = (v) => Math.round(v).toLocaleString('pt-BR');

// Setor de azimute em que o horizonte bloqueia mais o Sol (ou a Terra) no intervalo.
export function obstaculoPrincipal(local, s, alvo = 'sol') {
  const az = alvo === 'sol' ? s.azSol : s.azTerra, el = alvo === 'sol' ? s.elSol : s.elTerra, hor = alvo === 'sol' ? s.horSol : s.horTerra;
  const setores = new Array(12).fill(0);
  az.forEach((a, k) => { if (el[k] < hor[k]) setores[Math.floor(a / 30) % 12]++; });
  const k = setores.indexOf(Math.max(...setores));
  if (!setores[k]) return null;
  let melhor = { elev: -90, dist: 0, az: k * 30 };
  for (let a = k * 30; a < k * 30 + 30; a++) {
    const i = Math.round((a / 360) * local.elev.length) % local.elev.length;
    if (local.elev[i] > melhor.elev) melhor = { elev: local.elev[i], dist: local.dist_km?.[i] ?? 0, az: a };
  }
  return { setor: [k * 30, k * 30 + 30], horas: setores[k] * s.passoH, ...melhor };
}

export function explicar(A, B, mA, mB, sA, sB) {
  const t = [];
  const dif = (k) => mA[k] - mB[k];
  const melhorLuz = dif('pctLuz') >= 0 ? [A, B, mA, mB, sA, sB] : [B, A, mB, mA, sB, sA];
  const [L1, L2, m1, m2, , s2] = melhorLuz;
  t.push(`<b>${L1.nome}</b> tem mais tempo com luz (${f1(m1.pctLuz)}% contra ${f1(m2.pctLuz)}%) e sua maior sombra contínua dura ${f0(m1.maiorSombraH)} h, contra ${f0(m2.maiorSombraH)} h em ${L2.nome}.`);
  const ob = obstaculoPrincipal(L2, s2, 'sol');
  if (ob) t.push(`Em ${L2.nome}, o Sol fica escondido principalmente quando está entre ${ob.setor[0]}° e ${ob.setor[1]}° de azimute (${f0(ob.horas)} h no período): nessa direção o relevo sobe até ${f1(ob.elev)}° acima do horizonte, a cerca de ${f1(ob.dist)} km.`);
  const altDif = A.h0 - B.h0;
  if (Math.abs(altDif) > 150) t.push(`${altDif > 0 ? A.nome : B.nome} está ${f0(Math.abs(altDif))} m mais alto, o que rebaixa o horizonte aparente — o Sol no polo sul nunca sobe mais que cerca de 1,5° acima do horizonte geométrico mais a distância angular ao polo, então poucos décimos de grau de relevo fazem diferença.`);
  const melhorCom = dif('pctTerra') >= 0 ? [A, B, mA, mB, sB] : [B, A, mB, mA, sA];
  t.push(`Para comunicação direta, <b>${melhorCom[0].nome}</b> vê a Terra (com a margem escolhida) ${f1(melhorCom[2].pctTerra)}% do tempo, contra ${f1(melhorCom[3].pctTerra)}%. A Terra fica sempre perto do horizonte no polo sul e sobe ou desce com a libração (ciclo de ~27 dias).`);
  const obT = obstaculoPrincipal(melhorCom[1], melhorCom[4], 'terra');
  if (obT) t.push(`Em ${melhorCom[1].nome}, a Terra é bloqueada sobretudo entre ${obT.setor[0]}° e ${obT.setor[1]}° de azimute, por relevo a ~${f1(obT.dist)} km.`);
  t.push(`Energia estimada: ${f0(mA.energiaDiaWh)} Wh/dia em ${A.nome} e ${f0(mB.energiaDiaWh)} Wh/dia em ${B.nome}; bateria mínima para manter a carga contínua: ${f0(mA.bateriaWh)} Wh e ${f0(mB.bateriaWh)} Wh.`);
  return t;
}

// Varre datas de início e devolve as melhores janelas para um local.
export function melhoresDatas(local, ef, i0, i1, duracaoH, opcoes, { passoBusca = 24, criterio = 'pctAmbos', top = 5 } = {}) {
  const out = [];
  for (let i = i0; i + duracaoH <= i1; i += passoBusca) {
    const m = metricas(series(local, ef, i, i + duracaoH, { passo: 2 }), opcoes);
    out.push({ inicio: i, m });
  }
  const sentido = CRITERIOS[criterio]?.sentido ?? 1;
  return out.sort((a, b) => sentido * (b.m[criterio] - a.m[criterio])).slice(0, top);
}

export function atende(m, req) {
  const falhas = [];
  if (req.minLuz != null && !(m.pctLuz >= req.minLuz)) falhas.push(`luz ${f1(m.pctLuz)}% < ${req.minLuz}%`);
  if (req.minTerra != null && !(m.pctTerra >= req.minTerra)) falhas.push(`Terra ${f1(m.pctTerra)}% < ${req.minTerra}%`);
  if (req.maxSombraH != null && m.maiorSombraH > req.maxSombraH) falhas.push(`sombra ${f0(m.maiorSombraH)} h > ${req.maxSombraH} h`);
  if (req.maxSemComH != null && m.maiorSemComH > req.maxSemComH) falhas.push(`sem Terra ${f0(m.maiorSemComH)} h > ${req.maxSemComH} h`);
  if (req.maxBateriaWh != null && m.bateriaWh > req.maxBateriaWh) falhas.push(`bateria ${f0(m.bateriaWh)} Wh > ${req.maxBateriaWh} Wh`);
  return { ok: falhas.length === 0, falhas };
}

// ------------------------------------------------------------ grade de horizontes do mapa
export class GradeHorizontes {
  constructor(bytes, meta, dominioKm) {
    this.b = bytes; this.n = meta.n; this.naz = meta.naz; this.min = meta.min; this.passo = meta.passo;
    this.passoM = meta.passo_km * 1e3; this.dominio = dominioKm * 1e3;
    this.centros = Array.from({ length: this.n }, (_, k) => (k - (this.n - 1) / 2) * this.passoM);
    this.bases = [];
    for (let i = 0; i < this.n; i++) for (let j = 0; j < this.n; j++) {
      const [lat, lon] = xyParaLatLon(this.centros[j], this.centros[this.n - 1 - i]);
      this.bases.push({ lat, lon, base: baseLocal(lat, lon) });
    }
  }
  horizonte(c, az) {
    const p = ((((az % 360) + 360) % 360) / 360) * this.naz, k0 = Math.floor(p) % this.naz, f = p - Math.floor(p), o = c * this.naz;
    const v0 = this.b[o + k0], v1 = this.b[o + ((k0 + 1) % this.naz)];
    return this.min + this.passo * (v0 * (1 - f) + v1 * f);
  }
  // Valor por célula (0–1) para um intervalo: luz média ou fração de tempo com a Terra visível.
  camada(ef, i0, i1, tipo = 'luz', { passo = 1, margem = 1, alturaMedia = 0 } = {}) {
    const N = this.n * this.n, out = new Float32Array(N);
    const sols = [], terras = [], raios = [];
    for (let i = i0; i <= i1; i += passo) { sols.push(ef.sol(i)); terras.push(ef.terra(i)); raios.push(RAIO_SOL_1UA / ef.distSolUA(i)); }
    for (let c = 0; c < N; c++) {
      const b = this.bases[c].base;
      let acc = 0;
      for (let k = 0; k < sols.length; k++) {
        if (tipo === 'luz') { const [a, e] = azEl(b, alturaMedia, sols[k]); acc += fracaoDisco(e, this.horizonte(c, a), raios[k]); }
        else { const [a, e] = azEl(b, alturaMedia, terras[k]); acc += e - this.horizonte(c, a) >= margem ? 1 : 0; }
      }
      out[c] = acc / sols.length;
    }
    return out;
  }
  celulaDe(x, y) {
    const j = Math.round(x / this.passoM + (this.n - 1) / 2), i = this.n - 1 - Math.round(y / this.passoM + (this.n - 1) / 2);
    if (i < 0 || j < 0 || i >= this.n || j >= this.n) return null;
    return i * this.n + j;
  }
}

// ------------------------------------------------------------ assistente (regras determinísticas)
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function assistente(pergunta, ctx) {
  const q = norm(pergunta);
  const { itens } = ctx; // [{ nome, m, local }]
  if (!itens?.length) return 'Calcule primeiro uma comparação para que eu possa responder com base nos resultados.';
  const por = (k, s = 1) => [...itens].sort((a, b) => s * (b.m[k] - a.m[k]))[0];
  const fonte = ' <span class="mini">(resposta gerada por regras a partir dos cálculos exibidos, não por um modelo de linguagem)</span>';
  if (/atras|adiar|delay|cinco dias|5 dias/.test(q)) {
    if (!ctx.atraso) return 'Use o painel "Atraso de missão" para escolher quantos dias de atraso; eu comparo a data original com a nova.' + fonte;
    const { original: o, atrasado: a, dias } = ctx.atraso;
    return `Com ${dias} dia(s) de atraso, a iluminação em ${ctx.atraso.nome} vai de ${f1(o.pctLuz)}% para ${f1(a.pctLuz)}%, a visibilidade da Terra de ${f1(o.pctTerra)}% para ${f1(a.pctTerra)}% e a maior sombra de ${f0(o.maiorSombraH)} h para ${f0(a.maiorSombraH)} h.` + fonte;
  }
  if (/equilibr|recomend/.test(q) || (/melhor (local|opcao)/.test(q) && !/comunica|terra|antena|janela|sombra|bateria|energia|painel|potencia|luz|sol|ilumin/.test(q))) { const b = por('pctAmbos'); return `O melhor equilíbrio no intervalo é <b>${b.nome}</b>: luz e Terra visíveis ao mesmo tempo em ${f1(b.m.pctAmbos)}% das horas (luz ${f1(b.m.pctLuz)}%, Terra ${f1(b.m.pctTerra)}%).` + fonte; }
  if (/comunica|terra|antena|janela/.test(q)) { const b = por('maiorComH'); const c = por('pctTerra'); return `Maior janela contínua de comunicação direta: <b>${b.nome}</b>, com ${f0(b.m.maiorComH)} h. Maior tempo total com a Terra visível: <b>${c.nome}</b> (${f1(c.m.pctTerra)}%). Lembre: visibilidade geométrica não garante enlace — depende da antena, da potência e da agenda das estações na Terra.` + fonte; }
  if (/sombra|escuro|noite|bateria/.test(q)) { const b = por('maiorSombraH', -1); return `A menor sombra contínua máxima é em <b>${b.nome}</b>: ${f0(b.m.maiorSombraH)} h, exigindo bateria de ~${f0(b.m.bateriaWh)} Wh para a carga escolhida.` + fonte; }
  if (/energia|painel|potencia/.test(q)) { const b = por('energiaDiaWh'); return `Maior energia estimada: <b>${b.nome}</b>, ~${f0(b.m.energiaDiaWh)} Wh/dia. Isso é iluminação convertida por um painel hipotético; poeira, temperatura e degradação não estão no modelo.` + fonte; }
  if (/por que|porque|diferen/.test(q)) return (ctx.explicacao?.join(' ') || 'Compare dois locais para ver a explicação.') + fonte;
  if (/luz|sol|ilumin/.test(q)) { const b = por('pctLuz'); return `Mais luz solar no intervalo: <b>${b.nome}</b>, com ${f1(b.m.pctLuz)}% do tempo com mais da metade do disco solar visível.` + fonte; }
  return 'Posso responder sobre: luz solar, comunicação com a Terra, sombras e bateria, energia, equilíbrio entre luz e comunicação, atraso de missão e por que dois locais diferem.' + fonte;
}
