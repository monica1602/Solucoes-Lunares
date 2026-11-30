import { carregar } from './dados.js';
import { MapaPolar, CAMADAS } from './mapa.js';
import {
  xyParaLatLon, horizonte, series, metricas, ranking, explicar, atende, incerteza, melhoresDatas,
  assistente, CRITERIOS, PAINEIS,
} from './motor.js';
import { fmt, esc, dataBR, diaISO, horas, tema, CONFIG_PLOTLY, COR_A, COR_B, COR_SOL, COR_TERRA } from './comum.js';

const $ = (id) => document.getElementById(id);
const status = (t) => { $('status').textContent = t; };
const PESOS_PADRAO = { pctLuz: 3, pctTerra: 2, pctAmbos: 2, maiorSombraH: 2, maiorSemComH: 1, energiaDiaWh: 1 };
const st = { modo: 'locais', clique: 'A', personalizados: { A: null, B: null }, res: null, chat: [] };
let D, mapa;

function localCandidato(l, alt) {
  const h = l.horizontes[alt];
  return { id: l.id, nome: l.nome, lat: l.lat, lon: l.lon, x: l.x, y: l.y, h0: l.altura_solo_m, elev: h.elev, dist_km: h.dist_km, alturaObs: +alt, fonte: l.mde_usado, descricao: l.descricao };
}
function localPersonalizado(x, y, alt) {
  const [lat, lon] = xyParaLatLon(x, y);
  const h = horizonte(x, y, D.mde, { nAz: 360, alturaObs: alt });
  return { id: 'mapa', nome: `Ponto ${fmt(lat, 3)}°, ${fmt(lon, 2)}°L`, lat, lon, x, y, h0: h.h0, elev: h.elev, dist_km: h.dist_km, alturaObs: alt, fonte: 'LOLA 720 m (MDE do navegador)' };
}
function localDe(rot) {
  const alt = $('altura').value, v = $(rot === 'A' ? 'sel-a' : 'sel-b').value;
  if (v === 'mapa' && st.personalizados[rot]) { const p = st.personalizados[rot]; return localPersonalizado(p.x, p.y, +alt); }
  let l = D.locais.find((c) => c.id === v);
  if (!l) {
    l = D.locais.find((c) => c.id === (rot === 'A' ? 'shackleton' : 'malapert')) ?? D.locais[0];
    $(rot === 'A' ? 'sel-a' : 'sel-b').value = l.id;
    if (v === 'mapa') avisos.push(`clique no mapa para escolher o ponto ${rot}; mantido ${l.nome}`);
  }
  return localCandidato(l, alt);
}
const opcoes = () => ({
  margem: +$('margem').value, limiarLuz: +$('limiar').value, painel: $('painel').value, orientacao: +$('orient').value,
  area: Math.max(0, +$('area').value || 0), eficiencia: Math.min(1, Math.max(0, +$('efic').value || 0)), cargaW: Math.max(0, +$('carga').value || 0),
});
const pesos = () => Object.fromEntries(Object.keys(CRITERIOS).map((k) => [k, +$(`peso-${k}`).value]));
let avisos = [];
function intervalo(dataStr) {
  const dur = Math.min(+$('duracao').value * 24, D.ef.n);
  let i0 = D.ef.indice(dataStr + 'T00:00:00Z');
  if (!Number.isFinite(i0)) { avisos.push('data inválida: usado o início das efemérides'); i0 = 0; }
  const dia = Math.round(24 / D.ef.passoH), ultimo = D.ef.n - dur - ((D.ef.n - dur) % dia);
  const ini = Math.max(0, Math.min(i0, ultimo));
  if (ini !== i0 && Number.isFinite(i0)) avisos.push(`início ajustado para ${diaISO(D.ef.data(ini))} para caber na cobertura das efemérides`);
  return [ini, ini + dur - 1];
}

