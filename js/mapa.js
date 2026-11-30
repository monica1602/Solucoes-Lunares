// Mapa polar sul em <canvas>: relevo LOLA sombreado, camada de iluminação/visibilidade da Terra,
// locais candidatos e pontos A/B. Coordenadas em metros na projeção estereográfica polar.
import { xyParaLatLon, latlonParaXY } from './motor.js';

const lerp = (a, b, f) => a + (b - a) * f;
function rampa(p, x) {
  if (x <= p[0][0]) return p[0][1];
  for (let k = 1; k < p.length; k++) if (x <= p[k][0]) { const [x0, c0] = p[k - 1], [x1, c1] = p[k]; return c0.map((v, i) => lerp(v, c1[i], (x - x0) / (x1 - x0))); }
  return p.at(-1)[1];
}
export const CAMADAS = {
  nenhuma: { nome: 'Só relevo LOLA' },
  luz: { nome: 'Iluminação média no intervalo', legenda: 'linear-gradient(90deg,#0b1026,#3b2a6b,#b5543c,#f5c84c,#fff7d1)', min: '0% (sombra)', max: '100% (sempre iluminado)', rampa: [[0, [11, 16, 38]], [0.25, [59, 42, 107]], [0.5, [181, 84, 60]], [0.75, [245, 200, 76]], [1, [255, 247, 209]]] },
  terra: { nome: 'Terra visível no intervalo', legenda: 'linear-gradient(90deg,#1a1020,#4c1d4f,#1f6f8b,#38c6a8,#d9fff3)', min: '0% do tempo', max: '100% do tempo', rampa: [[0, [26, 16, 32]], [0.25, [76, 29, 79]], [0.5, [31, 111, 139]], [0.75, [56, 198, 168]], [1, [217, 255, 243]]] },
};

