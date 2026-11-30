"""Gera os arquivos usados pelo site a partir dos dados brutos (rode coletar.py antes).

Saídas em dados/processados/:
- efemerides.bin      Float32 [N x 6]: sol_lon, sol_lat, sol_dist_ua, terra_lon, terra_lat, terra_dist_km
- mde_web.bin         Int16 [n x n]: alturas LOLA (m) reamostradas para o navegador
- horizontes_grade.bin Uint8 [ny x nx x naz]: horizonte de cada célula da grade do mapa
- relevo.png          relevo sombreado do domínio do mapa
- locais.json         locais candidatos com horizontes de alta resolução
- config.json         metadados (escalas, períodos, fontes)
- validacao.json      comparação com o JPL Horizons e efeito da resolução do MDE
"""
from __future__ import annotations

import datetime as dt
import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from modelo import (MDE, R_LUA, UA_KM, az_el, horizonte, interp_horizonte, latlon_para_xy,  # noqa: E402
                    fracao_disco, posicoes, series_local, xy_para_latlon, RAIO_SOL_GRAUS_1UA)

RAIZ = Path(__file__).resolve().parents[1]
BRUTOS = RAIZ / "dados" / "brutos"
SAIDA = RAIZ / "dados" / "processados"

DOMINIO_KM = 171.0        # meia largura do mapa (≈ 84,4° S)
MDE_WEB_ESCALA = 720.0    # m/pixel do MDE enviado ao navegador
MDE_WEB_MEIA_KM = 378.0   # meia largura do MDE do navegador
GRADE_KM = 3.0            # espaçamento da grade de horizontes do mapa
GRADE_NAZ = 120           # azimutes por célula (3°)
ALCANCE = 200e3           # alcance máximo dos raios de horizonte (m)
HORIZ_MIN, HORIZ_PASSO = -5.0, 0.1  # codificação uint8 da grade
ALTURAS_OBS = (2.0, 10.0)

NOMES_CURTOS = {"shackleton": "Borda de Shackleton", "conexao": "Crista de conexão", "degerlache": "Borda de Gerlache",
                "shoemaker": "Borda de Shoemaker", "haworth": "Borda de Haworth", "faustini": "Borda de Faustini",
                "nobile": "Borda de Nobile", "slater": "Região de Slater", "malapert": "Mons Malapert", "mouton": "Mons Mouton"}
FEICOES = [  # (id, feição do Gazetteer IAU, raio de busca em km, descrição)
    ("shackleton", "Shackleton", 14, "Borda da cratera Shackleton, a ~20 km do polo"),
    ("conexao", None, 0, "Crista que conecta Shackleton e de Gerlache"),
    ("degerlache", "de Gerlache", 22, "Borda da cratera de Gerlache"),
    ("shoemaker", "Shoemaker", 30, "Borda da cratera Shoemaker"),
    ("haworth", "Haworth", 30, "Borda da cratera Haworth"),
    ("faustini", "Faustini", 26, "Borda da cratera Faustini"),
    ("nobile", "Nobile", 36, "Borda da cratera Nobile"),
    ("slater", "Slater", 16, "Região da cratera Slater"),
    ("malapert", "Mons Malapert", 20, "Maciço Malapert (Mons Malapert)"),
    ("mouton", "Mons Mouton", 30, "Mons Mouton (antigo Leibnitz β)"),
]


def ler_horizons(caminho: Path):
    texto = caminho.read_text()
    linhas = texto.split("$$SOE")[1].split("$$EOE")[0].strip().splitlines()
    tempos, valores = [], []
    for linha in linhas:
        c = [x.strip() for x in linha.split(",")]
        tempos.append(dt.datetime.strptime(c[0], "%Y-%b-%d %H:%M").replace(tzinfo=dt.timezone.utc))
        valores.append([float(v) for v in c[3:] if v])
    return tempos, np.array(valores)


def ler_mde(nome: str) -> MDE:
    lbl = (BRUTOS / f"{nome}.lbl").read_text()
    def chave(k):
        for linha in lbl.splitlines():
            if linha.strip().startswith(k + " "):
                return float(linha.split("=")[1].split("<")[0])
        raise KeyError(k)
    n = int(chave("LINES"))
    escala = chave("MAP_SCALE")
    fator = chave("SCALING_FACTOR")
    dn = np.fromfile(BRUTOS / f"{nome}.img", dtype="<i2").reshape(n, n)
    return MDE(dn * fator, escala, (n - 1) / 2)  # polo no centro geométrico da grade (dsmap_polar.cat)