function preencherControles() {
  const opts = D.locais.map((l) => `<option value="${l.id}">${esc(l.nome)}</option>`).join('') + '<option value="mapa">Ponto escolhido no mapa</option>';
  $('sel-a').innerHTML = opts; $('sel-b').innerHTML = opts;
  $('sel-a').value = 'shackleton'; $('sel-b').value = 'malapert';
  $('painel').innerHTML = Object.entries(PAINEIS).map(([k, p]) => `<option value="${k}">${p.nome}</option>`).join('');
  $('camada').innerHTML = Object.entries(CAMADAS).map(([k, c]) => `<option value="${k}">${c.nome}</option>`).join('');
  $('camada').value = 'luz';
  $('pesos').innerHTML = Object.entries(CRITERIOS).map(([k, c]) => `<label for="peso-${k}">${c.nome}</label><div class="peso"><input type="range" id="peso-${k}" min="0" max="5" step="1" value="${PESOS_PADRAO[k]}"><output id="out-peso-${k}">${PESOS_PADRAO[k]}</output></div>`).join('');
  $('busca-crit').innerHTML = Object.entries(CRITERIOS).map(([k, c]) => `<option value="${k}">${c.nome}</option>`).join('');
  $('busca-crit').value = 'pctAmbos';
  const min = diaISO(D.ef.data(0)), max = diaISO(D.ef.data(D.ef.n - 25));
  for (const id of ['data-a', 'data-b']) Object.assign($(id), { min, max });
  $('data-a').value = '2027-03-01'; $('data-b').value = '2027-09-01';
  const saida = () => {
    $('out-duracao').textContent = `${$('duracao').value} dias`; $('out-margem').textContent = `${fmt(+$('margem').value, 1)}°`;
    $('out-limiar').textContent = `${fmt(100 * $('limiar').value, 0)}%`; $('out-atraso').textContent = `${$('atraso').value} dias`;
    for (const k of Object.keys(CRITERIOS)) $(`out-peso-${k}`).textContent = $(`peso-${k}`).value;
    $('bloco-orient').hidden = $('painel').value !== 'vertical_fixo';
  };
  document.querySelector('.painel-lateral').addEventListener('input', saida); $('atraso').addEventListener('input', () => { saida(); atraso(); });
  saida();
  const modo = (m) => {
    st.modo = m; $('modo-locais').setAttribute('aria-pressed', m === 'locais'); $('modo-datas').setAttribute('aria-pressed', m === 'datas');
    $('bloco-b').hidden = m === 'datas'; $('bloco-data-b').hidden = m !== 'datas'; $('rot-data-a').textContent = m === 'datas' ? '(data A)' : '(A e B)';
    calcular();
  };
  $('modo-locais').onclick = () => modo('locais'); $('modo-datas').onclick = () => modo('datas');
  const clique = (r) => { st.clique = r; $('clique-a').setAttribute('aria-pressed', r === 'A'); $('clique-b').setAttribute('aria-pressed', r === 'B'); };
  $('clique-a').onclick = () => clique('A'); $('clique-b').onclick = () => clique('B');
  for (const id of ['sel-a', 'sel-b', 'altura', 'data-a', 'data-b']) $(id).addEventListener('change', calcular);
  $('camada').addEventListener('change', atualizarCamada);
  $('calcular').onclick = calcular;
  $('instante').addEventListener('input', instante);
  $('buscar').onclick = buscarDatas;
  $('csv').onclick = baixarCSV; $('json').onclick = baixarJSON;
  document.querySelectorAll('[role=tab]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[role=tab]').forEach((o) => o.setAttribute('aria-selected', o === b));
    document.querySelectorAll('[data-painel]').forEach((p) => { p.hidden = p.dataset.painel !== b.dataset.aba; });
    window.dispatchEvent(new Event('resize'));
  }));
  const sug = ['Qual local tem mais luz solar?', 'Qual tem a maior janela de comunicação?', 'Qual local oferece o melhor equilíbrio?', 'Onde a sombra é mais curta?', 'Por que os dois locais diferem?', 'O que muda se a missão atrasar cinco dias?'];
  $('sugestoes').innerHTML = sug.map((s) => `<button type="button">${s}</button>`).join('');
  $('sugestoes').addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') perguntar(e.target.textContent); });
  $('form-chat').addEventListener('submit', (e) => { e.preventDefault(); const q = $('pergunta').value.trim(); if (q) perguntar(q); $('pergunta').value = ''; });
}

