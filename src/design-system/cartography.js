/**
 * Shared Cartographic Scale, Metrics (Suhu, Kelembapan, THI, Vegetasi/RTH, UHI),
 * and Projection Utilities used uniformly across Three.js 3D Diorama,
 * OpenLayers 10 2D map, Legends, Bento Charts, Inspector Drawer, and Admin CRUD.
 */

export const STUDIO_PALETTE = {
  cool: '#10B981',
  coolClay: '#34D399',
  coolSoft: '#6EE7B7',
  comfort: '#EAB308',
  comfortWarm: '#F59E0B',
  comfortClay: '#FCD34D',
  warm: '#F97316',
  warmClay: '#FB923C',
  hot: '#EF4444',
  hotClay: '#F87171',
  unsurveyed: '#CBD5E1',
  unsurveyedClay: '#E8ECEF',
  riverSiak: '#38BDF8',
  riverHighlight: '#BAE6FD',
  inkPrimary: '#0F172A',
  accentPrimary: '#0284C7',
};

export const BANGUNAN_COLORS = {
  Perdagangan: '#E11D48',
  Permukiman: '#0284C7',
  Perkantoran: '#4F46E5',
  'Area terbuka': '#059669',
  'Permukiman, perdagangan': '#D97706',
  'Belum Terkategori': '#64748B',
};

export const BANGUNAN_META = {
  Permukiman: {
    key: 'Permukiman',
    label: 'Permukiman',
    shortLabel: 'Rumah / Permukiman',
    color: '#0284C7',
    bgSoft: 'rgba(2, 132, 199, 0.12)',
    shape: 'circle',
  },
  Perdagangan: {
    key: 'Perdagangan',
    label: 'Perdagangan',
    shortLabel: 'Ruko / Perdagangan',
    color: '#E11D48',
    bgSoft: 'rgba(225, 29, 72, 0.12)',
    shape: 'square',
  },
  Perkantoran: {
    key: 'Perkantoran',
    label: 'Perkantoran',
    shortLabel: 'Gedung Perkantoran',
    color: '#4F46E5',
    bgSoft: 'rgba(79, 70, 229, 0.12)',
    shape: 'hexagon',
  },
  'Area terbuka': {
    key: 'Area terbuka',
    label: 'Area terbuka',
    shortLabel: 'Area Terbuka / RTH',
    color: '#059669',
    bgSoft: 'rgba(5, 150, 105, 0.13)',
    shape: 'circle_leaf',
  },
  'Permukiman, perdagangan': {
    key: 'Permukiman, perdagangan',
    label: 'Permukiman, perdagangan',
    shortLabel: 'Campuran (Hunian & Niaga)',
    color: '#D97706',
    bgSoft: 'rgba(217, 119, 6, 0.13)',
    shape: 'diamond',
  },
  'Belum Terkategori': {
    key: 'Belum Terkategori',
    label: 'Belum Terkategori',
    shortLabel: 'Belum Terkategori',
    color: '#64748B',
    bgSoft: 'rgba(100, 116, 139, 0.14)',
    shape: 'dashed',
  },
};

export function getBangunanMeta(rawName) {
  const key = (rawName || '').trim() || 'Belum Terkategori';
  return (
    BANGUNAN_META[key] || {
      key,
      label: key,
      shortLabel: key,
      color: '#64748B',
      bgSoft: 'rgba(100, 116, 139, 0.14)',
      shape: 'dashed',
    }
  );
}

/**
 * Returns crisp inline SVG badge matching the exact shape + glyph rendered on OpenLayers 2D markers.
 */
