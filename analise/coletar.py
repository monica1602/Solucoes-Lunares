"""Baixa os dados brutos usados pelo LunarSite Explorer.

- LOLA (LRO) – modelos digitais de elevação polares do PDS Geosciences Node.
- JPL Horizons – efemérides da Lua vista da Terra (pontos subterrestre e subsolar
  no referencial MOON_ME) e efemérides topocêntricas de validação.
- USGS/IAU Gazetteer – nomes e coordenadas oficiais das feições lunares.

Os arquivos LOLA são grandes (29 MB e 115 MB) e ficam fora do Git
(dados/brutos/ está no .gitignore); os demais são pequenos e versionados.
"""
from __future__ import annotations

import io
import json
import sys
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
BRUTOS = RAIZ / "dados" / "brutos"
PDS = "https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/polar/img/"
HORIZONS = "https://ssd.jpl.nasa.gov/api/horizons.api"
GAZETTEER = "https://asc-planetarynames-data.s3.us-west-2.amazonaws.com/MOON_nomenclature_center_pts.zip"

INICIO, FIM, PASSO = "2026-12-01", "2029-01-01", "1h"

# Locais usados para validar a geometria calculada pelo site contra o Horizons.
VALIDACAO = {
    "shackleton_borda": (-89.45, 222.0),
    "malapert": (-85.98, 358.33),
}


def baixar(url: str, destino: Path) -> None:
    if destino.exists() and destino.stat().st_size > 0:
        print("já existe:", destino.name)
        return
    print("baixando", url)
    with urllib.request.urlopen(url, timeout=600) as r, open(destino, "wb") as f:
        while bloco := r.read(1 << 20):
            f.write(bloco)


def horizons(parametros: dict) -> str:
    base = {"format": "json", "MAKE_EPHEM": "YES", "OBJ_DATA": "NO", "EPHEM_TYPE": "OBSERVER",
            "CSV_FORMAT": "YES", "TIME_DIGITS": "MINUTES", "ANG_FORMAT": "DEG", "EXTRA_PREC": "YES"}
    base.update(parametros)
    q = "&".join(f"{k}={urllib.parse.quote(v if k == 'format' else chr(39) + str(v) + chr(39))}"
                 for k, v in base.items())
    with urllib.request.urlopen(f"{HORIZONS}?{q}", timeout=600) as r:
        resposta = json.load(r)
    if "error" in resposta:
        raise RuntimeError(resposta["error"])
    return resposta["result"]


def main() -> None:
    BRUTOS.mkdir(parents=True, exist_ok=True)
    for nome in ("ldem_75s_240m", "ldem_85s_40m"):
        baixar(PDS + nome + ".lbl", BRUTOS / f"{nome}.lbl")
        baixar(PDS + nome + ".img", BRUTOS / f"{nome}.img")

    efem = BRUTOS / "horizons_lua_geocentrica.txt"
    if not efem.exists():
        print("consultando Horizons (Lua vista do geocentro)…")
        efem.write_text(horizons({"COMMAND": "301", "CENTER": "500@399", "START_TIME": INICIO,
                                  "STOP_TIME": FIM, "STEP_SIZE": PASSO, "QUANTITIES": "14,15,19,20"}))
    for nome, (lat, lon) in VALIDACAO.items():
        for alvo, cod in (("sol", "10"), ("terra", "399")):
            arq = BRUTOS / f"horizons_validacao_{nome}_{alvo}.txt"
            if arq.exists():
                continue
            print("consultando Horizons (validação)", nome, alvo)
            arq.write_text(horizons({"COMMAND": cod, "CENTER": "coord@301", "COORD_TYPE": "GEODETIC",
                                     "SITE_COORD": f"{lon},{lat},0", "START_TIME": "2027-03-01",
                                     "STOP_TIME": "2027-04-01", "STEP_SIZE": "3h", "QUANTITIES": "4"}))

    gaz = BRUTOS / "gazetteer_polo_sul.json"
    if not gaz.exists():
        import shapefile  # pyshp
        with urllib.request.urlopen(GAZETTEER, timeout=300) as r:
            z = zipfile.ZipFile(io.BytesIO(r.read()))
        leitor = shapefile.Reader(shp=io.BytesIO(z.read("MOON_nomenclature_center_pts.shp")),
                                  dbf=io.BytesIO(z.read("MOON_nomenclature_center_pts.dbf")),
                                  shx=io.BytesIO(z.read("MOON_nomenclature_center_pts.shx")))
        feicoes = []
        for rec in leitor.records():
            d = rec.as_dict()
            if d["center_lat"] is not None and float(d["center_lat"]) <= -84.0:
                feicoes.append({"nome": d["clean_name"], "tipo": d["type"], "lat": round(float(d["center_lat"]), 4),
                                "lon": round(float(d["center_lon"]), 4), "diametro_km": round(float(d["diameter"]), 2),
                                "link": d["link"]})
        gaz.write_text(json.dumps(sorted(feicoes, key=lambda f: f["lat"]), ensure_ascii=False, indent=1))
    print("ok")


if __name__ == "__main__":
    sys.exit(main())
