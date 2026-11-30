# Soluções Lunares – LunarSite Explorer

**Site publicado:** https://monica1602.github.io/Solucoes-Lunares/ · **Explorer:** https://monica1602.github.io/Solucoes-Lunares/explorer.html

Protótipo para o desafio **“Navegador de Locais de Pouso Lunar”** do NASA Space Apps Challenge 2026.

No polo sul da Lua o Sol nunca sobe mais que cerca de 1,5° acima do horizonte, e a Terra fica rente ao relevo. Uma diferença de poucas centenas de metros de altitude decide se um módulo terá luz e linha de visada com a Terra, ou dias de escuridão e silêncio. O **LunarSite Explorer** compara dois locais do polo sul (ou o mesmo local em duas datas) e mostra:

- quanto tempo o local fica iluminado e quanto dura a maior sombra;
- quando a Terra está acima do relevo (comunicação direta possível);
- quanta energia um painel hipotético geraria e que bateria seria necessária;
- **por que** um local ou data é melhor, segundo os critérios e pesos escolhidos;
- como o resultado muda com atraso de missão e com a incerteza do relevo.

Todas as entradas são **dados reais e públicos** (LOLA/LRO, JPL Horizons, IAU/USGS). Os resultados são **estimativas geométricas**, não previsões operacionais certificadas.

---

## Sumário