function iniciarMapa() {
  mapa = new MapaPolar($('mapa'), {
    meiaKm: D.config.relevo.meia_largura_km,
    aoClicar: (x, y, marcador, shift) => {
      const rot = shift ? 'B' : st.clique, sel = $(rot === 'A' ? 'sel-a' : 'sel-b');
      if (marcador) sel.value = marcador.id; else { st.personalizados[rot] = { x, y }; sel.value = 'mapa'; }
      if (rot === 'B' && st.modo === 'datas') $('modo-locais').click(); else calcular();
    },
    aoPassar: (x, y) => {
      if (Math.max(Math.abs(x), Math.abs(y)) > mapa.meia) return;
      const [lat, lon] = xyParaLatLon(x, y), h = D.mde.amostrar(x, y);
      const c = D.grade.celulaDe(x, y), v = st.camada && c !== null ? ` · ${CAMADAS[st.camadaTipo].nome}: ${fmt(100 * st.camada[c], 0)}%` : '';
      $('mapa-info').textContent = `lat ${fmt(lat, 3)}° · lon ${fmt(lon, 2)}°L · altitude ${fmt(h / 1000, 2)} km · ${fmt(Math.hypot(x, y) / 1000, 1)} km do polo${v}`;
    },
  });
  mapa.marcadores = D.locais.map((l) => ({ id: l.id, nome: l.nome, x: l.x, y: l.y }));
}

function atualizarCamada() {
  const tipo = $('camada').value, leg = $('legenda');
  if (tipo === 'nenhuma' || !st.res) { st.camada = null; mapa.definirCamada(null); leg.innerHTML = '<span>Relevo sombreado LOLA 240 m · grade a cada 1° de latitude e 30° de longitude</span>'; return; }
  const [i0, i1] = st.res.itens[0].int, passo = Math.max(1, Math.ceil((i1 - i0) / 120));
  const v = D.grade.camada(D.ef, i0, i1, tipo, { passo, margem: +$('margem').value });
  st.camada = v; st.camadaTipo = tipo;
  mapa.definirCamada(v, D.grade.n, D.grade.passoM, tipo);
  const c = CAMADAS[tipo];
  leg.innerHTML = `<span>${c.min}</span><span class="escala" style="background:${c.legenda}"></span><span>${c.max}</span><span>· ${c.nome} (${dataBR(D.ef.data(i0))} → ${dataBR(D.ef.data(i1))}), grade de ${D.config.grade.passo_km} km, observador a ${D.config.grade.altura_obs_m} m</span>`;
}

function calcular() {
  status('Calculando…'); avisos = [];
  const o = opcoes(), A = localDe('A');
  const B = st.modo === 'datas' ? { ...A, nome: A.nome } : localDe('B');
  const intA = intervalo($('data-a').value), intB = st.modo === 'datas' ? intervalo($('data-b').value) : intA;
  const rotulo = (L, int) => (st.modo === 'datas' ? `${L.nome} em ${diaISO(D.ef.data(int[0]))}` : L.nome);
  const itens = [[A, intA, 'A', COR_A], [B, intB, 'B', COR_B]].map(([L, int, rot, cor]) => {
    const s = series(L, D.ef, int[0], int[1]);
    return { rot, cor, local: { ...L, nome: rotulo(L, int) }, nome: rotulo(L, int), int, s, m: metricas(s, o) };
  });
  st.res = { itens, o, pesos: pesos() };
  mapa.pontos = { A: { x: A.x, y: A.y, cor: COR_A }, B: st.modo === 'datas' ? null : { x: B.x, y: B.y, cor: COR_B } };
  $('instante').max = itens[0].s.idx.length - 1;
  if (+$('instante').value > +$('instante').max) $('instante').value = 0;
  resumo(); graficos(); graficosHorizonte(); tabelaRanking(); atualizarCamada(); instante(); atraso();
  status(`Intervalo ${dataBR(D.ef.data(intA[0]))} → ${dataBR(D.ef.data(intA[1]))}${st.modo === 'datas' ? ` comparado com ${dataBR(D.ef.data(intB[0]))} → ${dataBR(D.ef.data(intB[1]))}` : ''} · passo de 1 h · efemérides JPL Horizons.${avisos.length ? ` Aviso: ${avisos.join('; ')}.` : ''}`);
}

