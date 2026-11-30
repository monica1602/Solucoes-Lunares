"""Testes do modelo Python (execute: python -m pytest tests)."""
import json
from pathlib import Path

import numpy as np

from analise.modelo import az_el, fracao_disco, latlon_para_xy, xy_para_latlon, unitario, UA_KM, maior_sequencia

PROC = Path(__file__).resolve().parent.parent / "dados" / "processados"


def test_projecao_ida_e_volta():
    for lat, lon in [(-89.5, 10.0), (-86.0, 200.0), (-88.1, 359.0)]:
        la, lo = xy_para_latlon(*latlon_para_xy(lat, lon))
        assert abs(la - lat) < 1e-9 and abs((lo - lon + 180) % 360 - 180) < 1e-9


def test_fracao_disco():
    assert fracao_disco(np.array(1.0), np.array(0.0), 0.27) == 1
    assert fracao_disco(np.array(-1.0), np.array(0.0), 0.27) == 0
    assert abs(fracao_disco(np.array(0.0), np.array(0.0), 0.27) - 0.5) < 1e-12


def test_maior_sequencia():
    assert maior_sequencia(np.array([1, 1, 0, 1, 1, 1, 0], bool)) == 3


def test_geometria_confere_com_horizons_topocentrico():
    val = json.loads((PROC / "validacao.json").read_text())
    t = np.fromfile(PROC / "efemerides.bin", dtype="<f4").reshape(-1, 6).astype(float)
    for r in val["referencia_testes"]:
        e = t[r["indice"]]
        v = unitario(e[1], e[0]) * e[2] * UA_KM * 1e3 if r["alvo"] == "sol" else unitario(e[4], e[3]) * e[5] * 1e3
        az, el = az_el(r["lat"], r["lon"], 0.0, v)
        assert abs((az - r["az"] + 180) % 360 - 180) < 0.02
        assert abs(el - r["el"]) < 0.02


def test_locais_tem_horizontes_completos():
    locais = json.loads((PROC / "locais.json").read_text())
    assert len(locais) == 10
    for l in locais:
        for alt in ("2", "10"):
            h = l["horizontes"][alt]
            assert len(h["elev"]) == 720 and len(h["dist_km"]) == 720
