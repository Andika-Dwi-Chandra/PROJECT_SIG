import * as turf from '@turf/turf';

const ROAD_TYPE_LABELS = {
  primary: 'Jalan Arteri Primer',
  secondary: 'Jalan Kolektor Sekunder',
  tertiary: 'Jalan Lokal / Tersier',
  residential: 'Jalan Permukiman',
};

export function formatRoadClassLabel(rawType) {
  const key = String(rawType || '').toLowerCase().trim();
  return ROAD_TYPE_LABELS[key] || (rawType ? `Jalan ${rawType}` : 'Ruas Jalan Survei');
}

function normRoadName(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function pointToRoadDistanceMeters(ptFeature, roadFeature) {
  if (!roadFeature?.geometry) return Infinity;
  if (roadFeature.geometry.type === 'LineString') {
    return turf.pointToLineDistance(ptFeature, roadFeature, { units: 'meters' });
  }
  if (roadFeature.geometry.type === 'MultiLineString') {
    let minD = Infinity;
    for (const coords of roadFeature.geometry.coordinates) {
      const d = turf.pointToLineDistance(ptFeature, turf.lineString(coords), { units: 'meters' });
      if (d < minD) minD = d;
    }
    return minD;
  }
  return Infinity;
}

/**
 * Finds all observation points linked to a clicked road feature via:
 *  1) Matching normalized road name (`jalan.name` === `titik.Title`) across all segments of the road,
 *  2) Direct spatial proximity (<= 15 meters) to the clicked road line geometry,
 *  3) Fallback to `jalan.Title` if neither rule matched.
 * Returns the matched points along with aggregated microclimate statistics for the road corridor.
 */
export function findPointsForRoad(roadProps, pointsFC, roadFeatures = []) {
  if (!roadProps || !pointsFC?.features) {
    return {
      roadName: 'Ruas Jalan',
      roadClass: 'Ruas Jalan Survei',
      segmentLengthM: 0,
      corridorLengthM: 0,
      segmentCount: 1,
      points: [],
      fids: [],
      kelurahans: [],
      stats: { count: 0, avgTemp: null, maxTemp: null, minTemp: null, avgHum: null, avgVeg: null, avgThi: null, avgWidth: null, avgElev: null },
    };
  }

  const clickedFeat = roadFeatures.find((f) => f.properties?.FID === roadProps.FID) || null;
  const roadName = String(roadProps.name || roadProps.Title || 'Ruas Jalan').trim();
  const nName = normRoadName(roadProps.name);
  const nTitle = normRoadName(roadProps.Title);

  const sameNameRoadFeats = nName
    ? roadFeatures.filter((f) => normRoadName(f.properties?.name) === nName)
    : clickedFeat
    ? [clickedFeat]
    : [];

  const segmentLengthM = Number(roadProps.Shape_Leng) || 0;
  const corridorLengthM = sameNameRoadFeats.length
    ? sameNameRoadFeats.reduce((s, f) => s + (Number(f.properties?.Shape_Leng) || 0), 0)
    : segmentLengthM;

  const matchedMap = new Map();
  for (const pt of pointsFC.features) {
    const pp = pt.properties;
    const pTitle = normRoadName(pp.Title);
    const sameName = Boolean(nName && pTitle === nName);
    const onLine = clickedFeat ? pointToRoadDistanceMeters(pt, clickedFeat) <= 15 : false;
    if (sameName || onLine) {
      matchedMap.set(pp.FID, pp);
    }
  }

  if (matchedMap.size === 0 && nTitle) {
    for (const pt of pointsFC.features) {
      const pp = pt.properties;
      if (normRoadName(pp.Title) === nTitle) {
        matchedMap.set(pp.FID, pp);
      }
    }
  }

  const matchedProps = Array.from(matchedMap.values()).sort((a, b) => Number(b.Suhu_C) - Number(a.Suhu_C) || a.FID - b.FID);

  const temps = matchedProps.map((p) => Number(p.Suhu_C)).filter((n) => Number.isFinite(n));
  const hums = matchedProps.map((p) => Number(p.Kelembapan)).filter((n) => n > 0);
  const vegs = matchedProps.map((p) => Number(p.Vegetasi)).filter((n) => Number.isFinite(n));
  const thisArr = matchedProps.map((p) => Number(p.THI)).filter((n) => Number.isFinite(n));
  const widths = matchedProps.map((p) => Number(p.Lebar_m)).filter((n) => n > 0);
  const elevs = matchedProps.map((p) => Number(p.Elevation)).filter((n) => Number.isFinite(n));
  const kelurahans = [...new Set(matchedProps.map((p) => p.kelurahan).filter((k) => k && k !== 'Di Luar Batas'))];

  const avg = (arr, dec = 2) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(dec)) : null);

  return {
    roadName,
    roadClass: formatRoadClassLabel(roadProps.type),
    roadTypeRaw: roadProps.type || '-',
    segmentLengthM,
    corridorLengthM,
    segmentCount: sameNameRoadFeats.length || 1,
    points: matchedProps,
    fids: matchedProps.map((p) => p.FID),
    kelurahans,
    stats: {
      count: matchedProps.length,
      avgTemp: avg(temps, 2),
      maxTemp: temps.length ? Math.max(...temps) : null,
      minTemp: temps.length ? Math.min(...temps) : null,
      avgHum: avg(hums, 1),
      avgVeg: avg(vegs, 2),
      avgThi: avg(thisArr, 2),
      avgWidth: avg(widths, 1),
      avgElev: avg(elevs, 1),
    },
  };
}

/**
 * Spatial Query (Select by Location):
 * Finds all observation points falling within a given kelurahan polygon feature.
 */
