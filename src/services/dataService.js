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
    }))
    .sort((a, b) => {
      if (a.hasSurvey !== b.hasSurvey) return a.hasSurvey ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

  const summary = {
    pointCount: titik.features.length,
    totalKelurahanCount: kelurahan.features.length,
    kelurahanCount: surveyedKelurahanFeatures.length,
    unsurveyedKelurahanCount: kelurahan.features.length - surveyedKelurahanFeatures.length,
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
  };

  return {
    titik,
    fallbackTitik: assets.fallbackTitik,
    jalan: assets.jalan,
    kelurahan,
    surveyedKelurahanFeatures,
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
