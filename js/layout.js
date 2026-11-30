const PAGINAS = [
  ['index.html', 'Início'],
  ['explorer.html', 'LunarSite Explorer'],
  ['solucoes.html', '10 soluções'],
  ['dados.html', 'Dados e validação'],
  ['metodo.html', 'Método'],
  ['apresentacao.html', 'Apresentação'],
];

const atual = location.pathname.split('/').pop() || 'index.html';
const pular = document.createElement('a');
pular.className = 'pular';
pular.href = '#conteudo';
pular.textContent = 'Pular para o conteúdo';
const topo = document.createElement('header');
topo.className = 'topo';
topo.innerHTML = `<div class="barra"><a class="marca" href="index.html">Soluções <span>Lunares</span></a><nav aria-label="Páginas">${PAGINAS.map(
  ([href, nome]) => `<a href="${href}"${href === atual ? ' class="ativo" aria-current="page"' : ''}>${nome}</a>`
).join('')}</nav></div>`;
document.body.prepend(pular, topo);
document.querySelector('main')?.setAttribute('id', 'conteudo');

const rodape = document.createElement('footer');
rodape.innerHTML = 'Soluções Lunares – protótipo para o desafio de navegação de locais de pouso lunar do NASA Space Apps Challenge 2026. Iluminação, visibilidade da Terra e energia são <b>estimativas geométricas</b> a partir de dados reais (LOLA/LRO e JPL Horizons), não previsões operacionais certificadas nem avaliações oficiais da NASA. · <a href="https://github.com/monica1602/Solucoes-Lunares" target="_blank" rel="noopener">Código no GitHub</a>';
document.body.append(rodape);
