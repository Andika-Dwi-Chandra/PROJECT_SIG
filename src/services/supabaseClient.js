import { createClient } from '@supabase/supabase-js';

const TABLE_NAME = 'observation_points';
const LS_URL_KEY = 'sig_pku_supabase_url';
const LS_ANON_KEY = 'sig_pku_supabase_anon_key';

let clientInstance = null;
let clientConfigSig = '';

export function getSupabaseConfig() {
  const envUrl = (import.meta.env?.VITE_SUPABASE_URL || '').trim();
  const envKey = (import.meta.env?.VITE_SUPABASE_ANON_KEY || '').trim();

  if (envUrl && envKey && !envUrl.includes('YOUR_PROJECT_ID')) {
    return { url: envUrl, anonKey: envKey, source: 'env' };
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    const lsUrl = (window.localStorage.getItem(LS_URL_KEY) || '').trim();
    const lsKey = (window.localStorage.getItem(LS_ANON_KEY) || '').trim();
    if (lsUrl && lsKey) {
      return { url: lsUrl, anonKey: lsKey, source: 'localStorage' };
    }
  }

  return { url: '', anonKey: '', source: 'none' };
}

export function isSupabaseConfigured() {
  const cfg = getSupabaseConfig();
  return Boolean(cfg.url && cfg.anonKey);
}

export function saveRuntimeSupabaseConfig(url, anonKey) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.setItem(LS_URL_KEY, url.trim());
  window.localStorage.setItem(LS_ANON_KEY, anonKey.trim());
  clientInstance = null;
  clientConfigSig = '';
}

export function clearRuntimeSupabaseConfig() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.removeItem(LS_URL_KEY);
  window.localStorage.removeItem(LS_ANON_KEY);
  clientInstance = null;
  clientConfigSig = '';
}

export function getSupabaseClient() {
  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.anonKey) return null;

  const sig = `${cfg.url}|${cfg.anonKey}`;
  if (!clientInstance || clientConfigSig !== sig) {
    clientInstance = createClient(cfg.url, cfg.anonKey);
    clientConfigSig = sig;
  }
  return clientInstance;
}

/**
 * Converts a Supabase observation_points row to a GeoJSON Point Feature.
 */
export function rowToGeoJSONFeature(row) {
  const fid = row.fid ?? row.id;
  const lat = Number(row.latitude);
  const lon = Number(row.longitude);
  return {
    type: 'Feature',
    id: row.id,
    geometry: {
      type: 'Point',
      coordinates: [lon, lat],
    },
    properties: {
      dbId: row.id,
      FID: fid,
      Title: row.title,
      Date_Creat: row.date_creat || row.created_at,
      Latitude: lat,
      Longitude: lon,
      Descriptio: row.descriptio || '',
      Lebar_m: Number(row.lebar_m) || 0,
      Panjang_m: Number(row.panjang_m) || 0,
      Suhu_C: Number(row.suhu_c),
      Kelembapan: Number(row.kelembapan) || 0,
      Vegetasi: Number(row.vegetasi) || 0,
      Bangunan: row.bangunan || 'Belum Terkategori',
      Elevation: Number(row.elevation) || 0,
    },
  };
}

// =========================================================================
// AUTHENTICATION (Admin Login)
// =========================================================================
export async function getCurrentSession() {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data, error } = await sb.auth.getSession();
  if (error) return null;
  return data.session;
}

export async function signInAdmin(email, password) {
  const sb = getSupabaseClient();
  if (!sb) {
    throw new Error('Konfigurasi Supabase belum diisi.');
  }
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return data.session;
}

export async function signOutAdmin() {
  const sb = getSupabaseClient();
  if (!sb) return;
  const { error } = await sb.auth.signOut();
  if (error) throw error;
}

// =========================================================================
// CRUD DATA POINT (observation_points)
// =========================================================================
export async function fetchPointsFromSupabase() {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const { data, error } = await sb
    .from(TABLE_NAME)
    .select(
      'id, fid, title, latitude, longitude, suhu_c, kelembapan, vegetasi, bangunan, lebar_m, panjang_m, elevation, descriptio, date_creat, created_at, updated_at'
    )
    .order('id', { ascending: true });

  if (error) throw error;

  return {
    type: 'FeatureCollection',
    features: (data || []).map(rowToGeoJSONFeature),
  };
}

export async function createPointInSupabase(payload) {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase belum terhubung.');

  // Compute next fid cleanly if not provided
  const { data: maxRow } = await sb
    .from(TABLE_NAME)
    .select('fid')
    .order('fid', { ascending: false, nullsFirst: false })
    .limit(1);
  const nextFid = maxRow && maxRow[0] && maxRow[0].fid != null ? Number(maxRow[0].fid) + 1 : 0;

  const insertBody = {
    fid: payload.fid ?? nextFid,
    title: payload.title,
    latitude: Number(payload.latitude),
    longitude: Number(payload.longitude),
    suhu_c: Number(payload.suhu_c),
    kelembapan: Number(payload.kelembapan),
    vegetasi: Number(payload.vegetasi),
    bangunan: payload.bangunan,
    lebar_m: Number(payload.lebar_m),
    panjang_m: Number(payload.panjang_m),
    elevation: Number(payload.elevation),
    descriptio: payload.descriptio || '',
  };

  const { data, error } = await sb.from(TABLE_NAME).insert(insertBody).select().single();
  if (error) throw error;
  return rowToGeoJSONFeature(data);
}

export async function updatePointInSupabase(dbId, payload) {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase belum terhubung.');

  const updateBody = {
    title: payload.title,
    latitude: Number(payload.latitude),
    longitude: Number(payload.longitude),
    suhu_c: Number(payload.suhu_c),
    kelembapan: Number(payload.kelembapan),
    vegetasi: Number(payload.vegetasi),
    bangunan: payload.bangunan,
    lebar_m: Number(payload.lebar_m),
    panjang_m: Number(payload.panjang_m),
    elevation: Number(payload.elevation),
    descriptio: payload.descriptio || '',
  };

  const { data, error } = await sb
    .from(TABLE_NAME)
    .update(updateBody)
    .eq('id', dbId)
    .select()
    .single();
  if (error) throw error;
  return rowToGeoJSONFeature(data);
}

export async function deletePointInSupabase(dbId) {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase belum terhubung.');

  const { error } = await sb.from(TABLE_NAME).delete().eq('id', dbId);
  if (error) throw error;
}

export async function seedInitialPointsToSupabase(features) {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Supabase belum terhubung.');

  const rows = features.map((f) => {
    const p = f.properties;
    const [lon, lat] = f.geometry.coordinates;
    return {
      fid: Number(p.FID),
      title: p.Title,
      latitude: Number(lat),
      longitude: Number(lon),
      suhu_c: Number(p.Suhu_C),
      kelembapan: Number(p.Kelembapan) || 0,
      vegetasi: Number(p.Vegetasi) || 0,
      bangunan: (p.Bangunan || '').trim() || 'Belum Terkategori',
      lebar_m: Number(p.Lebar_m) || 5,
      panjang_m: Number(p.Panjang_m) || 500,
      elevation: Number(p.Elevation) || 15,
      descriptio: p.Descriptio || '',
      date_creat: p.Date_Creat || new Date().toISOString(),
    };
  });

  const { error } = await sb.from(TABLE_NAME).insert(rows);
  if (error) throw error;
  return rows.length;
}
