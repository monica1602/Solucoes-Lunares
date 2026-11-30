"""Núcleo científico do LunarSite Explorer (versão Python).

Convenções
----------
- Referencial lunar MOON_ME (Mean Earth / Polar Axis), longitude leste positiva,
  esfera de referência com R = 1737,4 km (mesma dos produtos LOLA).
- Coordenadas de mapa: projeção estereográfica polar sul dos produtos LOLA.
  x = r·sen(lon) (para a direita = 90° L), y = r·cos(lon) (para cima = 0°),
  r = 2R·tan((90° − |lat|)/2).
- Azimute: graus a partir do norte local (direção de latitude crescente,
  isto é, "para longe do polo"), no sentido horário (norte → leste).
- Elevação: ângulo acima do plano tangente à esfera de referência.
"""
from __future__ import annotations

import numpy as np

R_LUA = 1737400.0  # m
RAIO_SOL_GRAUS_1UA = 0.26656  # raio angular do disco solar a 1 UA
UA_KM = 149597870.7


# ---------------------------------------------------------------- projeção

def latlon_para_xy(lat, lon):
    r = 2 * R_LUA * np.tan(np.radians(90 - np.abs(lat)) / 2)
    return r * np.sin(np.radians(lon)), r * np.cos(np.radians(lon))


def xy_para_latlon(x, y):
    r = np.hypot(x, y)
    lat = -90 + np.degrees(2 * np.arctan(r / (2 * R_LUA)))
    lon = np.degrees(np.arctan2(x, y)) % 360
    return lat, lon


# ---------------------------------------------------------------- geometria

def unitario(lat, lon):
    la, lo = np.radians(lat), np.radians(lon)
    return np.stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)], axis=-1)


def base_local(lat, lon):
    """Vetores leste, norte e zênite do local (referencial MOON_ME)."""
    la, lo = np.radians(lat), np.radians(lon)
    leste = np.array([-np.sin(lo), np.cos(lo), 0.0])
    norte = np.array([-np.sin(la) * np.cos(lo), -np.sin(la) * np.sin(lo), np.cos(la)])
    zenite = np.array([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)])
    return leste, norte, zenite


def az_el(lat, lon, altura_m, vetor_m):
    """Azimute/elevação de um ponto dado em metros (MOON_ME, a partir do centro da Lua).

    vetor_m: array (..., 3). Para o Sol basta passar a direção multiplicada por
    uma distância grande (a paralaxe é desprezível)."""
    leste, norte, zenite = base_local(lat, lon)
    rel = vetor_m - (R_LUA + altura_m) * zenite
    e, n, z = rel @ leste, rel @ norte, rel @ zenite
    az = np.degrees(np.arctan2(e, n)) % 360
    el = np.degrees(np.arctan2(z, np.hypot(e, n)))
    return az, el


def posicoes(efem):
    """Converte a tabela de efemérides em vetores MOON_ME (metros)."""
    sol = unitario(efem["sol_lat"], efem["sol_lon"]) * (efem["sol_dist_ua"][:, None] * UA_KM * 1e3)
    terra = unitario(efem["terra_lat"], efem["terra_lon"]) * (efem["terra_dist_km"][:, None] * 1e3)
    return sol, terra


# ---------------------------------------------------------------- relevo e horizonte

class MDE:
    """Modelo digital de elevação em projeção estereográfica polar (grade regular)."""

    def __init__(self, alturas: np.ndarray, escala_m: float, centro_px: float):
        self.h = alturas.astype(np.float32)
        self.escala = float(escala_m)
        self.centro = float(centro_px)  # índice (0-based) do polo em linhas e colunas
        self.n = alturas.shape[0]

    def amostrar(self, x, y):
        """Interpolação bilinear; devolve NaN fora da grade."""
        c = np.asarray(x) / self.escala + self.centro
        l = -np.asarray(y) / self.escala + self.centro
        c0, l0 = np.floor(c).astype(int), np.floor(l).astype(int)
        dentro = (c0 >= 0) & (l0 >= 0) & (c0 < self.n - 1) & (l0 < self.n - 1)
        c0c, l0c = np.clip(c0, 0, self.n - 2), np.clip(l0, 0, self.n - 2)
        fc, fl = c - c0c, l - l0c
        h = self.h
        v = (h[l0c, c0c] * (1 - fc) * (1 - fl) + h[l0c, c0c + 1] * fc * (1 - fl)
             + h[l0c + 1, c0c] * (1 - fc) * fl + h[l0c + 1, c0c + 1] * fc * fl)
        return np.where(dentro, v, np.nan)


