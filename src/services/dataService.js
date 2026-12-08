import * as turf from '@turf/turf';
import {
  fetchPointsFromSupabase,
  isSupabaseConfigured,
} from './supabaseClient.js';

const DATA_BASE = './data';

const DATASET_FILES = {
  titik: 'titik_pengamatan.geojson',
  jalan: 'jalan.geojson',
  kelurahan: 'pekanbaru_kelurahan.geojson',
  cityMask: 'pekanbaru_mask.geojson',
  cityBoundary: 'pekanbaru_boundary.geojson',
  areaKelurahan: 'area_kelurahan.geojson',
  buffer50m: 'buffer_50m.geojson',
  intersect: 'intersect.geojson',
  spatialJoin: 'spatial_join.geojson',
};

let baseStaticAssets = null;
let baselineKelurahanByName = null;
let cachedData = null;

async function fetchGeoJSON(filename) {
  const res = await fetch(`${DATA_BASE}/${filename}`);
  if (!res.ok) {
    throw new Error(`Gagal memuat ${filename}: HTTP ${res.status}`);
  }
  return res.json();
}

export function normalizeBangunan(raw) {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return 'Belum Terkategori';
  return trimmed;
}

export function getTempCategory(temp) {
  if (temp >= 33) return 'ekstrem';
  if (temp >= 32) return 'panas';
  if (temp >= 30) return 'hangat';
  return 'sejuk';
}

export function getTempCategoryLabel(temp) {
  if (temp >= 33) return 'Panas Ekstrem (≥ 33°C)';
  if (temp >= 32) return 'Panas (32–32.9°C)';
  if (temp >= 30) return 'Hangat (30–31.9°C)';
  return 'Sejuk (< 30°C)';
}

function deriveZonaPanas(suhuAvg) {
  if (suhuAvg >= 32.0) return 'Zona Panas Tinggi';
  if (suhuAvg >= 30.0) return 'Zona Panas Sedang';
  return 'Zona Sejuk';
}

async function ensureStaticAssets() {
  if (baseStaticAssets) return baseStaticAssets;

  const [
    fallbackTitik,
    jalan,
    kelurahan,
    cityMask,
    cityBoundary,
    areaKelurahan,
    buffer50m,
    intersect,
    spatialJoin,
  ] = await Promise.all([
    fetchGeoJSON(DATASET_FILES.titik),
    fetchGeoJSON(DATASET_FILES.jalan),
    fetchGeoJSON(DATASET_FILES.kelurahan),
    fetchGeoJSON(DATASET_FILES.cityMask),
    fetchGeoJSON(DATASET_FILES.cityBoundary),
    fetchGeoJSON(DATASET_FILES.areaKelurahan),
    fetchGeoJSON(DATASET_FILES.buffer50m),
    fetchGeoJSON(DATASET_FILES.intersect),
    fetchGeoJSON(DATASET_FILES.spatialJoin),
  ]);

  // 1. Aggregate Intersect fragments (16 records -> 14 surveyed kelurahan summaries)
  const intersectByKel = new Map();
  for (const feat of intersect.features) {
    const p = feat.properties;
    const kelName = p.kelurahan || 'Tidak Diketahui';
    const fragmentHa = Number(p.Luas_ha_1) || 0;
    const kelHa = Number(p.luas_ha) || 0;
    if (!intersectByKel.has(kelName)) {
      intersectByKel.set(kelName, {
        kelurahan: kelName,
        kecamatan: p.kecamatan || '-',
        kelHa,
        totalBufferHa: 0,
        fragmentCount: 0,
        fragments: [],
      });
    }
    const entry = intersectByKel.get(kelName);
    entry.totalBufferHa += fragmentHa;
    entry.fragmentCount += 1;
    entry.fragments.push(fragmentHa);
  }

  for (const entry of intersectByKel.values()) {
    entry.bufferPct = entry.kelHa > 0 ? (entry.totalBufferHa / entry.kelHa) * 100 : 0;
  }

  baselineKelurahanByName = new Map();
  for (const kFeat of kelurahan.features) {
    const kp = kFeat.properties;
    const inter = intersectByKel.get(kp.kelurahan);
    kp.buffer_ha = inter ? Number(inter.totalBufferHa.toFixed(2)) : 0;
    kp.buffer_pct = inter ? Number(inter.bufferPct.toFixed(2)) : 0;
    kp.intersect_fragments = inter ? inter.fragmentCount : 0;
    baselineKelurahanByName.set(kp.kelurahan, { ...kp });
  }

  baseStaticAssets = {
    fallbackTitik,
    jalan,
    kelurahan,
    cityMask,
    cityBoundary,
    areaKelurahan,
    buffer50m,
    intersect,
    spatialJoin,
    intersectByKel,
  };

  return baseStaticAssets;
}