export function runSpatialQueryByKelurahan(pointsFC, kelurahanFeature) {
  if (!kelurahanFeature) {
    return {
      kelurahanName: 'Semua Kelurahan',
      points: pointsFC.features,
      stats: computePointStats(pointsFC.features),
    };
  }

  const matched = pointsFC.features.filter((pt) => turf.booleanPointInPolygon(pt, kelurahanFeature));
  return {
    kelurahanName: kelurahanFeature.properties.kelurahan,
    kecamatan: kelurahanFeature.properties.kecamatan,
    kelurahanProps: kelurahanFeature.properties,
    points: matched,
    stats: computePointStats(matched),
  };
}

export function computePointStats(features) {
  if (!features || features.length === 0) {
    return { count: 0, avgTemp: null, maxTemp: null, minTemp: null, avgHum: null, avgVeg: null };
  }
  const temps = features.map((f) => Number(f.properties.Suhu_C)).filter((n) => !Number.isNaN(n));
  const hums = features.map((f) => Number(f.properties.Kelembapan)).filter((n) => n > 0);
  const vegs = features.map((f) => Number(f.properties.Vegetasi)).filter((n) => !Number.isNaN(n));

  return {
    count: features.length,
    avgTemp: temps.length ? Number((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(2)) : null,
    maxTemp: temps.length ? Math.max(...temps) : null,
    minTemp: temps.length ? Math.min(...temps) : null,
    avgHum: hums.length ? Number((hums.reduce((a, b) => a + b, 0) / hums.length).toFixed(1)) : null,
    avgVeg: vegs.length ? Number((vegs.reduce((a, b) => a + b, 0) / vegs.length).toFixed(2)) : null,
  };
}

/**
 * Weighted Overlay / Multi-Criteria Decision Analysis (MCDA) for Urban Greening & Heat Mitigation Priority.
 * Combines 3 normalized spatial criteria per kelurahan:
 *   1. Rata-rata Suhu Survei (suhu_avg) — higher temp = higher stress
 *   2. Defisit Vegetasi (10 - veg_avg) — lower vegetation = higher intervention need
 *   3. Kepadatan Koridor Jalan (buffer_pct from Intersect 50m / luas_ha) — higher road corridor density = higher exposure
 */
export function computeWeightedDecisionScores(kelurahanFeatures, weights = { temp: 45, veg: 35, buffer: 20 }) {
  const sumW = (weights.temp || 0) + (weights.veg || 0) + (weights.buffer || 0) || 1;
  const wT = (weights.temp || 0) / sumW;
  const wV = (weights.veg || 0) / sumW;
  const wB = (weights.buffer || 0) / sumW;

  const temps = kelurahanFeatures.map((f) => Number(f.properties.suhu_avg) || 0);
  const vegDefs = kelurahanFeatures.map((f) => Math.max(0, 10 - (Number(f.properties.veg_avg) || 0)));
  const bufPcts = kelurahanFeatures.map((f) => Number(f.properties.buffer_pct) || 0);

  const minT = Math.min(...temps);
  const maxT = Math.max(...temps);
  const minVD = Math.min(...vegDefs);
  const maxVD = Math.max(...vegDefs);
  const minB = Math.min(...bufPcts);
  const maxB = Math.max(...bufPcts);

  const norm = (val, min, max) => (max === min ? 0.5 : (val - min) / (max - min));

  const ranked = kelurahanFeatures.map((f) => {
    const p = f.properties;
    const tNorm = norm(Number(p.suhu_avg) || 0, minT, maxT);
    const vNorm = norm(Math.max(0, 10 - (Number(p.veg_avg) || 0)), minVD, maxVD);
    const bNorm = norm(Number(p.buffer_pct) || 0, minB, maxB);

    const score = Number(((tNorm * wT + vNorm * wV + bNorm * wB) * 100).toFixed(1));

    let tier = 'Terjaga';
    let recommendation = 'Pertahankan tutupan vegetasi eksisting & pemantauan berkala.';
    if (score >= 65) {
      tier = 'Prioritas Tinggi';
      recommendation =
        p.jns_lahan === 'Perdagangan' || p.jns_lahan === 'Perkantoran'
          ? 'Penambahan pohon peneduh koridor jalan (kanopi rapat) & material perkerasan reflektif.'
          : 'Penghijauan sempadan jalan, taman saku permukiman & perluasan RTH mikro.';
    } else if (score >= 40) {
      tier = 'Prioritas Sedang';
      recommendation = 'Optimalisasi jalur hijau tepi jalan & koridor teduh di ruas pengamatan padat.';
    }

    return {
      id_kel: p.id_kel,
      kelurahan: p.kelurahan,
      kecamatan: p.kecamatan,
      jns_lahan: p.jns_lahan,
      jml_titik: Number(p.jml_titik) || 0,
      suhu_avg: Number(p.suhu_avg) || 0,
      suhu_max: Number(p.suhu_max) || 0,
      kel_avg: Number(p.kel_avg) || 0,
      veg_avg: Number(p.veg_avg) || 0,
      luas_ha: Number(p.luas_ha) || 0,
      buffer_ha: Number(p.buffer_ha) || 0,
      buffer_pct: Number(p.buffer_pct) || 0,
      skor_uhi: Number(p.skor_uhi) || 0,
      zona_panas: p.zona_panas,
      priorityScore: score,
      tier,
      recommendation,
    };
  });

  ranked.sort((a, b) => b.priorityScore - a.priorityScore);
  ranked.forEach((item, idx) => {
    item.rank = idx + 1;
  });

  return ranked;
}