def distancias_raio(passo_min: float, alcance: float, cresc: float = 0.02):
    d, lista = passo_min / 2, []
    while d < alcance:
        lista.append(d)
        d += max(passo_min, d * cresc)
    return np.array(lista)


def horizonte(x, y, mdes, n_az=360, altura_obs=2.0, cresc=0.02):
    """Perfil do horizonte topográfico de um ponto.

    mdes: lista de (MDE, alcance_m) do mais fino para o mais grosso; cada raio usa o
    MDE mais fino até o seu alcance e depois o seguinte.
    Retorna (azimutes, elevação do horizonte em graus, distância do obstáculo em m, altura do solo)."""
    lat, lon = xy_para_latlon(x, y)
    h0 = float(mdes[0][0].amostrar(np.array([x]), np.array([y]))[0])
    lo = np.radians(lon)
    norte = np.array([np.sin(lo), np.cos(lo)])
    leste = np.array([np.cos(lo), -np.sin(lo)])
    az = np.arange(n_az) * 360.0 / n_az
    a = np.radians(az)
    dirs = np.outer(np.cos(a), norte) + np.outer(np.sin(a), leste)  # (n_az, 2)
    segmentos, inicio = [], 0.0
    for mde, alcance in mdes:
        d = distancias_raio(mde.escala, alcance, cresc)
        d = d[d >= inicio]
        segmentos.append((mde, d))
        inicio = alcance
    melhor = np.full(n_az, -90.0)
    dist = np.zeros(n_az)
    r0 = R_LUA + h0 + altura_obs
    for mde, d in segmentos:
        px = x + dirs[:, 0:1] * d[None, :]
        py = y + dirs[:, 1:2] * d[None, :]
        hh = mde.amostrar(px, py)
        teta = d / R_LUA
        rr = R_LUA + hh
        ang = np.degrees(np.arctan2(rr * np.cos(teta) - r0, rr * np.sin(teta)))
        ang = np.where(np.isnan(ang), -90.0, ang)
        k = np.argmax(ang, axis=1)
        m = ang[np.arange(n_az), k]
        melhor_novo = m > melhor
        dist = np.where(melhor_novo, d[k], dist)
        melhor = np.maximum(melhor, m)
    return az, melhor, dist, h0


def interp_horizonte(hor, az):
    n = len(hor)
    p = (np.asarray(az) % 360) / 360 * n
    i0 = np.floor(p).astype(int) % n
    f = p - np.floor(p)
    return hor[i0] * (1 - f) + hor[(i0 + 1) % n] * f


def fracao_disco(el_sol, el_hor, raio):
    """Fração aproximada do disco solar acima do horizonte (perfil local reto)."""
    u = np.clip((el_sol - el_hor) / raio, -1, 1)
    return (np.arccos(-u) - (-u) * np.sqrt(1 - u * u)) / np.pi


def series_local(lat, lon, hor, h0, sol, terra, sol_dist_ua, altura_obs=2.0):
    az_s, el_s = az_el(lat, lon, h0 + altura_obs, sol)
    az_t, el_t = az_el(lat, lon, h0 + altura_obs, terra)
    raio = RAIO_SOL_GRAUS_1UA / sol_dist_ua
    luz = fracao_disco(el_s, interp_horizonte(hor, az_s), raio)
    margem_terra = el_t - interp_horizonte(hor, az_t)
    return {"az_sol": az_s, "el_sol": el_s, "az_terra": az_t, "el_terra": el_t,
            "luz": luz, "margem_terra": margem_terra}


def maior_sequencia(mask: np.ndarray) -> int:
    melhor = atual = 0
    for v in mask:
        atual = atual + 1 if v else 0
        melhor = max(melhor, atual)
    return melhor
