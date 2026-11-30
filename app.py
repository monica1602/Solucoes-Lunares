"""LunarSite Explorer – versão Streamlit.

Usa os mesmos dados processados do site (dados/processados) e o modelo de analise/modelo.py.
Execute: streamlit run app.py
"""
import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import plotly.graph_objects as go
import streamlit as st

from analise.modelo import UA_KM, RAIO_SOL_GRAUS_1UA, az_el, fracao_disco, interp_horizonte, unitario

PROC = Path(__file__).parent / "dados" / "processados"
SOLAR_1UA = 1361.0
COR = {"A": "#60a5fa", "B": "#f472b6"}

st.set_page_config(page_title="LunarSite Explorer", page_icon="🌘", layout="wide")


@st.cache_data
def carregar():
    cfg = json.loads((PROC / "config.json").read_text())
    locais = json.loads((PROC / "locais.json").read_text())
    t = np.fromfile(PROC / "efemerides.bin", dtype="<f4").reshape(-1, 6).astype(float)
    sol = unitario(t[:, 1], t[:, 0]) * (t[:, 2:3] * UA_KM * 1e3)
    terra = unitario(t[:, 4], t[:, 3]) * (t[:, 5:6] * 1e3)
    inicio = datetime.fromisoformat(cfg["efemerides"]["inicio_utc"])
    tempos = pd.date_range(inicio, periods=len(t), freq="h")
    return cfg, locais, sol, terra, t[:, 2], tempos


def maior_seq(mask):
    melhor = atual = 0
    for v in mask:
        atual = atual + 1 if v else 0
        melhor = max(melhor, atual)
    return melhor


def calcular(local, alt, sl, sol, terra, dist, margem, limiar, area, efic, carga):
    h = local["horizontes"][alt]
    hor = np.array(h["elev"])
    altura = local["altura_solo_m"] + float(alt)
    az_s, el_s = az_el(local["lat"], local["lon"], altura, sol[sl])
    az_t, el_t = az_el(local["lat"], local["lon"], altura, terra[sl])
    hs, ht = interp_horizonte(hor, az_s), interp_horizonte(hor, az_t)
    luz = fracao_disco(el_s, hs, RAIO_SOL_GRAUS_1UA / dist[sl])
    margem_t = el_t - ht
    pot = SOLAR_1UA / dist[sl] ** 2 * area * efic * luz * np.cos(np.radians(el_s))
    saldo = np.cumsum(pot - carga)
    bateria = float(np.max(np.maximum.accumulate(np.maximum(saldo, 0)) - saldo)) if len(saldo) else 0.0
    ilum, com = luz >= limiar, margem_t >= margem
    m = {
        "Tempo iluminado (%)": 100 * ilum.mean(),
        "Maior sombra contínua (h)": maior_seq(~ilum),
        "Terra visível com margem (%)": 100 * com.mean(),
        "Maior lacuna sem Terra (h)": maior_seq(~com),
        "Luz e Terra juntos (%)": 100 * (ilum & com).mean(),
        "Energia estimada (Wh/dia)": float(pot.sum() / (len(pot) / 24)),
        "Bateria mínima (Wh)": bateria,
        "Altitude do solo (m)": local["altura_solo_m"],
    }
    serie = pd.DataFrame({"el_sol": el_s, "relevo_sol": hs, "disco": luz, "margem_terra": margem_t, "potencia_w": pot})
    return m, serie, hor


cfg, locais, sol, terra, dist, tempos = carregar()
nomes = {l["nome"]: l for l in locais}

st.title("LunarSite Explorer")
st.caption("Comparação de iluminação, visibilidade da Terra e energia no polo sul lunar · relevo LOLA (LRO/PDS) · efemérides JPL Horizons. "
           "Resultados geométricos — não são previsões operacionais certificadas.")