function buildEnrichedDataset(assets, titik, meta) {
  // Deep-clone kelurahan feature collection from baseline so repeated refreshes are pure
  const kelurahan = {
    ...assets.kelurahan,
    features: assets.kelurahan.features.map((f) => ({
      ...f,
      properties: { ...baselineKelurahanByName.get(f.properties.kelurahan) },
    })),
  };

  const pointsByKel = new Map();
  for (const pt of titik.features) {
    const p = pt.properties;
    p.BangunanNorm = normalizeBangunan(p.Bangunan);
    p.tempCategory = getTempCategory(Number(p.Suhu_C));

    let matchedKel = null;
    for (const kFeat of kelurahan.features) {
      if (turf.booleanPointInPolygon(pt, kFeat)) {
        matchedKel = kFeat.properties;
        break;
      }
    }
    p.kelurahan = matchedKel ? matchedKel.kelurahan : 'Di Luar Batas';
    p.kecamatan = matchedKel ? matchedKel.kecamatan : '-';

    if (matchedKel) {
      if (!pointsByKel.has(matchedKel.kelurahan)) {
        pointsByKel.set(matchedKel.kelurahan, []);
      }
      pointsByKel.get(matchedKel.kelurahan).push(pt);
    }
  }

  // Synchronize kelurahan aggregates dynamically from active points
  for (const kFeat of kelurahan.features) {
    const kp = kFeat.properties;
    const base = baselineKelurahanByName.get(kp.kelurahan);
    const pts = pointsByKel.get(kp.kelurahan) || [];

    if (pts.length === 0) {
      kp.has_survey = false;
      kp.jml_titik = 0;
      kp.suhu_avg = null;
      kp.suhu_max = null;
      kp.kel_avg = null;
      kp.veg_avg = null;
      kp.lebar_avg = null;
      kp.skor_uhi = null;
      kp.zona_panas = 'Belum Disurvei';
      continue;
    }

    const temps = pts.map((f) => Number(f.properties.Suhu_C));
    const avgTemp = Number((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(2));
    const maxTemp = Math.max(...temps);
    const hums = pts.map((f) => Number(f.properties.Kelembapan)).filter((v) => v > 0);
    const avgHum = hums.length ? Number((hums.reduce((a, b) => a + b, 0) / hums.length).toFixed(1)) : 0;
    const vegs = pts.map((f) => Number(f.properties.Vegetasi));
    const avgVeg = Number((vegs.reduce((a, b) => a + b, 0) / vegs.length).toFixed(2));
    const widths = pts.map((f) => Number(f.properties.Lebar_m)).filter((v) => v > 0);
    const avgWidth = widths.length ? Number((widths.reduce((a, b) => a + b, 0) / widths.length).toFixed(2)) : 0;

    // Preserve curated PDF baseline when points in that kelurahan haven't changed
    const matchesBaseline =
      base.has_survey &&
      pts.length === base.jml_titik &&
      Math.abs(avgTemp - Number(base.suhu_avg)) < 0.05;

    if (!matchesBaseline) {
      kp.has_survey = true;
      kp.jml_titik = pts.length;
      kp.suhu_avg = avgTemp;
      kp.suhu_max = maxTemp;
      kp.kel_avg = avgHum;
      kp.veg_avg = avgVeg;
      kp.lebar_avg = avgWidth;
      kp.zona_panas = deriveZonaPanas(avgTemp);
      kp.skor_uhi = Number(Math.min(100, Math.max(10, (avgTemp - 24) * 5.2 + (9 - avgVeg) * 2.1)).toFixed(1));
      if (!kp.jns_lahan || kp.jns_lahan === 'Belum Disurvei') {
        kp.jns_lahan = pts[0].properties.BangunanNorm;
      }
    }
  }

  // Assign zona_panas_kel back onto every survey point
  const kelMap = new Map(kelurahan.features.map((f) => [f.properties.kelurahan, f.properties]));
  for (const pt of titik.features) {
    const kp = kelMap.get(pt.properties.kelurahan);
    pt.properties.zona_panas_kel = kp ? kp.zona_panas : '-';
  }

  const surveyedKelurahanFeatures = kelurahan.features.filter((f) => f.properties.has_survey);

  const temps = titik.features.map((f) => Number(f.properties.Suhu_C)).filter((v) => !Number.isNaN(v));
  const hums = titik.features.map((f) => Number(f.properties.Kelembapan)).filter((v) => v > 0);
  const vegs = titik.features.map((f) => Number(f.properties.Vegetasi));
  const roadTotalMeters = assets.jalan.features.reduce(
    (sum, f) => sum + (Number(f.properties.Shape_Leng) || 0),
    0
  );
  const totalBufferIntersectHa = Array.from(assets.intersectByKel.values()).reduce(
    (sum, e) => sum + e.totalBufferHa,
    0
  );

  const kelurahanOptions = kelurahan.features
    .map((f) => ({
      name: f.properties.kelurahan,
      kecamatan: f.properties.kecamatan,
      hasSurvey: Boolean(f.properties.has_survey),
      pointCount: Number(f.properties.jml_titik) || 0,
      suhu_avg: f.properties.suhu_avg != null ? Number(f.properties.suhu_avg) : null,
      zona_panas: f.properties.zona_panas || 'Belum Disurvei',
    }))
    .sort((a, b) => {
      if (a.hasSurvey !== b.hasSurvey) return a.hasSurvey ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

  // Extract unique survey dates dynamically from Date_Creat
  const dateCountMap = new Map();
  for (const pt of titik.features) {
    const raw = String(pt.properties.Date_Creat || '').trim();
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      const iso = `${m[1]}-${m[2]}-${m[3]}`;
      dateCountMap.set(iso, (dateCountMap.get(iso) || 0) + 1);
    }
  }
  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const MONTHS_FULL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const fmtDate = (iso, full = false) => {
    const [y, mo, d] = iso.split('-').map(Number);
    return `${d} ${(full ? MONTHS_FULL : MONTHS_SHORT)[mo - 1]} ${y}`;
  };
  const sortedDateIsos = Array.from(dateCountMap.keys()).sort();
  const surveyDateBreakdown = sortedDateIsos.map((iso) => ({
    iso,
    label: fmtDate(iso, true),
    shortLabel: fmtDate(iso, false),
    count: dateCountMap.get(iso),
  }));

  let surveyDateRange = '-';
  if (sortedDateIsos.length === 1) {
    surveyDateRange = fmtDate(sortedDateIsos[0], true);
  } else if (sortedDateIsos.length > 1) {
    const first = sortedDateIsos[0].split('-').map(Number);
    const last = sortedDateIsos[sortedDateIsos.length - 1].split('-').map(Number);
    if (first[0] === last[0] && first[1] === last[1]) {
      surveyDateRange = `${first[2]}–${last[2]} ${MONTHS_SHORT[first[1] - 1]} ${first[0]}`;
    } else if (first[0] === last[0]) {
      surveyDateRange = `${first[2]} ${MONTHS_SHORT[first[1] - 1]} – ${last[2]} ${MONTHS_SHORT[last[1] - 1]} ${first[0]}`;
    } else {
      surveyDateRange = `${fmtDate(sortedDateIsos[0])} – ${fmtDate(sortedDateIsos[sortedDateIsos.length - 1])}`;
    }
  }

  // Per-Kecamatan average survey summary (all 12 kecamatan)
  const kecAggMap = new Map();
  for (const kf of kelurahan.features) {
    const kp = kf.properties;
    const kec = kp.kecamatan || 'Lainnya';
    if (!kecAggMap.has(kec)) {
      kecAggMap.set(kec, {
        kecamatan: kec,
        totalKelCount: 0,
        surveyedKelCount: 0,
        kelurahanNames: [],
        surveyedKelNames: [],
        points: [],
        uhiList: [],
      });
    }
    const entry = kecAggMap.get(kec);
    entry.totalKelCount += 1;
    entry.kelurahanNames.push(kp.kelurahan);
    if (kp.has_survey) {
      entry.surveyedKelCount += 1;
      entry.surveyedKelNames.push(kp.kelurahan);
      if (kp.skor_uhi != null) entry.uhiList.push(Number(kp.skor_uhi));
    }
  }
  for (const pt of titik.features) {
    const kec = pt.properties.kecamatan;
    if (kec && kecAggMap.has(kec)) {
      kecAggMap.get(kec).points.push(pt.properties);
    }
  }

  const kecamatanSummary = Array.from(kecAggMap.values())
    .map((entry) => {
      const pts = entry.points;
      const hasSurvey = pts.length > 0;
      if (!hasSurvey) {
        return {
          kecamatan: entry.kecamatan,
          hasSurvey: false,
          totalKelCount: entry.totalKelCount,
          surveyedKelCount: 0,
          kelurahanNames: entry.kelurahanNames,
          surveyedKelNames: [],
          pointCount: 0,
          suhu_avg: null,
          suhu_max: null,
          suhu_min: null,
          kel_avg: null,
          veg_avg: null,
          thi_avg: null,
          skor_uhi_avg: null,
          zona_panas: 'Belum Disurvei',
        };
      }
      const tArr = pts.map((p) => Number(p.Suhu_C)).filter((n) => !Number.isNaN(n));
      const hArr = pts.map((p) => Number(p.Kelembapan)).filter((n) => n > 0);
      const vArr = pts.map((p) => Number(p.Vegetasi)).filter((n) => !Number.isNaN(n));
      const thiArr = pts
        .map((p) => {
          const t = Number(p.Suhu_C);
          const rh = Number(p.Kelembapan);
          if (!Number.isFinite(t) || !Number.isFinite(rh) || rh <= 0) return null;
          return t - 0.55 * (1 - 0.01 * rh) * (t - 14.5);
        })
        .filter((n) => n != null);

      const suhu_avg = Number((tArr.reduce((a, b) => a + b, 0) / tArr.length).toFixed(2));
      const kel_avg = hArr.length ? Number((hArr.reduce((a, b) => a + b, 0) / hArr.length).toFixed(1)) : null;
      const veg_avg = Number((vArr.reduce((a, b) => a + b, 0) / vArr.length).toFixed(2));
      const thi_avg = thiArr.length ? Number((thiArr.reduce((a, b) => a + b, 0) / thiArr.length).toFixed(2)) : null;
      const skor_uhi_avg = entry.uhiList.length
        ? Number((entry.uhiList.reduce((a, b) => a + b, 0) / entry.uhiList.length).toFixed(1))
        : null;

      return {
        kecamatan: entry.kecamatan,
        hasSurvey: true,
        totalKelCount: entry.totalKelCount,
        surveyedKelCount: entry.surveyedKelCount,
        kelurahanNames: entry.kelurahanNames,
        surveyedKelNames: entry.surveyedKelNames,
        pointCount: pts.length,
        suhu_avg,
        suhu_max: Math.max(...tArr),
        suhu_min: Math.min(...tArr),
        kel_avg,
        veg_avg,
        thi_avg,
        skor_uhi_avg,
        zona_panas: deriveZonaPanas(suhu_avg),
      };
    })
    .sort((a, b) => {
      if (a.hasSurvey !== b.hasSurvey) return a.hasSurvey ? -1 : 1;
      if (a.hasSurvey && b.hasSurvey) return (b.suhu_avg || 0) - (a.suhu_avg || 0);
      return a.kecamatan.localeCompare(b.kecamatan);
    });

  // Dedicated Permukiman list & summary (pure Permukiman + mixed residential)
  const permukimanPoints = titik.features
    .map((f) => f.properties)
    .filter((p) => String(p.BangunanNorm || '').toLowerCase().includes('permukiman'))
    .sort((a, b) => Number(b.Suhu_C) - Number(a.Suhu_C));

  const permTemps = permukimanPoints.map((p) => Number(p.Suhu_C)).filter((n) => !Number.isNaN(n));
  const permHums = permukimanPoints.map((p) => Number(p.Kelembapan)).filter((n) => n > 0);
  const permVegs = permukimanPoints.map((p) => Number(p.Vegetasi)).filter((n) => !Number.isNaN(n));
  const permPureCount = permukimanPoints.filter((p) => p.BangunanNorm === 'Permukiman').length;
  const permMixedCount = permukimanPoints.length - permPureCount;

  const permukimanSummary = {
    totalCount: permukimanPoints.length,
    pureCount: permPureCount,
    mixedCount: permMixedCount,
    avgTemp: permTemps.length ? Number((permTemps.reduce((a, b) => a + b, 0) / permTemps.length).toFixed(2)) : 0,
    maxTemp: permTemps.length ? Math.max(...permTemps) : 0,
    minTemp: permTemps.length ? Math.min(...permTemps) : 0,
    avgHum: permHums.length ? Number((permHums.reduce((a, b) => a + b, 0) / permHums.length).toFixed(1)) : 0,
    avgVeg: permVegs.length ? Number((permVegs.reduce((a, b) => a + b, 0) / permVegs.length).toFixed(2)) : 0,
    kelurahanCount: new Set(permukimanPoints.map((p) => p.kelurahan)).size,
    kecamatanCount: new Set(permukimanPoints.map((p) => p.kecamatan)).size,
    points: permukimanPoints,
  };

  const summary = {
    pointCount: titik.features.length,
    totalKelurahanCount: kelurahan.features.length,
    kelurahanCount: surveyedKelurahanFeatures.length,
    unsurveyedKelurahanCount: kelurahan.features.length - surveyedKelurahanFeatures.length,
    surveyedKecamatanCount: kecamatanSummary.filter((k) => k.hasSurvey).length,
    totalKecamatanCount: kecamatanSummary.length,
    areaCount: assets.areaKelurahan.features.length,
    roadCount: assets.jalan.features.length,
    roadTotalKm: Number((roadTotalMeters / 1000).toFixed(2)),
    intersectRecordCount: assets.intersect.features.length,
    totalBufferIntersectHa: Number(totalBufferIntersectHa.toFixed(2)),
    avgTemp: temps.length ? Number((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(2)) : 0,
    minTemp: temps.length ? Math.min(...temps) : 0,
    maxTemp: temps.length ? Math.max(...temps) : 0,
    avgHum: hums.length ? Number((hums.reduce((a, b) => a + b, 0) / hums.length).toFixed(1)) : 0,
    avgVeg: vegs.length ? Number((vegs.reduce((a, b) => a + b, 0) / vegs.length).toFixed(2)) : 0,
    bangunanCategories: [...new Set(titik.features.map((f) => f.properties.BangunanNorm))].sort(),
    kelurahanNames: kelurahanOptions.map((o) => o.name),
    kelurahanOptions,
    zonaPanasNames: [...new Set(surveyedKelurahanFeatures.map((f) => f.properties.zona_panas))],
    surveyDateRange,
    surveyDateBreakdown,
  };

  return {
    titik,
    fallbackTitik: assets.fallbackTitik,
    jalan: assets.jalan,
    kelurahan,
    surveyedKelurahanFeatures,
    kecamatanSummary,
    permukimanSummary,
    cityMask: assets.cityMask,
    cityBoundary: assets.cityBoundary,
    areaKelurahan: assets.areaKelurahan,
    buffer50m: assets.buffer50m,
    intersect: assets.intersect,
    spatialJoin: assets.spatialJoin,
    intersectByKel: assets.intersectByKel,
    summary,
    dataSource: meta.dataSource, // 'supabase' | 'geojson'
    supabaseConfigured: meta.supabaseConfigured,
    supabaseEmpty: meta.supabaseEmpty,
    supabaseRowCount: meta.supabaseRowCount,
    supabaseError: meta.supabaseError,
  };
}

/**
 * Loads all spatial datasets, preferring live Supabase observation_points when configured.
 */
export async function loadAllSpatialData(forceRefresh = false) {
  if (cachedData && !forceRefresh) return cachedData;

  const assets = await ensureStaticAssets();
  let titik = JSON.parse(JSON.stringify(assets.fallbackTitik));
  let dataSource = 'geojson';
  let supabaseConfigured = isSupabaseConfigured();
  let supabaseEmpty = false;
  let supabaseRowCount = 0;
  let supabaseError = null;

  if (supabaseConfigured) {
    try {
      const sbTitik = await fetchPointsFromSupabase();
      if (sbTitik && sbTitik.features.length > 0) {
        titik = sbTitik;
        dataSource = 'supabase';
        supabaseRowCount = sbTitik.features.length;
      } else {
        supabaseEmpty = true;
        supabaseRowCount = 0;
      }
    } catch (err) {
      supabaseError = err.message || 'Gagal membaca tabel observation_points di Supabase.';
    }
  }

  cachedData = buildEnrichedDataset(assets, titik, {
    dataSource,
    supabaseConfigured,
    supabaseEmpty,
    supabaseRowCount,
    supabaseError,
  });

  return cachedData;
}