const LINHAS = [
  ['pctLuz', 'Tempo iluminado (disco ≥ limiar)', (v) => `${fmt(v)}%`, 1],
  ['mediaDisco', 'Fração média do disco solar visível', (v) => `${fmt(v)}%`, 1],
  ['maiorLuzH', 'Maior período contínuo de luz', horas, 1],
  ['maiorSombraH', 'Maior sombra contínua', horas, -1],
  ['sombras', 'Número de períodos de sombra', (v) => fmt(v, 0), -1],
  ['pctTerra', 'Tempo com a Terra acima do relevo (+ margem)', (v) => `${fmt(v)}%`, 1],
  ['maiorComH', 'Maior janela contínua de comunicação', horas, 1],
  ['maiorSemComH', 'Maior lacuna sem a Terra', horas, -1],
  ['pctAmbos', 'Luz e Terra ao mesmo tempo', (v) => `${fmt(v)}%`, 1],
  ['energiaDiaWh', 'Energia estimada por dia', (v) => `${fmt(v, 0)} Wh`, 1],
  ['bateriaWh', 'Bateria mínima para a carga contínua', (v) => `${fmt(v, 0)} Wh`, -1],
  ['elSolMax', 'Elevação máxima do Sol', (v) => `${fmt(v, 2)}°`, 0],
  ['elTerraMax', 'Elevação máxima da Terra', (v) => `${fmt(v, 2)}°`, 0],
  ['elTerraMin', 'Elevação mínima da Terra', (v) => `${fmt(v, 2)}°`, 0],
];

function resumo() {
  const [a, b] = st.res.itens, r = ranking(st.res.itens, pesos()), nota = Object.fromEntries(r.map((x) => [x.rot, x.nota]));
  const cab = `<thead><tr><th>Indicador</th><th class="cor-a">A · ${esc(a.nome)}</th><th class="cor-b">B · ${esc(b.nome)}</th></tr></thead>`;
  const linhas = LINHAS.map(([k, nome, f, s]) => {
    const va = a.m[k], vb = b.m[k], va_ = s && (s * (va - vb) > 1e-9), vb_ = s && (s * (vb - va) > 1e-9);
    return `<tr><td>${nome}</td><td class="n${va_ ? ' vence' : ''}">${f(va)}</td><td class="n${vb_ ? ' vence' : ''}">${f(vb)}</td></tr>`;
  }).join('');
  const extra = `<tr><td>Altitude do solo · fonte do horizonte</td><td class="n">${fmt(a.local.h0, 0)} m · ${esc(a.local.fonte)}</td><td class="n">${fmt(b.local.h0, 0)} m · ${esc(b.local.fonte)}</td></tr>
    <tr><td><b>Nota ponderada (0–100, relativa ao par)</b></td><td class="n"><b>${fmt(nota.A, 0)}</b></td><td class="n"><b>${fmt(nota.B, 0)}</b></td></tr>`;
  $('tab-comp').innerHTML = cab + `<tbody>${linhas}${extra}</tbody>`;
  const vencedor = nota.A === nota.B ? null : nota.A > nota.B ? a : b;
  const contrib = (x) => Object.entries(r.find((y) => y.rot === x.rot).contrib).sort((p, q) => q[1] - p[1]).filter(([, v]) => v > 0).map(([k, v]) => `${CRITERIOS[k].nome} (+${fmt(v, 0)})`).join(', ');
  const ex = explicar(a.local, b.local, a.m, b.m, a.s, b.s);
  if (vencedor) ex.unshift(`<b>Com os pesos escolhidos, ${esc(vencedor.nome)} é a melhor opção.</b> Pontos que mais contribuíram: ${contrib(vencedor) || '—'}.`);
  st.res.explicacao = ex.map((t) => t.replace(/<[^>]+>/g, ''));
  $('explicacao').innerHTML = ex.map((t) => `<li>${t}</li>`).join('');
  const req = { minLuz: +$('req-luz').value, minTerra: +$('req-terra').value, maxSombraH: +$('req-sombra').value, maxSemComH: +$('req-semcom').value };
  $('requisitos').innerHTML = st.res.itens.map((x) => { const r2 = atende(x.m, req); return `<div class="ficha ${x.rot.toLowerCase()}"><b>${x.rot} · ${esc(x.nome)}</b><br>${r2.ok ? '<span class="go">Atende aos requisitos</span>' : `<span class="nogo">Não atende:</span> ${r2.falhas.join('; ')}`}</div>`; }).join('');
  const inc = st.res.itens.map((x) => [x, incerteza(x.local, D.ef, x.int[0], x.int[1], st.res.o, 0.3, 2)]);
  $('incerteza').innerHTML = `<p>Se o relevo real estiver 0,3° mais alto ou mais baixo do que o LOLA indica (erro típico de altitude e resolução), os indicadores variam nestas faixas:</p><div class="tabela-rolagem"><table><thead><tr><th>Local</th><th>Tempo iluminado</th><th>Terra visível</th><th>Maior sombra</th><th>Bateria mínima</th></tr></thead><tbody>${inc.map(([x, i]) => `<tr><td>${x.rot} · ${esc(x.nome)}</td><td>${fmt(i.pctLuz[0])}–${fmt(i.pctLuz[1])}%</td><td>${fmt(i.pctTerra[0])}–${fmt(i.pctTerra[1])}%</td><td>${horas(i.maiorSombraH[0])} – ${horas(i.maiorSombraH[1])}</td><td>${fmt(i.bateriaWh[0], 0)}–${fmt(i.bateriaWh[1], 0)} Wh</td></tr>`).join('')}</tbody></table></div>`;
}