with st.sidebar:
    st.header("Comparação")
    a = st.selectbox("Local A", list(nomes), index=0)
    b = st.selectbox("Local B", list(nomes), index=list(nomes).index("Mons Malapert"))
    d0 = st.date_input("Início", date(2027, 3, 1), min_value=tempos[0].date(), max_value=(tempos[-1] - timedelta(days=1)).date())
    dias = st.slider("Duração (dias)", 1, 180, 30)
    alt = st.radio("Altura do observador", ["2", "10"], format_func=lambda v: f"{v} m", horizontal=True)
    margem = st.slider("Margem mínima da Terra (°)", 0.0, 5.0, 1.0, 0.5)
    limiar = st.slider("Disco solar mínimo para 'iluminado'", 0.05, 1.0, 0.5, 0.05)
    st.subheader("Painel vertical com rastreio")
    area = st.number_input("Área (m²)", 0.5, 50.0, 4.0, 0.5)
    efic = st.number_input("Eficiência", 0.05, 0.45, 0.28, 0.01)
    carga = st.number_input("Carga contínua (W)", 0.0, 5000.0, 150.0, 10.0)

i0 = int((pd.Timestamp(d0, tz=timezone.utc) - tempos[0]) / pd.Timedelta(hours=1))
sl = slice(max(i0, 0), min(i0 + dias * 24 + 1, len(tempos)))
res = {r: calcular(nomes[n], alt, sl, sol, terra, dist, margem, limiar, area, efic, carga) for r, n in (("A", a), ("B", b))}

tab = pd.DataFrame({f"A · {a}": res["A"][0], f"B · {b}": res["B"][0]})
st.subheader("Indicadores")
st.dataframe(tab.round(1), use_container_width=True)

mA, mB = res["A"][0], res["B"][0]
melhor_luz = a if mA["Tempo iluminado (%)"] >= mB["Tempo iluminado (%)"] else b
melhor_com = a if mA["Terra visível com margem (%)"] >= mB["Terra visível com margem (%)"] else b
st.markdown(f"- **{melhor_luz}** tem mais tempo iluminado no intervalo.\n- **{melhor_com}** vê a Terra por mais tempo (linha de visada geométrica, não enlace garantido).\n"
            f"- Diferença de altitude: {abs(mA['Altitude do solo (m)'] - mB['Altitude do solo (m)']):,.0f} m — locais mais altos têm horizonte mais baixo.")

t = tempos[sl]
c1, c2 = st.columns(2)
with c1:
    fig = go.Figure()
    for r, n in (("A", a), ("B", b)):
        s = res[r][1]
        fig.add_scatter(x=t, y=s["el_sol"], name=f"Sol {r}", line=dict(color=COR[r]))
        fig.add_scatter(x=t, y=s["relevo_sol"], name=f"Relevo {r}", line=dict(color=COR[r], dash="dot"))
    fig.update_layout(title="Elevação do Sol × relevo (°)", template="plotly_dark", height=380)
    st.plotly_chart(fig, use_container_width=True)
with c2:
    fig = go.Figure()
    for r in "AB":
        fig.add_scatter(x=t, y=res[r][1]["margem_terra"], name=f"Terra {r}", line=dict(color=COR[r]))
    fig.add_hline(y=margem, line_dash="dash", line_color="#38c6a8")
    fig.update_layout(title="Terra acima do relevo (°)", template="plotly_dark", height=380)
    st.plotly_chart(fig, use_container_width=True)

fig = go.Figure()
for r, n in (("A", a), ("B", b)):
    hor = res[r][2]
    fig.add_scatter(x=np.arange(len(hor)) * 360 / len(hor), y=hor, name=f"Horizonte {r} · {n}", fill="tozeroy", line=dict(color=COR[r]))
fig.update_layout(title="Panorama do horizonte topográfico", xaxis_title="azimute (°)", yaxis_title="elevação (°)", template="plotly_dark", height=380)
st.plotly_chart(fig, use_container_width=True)

st.info("Limitações: sem modelo de antena/DSN, poeira, temperatura ou degradação; relevo menor que 40 m não representado; "
        "efemérides de dez/2026 a dez/2028 em passos de 1 h. Versão completa com mapa, ranking, planejamento de datas e assistente: site estático (explorer.html).")
