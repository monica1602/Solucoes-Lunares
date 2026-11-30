import { carregar } from './dados.js';
import { series, metricas } from './motor.js';
import { fmt, esc } from './comum.js';

carregar({ grade: false, mde: false }).then(({ config, locais, ef, validacao }) => {
  const loc = (l) => ({ lat: l.lat, lon: l.lon, h0: l.altura_solo_m, elev: l.horizontes['2'].elev, alturaObs: 2 });
  const m = locais.map((l) => ({ l, m: metricas(series(loc(l), ef, 0, ef.n - 1, { passo: 3 })) }));
  const melhor = [...m].sort((a, b) => b.m.pctLuz - a.m.pctLuz)[0], terra = [...m].sort((a, b) => b.m.pctTerra - a.m.pctTerra)[0];
  const errSol = Math.max(...validacao.geometria.filter((g) => g.alvo === 'sol').map((g) => g.erro_max_el_graus));
  const errTerra = Math.max(...validacao.geometria.filter((g) => g.alvo === 'terra').map((g) => g.erro_max_el_graus));
  document.getElementById('indicadores').innerHTML = [
    [fmt(config.efemerides.n, 0), 'instantes horários de efemérides JPL Horizons (dez/2026–dez/2028)'],
    [locais.length, 'locais candidatos com horizonte de 720 azimutes'],
    [`${fmt(melhor.m.pctLuz, 0)}%`, `do tempo com luz em ${esc(melhor.l.nome)} (2 m, 2 anos)`],
    [`${fmt(terra.m.pctTerra, 0)}%`, `do tempo com a Terra visível em ${esc(terra.l.nome)}`],
    [`< ${fmt(Math.max(errSol, errTerra), 4)}°`, 'erro de elevação Sol/Terra frente ao Horizons topocêntrico'],
  ].map(([v, t]) => `<div class="indicador"><b>${v}</b><small>${t}</small></div>`).join('');
  const ex = [
    ['shackleton', 'malapert', '2027-03-01', 'Inverno austral: Shackleton × Malapert', 'Em março de 2027 o Sol fica abaixo do horizonte geométrico do polo; veja qual dos dois ainda recebe luz.'],
    ['degerlache', 'conexao', '2027-10-01', 'Verão: de Gerlache × crista de conexão', 'Dois pontos altos próximos do polo em plena temporada de luz.'],
    ['mouton', 'haworth', '2028-01-01', 'Comunicação: Mons Mouton × Haworth', 'Um maciço alto e uma borda baixa: diferença de visibilidade da Terra.'],
  ];
  document.getElementById('exemplos').innerHTML = ex.map(([a, b, d, t, s]) => `<a class="cartao" href="explorer.html?a=${a}&b=${b}&data=${d}"><h3>${t}</h3><p>${s}</p><span class="mini">Abrir comparação →</span></a>`).join('');
}).catch((e) => { document.getElementById('indicadores').textContent = `Erro ao carregar dados: ${e.message}`; });