1. [Páginas do site](#páginas-do-site)
2. [Como usar o Explorer](#como-usar-o-explorer)
3. [Executar localmente](#executar-localmente)
4. [Dados](#dados)
5. [Método](#método)
6. [Locais candidatos](#locais-candidatos)
7. [Validação](#validação)
8. [Limitações](#limitações)
9. [Estrutura do repositório](#estrutura-do-repositório)
10. [Regenerar os dados](#regenerar-os-dados)
11. [Próximos passos](#próximos-passos)
12. [Créditos e fontes](#créditos-e-fontes)

---

## Páginas do site

| Página | Conteúdo |
| --- | --- |
| [`index.html`](https://monica1602.github.io/Solucoes-Lunares/) | Visão geral, indicadores e exemplos de comparação prontos |
| [`explorer.html`](https://monica1602.github.io/Solucoes-Lunares/explorer.html) | **LunarSite Explorer**: o aplicativo principal |
| [`solucoes.html`](https://monica1602.github.io/Solucoes-Lunares/solucoes.html) | As 10 soluções avaliadas para o desafio (impacto, viabilidade, originalidade) e a escolhida |
| [`dados.html`](https://monica1602.github.io/Solucoes-Lunares/dados.html) | Fontes oficiais, validação contra o JPL Horizons, efeito da resolução do relevo e arquivos processados |
| [`metodo.html`](https://monica1602.github.io/Solucoes-Lunares/metodo.html) | Fórmulas, hipóteses e limitações |
| [`apresentacao.html`](https://monica1602.github.io/Solucoes-Lunares/apresentacao.html) | Roteiro de 5 minutos para os avaliadores |
| `app.py` | Versão Streamlit (comparação A × B simplificada, roda localmente) |

## Como usar o Explorer

1. **Escolha o que comparar.** Em *Dois locais*, selecione A e B entre os 10 candidatos ou escolha “Ponto escolhido no mapa” e clique no mapa (Shift + clique define o ponto B). Em *Duas datas*, o mesmo local A é comparado em dois intervalos.
2. **Defina o intervalo.** Data de início e duração (1 a 180 dias), dentro da cobertura das efemérides (dez/2026 a dez/2028). Se a janela passar do fim dos dados, o início é recuado e a página avisa.
3. **Ajuste as hipóteses.**
   - Altura do sensor/painel: 2 m (módulo, rover) ou 10 m (mastro).
   - Margem mínima da Terra acima do relevo (padrão 1°).
   - Fração mínima do disco solar para considerar “iluminado” (padrão 50%).
   - Painel: vertical com rastreio em azimute, vertical fixo (com orientação) ou horizontal; área, eficiência e carga contínua.
4. **Pese os critérios** (0 a 5) e, se quiser, defina requisitos mínimos (luz, Terra) e máximos (sombra, lacuna sem Terra, bateria).
5. **Leia os resultados** nas abas:
   - **Resumo e porquê:** indicadores lado a lado, vencedor pela nota ponderada, explicação em texto, requisitos atendidos ou não e sensibilidade a ±0,3° de erro no horizonte.
   - **Gráficos:** elevação do Sol × relevo, fração do disco, margem da Terra e potência ao longo do tempo.
   - **Horizonte:** panorama de 360° do relevo de cada local com as trajetórias do Sol e da Terra.
   - **Ranking de locais:** os 10 candidatos ordenados pelos mesmos pesos.
   - **Planejar datas:** melhores janelas de início nos próximos dias e simulação de atraso de 1 a 30 dias.
   - **Assistente:** perguntas em português (“qual local tem a maior janela de comunicação?”) respondidas por regras a partir dos números calculados — não é um modelo de linguagem.
6. **Instante:** arraste a barra de tempo para ver, no mapa e nos cartões, a posição do Sol e da Terra e se estão acima do relevo naquela hora.
7. **Exporte** a série horária (CSV) ou o resumo com hipóteses, pesos e explicação (JSON).

Os parâmetros da comparação podem ir na URL, por exemplo
`explorer.html?a=shackleton&b=malapert&data=2027-03-01`.

## Executar localmente

O site é estático (HTML, CSS e JavaScript em módulos ES; Plotly via CDN). Não há etapa de build.

```bash
git clone https://github.com/monica1602/Solucoes-Lunares.git
cd Solucoes-Lunares

# site estático
python3 -m http.server 8000        # abrir http://localhost:8000

# versão Streamlit
pip install -r requirements.txt
streamlit run app.py               # abre em http://localhost:8501

# testes
npm test                           # motor JavaScript (node --test, Node ≥ 18)
python3 -m pytest tests            # modelo Python
```

> Abrir os arquivos HTML direto do disco (`file://`) não funciona, porque o navegador bloqueia o carregamento dos dados; use um servidor local.

## Dados

| Fonte | Instituição | O que usamos | Limitações |
| --- | --- | --- | --- |
| [LOLA GDR polar](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/polar/img/) `LDEM_75S_240M` e `LDEM_85S_40M` | NASA LRO / PDS Geosciences Node | Altitude em relação à esfera de 1 737,4 km, projeção estereográfica polar sul | 40 m só ao sul de 85°S; interpolação entre trilhas do altímetro; erro vertical de alguns metros |
| [JPL Horizons API](https://ssd-api.jpl.nasa.gov/doc/horizons.html) | NASA JPL – Solar System Dynamics | Pontos subsolar e sub-Terra selenográficos (`MOON_ME`, DE441) e distâncias, 01/12/2026 a 01/01/2029, passo de 1 h (18 289 instantes) | Geometria apenas; sem sinais de rádio |
| [Gazetteer of Planetary Nomenclature](https://planetarynames.wr.usgs.gov/) | IAU / USGS Astrogeology | Nomes e coordenadas centrais das feições ao sul de 84°S | Coordenada central da feição, não do local de pouso |

Consulta usada no Horizons: `COMMAND=301` (Lua), `CENTER=500@399` (geocentro), `EPHEM_TYPE=OBSERVER`, `QUANTITIES=14,15,19,20` (sub-observador, subsolar, distância heliocêntrica e distância ao observador).

### Produtos processados (`dados/processados/`)

| Arquivo | Tamanho | Conteúdo |
| --- | --- | --- |
| `efemerides.bin` | 432 KB | 18 289 × 6 `float32`: longitude/latitude/distância do Sol e da Terra |
| `mde_web.bin` | 2,2 MB | MDE de 1 050 × 1 050 `int16` a 720 m/pixel (LOLA 240 m em blocos 3×3), para horizontes de pontos clicados |
| `horizontes_grade.bin` | 1,5 MB | Horizonte de 120 azimutes para cada célula de uma grade de 3 km (114 × 114), para as camadas do mapa |
| `relevo.png` | 1,4 MB | Relevo sombreado (±171 km do polo, luz de azimute 315°) |
| `locais.json` | 168 KB | 10 candidatos com horizontes de 720 azimutes a 2 m e 10 m |
| `validacao.json` | 8 KB | Comparações com o Horizons topocêntrico e entre resoluções |
| `config.json` | 4 KB | Metadados (início, passo, escalas, fontes) |

Os MDEs brutos (~150 MB) não ficam no Git; os textos originais do Horizons e o recorte do Gazetteer ficam em `dados/brutos/`.

## Método

Resumo; detalhes em [`metodo.html`](https://monica1602.github.io/Solucoes-Lunares/metodo.html). O mesmo modelo existe em Python (`analise/modelo.py`) e JavaScript (`js/motor.js`).

**Projeção polar.** Estereográfica sul do LOLA: `x = r·sen(lon)`, `y = r·cos(lon)`, com `r = 2R·tan((90° − |lat|)/2)` e `R = 1 737 400 m`.

**Posição aparente do Sol e da Terra.** Os pontos subsolar e sub-Terra do Horizons viram vetores no referencial `MOON_ME`. Para um observador na latitude/longitude do local e altura `h0 + altura do sensor`, o vetor relativo é projetado na base local leste/norte/zênite:

```
az = atan2(leste, norte)        (graus a partir do norte, sentido horário)
el = atan2(zênite, √(leste² + norte²))
```

**Horizonte topográfico.** Para cada azimute (720 nos candidatos, 360 em pontos clicados), raios de até 200 km amostram o MDE com interpolação bilinear e passo crescente. A elevação aparente de cada amostra considera a curvatura da Lua; o horizonte é o máximo. Os candidatos usam LOLA 40 m até 25 km e 240 m até 200 km.

**Fração do disco solar.** Com raio angular `ρ = 0,26656° / d` (d em UA) e `u = (el_sol − el_horizonte) / ρ` limitado a [−1, 1]:

```
f = [acos(−u) + u·√(1 − u²)] / π
```

O local conta como iluminado quando `f ≥` limiar escolhido.

**Visibilidade da Terra.** Linha de visada quando `el_terra − el_horizonte ≥ margem`. É uma condição geométrica: não inclui antena, potência, ocupação da rede de espaço profundo (DSN) ou multipercurso.

**Energia e bateria.** Potência horária de um painel hipotético:

```
P = 1361 W/m² / d² · área · eficiência · f · g(el, az)
g = cos(el)                       vertical com rastreio
g = cos(el) · max(0, cos(az − o)) vertical fixo, orientação o
g = max(0, sen(el))               horizontal
```

A bateria mínima é a maior queda do saldo acumulado `Σ (P − carga)·Δt`.

**Indicadores e ranking.** Para cada intervalo: % do tempo iluminado, maior sombra contínua, % com a Terra visível, maior lacuna sem Terra, % com luz e Terra ao mesmo tempo, energia por dia e bateria. Cada critério é normalizado entre o pior e o melhor item comparado (invertido para sombra e lacuna) e combinado pelos pesos. Pesos padrão: luz 3, Terra 2, luz + Terra 2, sombra 2, lacuna 1, energia 1.

**Explicação.** Compara os indicadores, aponta em que direção e a que distância o relevo bloqueia o Sol ou a Terra, quanto cada critério contribuiu para a nota e se o vencedor muda com ±0,3° de erro no horizonte.

**Escolha dos candidatos.** Para cada feição IAU, busca do ponto de maior iluminação média em 2 anos numa vizinhança, com passo de 750 m, refinamento a 240 m e, com LOLA 40 m, a 40 m (±400 m). Candidatos ficam a pelo menos 15 km uns dos outros.

## Locais candidatos

Período completo (dez/2026 a dez/2028), observador a 2 m, limiar de 50% do disco e margem de 1° para a Terra:

| Local | Latitude | Longitude | Altitude* | Tempo iluminado | Maior sombra | Terra visível | Luz + Terra |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Borda de Shackleton | −89,780° | 203,64° L | 1 737 m | 84% | 6,8 dias | 48% | 42% |
| Crista de conexão | −89,313° | 246,05° L | 1 691 m | 79% | 7,0 dias | 51% | 42% |
| Borda de Gerlache | −88,455° | 292,19° L | 1 577 m | 78% | 11,0 dias | 52% | 41% |
| Borda de Shoemaker | −88,663° | 19,08° L | 70 m | 51% | 25,8 dias | 45% | 26% |
| Borda de Haworth | −88,259° | 342,07° L | −112 m | 46% | 23,8 dias | 46% | 25% |
| Borda de Faustini | −86,505° | 80,79° L | 1 170 m | 63% | 16,3 dias | 41% | 26% |
| Borda de Nobile | −86,037° | 41,94° L | 4 385 m | 72% | 10,9 dias | 40% | 29% |
| Região de Slater | −87,679° | 114,35° L | 156 m | 55% | 20,3 dias | 40% | 24% |
| Mons Malapert | −85,996° | 2,04° L | 5 164 m | 82% | 11,8 dias | 56% | 41% |
| Mons Mouton | −84,682° | 39,39° L | 7 010 m | 75% | 11,7 dias | 61% | 44% |

\* Altitude em relação à esfera de referência de 1 737,4 km.

Em intervalos curtos o resultado muda bastante com a estação (a declinação do Sol no polo varia ±1,5°) e com a libração (a Terra oscila ±6,7° em latitude). Use o Explorer para comparar janelas específicas.

## Validação

**Geometria contra o Horizons topocêntrico.** Pedimos ao Horizons o azimute e a elevação aparentes do Sol e da Terra vistos de dois pontos da superfície, a cada 3 h em março de 2027 (249 instantes), e comparamos com o cálculo do projeto:

| Local | Alvo | Erro máx. azimute | Erro máx. elevação |
| --- | --- | --- | --- |
| Borda de Shackleton | Sol | 0,00019° | < 0,00001° |
| Borda de Shackleton | Terra | 0,00594° | 0,00048° |
| Malapert | Sol | 0,00019° | 0,00001° |
| Malapert | Terra | 0,00598° | 0,00048° |

**Resolução do relevo.** O horizonte do MDE de 720 m (usado para pontos clicados no mapa) difere do horizonte de alta resolução dos candidatos em até ~1,1° RMS a 2 m de altura (Faustini) e menos de 0,9° RMS a 10 m. Detalhes por local em [`dados.html`](https://monica1602.github.io/Solucoes-Lunares/dados.html).

**Testes automatizados** (`tests/`):

- `motor.test.mjs` (8 testes): projeção ida e volta, geometria contra o Horizons, Sol no polo, fração do disco, horizonte web × alta resolução, indicadores/ranking/requisitos/explicação, altura do observador e grade de horizontes.
- `test_modelo.py` (5 testes): projeção, fração do disco, maior sequência, geometria contra o Horizons e integridade dos horizontes.

## Limitações

- **Visibilidade da Terra não é enlace garantido.** Não há modelo de antena, potência, ruído, agenda da DSN ou multipercurso.
- **Iluminação não é energia gerada.** O painel é hipotético; poeira, temperatura, sombreamento pelo próprio módulo e degradação não estão no modelo.
- **Relevo.** Feições menores que a resolução (40 m perto dos candidatos, 240 m ao longe, 720 m em pontos clicados) não aparecem; rochas e o próprio módulo podem bloquear o Sol rente ao horizonte.
- **Tempo.** Efemérides de dez/2026 a dez/2028 em passos de 1 h; eventos mais curtos que 1 h podem ser perdidos.
- **Sem refração** (a Lua não tem atmosfera) e sem eclipses pela Terra (raros e curtos).
- **Temperatura, regolito, inclinação do terreno e segurança de pouso** não são avaliados.

## Estrutura do repositório

```
.
├── index.html, explorer.html, solucoes.html, dados.html, metodo.html, apresentacao.html
├── css/estilo.css              tema escuro
├── js/
│   ├── motor.js                núcleo científico (geometria, horizonte, indicadores, ranking, explicação, assistente)
│   ├── dados.js                carrega dados/processados
│   ├── mapa.js                 mapa polar em canvas (relevo, camadas, marcadores, pan/zoom)
│   ├── layout.js, comum.js     navegação, rodapé, formatação, tema Plotly
│   └── pagina-*.js             lógica de cada página
├── analise/
│   ├── coletar.py              baixa LOLA, Horizons e Gazetteer
│   ├── modelo.py               modelo geométrico em Python
│   └── preparar.py             gera dados/processados
├── dados/
│   ├── brutos/                 respostas do Horizons e recorte do Gazetteer (MDEs fora do Git)
│   └── processados/            arquivos usados pelo site e pelo Streamlit
├── app.py                      versão Streamlit
├── tests/                      testes Node e Python
├── requirements.txt, package.json
└── .streamlit/config.toml      tema do Streamlit
```

## Regenerar os dados

```bash
pip install -r requirements.txt
python3 analise/coletar.py    # baixa ~150 MB de LOLA, consulta o Horizons e o Gazetteer → dados/brutos/
python3 analise/preparar.py   # horizontes, grade, relevo, locais e validação → dados/processados/ (~1 min)
npm test && python3 -m pytest tests
```

Para mudar o período das efemérides, ajuste `INICIO` e `FIM` em `analise/coletar.py`.

## Próximos passos

- Relevo de maior resolução (LOLA 5 m, DTMs da câmera LROC NAC) perto dos locais.
- Modelo de enlace (antena, potência, DSN) e de temperatura.
- Rotas de rover que maximizam luz e comunicação.
- Efemérides sob demanda via API e janelas de várias décadas.

## Créditos e fontes

- NASA Lunar Reconnaissance Orbiter – Lunar Orbiter Laser Altimeter (LOLA), via PDS Geosciences Node (Washington University in St. Louis).
- NASA JPL Solar System Dynamics – Horizons System.
- IAU Working Group for Planetary System Nomenclature / USGS Astrogeology – Gazetteer of Planetary Nomenclature.
- Referências visuais: [NASA Moon Trek](https://trek.nasa.gov/moon/) e [LROC QuickMap](https://quickmap.lroc.asu.edu/).

Projeto desenvolvido para o NASA Space Apps Challenge 2026. Não é um produto oficial da NASA.