export function renderBuildingSymbolSvg(rawName, size = 22) {
  const meta = getBangunanMeta(rawName);
  const c = meta.color;
  let outer = `<circle cx="16" cy="16" r="13.5" fill="${c}" stroke="#FFFFFF" stroke-width="2"/>`;
  let glyph = `<circle cx="16" cy="16" r="4.2" fill="none" stroke="#fff" stroke-width="2"/><circle cx="16" cy="16" r="1.6" fill="#fff"/>`;

  if (meta.shape === 'square') {
    outer = `<rect x="3" y="3" width="26" height="26" rx="6" fill="${c}" stroke="#FFFFFF" stroke-width="2"/>`;
    // Storefront awning + shop windows
    glyph = `<path d="M8 13.5h16l-1.5-4.2H9.5L8 13.5zm1.4 1.5v7.2h13.2V15h-2.1v4.8h-4.1V15h-1.8v4.8h-3.1V15H9.4z" fill="#fff"/>`;
  } else if (meta.shape === 'hexagon') {
    outer = `<polygon points="16,2 28.5,9 28.5,23 16,30 3.5,23 3.5,9" fill="${c}" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/>`;
    // Multi-story office tower
    glyph = `<path d="M10.5 23.5h11V8.5h-11v15zm2.2-12.5h2.2v2.2h-2.2V11zm4.4 0h2.2v2.2h-2.2V11zm-4.4 4h2.2v2.2h-2.2V15zm4.4 0h2.2v2.2h-2.2V15zm-2.2 4.2h2.2v4.3h-2.2v-4.3z" fill="#fff"/>`;
  } else if (meta.shape === 'circle_leaf') {
    outer = `<circle cx="16" cy="16" r="13.5" fill="${c}" stroke="#FFFFFF" stroke-width="2"/>`;
    // Layered park tree canopy
    glyph = `<path d="M16 7.5l-6.2 7.5h2.8l-3.4 4.5h5.2v4h3.2v-4h5.2l-3.4-4.5h2.8L16 7.5z" fill="#fff"/>`;
  } else if (meta.shape === 'diamond') {
    outer = `<polygon points="16,2 30,16 16,30 2,16" fill="${c}" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/>`;
    // Dual house + storefront roof
    glyph = `<path d="M8.5 16.5l4.2-3.8 4.2 3.8v5.5H8.5v-5.5zm7.8-2.3l3.6-3.2 3.6 3.2V22h-7.2v-7.8z" fill="#fff"/>`;
  } else if (meta.shape === 'circle') {
    outer = `<circle cx="16" cy="16" r="13.5" fill="${c}" stroke="#FFFFFF" stroke-width="2"/>`;
    // Crisp pitched-roof house
    glyph = `<path d="M16 8.5l-7.5 6.3h2.2v7.7h4v-4.6h2.6v4.6h4v-7.7h2.2L16 8.5z" fill="#fff"/>`;
  } else {
    outer = `<circle cx="16" cy="16" r="13" fill="${c}" stroke="#FFFFFF" stroke-width="2" stroke-dasharray="3 2"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32" style="display:inline-block;vertical-align:middle;flex-shrink:0;" aria-hidden="true">${outer}${glyph}</svg>`;
}

const MONTHS_ID_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_ID_FULL = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function parseDateYMD(raw) {
  if (!raw) return null;
  const m = String(raw).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return {
    iso: `${m[1]}-${m[2]}-${m[3]}`,
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
  };
}

export function formatDateID(raw, fullMonth = false) {
  const p = parseDateYMD(raw);
  if (!p) return '-';
  const mon = (fullMonth ? MONTHS_ID_FULL : MONTHS_ID_SHORT)[p.month - 1] || String(p.month);
  return `${p.day} ${mon} ${p.year}`;
}

export const METRIC_DEFINITIONS = {
  suhu_avg: {
    id: 'suhu_avg',
    shortLabel: 'Suhu',
    label: 'Suhu Udara (°C)',
    unit: '°C',
    olTheme: 'suhu_avg',
  },
  thi: {
    id: 'thi',
    shortLabel: 'THI',
    label: 'Indeks Kenyamanan (THI)',
    unit: '°C DI',
    olTheme: 'thi',
  },
  kel_avg: {
    id: 'kel_avg',
    shortLabel: 'Kelembapan',
    label: 'Kelembapan Relatif (%)',
    unit: '%',
    olTheme: 'kel_avg',
  },
  veg_avg: {
    id: 'veg_avg',
    shortLabel: 'RTH',
    label: 'Skor Vegetasi / RTH',
    unit: '/ 9',
    olTheme: 'veg_avg',
  },
  zona_panas: {
    id: 'zona_panas',
    shortLabel: 'Skor UHI',
    label: 'Zona Panas & UHI',
    unit: 'pt',
    olTheme: 'zona_panas',
  },
  priority_score: {
    id: 'priority_score',
    shortLabel: 'Prioritas',
    label: 'Skor Prioritas MCDA',
    unit: '/ 100',
    olTheme: 'priority_score',
  },
};

/**
 * Computes Thom Discomfort Index (THI) dynamically from Ta (°C) and RH (%).
 * Returns null if humidity is missing (<= 0, e.g. FID 24).
 */
export function computeTHI(tempC, humidityPct) {
  const t = Number(tempC);
  const rh = Number(humidityPct);
  if (!Number.isFinite(t) || !Number.isFinite(rh) || rh <= 0) return null;
  const thi = t - 0.55 * (1 - 0.01 * rh) * (t - 14.5);
  return Number(thi.toFixed(2));
}

export function getTHICategoryLabel(thi) {
  if (thi == null || !Number.isFinite(thi)) return 'Data RH N/A';
  if (thi >= 29.0) return 'Sangat Tidak Nyaman';
  if (thi >= 27.5) return 'Hangat / Tidak Nyaman';
  if (thi >= 25.5) return 'Cukup Nyaman';
  return 'Nyaman / Sejuk';
}

/**
 * Enriches point & kelurahan datasets dynamically with THI (Indeks Kenyamanan)
 * without modifying PostgreSQL/GeoJSON schemas on disk.
 */
export function enrichDatasetsWithTHI(datasets) {
  if (!datasets) return datasets;

  const thiByKel = new Map();
  for (const pt of datasets.titik?.features || []) {
    const p = pt.properties;
    const thi = computeTHI(p.Suhu_C, p.Kelembapan);
    p.THI = thi;
    if (thi != null && p.kelurahan && p.kelurahan !== 'Di Luar Batas') {
      if (!thiByKel.has(p.kelurahan)) thiByKel.set(p.kelurahan, []);
      thiByKel.get(p.kelurahan).push(thi);
    }
  }

  for (const kf of datasets.kelurahan?.features || []) {
    const kp = kf.properties;
    const list = thiByKel.get(kp.kelurahan);
    if (list && list.length > 0) {
      kp.thi_avg = Number((list.reduce((a, b) => a + b, 0) / list.length).toFixed(2));
    } else if (kp.has_survey && Number(kp.kel_avg) > 0) {
      kp.thi_avg = computeTHI(kp.suhu_avg, kp.kel_avg);
    } else {
      kp.thi_avg = null;
    }
  }

  const validPtThi = (datasets.titik?.features || [])
    .map((f) => f.properties.THI)
    .filter((v) => v != null);
  if (datasets.summary) {
    datasets.summary.avgThi = validPtThi.length
      ? Number((validPtThi.reduce((a, b) => a + b, 0) / validPtThi.length).toFixed(2))
      : 0;
  }

  return datasets;
}

export function getThermalColor(temp) {
  const t = Number(temp);
  if (t >= 33) return STUDIO_PALETTE.hot;
  if (t >= 31.5) return STUDIO_PALETTE.warm;
  if (t >= 30) return STUDIO_PALETTE.comfortWarm;
  return STUDIO_PALETTE.cool;
}

export function getThermalClayColor(temp) {
  const t = Number(temp);
  if (t >= 33) return STUDIO_PALETTE.hotClay;
  if (t >= 31.5) return STUDIO_PALETTE.warmClay;
  if (t >= 30) return STUDIO_PALETTE.comfortClay;
  return STUDIO_PALETTE.coolClay;
}

export function getTHIColor(thi, clay = false) {
  if (thi == null || !Number.isFinite(Number(thi))) return STUDIO_PALETTE.unsurveyed;
  const v = Number(thi);
  if (v >= 29.0) return clay ? STUDIO_PALETTE.hotClay : STUDIO_PALETTE.hot;
  if (v >= 27.5) return clay ? STUDIO_PALETTE.warmClay : STUDIO_PALETTE.warm;
  if (v >= 25.5) return clay ? STUDIO_PALETTE.comfortClay : STUDIO_PALETTE.comfortWarm;
  return clay ? STUDIO_PALETTE.coolClay : STUDIO_PALETTE.cool;
}

export function getVegColor(veg, clay = false) {
  const v = Number(veg);
  if (v >= 7) return clay ? STUDIO_PALETTE.coolClay : STUDIO_PALETTE.cool;
  if (v >= 5) return clay ? '#86EFAC' : '#22C55E';
  if (v >= 3) return clay ? STUDIO_PALETTE.comfortClay : STUDIO_PALETTE.comfortWarm;
  return clay ? STUDIO_PALETTE.warmClay : STUDIO_PALETTE.warm;
}

export function getHumidityColor(hum, clay = false) {
  const v = Number(hum);
  if (v <= 0) return STUDIO_PALETTE.unsurveyed;
  if (v >= 72) return clay ? STUDIO_PALETTE.coolClay : STUDIO_PALETTE.cool;
  if (v >= 65) return clay ? '#7DD3FC' : '#0284C7';
  if (v >= 58) return clay ? STUDIO_PALETTE.comfortClay : STUDIO_PALETTE.comfortWarm;
  return clay ? STUDIO_PALETTE.warmClay : STUDIO_PALETTE.warm;
}

export function getZonaPanasColor(zona, clay = false) {
  if (zona === 'Zona Panas Tinggi') return clay ? STUDIO_PALETTE.hotClay : STUDIO_PALETTE.hot;
  if (zona === 'Zona Panas Sedang') return clay ? STUDIO_PALETTE.warmClay : STUDIO_PALETTE.warm;
  if (zona === 'Zona Sejuk') return clay ? STUDIO_PALETTE.coolClay : STUDIO_PALETTE.cool;
  return STUDIO_PALETTE.unsurveyedClay;
}

export function getPriorityTierColor(tier, clay = false) {
  if (tier === 'Prioritas Tinggi') return clay ? STUDIO_PALETTE.hotClay : STUDIO_PALETTE.hot;
  if (tier === 'Prioritas Sedang') return clay ? STUDIO_PALETTE.warmClay : STUDIO_PALETTE.warm;
  return clay ? STUDIO_PALETTE.coolClay : STUDIO_PALETTE.cool;
}

/**
 * Evaluates a kelurahan's display color, normalized height [0..1], and formatted metric label
 * consistently for both Three.js Diorama extrusion and OpenLayers 2D choropleth.
 */
export function getKelurahanVisualState(kp, activeMetric, priorityMap, { clay = false } = {}) {
  if (!kp?.has_survey) {
    return {
      color: clay ? STUDIO_PALETTE.unsurveyedClay : '#DCE4ED',
      normHeight: 0.08,
      formattedValue: 'Belum Disurvei',
    };
  }

  if (activeMetric === 'suhu_avg') {
    const val = Number(kp.suhu_avg) || 29;
    const norm = Math.min(1, Math.max(0.12, (val - 26.5) / 7.5));
    return {
      color: clay ? getThermalClayColor(val) : getThermalColor(val),
      normHeight: norm,
      formattedValue: `${val.toFixed(1)} °C`,
    };
  }

  if (activeMetric === 'thi') {
    const val = kp.thi_avg != null ? Number(kp.thi_avg) : computeTHI(kp.suhu_avg, kp.kel_avg);
    const norm = val != null ? Math.min(1, Math.max(0.12, (val - 24.0) / 6.0)) : 0.15;
    return {
      color: getTHIColor(val, clay),
      normHeight: norm,
      formattedValue: val != null ? `${val.toFixed(1)} THI` : 'N/A',
    };
  }

  if (activeMetric === 'veg_avg') {
    const val = Number(kp.veg_avg) || 0;
    const norm = Math.min(1, Math.max(0.12, val / 9));
    return {
      color: getVegColor(val, clay),
      normHeight: norm,
      formattedValue: `RTH ${val.toFixed(1)}/9`,
    };
  }

  if (activeMetric === 'kel_avg') {
    const val = Number(kp.kel_avg) || 0;
    const norm = val > 0 ? Math.min(1, Math.max(0.12, (val - 50) / 35)) : 0.12;
    return {
      color: getHumidityColor(val, clay),
      normHeight: norm,
      formattedValue: val > 0 ? `${val.toFixed(0)}%` : 'N/A',
    };
  }

  if (activeMetric === 'priority_score') {
    const item = priorityMap?.get(kp.kelurahan);
    const score = item ? Number(item.priorityScore) : 35;
    const norm = Math.min(1, Math.max(0.14, score / 95));
    return {
      color: item ? getPriorityTierColor(item.tier, clay) : STUDIO_PALETTE.unsurveyed,
      normHeight: norm,
      formattedValue: item ? `Skor ${score.toFixed(1)}` : '-',
    };
  }

  // Default: zona_panas / UHI score
  const uhi = Number(kp.skor_uhi) || 30;
  const norm = Math.min(1, Math.max(0.14, (uhi - 20) / 50));
  return {
    color: getZonaPanasColor(kp.zona_panas, clay),
    normHeight: norm,
    formattedValue: `UHI ${uhi.toFixed(1)}`,
  };
}

/**
 * Evaluates a survey point's color and height intensity for 3D pins and 2D markers.
 */
export function getPointVisualState(p, activeMetric) {
  if (activeMetric === 'thi') {
    const thi = p.THI != null ? p.THI : computeTHI(p.Suhu_C, p.Kelembapan);
    return {
      color: getTHIColor(thi, false),
      label: thi != null ? `${thi.toFixed(1)} THI` : 'THI N/A',
    };
  }
  if (activeMetric === 'veg_avg') {
    const v = Number(p.Vegetasi) || 0;
    return {
      color: getVegColor(v, false),
      label: `Veg ${v}/9`,
    };
  }
  if (activeMetric === 'kel_avg') {
    const rh = Number(p.Kelembapan) || 0;
    return {
      color: getHumidityColor(rh, false),
      label: rh > 0 ? `${rh}% RH` : 'RH N/A',
    };
  }
  const t = Number(p.Suhu_C) || 30;
  return {
    color: getThermalColor(t),
    label: `${t}°C`,
  };
}