const datas = (x) => x.s.idx.map((i) => D.ef.data(i));
const eixoT = (x) => (st.modo === 'datas' ? x.s.idx.map((i) => (i - x.int[0]) * D.ef.passoH / 24) : datas(x));
function graficos() {
  if (!window.Plotly) return void setTimeout(graficos, 300);
  const it = st.res.itens, xt = st.modo === 'datas' ? { title: 'dias desde o início' } : { type: 'date' };
  const tr = [];
  it.forEach((x) => {
    tr.push({ x: eixoT(x), y: x.s.elSol, name: `Sol em ${x.rot}`, line: { color: x.cor, width: 1.6 } });
    tr.push({ x: eixoT(x), y: x.s.horSol, name: `Relevo na direção do Sol (${x.rot})`, line: { color: x.cor, width: 1, dash: 'dot' } });
  });
  Plotly.react('g-sol', tr, tema({ title: 'Elevação do Sol × relevo na mesma direção (°)', xaxis: xt, yaxis: { title: 'graus' } }), CONFIG_PLOTLY);
  Plotly.react('g-terra', it.map((x) => ({ x: eixoT(x), y: x.s.margemTerra, name: `Terra acima do relevo em ${x.rot}`, line: { color: x.cor, width: 1.6 } }))
    .concat([{ x: [eixoT(it[0])[0], eixoT(it[0]).at(-1)], y: [st.res.o.margem, st.res.o.margem], name: 'Margem mínima', line: { color: COR_TERRA, dash: 'dash', width: 1 }, mode: 'lines' }]),
  tema({ title: 'Terra: elevação acima do relevo local (°). Acima da linha = linha de visada possível', xaxis: xt, yaxis: { title: 'graus' } }), CONFIG_PLOTLY);
  Plotly.react('g-energia', it.map((x) => ({ x: eixoT(x), y: x.m.potencia, name: `Potência em ${x.rot}`, line: { color: x.cor, width: 1.4 }, fill: 'tozeroy', fillcolor: x.cor + '22' }))
    .concat([{ x: [eixoT(it[0])[0], eixoT(it[0]).at(-1)], y: [st.res.o.cargaW, st.res.o.cargaW], name: 'Carga contínua', line: { color: COR_SOL, dash: 'dash', width: 1 }, mode: 'lines' }]),
  tema({ title: `Potência estimada do painel (${PAINEIS[st.res.o.painel].nome}, ${st.res.o.area} m², η = ${st.res.o.eficiencia})`, xaxis: xt, yaxis: { title: 'W' } }), CONFIG_PLOTLY);
  const faixas = []; it.forEach((x, k) => {
    faixas.push({ x: eixoT(x), y: x.m.mascaraLuz.map((v) => (v ? 2 * k + 1.4 : null)), name: `Luz ${x.rot}`, mode: 'lines', line: { color: COR_SOL, width: 10 }, connectgaps: false, showlegend: k === 0 });
    faixas.push({ x: eixoT(x), y: x.m.mascaraCom.map((v) => (v ? 2 * k + 1 : null)), name: `Terra ${x.rot}`, mode: 'lines', line: { color: COR_TERRA, width: 10 }, connectgaps: false, showlegend: k === 0 });
  });
  Plotly.react('g-janelas', faixas, tema({ title: 'Janelas: luz (amarelo) e Terra visível (verde)', xaxis: xt, yaxis: { tickvals: [1.2, 3.2], ticktext: it.map((x) => x.rot), range: [0.5, 4] }, showlegend: false, height: 260 }), CONFIG_PLOTLY);
}

