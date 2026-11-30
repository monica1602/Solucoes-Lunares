export const fmt = (x, c = 1) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : Number(x).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const dataBR = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' UTC';
export const diaISO = (d) => new Date(d).toISOString().slice(0, 10);
export const horas = (h) => (h < 48 ? `${fmt(h, 0)} h` : `${fmt(h / 24, 1)} dias`);

export const TEMA_PLOTLY = {
  paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
  font: { color: '#eceff6', family: 'system-ui, sans-serif', size: 12 },
  margin: { l: 55, r: 15, t: 45, b: 50 },
  xaxis: { gridcolor: '#303a52', zerolinecolor: '#303a52' },
  yaxis: { gridcolor: '#303a52', zerolinecolor: '#303a52' },
  legend: { orientation: 'h', x: 0, y: 1.02, yanchor: 'bottom' },
};
export const CONFIG_PLOTLY = { responsive: true, displaylogo: false, locale: 'pt-BR' };
export const COR_A = '#60a5fa', COR_B = '#f472b6', COR_SOL = '#f5c84c', COR_TERRA = '#38c6a8';
export const tema = (extra = {}) => {
  const t = structuredClone(TEMA_PLOTLY);
  for (const [k, v] of Object.entries(extra)) t[k] = typeof v === 'object' && !Array.isArray(v) && t[k] ? { ...t[k], ...v } : v;
  return t;
};
