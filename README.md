# Soluções Lunares – LunarSite Explorer

Protótipo para o desafio **“Navegador de Locais de Pouso Lunar”** do NASA Space Apps Challenge 2026. Compara dois locais do polo sul lunar (ou o mesmo local em duas datas) quanto a **iluminação solar**, **visibilidade da Terra** (comunicação direta) e **energia estimada**, explicando por que um local ou data é melhor segundo os critérios escolhidos.

## Páginas

| Página | Conteúdo |
| --- | --- |
| `index.html` | Visão geral, indicadores e exemplos |
| `explorer.html` | **LunarSite Explorer**: mapa polar, A × B, instante, gráficos, panorama do horizonte, ranking, melhores datas, atraso, requisitos, incerteza, assistente, exportação CSV/JSON |
| `solucoes.html` | As 10 soluções avaliadas e a escolhida |
| `dados.html` | Fontes oficiais, validação contra o JPL Horizons e efeito da resolução |
| `metodo.html` | Fórmulas, hipóteses e limitações |
| `apresentacao.html` | Roteiro de 5 minutos |
| `app.py` | Versão Streamlit (comparação A × B simplificada) |

## Executar

```bash
# site estático (não precisa de build)
python3 -m http.server 8000        # abrir http://localhost:8000

# versão Streamlit
pip install -r requirements.txt
streamlit run app.py

# testes
npm test                           # motor JavaScript (node --test)
python3 -m pytest tests            # modelo Python
```

## Dados

Todos os dados de entrada são reais e públicos:

- **LOLA (LRO)** – `LDEM_75S_240M` e `LDEM_85S_40M`, [PDS Geosciences Node](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/polar/img/).
- **JPL Horizons** – pontos subsolar e sub-Terra selenográficos (`MOON_ME`, DE441), dez/2026 a dez/2028, passo de 1 h, via [API](https://ssd-api.jpl.nasa.gov/doc/horizons.html).
- **Gazetteer of Planetary Nomenclature (IAU/USGS)** – nomes e coordenadas das feições.

Regenerar (os MDEs brutos, ~150 MB, não ficam no Git):

```bash
python3 analise/coletar.py    # baixa LOLA, Horizons e Gazetteer para dados/brutos/
python3 analise/preparar.py   # gera dados/processados/ (~1 min)
```

`dados/processados/` contém efemérides compactas, MDE de 720 m para o navegador, grade de horizontes do mapa (3 km × 120 azimutes), relevo sombreado, 10 locais candidatos com horizontes de 720 azimutes a 2 m e 10 m (LOLA 40 m até 25 km + 240 m até 200 km) e a validação.

## Validação

A geometria do Sol e da Terra calculada a partir das efemérides geocêntricas foi comparada com o azimute/elevação **topocêntricos** do Horizons para dois pontos da superfície (borda de Shackleton e Malapert, março de 2027, 249 instantes): erro máximo de elevação < 0,0005° e de azimute < 0,006°. Os testes (`tests/`) repetem essa comparação.

## Limitações

Resultados geométricos, não previsões operacionais certificadas. Visibilidade da Terra ≠ enlace garantido (sem antena, potência ou agenda da DSN); iluminação ≠ energia gerada (sem poeira, temperatura ou degradação). Relevo menor que a resolução do MDE não é representado.