function graficosHorizonte() {
  if (!window.Plotly) return void setTimeout(graficosHorizonte, 300);
  st.res.itens.forEach((x, k) => {
    const n = x.local.elev.length, az = x.local.elev.map((_, i) => (i * 360) / n);
    const pts = (a, e) => { const o = { x: [], y: [] }; for (let i = 0; i < a.length; i += 2) { o.x.push(a[i]); o.y.push(e[i]); } return o; };
    const sol = pts(x.s.azSol, x.s.elSol), ter = pts(x.s.azTerra, x.s.elTerra);
    Plotly.react(k ? 'g-horiz-b' : 'g-horiz-a', [
      { x: az, y: x.local.elev, name: 'Relevo (horizonte)', fill: 'tozeroy', line: { color: x.cor }, fillcolor: x.cor + '55', customdata: x.local.dist_km, hovertemplate: 'az %{x:.1f}°: relevo %{y:.2f}° a %{customdata:.1f} km<extra></extra>' },
      { x: sol.x, y: sol.y, name: 'Caminho do Sol', mode: 'markers', marker: { color: COR_SOL, size: 3 } },
      { x: ter.x, y: ter.y, name: 'Caminho da Terra', mode: 'markers', marker: { color: COR_TERRA, size: 3 } },
    ], tema({ title: `${x.rot} · ${x.nome} — panorama do horizonte`, xaxis: { title: 'azimute (° a partir do norte, sentido horário)', range: [0, 360], dtick: 45 }, yaxis: { title: 'elevação (°)', range: [Math.min(-3, Math.min(...ter.y, ...sol.y) - 0.5), Math.max(8, Math.max(...x.local.elev, ...ter.y) + 1)] }, legend: { orientation: 'h', x: 0, y: -0.22 } }), CONFIG_PLOTLY);
  });
}

function tabelaRanking() {
  const alt = $('altura').value, int = st.res.itens[0].int;
  const itens = D.locais.map((l) => { const L = localCandidato(l, alt), s = series(L, D.ef, int[0], int[1]); return { nome: l.nome, id: l.id, local: L, m: metricas(s, st.res.o) }; });
  const r = ranking(itens, pesos()); st.res.ranking = r;
  $('tab-ranking').innerHTML = `<thead><tr><th>#</th><th>Local</th><th>Nota</th><th>Luz</th><th>Terra</th><th>Luz + Terra</th><th>Maior sombra</th><th>Maior lacuna sem Terra</th><th>Energia/dia</th><th>Altitude</th></tr></thead><tbody>${r.map((x, k) => `<tr><td class="n">${k + 1}</td><td>${esc(x.nome)}<br><span class="mini">${fmt(x.local.lat, 3)}°, ${fmt(x.local.lon, 2)}°L</span></td><td class="n"><b>${fmt(x.nota, 0)}</b><div class="barra-s"><i style="width:${x.nota}%"></i></div></td><td class="n">${fmt(x.m.pctLuz)}%</td><td class="n">${fmt(x.m.pctTerra)}%</td><td class="n">${fmt(x.m.pctAmbos)}%</td><td class="n">${horas(x.m.maiorSombraH)}</td><td class="n">${horas(x.m.maiorSemComH)}</td><td class="n">${fmt(x.m.energiaDiaWh, 0)} Wh</td><td class="n">${fmt(x.local.h0, 0)} m</td></tr>`).join('')}</tbody>`;
}

