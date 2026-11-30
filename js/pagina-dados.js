import { carregar } from './dados.js';
import { fmt, esc } from './comum.js';

carregar({ grade: false, mde: false }).then(({ config, locais, validacao }) => {
  const $ = (id) => document.getElementById(id);
  $('tab-val').innerHTML = `<thead><tr><th>Local</th><th>Alvo</th><th>Amostras</th><th>Erro máx. azimute</th><th>Erro máx. elevação</th><th>RMS elevação</th></tr></thead><tbody>${validacao.geometria.map((g) => `<tr><td>${esc(g.local)} (${fmt(g.lat, 2)}°, ${fmt(g.lon, 2)}°L)</td><td>${g.alvo === 'sol' ? 'Sol' : 'Terra'}</td><td class="n">${g.amostras}</td><td class="n">${fmt(g.erro_max_az_graus, 5)}°</td><td class="n">${fmt(g.erro_max_el_graus, 5)}°</td><td class="n">${fmt(g.erro_rms_el_graus, 5)}°</td></tr>`).join('')}</tbody>`;
  $('tab-res').innerHTML = `<thead><tr><th>Local</th><th>Altura do observador</th><th>Diferença média</th><th>Diferença RMS</th></tr></thead><tbody>${validacao.resolucao_mde.map((r) => `<tr><td>${esc(locais.find((l) => l.id === r.local)?.nome ?? r.local)}</td><td class="n">${r.altura_obs} m</td><td class="n">${fmt(r.dif_mde_web_media, 2)}°</td><td class="n">${fmt(r.dif_mde_web_rms, 2)}°</td></tr>`).join('')}</tbody>`;
  $('tab-locais').innerHTML = `<thead><tr><th>Local</th><th>Feição IAU (coord. central)</th><th>Ponto escolhido</th><th>Altitude</th><th>Relevo usado</th><th></th></tr></thead><tbody>${locais.map((l) => `<tr><td><b>${esc(l.nome)}</b><br><span class="mini">${esc(l.descricao)}</span></td><td>${l.feicao_iau ? `${esc(l.feicao_iau)} (${fmt(l.feicao_iau_coord[0], 2)}°, ${fmt(l.feicao_iau_coord[1], 2)}°L)` : '—'}</td><td class="n">${fmt(l.lat, 3)}°, ${fmt(l.lon, 2)}°L</td><td class="n">${fmt(l.altura_solo_m, 0)} m</td><td>${esc(l.mde_usado)}</td><td><a href="explorer.html?a=${l.id}">Explorar</a></td></tr>`).join('')}</tbody>`;
  const arq = [
    ['efemerides.bin', `${fmt(config.efemerides.n, 0)} × 6 float32 (Sol lon/lat/dist, Terra lon/lat/dist), a partir de ${config.efemerides.inicio_utc}`, config.efemerides.fonte],
    ['mde_web.bin', `${config.mde_web.n} × ${config.mde_web.n} int16, ${config.mde_web.escala_m} m/pixel`, config.mde_web.fonte],
    ['horizontes_grade.bin', `${config.grade.n} × ${config.grade.n} células × ${config.grade.naz} azimutes (uint8, ${config.grade.passo}° a partir de ${config.grade.min}°)`, config.grade.fonte],
    ['relevo.png', `Relevo sombreado, ±${config.relevo.meia_largura_km} km do polo`, config.relevo.fonte],
    ['locais.json', `${locais.length} locais, horizontes de 720 azimutes a 2 m e 10 m`, 'LOLA 40 m + 240 m, Gazetteer IAU'],
    ['validacao.json', 'Comparações com o Horizons topocêntrico e entre resoluções', 'JPL Horizons'],
  ];
  $('tab-arquivos').innerHTML = `<thead><tr><th>Arquivo</th><th>Conteúdo</th><th>Origem</th></tr></thead><tbody>${arq.map(([a, c, o]) => `<tr><td><a href="dados/processados/${a}"><code>${a}</code></a></td><td>${esc(c)}</td><td>${esc(o)}</td></tr>`).join('')}</tbody>`;
}).catch((e) => { document.getElementById('tab-val').textContent = `Erro ao carregar dados: ${e.message}`; });