def main():
    SAIDA.mkdir(parents=True, exist_ok=True)
    t_ini = time.time()

    # ---------------- efemérides
    tempos, v = ler_horizons(BRUTOS / "horizons_lua_geocentrica.txt")
    efem = {"terra_lon": v[:, 0], "terra_lat": v[:, 1], "sol_lon": v[:, 2], "sol_lat": v[:, 3],
            "sol_dist_ua": v[:, 4], "terra_dist_km": v[:, 6] * UA_KM}
    passo_h = (tempos[1] - tempos[0]).total_seconds() / 3600
    assert all((b - a).total_seconds() == passo_h * 3600 for a, b in zip(tempos, tempos[1:]))
    tabela = np.stack([efem[k] for k in ("sol_lon", "sol_lat", "sol_dist_ua", "terra_lon", "terra_lat",
                                          "terra_dist_km")], axis=1).astype(np.float32)
    tabela.tofile(SAIDA / "efemerides.bin")
    sol, terra = posicoes(efem)
    print("efemérides:", len(tempos), "registros")

    # ---------------- validação contra Horizons topocêntrico
    validacao = {"geometria": [], "referencia_testes": []}
    for arq in sorted(BRUTOS.glob("horizons_validacao_*_*.txt")):
        nome, alvo = arq.stem.replace("horizons_validacao_", "").rsplit("_", 1)
        cab = arq.read_text()
        site = cab.split("Center geodetic :")[1].split("{")[0].split(",")
        lon, lat = float(site[0]), float(site[1])
        tt, vv = ler_horizons(arq)
        idx = [int((t - tempos[0]).total_seconds() // 3600) for t in tt]
        vec = sol if alvo == "sol" else terra
        az, el = az_el(lat, lon, 0.0, vec[idx])
        daz = (az - vv[:, 0] + 180) % 360 - 180
        de = el - vv[:, 1]
        validacao["geometria"].append({"local": nome, "alvo": alvo, "lat": lat, "lon": lon, "amostras": len(tt),
                                       "erro_max_az_graus": round(float(np.abs(daz).max()), 5),
                                       "erro_max_el_graus": round(float(np.abs(de).max()), 5),
                                       "erro_rms_el_graus": round(float(np.sqrt((de ** 2).mean())), 5)})
        for k in range(0, len(tt), 40):
            validacao["referencia_testes"].append({"alvo": alvo, "lat": lat, "lon": lon, "indice": idx[k],
                                                   "az": float(vv[k, 0]), "el": float(vv[k, 1])})
    print("validação:", validacao["geometria"])

    # ---------------- MDEs
    mde240 = ler_mde("ldem_75s_240m")
    mde40 = ler_mde("ldem_85s_40m")
    fator = int(MDE_WEB_ESCALA / mde240.escala)
    n_web = int(round(2 * MDE_WEB_MEIA_KM * 1e3 / MDE_WEB_ESCALA))
    c = mde240.centro
    ini = int(round(c - n_web * fator / 2 + 0.5))
    bloco = mde240.h[ini:ini + n_web * fator, ini:ini + n_web * fator]
    web = bloco.reshape(n_web, fator, n_web, fator).mean(axis=(1, 3))
    web_i16 = np.round(web).astype("<i2")
    web_i16.tofile(SAIDA / "mde_web.bin")
    centro_web = (c - ini - (fator - 1) / 2) / fator
    mde_web = MDE(web_i16.astype(np.float32), MDE_WEB_ESCALA, centro_web)
    print("MDE web:", n_web, "px, centro", centro_web)

    # ---------------- relevo sombreado do domínio do mapa
    n_rel = int(round(2 * DOMINIO_KM * 1e3 / mde240.escala))
    ini_r = int(round(c - n_rel / 2 + 0.5))
    rel = mde240.h[ini_r:ini_r + n_rel, ini_r:ini_r + n_rel]
    gy, gx = np.gradient(rel, mde240.escala)
    luz_az, luz_alt = np.radians(315), np.radians(35)
    inclin = np.arctan(np.hypot(gx, gy))
    aspecto = np.arctan2(-gx, gy)
    somb = np.sin(luz_alt) * np.cos(inclin) + np.cos(luz_alt) * np.sin(inclin) * np.cos(luz_az - aspecto)
    somb = np.clip(somb, 0, 1)
    alt_n = (rel - np.percentile(rel, 1)) / (np.percentile(rel, 99) - np.percentile(rel, 1))
    alt_n = np.clip(alt_n, 0, 1)
    base = np.stack([40 + 120 * alt_n, 45 + 115 * alt_n, 60 + 110 * alt_n], axis=-1)
    img = np.clip(base * (0.35 + 0.9 * somb[..., None]), 0, 255).astype(np.uint8)
    Image.fromarray(img).resize((1200, 1200), Image.LANCZOS).save(SAIDA / "relevo.png", optimize=True)
    print("relevo.png", n_rel)

    # ---------------- grade de horizontes do mapa
    n_g = int(round(2 * DOMINIO_KM / GRADE_KM))
    centros = (np.arange(n_g) - (n_g - 1) / 2) * GRADE_KM * 1e3
    grade = np.zeros((n_g, n_g, GRADE_NAZ), dtype=np.uint8)
    alt_grade = np.zeros((n_g, n_g), dtype=np.float32)
    t0 = time.time()
    for i, yy in enumerate(centros[::-1]):          # linha 0 = topo (y máximo)
        for j, xx in enumerate(centros):
            _, hor, _, h0 = horizonte(xx, yy, [(mde240, ALCANCE)], n_az=GRADE_NAZ, altura_obs=2.0, cresc=0.03)
            grade[i, j] = np.clip(np.round((hor - HORIZ_MIN) / HORIZ_PASSO), 0, 255)
            alt_grade[i, j] = h0
        if i % 10 == 0:
            print(f"  grade linha {i}/{n_g} ({time.time() - t0:.0f}s)")
    grade.tofile(SAIDA / "horizontes_grade.bin")

    # ---------------- locais candidatos
    gaz = {f["nome"]: f for f in json.loads((BRUTOS / "gazetteer_polo_sul.json").read_text())}
    ano = slice(int((dt.datetime(2027, 1, 1, tzinfo=dt.timezone.utc) - tempos[0]).total_seconds() // 3600),
                int((dt.datetime(2028, 1, 1, tzinfo=dt.timezone.utc) - tempos[0]).total_seconds() // 3600), 3)
    sol_a, terra_a, dist_a = sol[ano], terra[ano], efem["sol_dist_ua"][ano]

    def luz_media(xx, yy, n_az=72, mdes=None):
        _, hor, _, h0 = horizonte(xx, yy, mdes or [(mde240, ALCANCE)], n_az=n_az, cresc=0.04)
        lat, lon = xy_para_latlon(xx, yy)
        s = series_local(lat, lon, hor, h0, sol_a, terra_a, dist_a)
        return float(s["luz"].mean()), float((s["margem_terra"] > 0).mean())

    locais = []
    for ident, nome_gaz, raio_km, desc in FEICOES:
        if nome_gaz:
            f = gaz[nome_gaz]
            cx, cy = latlon_para_xy(f["lat"], f["lon"])
        else:  # ponto médio entre Shackleton e de Gerlache
            a = latlon_para_xy(gaz["Shackleton"]["lat"], gaz["Shackleton"]["lon"])
            b = latlon_para_xy(gaz["de Gerlache"]["lat"], gaz["de Gerlache"]["lon"])
            cx, cy = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
            raio_km, f = 9, None
        melhor = (-1, None)
        passo = 750.0
        for dx in np.arange(-raio_km * 1e3, raio_km * 1e3 + 1, passo):
            for dy in np.arange(-raio_km * 1e3, raio_km * 1e3 + 1, passo):
                if dx * dx + dy * dy > (raio_km * 1e3) ** 2 or max(abs(cx + dx), abs(cy + dy)) > (DOMINIO_KM - 3) * 1e3:
                    continue
                if any(np.hypot(cx + dx - o["x"], cy + dy - o["y"]) < 15e3 for o in locais):
                    continue  # mantém os candidatos separados (≥ 15 km)
                l, _ = luz_media(cx + dx, cy + dy, n_az=60)
                if l > melhor[0]:
                    melhor = (l, (cx + dx, cy + dy))
        # refinamento local a 240 m
        bx, by = melhor[1]
        for dx in np.arange(-1200, 1201, 240.0):
            for dy in np.arange(-1200, 1201, 240.0):
                l, _ = luz_media(bx + dx, by + dy, n_az=90)
                if l > melhor[0]:
                    melhor = (l, (bx + dx, by + dy))
        px, py = melhor[1]
        mdes_finos = [(mde40, 25e3), (mde240, ALCANCE)] if np.hypot(px, py) < 140e3 else [(mde240, ALCANCE)]
        if len(mdes_finos) == 2:  # refinamento a 40 m: o ponto ótimo a 240 m pode estar numa encosta a 40 m
            melhor = (luz_media(px, py, n_az=72, mdes=mdes_finos)[0], (px, py))
            bx, by = melhor[1]
            for dx in np.arange(-400, 401, 40.0):
                for dy in np.arange(-400, 401, 40.0):
                    l, _ = luz_media(bx + dx, by + dy, n_az=72, mdes=mdes_finos)
                    if l > melhor[0]:
                        melhor = (l, (bx + dx, by + dy))
            px, py = melhor[1]
        lat, lon = xy_para_latlon(px, py)
        registro = {"id": ident, "nome": NOMES_CURTOS[ident], "descricao": desc, "feicao_iau": nome_gaz, "lat": round(float(lat), 4),
                    "lon": round(float(lon), 4), "x": round(float(px)), "y": round(float(py)),
                    "feicao_iau_coord": [f["lat"], f["lon"]] if f else None,
                    "mde_usado": "LOLA 40 m (até 25 km) + 240 m" if len(mdes_finos) == 2 else "LOLA 240 m",
                    "horizontes": {}}
        for alt in ALTURAS_OBS:
            az, hor, dist, h0 = horizonte(px, py, mdes_finos, n_az=720, altura_obs=alt, cresc=0.01)
            _, hor_web, _, _ = horizonte(px, py, [(mde_web, ALCANCE)], n_az=720, altura_obs=alt, cresc=0.02)
            registro["altura_solo_m"] = round(h0, 1)
            registro["horizontes"][str(int(alt))] = {
                "elev": [round(float(v), 3) for v in hor],
                "dist_km": [round(float(v) / 1e3, 1) for v in dist],
                "dif_mde_web_rms": round(float(np.sqrt(np.mean((hor_web - hor) ** 2))), 3),
                "dif_mde_web_media": round(float(np.mean(hor_web - hor)), 3),
            }
        locais.append(registro)
        print(f"  local {ident}: lat {lat:.3f} lon {lon:.2f} luz~{melhor[0]:.2f} ({time.time() - t_ini:.0f}s)")

    (SAIDA / "locais.json").write_text(json.dumps(locais, ensure_ascii=False, separators=(",", ":")))
    validacao["resolucao_mde"] = [{"local": l["id"], "altura_obs": a, **{k: v for k, v in h.items() if k.startswith("dif")}}
                                  for l in locais for a, h in l["horizontes"].items()]
    (SAIDA / "validacao.json").write_text(json.dumps(validacao, ensure_ascii=False, indent=1))

    config = {
        "gerado_em": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "efemerides": {"inicio_utc": tempos[0].isoformat(), "passo_h": passo_h, "n": len(tempos),
                       "colunas": ["sol_lon", "sol_lat", "sol_dist_ua", "terra_lon", "terra_lat", "terra_dist_km"],
                       "fonte": "JPL Horizons (DE441), Lua vista do geocentro, quantidades 14, 15, 19 e 20, referencial MOON_ME"},
        "mde_web": {"n": n_web, "escala_m": MDE_WEB_ESCALA, "centro_px": centro_web,
                    "fonte": "LOLA LDEM_75S_240M (PDS), média em blocos de 3x3"},
        "grade": {"n": n_g, "passo_km": GRADE_KM, "naz": GRADE_NAZ, "min": HORIZ_MIN, "passo": HORIZ_PASSO,
                  "altura_obs_m": 2.0, "fonte": "horizonte calculado sobre LOLA 240 m, alcance 200 km"},
        "relevo": {"meia_largura_km": n_rel * mde240.escala / 2e3, "fonte": "LOLA LDEM_75S_240M, sombreamento azimute 315°"},
        "dominio_km": DOMINIO_KM,
        "r_lua_m": R_LUA,
        "raio_sol_1ua_graus": RAIO_SOL_GRAUS_1UA,
    }
    (SAIDA / "config.json").write_text(json.dumps(config, ensure_ascii=False, indent=1))
    print(f"pronto em {time.time() - t_ini:.0f}s")


if __name__ == "__main__":
    main()