function instante() {
  if (!st.res) return;
  const k = +$('instante').value, i = st.res.itens[0].s.idx[k];
  $('out-instante').textContent = dataBR(D.ef.data(i));
  $('agora').innerHTML = st.res.itens.map((x) => {
    const j = Math.min(k, x.s.idx.length - 1), s = x.s, luz = s.luz[j], m = s.margemTerra[j];
    return `<div class="ficha ${x.rot.toLowerCase()}"><b>${x.rot} · ${esc(x.nome)}</b> <span class="mini">${st.modo === 'datas' ? dataBR(D.ef.data(s.idx[j])) : ''}</span>
      <div class="dims"><div>Sol<b>${fmt(s.elSol[j], 2)}°</b>az ${fmt(s.azSol[j], 1)}° · relevo ${fmt(s.horSol[j], 2)}°</div><div>Disco visível<b>${fmt(100 * luz, 0)}%</b>${luz >= st.res.o.limiarLuz ? '<span class="go">iluminado</span>' : '<span class="nogo">sombra</span>'}</div>
      <div>Terra<b>${fmt(s.elTerra[j], 2)}°</b>az ${fmt(s.azTerra[j], 1)}° · relevo ${fmt(s.horTerra[j], 2)}°</div><div>Margem<b>${fmt(m, 2)}°</b>${m >= st.res.o.margem ? '<span class="go">visada possível</span>' : '<span class="nogo">sem visada</span>'}</div></div></div>`;
  }).join('');
  for (const x of st.res.itens) { const p = mapa.pontos[x.rot]; if (p) { const j = Math.min(k, x.s.idx.length - 1); p.azSol = x.s.azSol[j]; p.azTerra = x.s.azTerra[j]; } }
  mapa.desenhar();
}

function atraso() {
  if (!st.res) return;
  const a = st.res.itens[0], dias = +$('atraso').value, dur = a.int[1] - a.int[0];
  const i0 = a.int[0] + dias * 24, i1 = i0 + dur;
  if (i1 > D.ef.n - 1) { st.res.atraso = null; $('atraso-res').innerHTML = `<p class="mini nogo">Com ${dias} dia(s) de atraso a janela termina depois de ${dataBR(D.ef.data(D.ef.n - 1))}, fim das efemérides baixadas; reduza o atraso ou a duração.</p>`; return; }
  const m = metricas(series(a.local, D.ef, i0, i1), st.res.o);
  st.res.atraso = { nome: a.nome, dias, original: a.m, atrasado: m };
  const d = (k, f, s = 1) => { const v = m[k] - a.m[k]; const cls = Math.abs(v) < 1e-6 ? '' : s * v > 0 ? 'go' : 'nogo'; return `<td class="n">${f(a.m[k])}</td><td class="n">${f(m[k])}</td><td class="n ${cls}">${v >= 0 ? '+' : ''}${f(v)}</td>`; };
  $('atraso-res').innerHTML = `<p class="mini">${esc(a.nome)}: ${dataBR(D.ef.data(a.int[0]))} → ${dataBR(D.ef.data(i0))}</p><table><thead><tr><th></th><th>Original</th><th>Com atraso</th><th>Δ</th></tr></thead><tbody>
    <tr><td>Tempo iluminado</td>${d('pctLuz', (v) => `${fmt(v)}%`)}</tr><tr><td>Terra visível</td>${d('pctTerra', (v) => `${fmt(v)}%`)}</tr>
    <tr><td>Maior sombra</td>${d('maiorSombraH', (v) => `${fmt(v, 0)} h`, -1)}</tr><tr><td>Maior lacuna sem Terra</td>${d('maiorSemComH', (v) => `${fmt(v, 0)} h`, -1)}</tr>
    <tr><td>Energia/dia</td>${d('energiaDiaWh', (v) => `${fmt(v, 0)} Wh`)}</tr></tbody></table>`;
}