export class MapaPolar {
  constructor(el, { meiaKm, imagem = 'dados/processados/relevo.png', aoClicar = null, aoPassar = null } = {}) {
    Object.assign(this, { el, meia: meiaKm * 1e3, aoClicar, aoPassar });
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'mapa-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Mapa topográfico do polo sul lunar (LOLA). Clique para escolher um ponto.');
    el.classList.add('mapa-caixa');
    el.append(this.canvas);
    el.insertAdjacentHTML('beforeend', '<div class="mapa-controles nao-imprimir"><button type="button" data-z="1.4" aria-label="Aproximar">+</button><button type="button" data-z="0.714" aria-label="Afastar">−</button><button type="button" data-z="0" aria-label="Ver tudo">⤢</button></div>');
    el.querySelectorAll('[data-z]').forEach((b) => b.addEventListener('click', () => { const z = +b.dataset.z; if (z) this.zoom(z); else this.reset(); }));
    this.marcadores = []; this.pontos = {}; this.camada = null; this.vista = { cx: 0, cy: 0, escala: 1 };
    this.img = new Image(); this.img.onload = () => this.desenhar(); this.img.src = imagem;
    this.oc = document.createElement('canvas');
    this.interacao();
    new ResizeObserver(() => this.redimensionar()).observe(el);
    this.redimensionar();
  }
  redimensionar() {
    const w = this.el.clientWidth || 600, h = Math.min(w, Math.max(360, window.innerHeight * 0.72));
    const r = window.devicePixelRatio || 1;
    this.canvas.width = w * r; this.canvas.height = h * r; this.canvas.style.height = h + 'px';
    this.w = w; this.h = h; this.r = r;
    if (!this.base) this.reset(); else this.desenhar();
  }
  reset() { this.base = Math.min(this.w, this.h) / (2 * this.meia); this.vista = { cx: 0, cy: 0, escala: 1 }; this.desenhar(); }
  get mpp() { return 1 / (this.base * this.vista.escala); }
  paraTela(x, y) { const s = this.base * this.vista.escala; return [this.w / 2 + (x - this.vista.cx) * s, this.h / 2 - (y - this.vista.cy) * s]; }
  paraMapa(px, py) { const s = this.base * this.vista.escala; return [this.vista.cx + (px - this.w / 2) / s, this.vista.cy - (py - this.h / 2) / s]; }
  zoom(f, px = this.w / 2, py = this.h / 2) {
    const [x, y] = this.paraMapa(px, py);
    this.vista.escala = Math.min(40, Math.max(1, this.vista.escala * f));
    const s = this.base * this.vista.escala;
    this.vista.cx = x - (px - this.w / 2) / s; this.vista.cy = y + (py - this.h / 2) / s;
    this.desenhar();
  }
  centrar(x, y, escala) { this.vista = { cx: x, cy: y, escala: escala ?? this.vista.escala }; this.desenhar(); }
  interacao() {
    const c = this.canvas; let arr = null, movido = false;
    c.addEventListener('wheel', (e) => { e.preventDefault(); const b = c.getBoundingClientRect(); this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - b.left, e.clientY - b.top); }, { passive: false });
    c.addEventListener('pointerdown', (e) => { arr = [e.clientX, e.clientY, this.vista.cx, this.vista.cy]; movido = false; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => {
      const b = c.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
      if (arr) {
        const dx = e.clientX - arr[0], dy = e.clientY - arr[1];
        if (Math.hypot(dx, dy) > 4) movido = true;
        if (movido) { const s = this.base * this.vista.escala; this.vista.cx = arr[2] - dx / s; this.vista.cy = arr[3] + dy / s; this.desenhar(); }
      }
      this.aoPassar?.(...this.paraMapa(px, py));
    });
    c.addEventListener('pointerup', (e) => {
      if (arr && !movido) {
        const b = c.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
        const perto = this.marcadores.find((m) => { const [sx, sy] = this.paraTela(m.x, m.y); return Math.hypot(sx - px, sy - py) < 10; });
        const [x, y] = perto ? [perto.x, perto.y] : this.paraMapa(px, py);
        if (Math.max(Math.abs(x), Math.abs(y)) < this.meia) this.aoClicar?.(x, y, perto ?? null, e.shiftKey);
      }
      arr = null;
    });
  }
  definirCamada(valores, n, passoM, tipo) {
    if (!valores) { this.camada = null; this.desenhar(); return; }
    const oc = this.oc; oc.width = n; oc.height = n;
    const ctx = oc.getContext('2d'), im = ctx.createImageData(n, n), rp = CAMADAS[tipo].rampa;
    for (let k = 0; k < n * n; k++) { const c = rampa(rp, valores[k]); im.data.set([c[0], c[1], c[2], 175], k * 4); }
    ctx.putImageData(im, 0, 0);
    this.camada = { meia: (n * passoM) / 2 };
    this.desenhar();
  }
  desenhar() {
    const ctx = this.canvas.getContext('2d'); if (!ctx || !this.w) return;
    ctx.setTransform(this.r, 0, 0, this.r, 0, 0);
    ctx.fillStyle = '#05060a'; ctx.fillRect(0, 0, this.w, this.h);
    const [x0, y0] = this.paraTela(-this.meia, this.meia), lado = 2 * this.meia * this.base * this.vista.escala;
    if (this.img.complete && this.img.naturalWidth) ctx.drawImage(this.img, x0, y0, lado, lado);
    if (this.camada) {
      const [a, b] = this.paraTela(-this.camada.meia, this.camada.meia), l = 2 * this.camada.meia * this.base * this.vista.escala;
      ctx.imageSmoothingEnabled = true; ctx.drawImage(this.oc, a, b, l, l);
    }
    this.grade(ctx);
    for (const m of this.marcadores) {
      const [sx, sy] = this.paraTela(m.x, m.y);
      ctx.beginPath(); ctx.arc(sx, sy, 5, 0, 2 * Math.PI); ctx.fillStyle = '#eceff6'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#05060a'; ctx.stroke();
      ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = '#eceff6'; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 3;
      ctx.strokeText(m.nome, sx + 8, sy + 4); ctx.fillText(m.nome, sx + 8, sy + 4);
    }
    for (const [rot, p] of Object.entries(this.pontos)) {
      if (!p) continue;
      const [sx, sy] = this.paraTela(p.x, p.y);
      ctx.beginPath(); ctx.arc(sx, sy, 11, 0, 2 * Math.PI); ctx.fillStyle = p.cor; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.fillStyle = '#05060a'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(rot, sx, sy + 4); ctx.textAlign = 'start';
      if (p.azSol != null) this.seta(ctx, sx, sy, p, p.azSol, '#f5c84c'), this.seta(ctx, sx, sy, p, p.azTerra, '#38c6a8');
    }
    this.escala(ctx);
  }
  // direção de um azimute local na tela (longitude 0 para cima, leste à direita)
  seta(ctx, sx, sy, p, az, cor) {
    const [, lon] = xyParaLatLon(p.x, p.y), lo = (lon * Math.PI) / 180, a = (az * Math.PI) / 180;
    const nx = Math.sin(lo), ny = Math.cos(lo), ex = Math.cos(lo), ey = -Math.sin(lo); // norte local = afastando-se do polo
    const dx = Math.cos(a) * nx + Math.sin(a) * ex, dy = Math.cos(a) * ny + Math.sin(a) * ey;
    ctx.beginPath(); ctx.moveTo(sx + dx * 13, sy - dy * 13); ctx.lineTo(sx + dx * 34, sy - dy * 34); ctx.strokeStyle = cor; ctx.lineWidth = 3; ctx.stroke();
  }
  grade(ctx) {
    ctx.strokeStyle = 'rgba(200,210,230,.22)'; ctx.lineWidth = 1; ctx.font = '10px system-ui'; ctx.fillStyle = 'rgba(200,210,230,.6)';
    const [cx, cy] = this.paraTela(0, 0), s = this.base * this.vista.escala;
    for (const lat of [-89, -88, -87, -86, -85, -84]) {
      const [x] = latlonParaXY(lat, 90); ctx.beginPath(); ctx.arc(cx, cy, x * s, 0, 2 * Math.PI); ctx.stroke();
      ctx.fillText(`${lat}°`, cx + 3, cy - x * s - 3);
    }
    for (let lon = 0; lon < 360; lon += 30) {
      const [x, y] = latlonParaXY(-83.5, lon); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + x * s, cy - y * s); ctx.stroke();
      const [lx, ly] = latlonParaXY(-85.2, lon); ctx.fillText(`${lon}°L`, cx + lx * s + 2, cy - ly * s);
    }
  }
  escala(ctx) {
    const alvo = this.w * 0.18 * this.mpp, pot = 10 ** Math.floor(Math.log10(alvo)), passo = [1, 2, 5, 10].map((k) => k * pot).filter((v) => v <= alvo).at(-1);
    const l = passo / this.mpp;
    ctx.fillStyle = 'rgba(5,6,10,.7)'; ctx.fillRect(8, this.h - 30, l + 70, 22);
    ctx.fillStyle = '#eceff6'; ctx.fillRect(14, this.h - 16, l, 4); ctx.font = '11px system-ui';
    ctx.fillText(passo >= 1000 ? `${passo / 1000} km` : `${passo} m`, 20 + l, this.h - 12);
  }
}