function buscarDatas() {
  const a = st.res.itens[0], crit = $('busca-crit').value, dur = a.int[1] - a.int[0];
  const i0 = a.int[0], i1 = D.ef.limitar(i0 + +$('busca-dias').value * 24 + dur);
  const r = melhoresDatas(a.local, D.ef, i0, i1, dur, st.res.o, { passoBusca: 24, criterio: crit, top: 6 });
  const c = CRITERIOS[crit];
  $('datas').innerHTML = `<p class="mini">Janelas de ${horas((dur + 1) * D.ef.passoH)} para ${esc(a.local.nome)} ordenadas por "${c.nome}" (início a cada 24 h; passo interno de 2 h).</p><table><thead><tr><th>Início</th><th>${c.nome}</th><th>Luz</th><th>Terra</th><th></th></tr></thead><tbody>${r.map((x) => `<tr><td>${dataBR(D.ef.data(x.inicio))}</td><td class="n">${fmt(x.m[crit])} ${c.unidade}</td><td class="n">${fmt(x.m.pctLuz)}%</td><td class="n">${fmt(x.m.pctTerra)}%</td><td><button type="button" class="botao sec pequeno" data-ini="${diaISO(D.ef.data(x.inicio))}">Usar</button></td></tr>`).join('')}</tbody></table>`;
  $('datas').querySelectorAll('[data-ini]').forEach((b) => b.addEventListener('click', () => { $('data-a').value = b.dataset.ini; calcular(); }));
}

function perguntar(q) {
  const ctx = { itens: st.res?.itens ?? [], explicacao: st.res?.explicacao, atraso: st.res?.atraso };
  if (st.res?.ranking && /ranking|todos|candidat/.test(q.toLowerCase())) ctx.itens = st.res.ranking;
  st.chat.push(['eu', esc(q)], ['', assistente(q, ctx)]);
  $('chat').innerHTML = st.chat.map(([c, t]) => `<div class="msg ${c}">${t}</div>`).join('');
  $('chat').scrollTop = 1e9;
}

function baixar(nome, tipo, texto) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
function baixarCSV() {
  const linhas = ['local,utc,sol_az,sol_el,relevo_sol,disco_visivel,terra_az,terra_el,relevo_terra,margem_terra,potencia_w'];
  for (const x of st.res.itens) x.s.idx.forEach((i, k) => linhas.push([`"${x.rot} ${x.nome}"`, D.ef.data(i).toISOString(), ...[x.s.azSol[k], x.s.elSol[k], x.s.horSol[k], x.s.luz[k], x.s.azTerra[k], x.s.elTerra[k], x.s.horTerra[k], x.s.margemTerra[k], x.m.potencia[k]].map((v) => v.toFixed(4))].join(',')));
  baixar('lunarsite_series.csv', 'text/csv', linhas.join('\n'));
}
function baixarJSON() {
  const out = { gerado_em: new Date().toISOString(), hipoteses: st.res.o, pesos: st.res.pesos, fontes: [D.config.efemerides.fonte, D.config.mde_web.fonte],
    locais: st.res.itens.map((x) => ({ rotulo: x.rot, nome: x.nome, lat: x.local.lat, lon: x.local.lon, altitude_m: x.local.h0, fonte_horizonte: x.local.fonte, inicio_utc: D.ef.data(x.int[0]).toISOString(), fim_utc: D.ef.data(x.int[1]).toISOString(), indicadores: Object.fromEntries(Object.entries(x.m).filter(([, v]) => typeof v === 'number')) })),
    explicacao: st.res.explicacao, aviso: 'Estimativas geométricas; não são previsões operacionais certificadas.' };
  baixar('lunarsite_resumo.json', 'application/json', JSON.stringify(out, null, 2));
}

carregar().then((d) => {
  D = d;
  const p = new URLSearchParams(location.search);
  preencherControles(); iniciarMapa();
  if (p.get('a')) $('sel-a').value = p.get('a');
  if (p.get('b')) $('sel-b').value = p.get('b');
  if (p.get('data')) $('data-a').value = p.get('data');
  calcular();
}).catch((e) => { status(`Erro ao carregar dados: ${e.message}`); console.error(e); });
