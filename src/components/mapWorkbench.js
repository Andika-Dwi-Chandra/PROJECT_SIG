import {
  BANGUNAN_COLORS,
  STUDIO_PALETTE,
  computeTHI,
  formatDateID,
  getBangunanMeta,
  getKelurahanVisualState,
  getTHICategoryLabel,
  getThermalColor,
  renderBuildingSymbolSvg,
} from '../design-system/cartography.js';
import { findPointsForRoad, runSpatialQueryByKelurahan } from '../analysis/spatialAnalysis.js';
import { getTempCategoryLabel } from '../services/dataService.js';
import { escapeHtml } from '../utils/html.js';
import { DRIVE_ROOT_FOLDER_URL, getPointPhotoData } from '../data/pointPhotos.js';
import { Diorama3DMap } from './three/diorama3d.js';
import { MapController } from './map2d/mapController.js';
import { createMapCursorController } from './glass-ui/mapCursor.js';
import { showToast } from './glass-ui/toast.js';

function formatRoadLength(meters) {
  const m = Number(meters) || 0;
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
  return `${Math.round(m)} m`;
}

const CHECKBOX_TOOLTIPS = {
  // Layer Data & Atmosfer (Simbol & Layer)
  cityMask: {
    title: 'Isolasi Wilayah Pekanbaru',
    scope: 'Khusus 2D · Mask',
    desc: 'Menutupi area di luar batas administrasi Kota Pekanbaru agar fokus visual tetap pada wilayah studi.',
  },
  titik: {
    title: 'Titik Pengamatan Survei',
    scope: '2D & 3D · 30 Titik',
    desc: 'Menampilkan atau menyembunyikan seluruh titik survei suhu, kelembapan, vegetasi, dan kategori bangunan.',
  },
  jalan: {
    title: 'Jaringan Jalan Survei',
    scope: 'Khusus 2D · 30 Ruas',
    desc: 'Menampilkan 30 garis ruas jalan survei. Klik garis jalan untuk melihat ringkasan seluruh titik pada koridor tersebut.',
  },
  kelurahan: {
    title: 'Seluruh Kelurahan Pekanbaru',
    scope: '2D & 3D · 58 Poligon',
    desc: 'Menampilkan batas seluruh 58 kelurahan Kota Pekanbaru beserta pewarnaan tematik pada 14 kelurahan tersurvei.',
  },
  spatialJoin: {
    title: 'Hasil Spatial Join',
    scope: 'Khusus 2D · 14 Poligon',
    desc: 'Menampilkan poligon 14 kelurahan hasil penggabungan (Spatial Join) atribut statistik dari 30 titik pengamatan.',
  },
  buffer50m: {
    title: 'Buffer Jalan 50m',
    scope: 'Khusus 2D · Geoprocessing',
    desc: 'Menampilkan zona penyangga selebar 50 meter di kiri-kanan ruas jalan survei untuk menilai pengaruh koridor jalan.',
  },
  intersect: {
    title: 'Intersect Buffer × Kelurahan',
    scope: 'Khusus 2D · 16 Fragmen',
    desc: 'Menampilkan 16 irisan poligon Buffer 50m terhadap batas kelurahan untuk menghitung persentase kepadatan koridor jalan.',
  },
  areaKelurahan: {
    title: '5 Zona Makro Pekanbaru',
    scope: 'Khusus 2D · 5 Kawasan',
    desc: 'Menampilkan batas 5 zona makro wilayah studi sebagai konteks pengelompokan geografis skala kota.',
  },
  ornaments: {
    title: 'Ornamen Pohon RTH & Gedung 3D',
    scope: 'Khusus 3D Diorama',
    desc: 'Menampilkan atau menyembunyikan miniatur pohon RTH dan blok gedung simbolik di atas maket kelurahan 3D.',
  },
  clouds: {
    title: 'Awan Studio Atmosferik',
    scope: 'Khusus 3D Diorama',
    desc: 'Menampilkan atau menyembunyikan awan tipis melayang untuk memberi kedalaman suasana siang pada maket 3D.',
  },
  cursorTrail: {
    title: 'Jejak Bintang Kursor',
    scope: '2D & 3D · Visual',
    desc: 'Menampilkan atau menyembunyikan efek jejak bintang mata angin halus yang mengikuti gerakan kursor di atas kanvas peta.',
  },
  roadThermal: {
    title: 'Pewarnaan Jalan per Suhu',
    scope: 'Khusus 2D',
    desc: 'Mengubah warna garis 30 ruas jalan mengikuti skala suhu udara masing-masing ruas (hijau sejuk hingga merah panas).',
  },
  // Filter Zona Panas Kelurahan
  'zona:Zona Panas Tinggi': {
    title: 'Zona Panas Tinggi',
    scope: 'Filter Zona · ≥ 32.0°C',
    desc: 'Menampilkan titik survei yang berada di kelurahan berstatus Zona Panas Tinggi (hotspot Urban Heat Island).',
  },
  'zona:Zona Panas Sedang': {
    title: 'Zona Panas Sedang',
    scope: 'Filter Zona · 30.0–31.9°C',
    desc: 'Menampilkan titik survei di kelurahan berstatus Zona Panas Sedang (kawasan transisi urban).',
  },
  'zona:Zona Sejuk': {
    title: 'Zona Sejuk',
    scope: 'Filter Zona · < 30.0°C',
    desc: 'Menampilkan titik survei di kelurahan berstatus Zona Sejuk dengan suhu relatif rendah dan dukungan tutupan vegetasi.',
  },
  // Filter & Layer Simbol per Jenis Bangunan
  'bgn:Permukiman': {
    title: 'Rumah / Permukiman',
    scope: 'Simbol Rumah · Biru',
    desc: 'Menampilkan atau menyembunyikan titik survei di kawasan hunian permukiman warga (simbol lingkaran rumah biru).',
  },
  'bgn:Perdagangan': {
    title: 'Ruko / Perdagangan',
    scope: 'Simbol Toko · Merah Muda',
    desc: 'Menampilkan atau menyembunyikan titik survei di koridor ruko, pasar, dan pusat niaga (simbol kotak toko).',
  },
  'bgn:Perkantoran': {
    title: 'Gedung Perkantoran',
    scope: 'Simbol Menara · Indigo',
    desc: 'Menampilkan atau menyembunyikan titik survei di area perkantoran dan instansi (simbol heksagon gedung).',
  },
  'bgn:Area terbuka': {
    title: 'Area Terbuka / RTH',
    scope: 'Simbol Pohon · Hijau',
    desc: 'Menampilkan atau menyembunyikan titik survei di ruang terbuka hijau, taman, atau koridor berkanopi rapat.',
  },
  'bgn:Permukiman, perdagangan': {
    title: 'Campuran (Hunian & Niaga)',
    scope: 'Simbol Campuran · Oranye',
    desc: 'Menampilkan atau menyembunyikan titik survei di koridor campuran permukiman dan perdagangan (simbol belah ketupat).',
  },
  'bgn:Belum Terkategori': {
    title: 'Belum Terkategori',
    scope: 'Simbol Pin · Abu-abu',
    desc: 'Menampilkan atau menyembunyikan titik survei yang jenis bangunannya belum terklasifikasi pada data lapangan.',
  },
  // Filter Kelas Suhu
  'temp:ekstrem': {
    title: 'Panas Ekstrem (≥ 33°C)',
    scope: 'Filter Suhu · Hotspot',
    desc: 'Menyaring titik pengamatan bersuhu ≥ 33.0°C dengan tekanan panas perkotaan tertinggi.',
  },
  'temp:panas': {
    title: 'Panas (32–32.9°C)',
    scope: 'Filter Suhu · Tinggi',
    desc: 'Menyaring titik pengamatan bersuhu 32.0–32.9°C pada koridor beraspal padat atau minim naungan.',
  },
  'temp:hangat': {
    title: 'Hangat (30–31.9°C)',
    scope: 'Filter Suhu · Normal',
    desc: 'Menyaring titik pengamatan bersuhu hangat normal 30.0–31.9°C di zona transisi perkotaan.',
  },
  'temp:sejuk': {
    title: 'Sejuk (< 30°C)',
    scope: 'Filter Suhu · Nyaman',
    desc: 'Menyaring titik pengamatan bersuhu sejuk di bawah 30.0°C dengan tutupan vegetasi atau kelembapan lebih baik.',
  },
};

function getCheckboxTooltip(key) {
  if (!key) return null;
  if (CHECKBOX_TOOLTIPS[key]) return CHECKBOX_TOOLTIPS[key];
  if (key.startsWith('bgn:')) {
    const cat = key.slice(4);
    return {
      title: cat,
      scope: 'Jenis Bangunan',
      desc: `Menampilkan atau menyembunyikan titik survei dengan kategori bangunan/lahan “${cat}”.`,
    };
  }
  return null;
}

function countBy(items, fn) {
  const counts = {};
  for (const it of items) {
    const key = fn(it);
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

function getZoneBadgeClass(zonaOrTemp) {
  const s = String(zonaOrTemp || '');
  if (s.includes('Tinggi') || Number(zonaOrTemp) >= 33) return 'is-hot';
  if (s.includes('Sedang') || Number(zonaOrTemp) >= 31.5) return 'is-warm';
  if (Number(zonaOrTemp) >= 30) return 'is-comfort';
  if (s.includes('Sejuk') || Number(zonaOrTemp) < 30) return 'is-cool';
  return 'is-neutral';
}

function getMitigationAdvice(layerKey, props) {
  if (layerKey === 'titik') {
    const temp = Number(props.Suhu_C) || 30;
    const veg = Number(props.Vegetasi) || 0;
    if (temp >= 32.5 || veg <= 3) {
      return 'Prioritaskan penanaman pohon peneduh berkanopi rapat di bahu jalan serta material trotoar albedo tinggi.';
    }
    if (temp >= 30.5) {
      return 'Tambahkan jalur hijau penyangga dan peneduhan koridor pada segmen eksposur matahari siang.';
    }
    return 'Pertahankan tutupan kanopi vegetasi eksisting sebagai kantong sejuk mikroiklim koridor.';
  }

  if (layerKey === 'kelurahan' || layerKey === 'spatialJoin') {
    if (!props.has_survey) {
      return 'Kelurahan ini berstatus konteks administratif (belum memiliki titik survei lapangan). Gunakan Tab Admin untuk menambah data.';
    }
    if (props.zona_panas === 'Zona Panas Tinggi') {
      return 'Intervensi RTH intensif, koridor pohon peneduh bertingkat sepanjang jalan utama, dan pendinginan permukaan urban.';
    }
    if (props.zona_panas === 'Zona Panas Sedang') {
      return 'Penguatan sabuk hijau tepi jalan dan taman saku lingkungan di area komersial-permukiman.';
    }
    return 'Zona konservasi RTH: lindungi ruang terbuka hijau eksisting dari alih fungsi lahan terbangun.';
  }

  if (layerKey === 'jalan') {
    const avgT = Number(props.avgTemp ?? props.Suhu_C) || 30;
    const avgV = Number(props.avgVeg ?? props.Vegetasi) || 0;
    if (avgT >= 32.5 || avgV <= 3) {
      return 'Koridor jalan mengalami beban termal tinggi. Prioritaskan penanaman pohon peneduh berkanopi rapat di bahu jalan dan perkerasan reflektif dalam zona buffer 50 m.';
    }
    if (avgT >= 30.5) {
      return 'Tambahkan sabuk hijau dan jalur peneduhan koridor pada segmen jalan dengan paparan matahari siang paling tinggi.';
    }
    return 'Pertahankan tutupan vegetasi tepi jalan eksisting agar koridor tetap berfungsi sebagai jalur sejuk mikroiklim.';
  }

  return 'Gunakan perbandingan layer Buffer 50m dan Intersect untuk perencanaan mitigasi koridor.';
}

function renderCameraBadgeHtml(props) {
  const photoData = getPointPhotoData(props);
  if (!photoData.photos.length) return '';
  return `
    <span class="popup-photo-count" title="${photoData.photos.length} foto dokumentasi tersedia">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
        <circle cx="12" cy="13" r="4"></circle>
      </svg>
      <span>${photoData.photos.length}</span>
    </span>
  `;
}

function renderPointPhotoGalleryHtml(props, { compact = false } = {}) {
  const photoData = getPointPhotoData(props);
  const fidAttr = escapeHtml(String(props?.FID ?? ''));
  const titleTxt = props?.Title || (photoData.pointNumber ? `Titik ${photoData.pointNumber}` : 'Titik Survei');

  if (!photoData.photos.length) {
    return `
      <div class="point-photo-empty ${compact ? 'is-compact' : ''}">
        <div class="point-photo-empty-text">
          Dokumentasi foto untuk <strong>${escapeHtml(photoData.folderName)}</strong> belum tersedia di folder Google Drive.
        </div>
        <a href="${escapeHtml(photoData.folderUrl || DRIVE_ROOT_FOLDER_URL)}" target="_blank" rel="noopener noreferrer" class="point-photo-drive-link">
          Buka Folder Drive
        </a>
      </div>
    `;
  }

  const first = photoData.photos[0];
  const total = photoData.photos.length;
  const counterLabel = total > 1 ? `1 / ${total}` : photoData.folderName;
  const thumbStripHtml =
    total > 1
      ? `
        <div class="point-photo-thumbs" role="group" aria-label="Pilih foto ${escapeHtml(titleTxt)}">
          ${photoData.photos
            .map(
              (item, idx) => `
              <button type="button" class="point-photo-thumb-btn ${idx === 0 ? 'is-active' : ''}" data-photo-thumb-idx="${idx}" aria-label="Lihat foto ${idx + 1} dari ${total}">
                <img src="${escapeHtml(item.miniUrl)}" alt="${escapeHtml(titleTxt)} foto ${idx + 1}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
              </button>
            `
            )
            .join('')}
        </div>
      `
      : '';

  return `
    <div class="point-photo-gallery ${compact ? 'is-compact' : ''}" data-point-fid="${fidAttr}">
      <div class="point-photo-stage">
        <img
          class="point-photo-img"
          src="${escapeHtml(first.previewUrl)}"
          alt="${escapeHtml(`Foto lapangan ${titleTxt}`)}"
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
          data-photo-active-idx="0"
          data-photo-open-lightbox="true"
        />
        <span class="point-photo-counter" data-photo-counter>${escapeHtml(counterLabel)}</span>
        <button type="button" class="point-photo-expand-btn" data-photo-open-lightbox="true" aria-label="Perbesar foto ${escapeHtml(titleTxt)}" title="Perbesar foto">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="15 3 21 3 21 9"></polyline>
            <polyline points="9 21 3 21 3 15"></polyline>
            <line x1="21" y1="3" x2="14" y2="10"></line>
            <line x1="3" y1="21" x2="10" y2="14"></line>
          </svg>
        </button>
        <div class="point-photo-fallback" aria-hidden="true">
          <span>Pratinjau gambar gagal dimuat.</span>
          <a href="${escapeHtml(first.viewUrl || photoData.folderUrl)}" target="_blank" rel="noopener noreferrer" class="point-photo-ext-link">Buka di Drive</a>
        </div>
      </div>
      ${thumbStripHtml}
      <div class="point-photo-meta-row">
        <span class="mono">${escapeHtml(photoData.folderName)}${total > 1 ? ` · ${total} foto` : ''}</span>
        <a href="${escapeHtml(photoData.folderUrl)}" target="_blank" rel="noopener noreferrer" class="point-photo-drive-link">Buka di Google Drive</a>
      </div>
    </div>
  `;
}

export function formatFeaturePopupHtml(layerKey, p, summary, extraData = null) {
  if (layerKey === 'titik') {
    const temp = Number(p.Suhu_C);
    const delta = (temp - (summary.avgTemp || 31.39)).toFixed(1);
    const deltaStr = Number(delta) >= 0 ? `+${delta}°C di atas rata-rata` : `${delta}°C di bawah rata-rata`;
    const humText = p.Kelembapan > 0 ? `${p.Kelembapan}%` : 'Tdk tercatat';
    const thiVal = p.THI != null ? p.THI : computeTHI(temp, p.Kelembapan);
    const bMeta = getBangunanMeta(p.BangunanNorm);
    const dateStr = formatDateID(p.Date_Creat);
    return `
      <div style="display:flex;align-items:center;gap:7px;margin-bottom:5px;padding-right:22px;">
        ${renderBuildingSymbolSvg(p.BangunanNorm, 22)}
        <div style="min-width:0;">
          <div style="font-size:10px;font-weight:700;color:var(--accent-deep);text-transform:uppercase;">TITIK #${p.FID} · ${escapeHtml(p.kelurahan)}</div>
          <div style="font-family:var(--font-display);font-size:14.5px;font-weight:700;line-height:1.2;">${escapeHtml(p.Title)}</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:7px;">
        <span class="count-pill" style="background:${bMeta.bgSoft};color:${bMeta.color};">${escapeHtml(p.BangunanNorm)}</span>
        <span class="mono" style="font-size:10.5px;color:var(--ink-muted);">${escapeHtml(dateStr)}</span>
      </div>
      ${renderPointPhotoGalleryHtml(p, { compact: true })}
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:7px;">
        <div class="drawer-stat-box" style="padding:6px 8px;">
          <div class="drawer-stat-lbl">Suhu</div>
          <div class="mono" style="font-size:14.5px;font-weight:700;color:${getThermalColor(temp)};">${temp.toFixed(1)}°C</div>
        </div>
        <div class="drawer-stat-box" style="padding:6px 8px;">
          <div class="drawer-stat-lbl">RH / THI</div>
          <div class="mono" style="font-size:12px;font-weight:700;">${humText} · ${thiVal != null ? `${thiVal}°` : 'N/A'}</div>
        </div>
        <div class="drawer-stat-box" style="padding:6px 8px;">
          <div class="drawer-stat-lbl">Vegetasi (RTH)</div>
          <div class="mono" style="font-size:12.5px;font-weight:700;">${p.Vegetasi} / 9</div>
        </div>
        <div class="drawer-stat-box" style="padding:6px 8px;">
          <div class="drawer-stat-lbl">Lebar / Elevasi</div>
          <div class="mono" style="font-size:11.5px;font-weight:700;">${Number(p.Lebar_m).toFixed(1)}m · ${Number(p.Elevation).toFixed(0)}m</div>
        </div>
      </div>
      <div style="font-size:11px;color:var(--ink-secondary);">${escapeHtml(getTempCategoryLabel(temp))} (${deltaStr})</div>
    `;
  }

  if (layerKey === 'jalan') {
    const roadInfo = extraData || {
      roadName: p.name || p.Title || 'Ruas Jalan',
      roadClass: p.type || 'Ruas Jalan',
      segmentLengthM: Number(p.Shape_Leng) || 0,
      corridorLengthM: Number(p.Shape_Leng) || 0,
      segmentCount: 1,
      points: [],
      kelurahans: [],
      stats: {
        count: 0,
        avgTemp: Number(p.Suhu_C) || null,
        minTemp: Number(p.Suhu_C) || null,
        maxTemp: Number(p.Suhu_C) || null,
        avgHum: Number(p.Kelembapan) > 0 ? Number(p.Kelembapan) : null,
        avgVeg: Number(p.Vegetasi) || null,
        avgWidth: Number(p.Lebar_m) || null,
      },
    };
    const st = roadInfo.stats;
    const pts = roadInfo.points || [];
    const avgTemp = st.avgTemp != null ? st.avgTemp : Number(p.Suhu_C) || 30;
    const rangeTxt =
      pts.length > 1 && st.minTemp !== st.maxTemp
        ? ` <span style="font-size:10px;color:var(--ink-muted);">(${st.minTemp}–${st.maxTemp}°)</span>`
        : '';
    const kelSub = roadInfo.kelurahans?.length
      ? roadInfo.kelurahans.map((k) => k.replace(/^Kel\.\s*/i, '')).join(', ')
      : 'Koridor Survei Pekanbaru';

    const pointRowsHtml = pts.length
      ? pts
          .map((pt) => {
            const ptTemp = Number(pt.Suhu_C);
            const ptHum = pt.Kelembapan > 0 ? `${pt.Kelembapan}%` : 'N/A';
            const ptThi = pt.THI != null ? `${pt.THI}°` : 'N/A';
            return `
              <button type="button" class="popup-pt-btn" data-popup-fid="${pt.FID}" title="Klik untuk fokus ke Titik #${pt.FID}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                  <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                    ${renderBuildingSymbolSvg(pt.BangunanNorm, 17)}
                    <div style="min-width:0;text-align:left;">
                      <div style="font-size:11.5px;font-weight:700;color:var(--ink-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">#${pt.FID} · ${escapeHtml(pt.Title)}</div>
                      <div style="font-size:10px;color:var(--ink-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(pt.kelurahan)} · ${escapeHtml(pt.BangunanNorm)} · ${escapeHtml(formatDateID(pt.Date_Creat))}</div>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                    ${renderCameraBadgeHtml(pt)}
                    <strong class="mono" style="font-size:12.5px;color:${getThermalColor(ptTemp)};">${ptTemp.toFixed(1)}°C</strong>
                  </div>
                </div>
                <div class="mono" style="display:flex;gap:7px;flex-wrap:wrap;font-size:10px;color:var(--ink-secondary);margin-top:3px;padding-left:23px;">
                  <span>RH ${ptHum}</span>
                  <span>RTH ${pt.Vegetasi}/9</span>
                  <span>THI ${ptThi}</span>
                  <span>L ${Number(pt.Lebar_m).toFixed(1)}m</span>
                </div>
              </button>
            `;
          })
          .join('')
      : `<div style="font-size:11.5px;color:var(--ink-muted);padding:4px 0;">Tidak ada titik survei langsung pada ruas ini.</div>`;

    return `
      <div style="padding-right:22px;margin-bottom:6px;">
        <div style="font-size:10px;font-weight:700;color:var(--accent-deep);text-transform:uppercase;">${escapeHtml(roadInfo.roadClass)} · ${pts.length} TITIK</div>
        <div style="font-family:var(--font-display);font-size:15px;font-weight:700;line-height:1.2;margin-top:1px;">${escapeHtml(roadInfo.roadName)}</div>
        <div style="font-size:11px;color:var(--ink-muted);margin-top:2px;">
          Panjang ${escapeHtml(formatRoadLength(roadInfo.segmentLengthM))}${roadInfo.segmentCount > 1 ? ` (Total ${escapeHtml(formatRoadLength(roadInfo.corridorLengthM))})` : ''} · ${escapeHtml(kelSub)}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:7px;">
        <div class="drawer-stat-box" style="padding:5px 7px;">
          <div class="drawer-stat-lbl" style="font-size:10px;">Suhu Avg</div>
          <div class="mono" style="font-size:12.5px;font-weight:700;color:${getThermalColor(avgTemp)};">${Number(avgTemp).toFixed(1)}°C${rangeTxt}</div>
        </div>
        <div class="drawer-stat-box" style="padding:5px 7px;">
          <div class="drawer-stat-lbl" style="font-size:10px;">RH / RTH</div>
          <div class="mono" style="font-size:11.5px;font-weight:700;">${st.avgHum != null ? `${st.avgHum}%` : 'N/A'} · ${st.avgVeg != null ? `${st.avgVeg}` : '-'}/9</div>
        </div>
        <div class="drawer-stat-box" style="padding:5px 7px;">
          <div class="drawer-stat-lbl" style="font-size:10px;">Lebar Avg</div>
          <div class="mono" style="font-size:11.5px;font-weight:700;">${st.avgWidth != null ? `${st.avgWidth} m` : '-'}</div>
        </div>
      </div>

      <div style="font-size:10px;font-weight:700;color:var(--ink-muted);text-transform:uppercase;letter-spacing:0.04em;margin-bottom:4px;">
        Data Singkat Titik pada Jalan (${pts.length}):
      </div>
      <div class="popup-road-points">
        ${pointRowsHtml}
      </div>
    `;
  }

  if (layerKey === 'kelurahan' || layerKey === 'spatialJoin') {
    if (layerKey === 'kelurahan' && !p.has_survey) {
      return `
        <div style="font-size:10px;font-weight:700;color:var(--ink-muted);padding-right:22px;">${escapeHtml(p.kecamatan)}</div>
        <div style="font-family:var(--font-display);font-size:14.5px;font-weight:700;margin:2px 0 6px;">${escapeHtml(p.kelurahan)}</div>
        <div style="font-size:12px;color:var(--ink-secondary);">Belum disurvei (0 titik) · Luas ${Number(p.luas_ha || 0).toFixed(1)} ha</div>
      `;
    }
    const extraRoads = Array.isArray(extraData) ? extraData : [];
    const roadRowsHtml = extraRoads
      .slice(0, 4)
      .map(
        (r) => `
        <button type="button" class="popup-pt-btn" data-popup-fid="${r.FID}" style="padding:4px 6px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:11.5px;">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(r.Title)}</span>
            <span style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
              ${renderCameraBadgeHtml(r)}
              <strong class="mono" style="color:${getThermalColor(r.Suhu_C)};">${r.Suhu_C}°C</strong>
            </span>
          </div>
        </button>
      `
      )
      .join('');
    return `
      <div style="font-size:10px;font-weight:700;color:var(--accent-deep);padding-right:22px;">${escapeHtml(p.kecamatan)}</div>
      <div style="font-family:var(--font-display);font-size:14.5px;font-weight:700;margin:2px 0 4px;">${escapeHtml(p.kelurahan)}</div>
      <div class="mono" style="font-size:12px;margin-bottom:6px;">Avg <strong style="color:${getThermalColor(p.suhu_avg)};">${Number(p.suhu_avg).toFixed(1)}°C</strong> · RTH ${Number(p.veg_avg).toFixed(1)}/9 · UHI ${p.skor_uhi}</div>
      ${roadRowsHtml ? `<div style="margin-top:4px;"><div style="font-size:10px;font-weight:700;color:var(--ink-muted);margin-bottom:3px;">SUHU PER JALAN (${extraRoads.length}):</div><div class="popup-road-points">${roadRowsHtml}</div></div>` : ''}
    `;
  }

  return `
    <div style="font-family:var(--font-display);font-size:14px;font-weight:700;padding-right:22px;">${escapeHtml(p.kelurahan || p.name || p.nama_area || 'Fitur Spasial')}</div>
    <div style="font-size:12px;color:var(--ink-secondary);margin-top:4px;">Lihat rincian lengkap pada panel kanan.</div>
  `;
}

export function createMapWorkbench(container, store, { onCoordPickForAdmin }) {
  container.innerHTML = `
    <div class="map-stage-full" id="map-stage-full" data-map-cursor="explore">
      <h1 class="sr-only">Peta Interaktif Mikroiklim Pekanbaru</h1>

      <!-- Engine 1: Three.js 3D Diorama -->
      <div id="three-diorama-stage" class="engine-canvas-slot"></div>
      <div id="three-tooltip" class="three-tooltip"></div>

      <!-- Engine 2: OpenLayers 10 2D Cartography -->
      <div id="ol-map" class="engine-canvas-slot is-hidden"></div>

      <!-- Cartographic North-Star Cursor Trail Canvas (below HUD & popups) -->
      <canvas id="map-cursor-trail" class="map-cursor-trail-canvas" aria-hidden="true"></canvas>

      <!-- Top-Left Pill Triggers & Auto-Collapse Popover -->
      <div class="hud-cluster-topleft">
        <div class="hud-pill-row">
          <button type="button" class="glass-pill-btn" id="btn-open-filters" aria-expanded="false" aria-controls="popover-filters">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2 3.5h12l-4.5 5v4l-3 1.5V8.5L2 3.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
            </svg>
            <span>Filter</span>
            <span class="pill-counter-badge" id="badge-filter-ratio">30/30</span>
          </button>

          <button type="button" class="glass-pill-btn" id="btn-open-layers" aria-expanded="false" aria-controls="popover-layers">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <polygon points="8,2 14,5.5 8,9 2,5.5" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
              <polyline points="2,8.5 8,12 14,8.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
              <polyline points="2,11.5 8,15 14,11.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span>Simbol &amp; Layer</span>
          </button>

          <button type="button" class="glass-pill-btn" id="btn-open-zones" aria-expanded="false" aria-controls="popover-zones">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <rect x="2" y="2.5" width="12" height="2.6" rx="1" stroke="currentColor" stroke-width="1.3"/>
              <rect x="2" y="6.7" width="12" height="2.6" rx="1" stroke="currentColor" stroke-width="1.3"/>
              <rect x="2" y="10.9" width="12" height="2.6" rx="1" stroke="currentColor" stroke-width="1.3"/>
            </svg>
            <span>Zona &amp; Kec.</span>
          </button>
        </div>

        <div id="popover-filters" class="glass-surface-strong hud-popover-card" role="dialog" aria-label="Panel Filter Data">
          <div class="popover-head">
            <div>
              <div class="popover-title">Filter Data Spasial</div>
              <div class="mono" style="font-size:11.5px;color:var(--accent-deep);" id="filter-count-label" aria-live="polite">Menampilkan 30 dari 30 titik</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="ctrl-link-btn" id="btn-reset-filters">Reset Filter</button>
              <button type="button" class="popover-close" data-close-popover aria-label="Tutup panel filter">×</button>
            </div>
          </div>
          <div id="panel-filters-body" style="display:flex;flex-direction:column;gap:12px;"></div>
        </div>

        <div id="popover-layers" class="glass-surface-strong hud-popover-card" role="dialog" aria-label="Panel Layer & Simbol">
          <div class="popover-head">
            <div>
              <div class="popover-title">Layer &amp; Simbol per Jenis</div>
              <div style="font-size:11.5px;color:var(--ink-muted);">Sinkronisasi 3D Diorama &amp; OpenLayers</div>
            </div>
            <button type="button" class="popover-close" data-close-popover aria-label="Tutup panel layer">×</button>
          </div>
          <div id="panel-layers-body" style="display:flex;flex-direction:column;gap:12px;"></div>
        </div>

        <div id="popover-zones" class="glass-surface-strong hud-popover-card" role="dialog" aria-label="Daftar Zona Kecamatan dan Permukiman">
          <div class="popover-head">
            <div>
              <div class="popover-title">Daftar Kecamatan &amp; Permukiman</div>
              <div style="font-size:11.5px;color:var(--ink-muted);">Rata-rata zona survei — klik untuk zoom</div>
            </div>
            <button type="button" class="popover-close" data-close-popover aria-label="Tutup daftar zona">×</button>
          </div>
          <div style="display:flex;gap:6px;" role="group" aria-label="Tab Daftar Zona">
            <button type="button" class="btn-sm is-active" data-zonetab="kecamatan" aria-pressed="true" style="flex:1;">Per Kecamatan</button>
            <button type="button" class="btn-sm" data-zonetab="permukiman" aria-pressed="false" style="flex:1;">Permukiman</button>
          </div>
          <div id="panel-zones-body" style="display:flex;flex-direction:column;gap:8px;"></div>
        </div>
      </div>

      <!-- Dedicated Interactive Pick-Coordinate Mode Banner (Visible on All Viewports) -->
      <div id="pick-coord-banner" class="hud-pick-banner glass-surface-strong" role="status" aria-live="polite">
        <span class="pick-banner-text">Mode Pilih Koordinat: Klik lokasi pada peta Pekanbaru untuk menyalin Lat/Lon</span>
        <button type="button" class="btn-sm" id="btn-cancel-pick-coord">Batal (Esc)</button>
      </div>

      <!-- Center-Top Live Hover Readout Banner (appears only when hovering a feature) -->
      <div id="map-hover-readout" class="hud-hover-banner" aria-live="polite"></div>

      <!-- Top-Right Cartographic HUD: North Compass, Reset Extent, Zoom Pill -->
      <div class="hud-cluster-topright">
        <button type="button" class="compass-btn" id="btn-north-compass" title="Arah Utara Sejati — Klik untuk sejajarkan ke Utara" aria-label="Kompas Utara">
          <svg class="compass-needle" id="compass-needle-svg" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="10.5" stroke="rgba(15,23,42,0.16)" stroke-width="1"/>
            <polygon points="12,3 14.8,12 12,10.5 9.2,12" fill="#EF4444"/>
            <polygon points="12,21 14.8,12 12,13.5 9.2,12" fill="#64748B"/>
            <circle cx="12" cy="12" r="1.4" fill="#0F172A"/>
          </svg>
        </button>

        <button type="button" class="glass-pill-btn" id="btn-reset-extent" title="Kembali ke cakupan penuh Pekanbaru">
          Reset Cakupan
        </button>

        <div class="zoom-glass-pill" role="group" aria-label="Kontrol Zoom">
          <button type="button" id="btn-zoom-in" title="Perbesar" aria-label="Perbesar peta">+</button>
          <button type="button" id="btn-zoom-out" title="Perkecil" aria-label="Perkecil peta">−</button>
        </div>
      </div>

      <!-- Bottom-Left CRS Telemetry & ScaleLine -->
      <div class="hud-cluster-bottomleft">
        <div id="ol-scaleline-host"></div>
        <div id="map-coord-bar" class="coord-glass-pill">
          101.4520° E, 0.5320° N · Local 3D
        </div>
      </div>

      <!-- Bottom-Center Floating Control Dock -->
      <div class="hud-dock-bottom" role="region" aria-label="Kontrol Engine Peta">
        <div class="dock-segment" role="group" aria-label="Mode Engine">
          <button type="button" class="dock-seg-btn is-active" data-engine="3d" id="btn-mode-3d" aria-pressed="true">
            3D Diorama
          </button>
          <button type="button" class="dock-seg-btn" data-engine="2d" id="btn-mode-2d" aria-pressed="false">
            2D OpenLayers
          </button>
        </div>

        <span class="dock-divider" aria-hidden="true"></span>

        <div class="dock-segment" role="group" aria-label="Metrik Visual">
          <button type="button" class="dock-seg-btn is-active" data-metric="zona_panas" aria-pressed="true">UHI</button>
          <button type="button" class="dock-seg-btn" data-metric="suhu_avg" aria-pressed="false">Suhu</button>
          <button type="button" class="dock-seg-btn" data-metric="thi" aria-pressed="false">THI</button>
          <button type="button" class="dock-seg-btn" data-metric="kel_avg" aria-pressed="false">RH</button>
          <button type="button" class="dock-seg-btn" data-metric="veg_avg" aria-pressed="false">RTH</button>
          <button type="button" class="dock-seg-btn" data-metric="priority_score" aria-pressed="false">MCDA</button>
        </div>
      </div>

      <!-- Bottom-Right Legend Toggle & Auto-Collapse Card -->
      <div class="hud-cluster-bottomright">
        <div id="map-legend" class="glass-surface-strong legend-popover-card" role="dialog" aria-label="Legenda Peta"></div>
        <button type="button" class="glass-pill-btn" id="btn-open-legend" aria-expanded="false" aria-controls="map-legend">
          <span>Legenda</span>
        </button>
      </div>

      <!-- Right Detail Inspection Glass Drawer (340px) -->
      <aside id="detail-inspection-drawer" class="glass-surface-strong inspection-drawer" aria-label="Panel Detail Lokasi" aria-hidden="true" inert></aside>

      <!-- Anchored OpenLayers 2D Popup -->
      <div id="ol-popup" class="ol-popup" role="dialog" aria-label="Detail Fitur Peta" style="display:none;">
        <button type="button" id="ol-popup-closer" class="ol-popup-closer" aria-label="Tutup popup">×</button>
        <div id="ol-popup-content" class="ol-popup-content"></div>
      </div>

      <!-- Lightbox Pratinjau Foto Titik -->
      <div id="point-photo-lightbox" class="point-lightbox" role="dialog" aria-modal="true" aria-label="Pratinjau Foto Titik" hidden>
        <div class="point-lightbox-card glass-surface-strong">
          <div class="point-lightbox-head">
            <div style="min-width:0;">
              <div class="eyebrow" id="lightbox-eyebrow">DOKUMENTASI TITIK</div>
              <div id="lightbox-title" style="font-family:var(--font-display);font-size:15px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></div>
            </div>
            <button type="button" class="popover-close" id="btn-close-lightbox" aria-label="Tutup pratinjau foto">×</button>
          </div>
          <div class="point-lightbox-stage" id="lightbox-stage">
            <img id="lightbox-img" class="point-lightbox-img" alt="Foto dokumentasi lapangan" referrerpolicy="no-referrer" />
            <button type="button" class="point-lightbox-nav is-prev" id="lightbox-prev" aria-label="Foto sebelumnya">‹</button>
            <button type="button" class="point-lightbox-nav is-next" id="lightbox-next" aria-label="Foto berikutnya">›</button>
            <div class="point-photo-fallback" id="lightbox-fallback" aria-hidden="true">
              <span>Foto tidak dapat dimuat langsung di browser.</span>
              <a id="lightbox-fallback-link" href="#" target="_blank" rel="noopener noreferrer" class="point-photo-ext-link">Buka di Google Drive</a>
            </div>
          </div>
          <div class="point-lightbox-foot">
            <span class="mono" id="lightbox-counter" style="font-size:11.5px;color:var(--ink-secondary);"></span>
            <a id="lightbox-drive-link" href="#" target="_blank" rel="noopener noreferrer" class="point-photo-drive-link">Buka Asli di Google Drive</a>
          </div>
        </div>
      </div>

      <!-- Floating Hover Tooltip for Layer Checkboxes -->
      <div id="layer-info-tooltip" class="glass-surface-strong layer-info-tooltip" role="tooltip"></div>
    </div>
  `;

  const mapStageEl = container.querySelector('#map-stage-full');
  const trailCanvasEl = container.querySelector('#map-cursor-trail');
  const threeStageEl = container.querySelector('#three-diorama-stage');
  const olStageEl = container.querySelector('#ol-map');
  const threeTooltipEl = container.querySelector('#three-tooltip');
  const hoverReadoutEl = container.querySelector('#map-hover-readout');
  const pickBannerEl = container.querySelector('#pick-coord-banner');
  const cancelPickBtn = container.querySelector('#btn-cancel-pick-coord');
  const coordBarEl = container.querySelector('#map-coord-bar');
  const needleSvgEl = container.querySelector('#compass-needle-svg');
  const drawerEl = container.querySelector('#detail-inspection-drawer');
  const olPopupContentEl = container.querySelector('#ol-popup-content');
  const lightboxEl = container.querySelector('#point-photo-lightbox');
  const lightboxImgEl = container.querySelector('#lightbox-img');
  const lightboxStageEl = container.querySelector('#lightbox-stage');
  const lightboxEyebrowEl = container.querySelector('#lightbox-eyebrow');
  const lightboxTitleEl = container.querySelector('#lightbox-title');
  const lightboxCounterEl = container.querySelector('#lightbox-counter');
  const lightboxDriveLinkEl = container.querySelector('#lightbox-drive-link');
  const lightboxFallbackLinkEl = container.querySelector('#lightbox-fallback-link');
  const lightboxPrevBtn = container.querySelector('#lightbox-prev');
  const lightboxNextBtn = container.querySelector('#lightbox-next');
  const closeLightboxBtn = container.querySelector('#btn-close-lightbox');
  const topLeftClusterEl = container.querySelector('.hud-cluster-topleft');
  const bottomRightClusterEl = container.querySelector('.hud-cluster-bottomright');
  const filtersPopover = container.querySelector('#popover-filters');
  const layersPopover = container.querySelector('#popover-layers');
  const zonesPopover = container.querySelector('#popover-zones');
  const legendPopover = container.querySelector('#map-legend');
  const filtersBody = container.querySelector('#panel-filters-body');
  const layersBody = container.querySelector('#panel-layers-body');
  const zonesBody = container.querySelector('#panel-zones-body');
  const layerTooltipEl = container.querySelector('#layer-info-tooltip');

  const cursorCtrl = createMapCursorController({
    stageEl: mapStageEl,
    canvasEl: trailCanvasEl,
    initialTrailEnabled: store.state.showCursorTrail,
  });

  let dioramaCtrl = null;
  let mapCtrl2D = null;
  let initialized = false;
  let activeZoneTab = 'kecamatan'; // 'kecamatan' | 'permukiman'
  let lightboxState = null;

  function findPointPropsByFid(fidVal) {
    const fid = Number(fidVal);
    if (!Number.isFinite(fid)) return null;
    const feats = store.state.datasets?.titik?.features || [];
    return feats.find((f) => Number(f.properties?.FID) === fid)?.properties || null;
  }

  function renderLightboxSlide() {
    if (!lightboxState || !lightboxEl || !lightboxImgEl) return;
    const { props, photoData, idx } = lightboxState;
    const total = photoData.photos.length;
    if (!total) return;
    const safeIdx = ((idx % total) + total) % total;
    lightboxState.idx = safeIdx;
    const photo = photoData.photos[safeIdx];

    lightboxStageEl?.classList.remove('is-error');
    lightboxImgEl.src = photo.fullUrl;
    lightboxImgEl.alt = `Foto lapangan ${props?.Title || photoData.folderName} (${safeIdx + 1}/${total})`;
    if (lightboxEyebrowEl) {
      lightboxEyebrowEl.textContent = `TITIK #${props?.FID ?? '-'} · ${photoData.folderName}`;
    }
    if (lightboxTitleEl) {
      lightboxTitleEl.textContent = `${props?.Title || 'Titik Pengamatan'}${props?.kelurahan ? ` · ${props.kelurahan}` : ''}`;
    }
    if (lightboxCounterEl) {
      lightboxCounterEl.textContent = total > 1 ? `Foto ${safeIdx + 1} dari ${total}` : '1 foto dokumentasi';
    }
    if (lightboxDriveLinkEl) lightboxDriveLinkEl.href = photo.viewUrl || photoData.folderUrl;
    if (lightboxFallbackLinkEl) lightboxFallbackLinkEl.href = photo.viewUrl || photoData.folderUrl;
    if (lightboxPrevBtn) lightboxPrevBtn.hidden = total <= 1;
    if (lightboxNextBtn) lightboxNextBtn.hidden = total <= 1;
  }

  function openPhotoLightbox(fidVal, startIdx = 0) {
    const props = findPointPropsByFid(fidVal);
    const photoData = getPointPhotoData(props || { FID: fidVal });
    if (!photoData.photos.length || !lightboxEl) return;
    lightboxState = { props, photoData, idx: startIdx };
    renderLightboxSlide();
    lightboxEl.hidden = false;
  }

  function closePhotoLightbox() {
    if (!lightboxEl) return;
    lightboxEl.hidden = true;
    lightboxState = null;
    lightboxStageEl?.classList.remove('is-error');
    if (lightboxImgEl) lightboxImgEl.removeAttribute('src');
  }

  function bindGalleryContainer(rootEl) {
    if (!rootEl) return;
    rootEl.addEventListener('click', (e) => {
      const thumbBtn = e.target.closest?.('[data-photo-thumb-idx]');
      if (thumbBtn) {
        const gallery = thumbBtn.closest('.point-photo-gallery');
        const fid = Number(gallery?.dataset.pointFid);
        const idx = Number(thumbBtn.dataset.photoThumbIdx);
        const props = findPointPropsByFid(fid);
        const photoData = getPointPhotoData(props || { FID: fid });
        const photo = photoData.photos[idx];
        if (!gallery || !photo) return;

        const imgEl = gallery.querySelector('.point-photo-img');
        const stageEl = gallery.querySelector('.point-photo-stage');
        const counterEl = gallery.querySelector('[data-photo-counter]');
        const fallbackLinkEl = gallery.querySelector('.point-photo-ext-link');
        stageEl?.classList.remove('is-error');
        if (imgEl) {
          imgEl.src = photo.previewUrl;
          imgEl.dataset.photoActiveIdx = String(idx);
        }
        if (counterEl) {
          counterEl.textContent = `${idx + 1} / ${photoData.photos.length}`;
        }
        if (fallbackLinkEl) {
          fallbackLinkEl.href = photo.viewUrl || photoData.folderUrl;
        }
        gallery.querySelectorAll('[data-photo-thumb-idx]').forEach((btn, bIdx) => {
          btn.classList.toggle('is-active', bIdx === idx);
        });
        return;
      }

      const openTrigger = e.target.closest?.('[data-photo-open-lightbox]');
      if (openTrigger) {
        const gallery = openTrigger.closest('.point-photo-gallery');
        const fid = Number(gallery?.dataset.pointFid);
        const imgEl = gallery?.querySelector('.point-photo-img');
        const activeIdx = Number(imgEl?.dataset.photoActiveIdx || 0);
        openPhotoLightbox(fid, Number.isFinite(activeIdx) ? activeIdx : 0);
      }
    });

    rootEl.addEventListener(
      'error',
      (e) => {
        if (e.target?.classList?.contains('point-photo-img')) {
          e.target.closest('.point-photo-stage')?.classList.add('is-error');
        }
      },
      true
    );

    rootEl.addEventListener(
      'load',
      (e) => {
        if (e.target?.classList?.contains('point-photo-img')) {
          e.target.closest('.point-photo-stage')?.classList.remove('is-error');
        }
      },
      true
    );
  }

  bindGalleryContainer(olPopupContentEl);
  bindGalleryContainer(drawerEl);

  closeLightboxBtn?.addEventListener('click', closePhotoLightbox);
  lightboxEl?.addEventListener('click', (e) => {
    if (e.target === lightboxEl) closePhotoLightbox();
  });
  lightboxPrevBtn?.addEventListener('click', () => {
    if (!lightboxState) return;
    lightboxState.idx -= 1;
    renderLightboxSlide();
  });
  lightboxNextBtn?.addEventListener('click', () => {
    if (!lightboxState) return;
    lightboxState.idx += 1;
    renderLightboxSlide();
  });
  lightboxImgEl?.addEventListener('error', () => {
    lightboxStageEl?.classList.add('is-error');
  });
  lightboxImgEl?.addEventListener('load', () => {
    lightboxStageEl?.classList.remove('is-error');
  });

  function deriveTrailTone(layerKey, props) {
    if (!layerKey || !props) return 'default';
    if (layerKey === 'titik' || layerKey === 'jalan') {
      const t = Number(props.Suhu_C);
      if (Number.isFinite(t)) {
        if (t >= 32) return 'hot';
        if (t >= 30) return 'warm';
        return 'cool';
      }
      return 'default';
    }
    if (layerKey === 'kelurahan' || layerKey === 'spatialJoin') {
      const z = String(props.zona_panas || '');
      if (z.includes('Tinggi')) return 'hot';
      if (z.includes('Sedang')) return 'warm';
      if (z.includes('Sejuk')) return 'cool';
      return 'default';
    }
    return 'default';
  }

  function hideHoverReadout() {
    cursorCtrl.setTrailTone('default');
    cursorCtrl.setCursorState(mapCtrl2D?.interactionMode === 'pick_coord' ? 'pick_coord' : 'explore');
    if (!hoverReadoutEl) return;
    if (mapCtrl2D?.interactionMode === 'pick_coord') return;
    hoverReadoutEl.classList.remove('is-visible');
  }

  threeStageEl?.addEventListener('pointerleave', hideHoverReadout);
  olStageEl?.addEventListener('pointerleave', hideHoverReadout);

  function renderHoverText(layerKey, props) {
    cursorCtrl.setTrailTone(deriveTrailTone(layerKey, props));
    if (!hoverReadoutEl) return;
    if (mapCtrl2D?.interactionMode === 'pick_coord') return;
    if (!layerKey || !props) {
      hoverReadoutEl.classList.remove('is-visible');
      return;
    }
    if (layerKey === 'titik') {
      const thiStr = props.THI != null ? ` · THI ${props.THI}` : '';
      hoverReadoutEl.textContent = `${props.Title} (${props.BangunanNorm}) · ${props.Suhu_C}°C${thiStr} · RTH ${props.Vegetasi}/9`;
    } else if (layerKey === 'kelurahan' || layerKey === 'spatialJoin') {
      if (!props.has_survey && layerKey === 'kelurahan') {
        hoverReadoutEl.textContent = `${props.kelurahan} (${props.kecamatan}) · Belum ada titik survei (0 pt)`;
      } else {
        const vis = getKelurahanVisualState(
          props,
          store.state.kelurahanTheme,
          new Map((store.state.priorityRanked || []).map((r) => [r.kelurahan, r]))
        );
        hoverReadoutEl.textContent = `${props.kelurahan} (${props.kecamatan}) · ${vis.formattedValue} · ${props.zona_panas}`;
      }
    } else if (layerKey === 'intersect') {
      hoverReadoutEl.textContent = `Intersect: ${props.kelurahan} · ${Number(props.Luas_ha_1).toFixed(2)} ha`;
    } else if (layerKey === 'jalan') {
      hoverReadoutEl.textContent = `Ruas: ${props.name || props.Title} (${props.type || '-'})`;
    } else {
      hoverReadoutEl.textContent = props.nama_area || 'Kawasan Pekanbaru';
    }
    hoverReadoutEl.classList.add('is-visible');
  }

  // =========================================================================
  // DETAIL INSPECTION GLASS DRAWER (WITH PER-ROAD TEMPERATURE LIST FOR KELURAHAN)
  // =========================================================================
  function exitPickCoordMode(notifyCancel = false) {
    const wasPicking = mapCtrl2D?.interactionMode === 'pick_coord';
    if (wasPicking) {
      mapCtrl2D.setInteractionMode('inspect');
    }
    pickBannerEl?.classList.remove('is-visible');
    hoverReadoutEl?.classList.remove('is-visible');
    cursorCtrl.setCursorState('explore');
    if (notifyCancel && wasPicking) {
      showToast('Mode pilih koordinat dibatalkan.', 'info');
    }
  }

  cancelPickBtn?.addEventListener('click', () => exitPickCoordMode(true));

  function renderDrawer() {
    const sel = store.state.selection;
    if (!sel.drawerOpen || !sel.props) {
      drawerEl.classList.remove('is-open');
      drawerEl.setAttribute('aria-hidden', 'true');
      drawerEl.inert = true;
      mapStageEl?.classList.remove('has-drawer-open');
      return;
    }

    const p = sel.props;
    const summary = store.state.datasets?.summary || {};
    let html = '';

    if (sel.layerKey === 'titik') {
      const temp = Number(p.Suhu_C);
      const delta = (temp - (summary.avgTemp || 31.39)).toFixed(1);
      const deltaText = Number(delta) >= 0 ? `+${delta}°C di atas rata-rata kota` : `${delta}°C di bawah rata-rata kota`;
      const thi = p.THI != null ? p.THI : computeTHI(temp, p.Kelembapan);
      const humDisplay = p.Kelembapan > 0 ? `${p.Kelembapan}%` : 'Tdk tercatat (0)';
      const advice = getMitigationAdvice('titik', p);
      const bMeta = getBangunanMeta(p.BangunanNorm);

      html = `
        <div class="popover-head" style="padding-bottom:10px;">
          <div>
            <div class="eyebrow" style="margin-bottom:5px;">TITIK SURVEI #${p.FID} · ${escapeHtml(formatDateID(p.Date_Creat))}</div>
            <h2 style="font-size:17.5px;font-weight:700;line-height:1.25;">${escapeHtml(p.Title)}</h2>
            <div style="font-size:12.5px;color:var(--ink-secondary);margin-top:3px;">${escapeHtml(p.kelurahan)} · ${escapeHtml(p.kecamatan)}</div>
          </div>
          <button type="button" class="popover-close" id="btn-close-drawer" aria-label="Tutup Panel Detail">×</button>
        </div>

        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="zone-pill ${getZoneBadgeClass(temp)}">${escapeHtml(getTempCategoryLabel(temp))}</span>
          <span class="count-pill" style="display:inline-flex;align-items:center;gap:5px;background:${bMeta.bgSoft};color:${bMeta.color};">
            ${renderBuildingSymbolSvg(p.BangunanNorm, 16)}
            <span>${escapeHtml(p.BangunanNorm)}</span>
          </span>
        </div>

        ${renderPointPhotoGalleryHtml(p, { compact: false })}

        <div class="drawer-metric-grid">
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Suhu Udara</div>
            <div class="drawer-stat-val" style="color:${getThermalColor(temp)};">${temp.toFixed(1)} °C</div>
          </div>
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Indeks THI</div>
            <div class="drawer-stat-val">${thi != null ? `${thi} °C` : 'N/A'}</div>
          </div>
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Kelembapan (RH)</div>
            <div class="drawer-stat-val">${humDisplay}</div>
          </div>
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Skor Vegetasi</div>
            <div class="drawer-stat-val">${p.Vegetasi} / 9</div>
          </div>
        </div>

        <div class="drawer-stat-box">
          <div class="drawer-stat-lbl">Komparasi Rata-rata Kota (${summary.avgTemp}°C)</div>
          <div style="font-size:12.5px;font-weight:600;margin-top:3px;">${escapeHtml(deltaText)} · ${escapeHtml(getTHICategoryLabel(thi))}</div>
        </div>

        <div class="drawer-stat-box">
          <div class="drawer-stat-lbl">Koordinat WGS 84 &amp; Dimensi Ruas</div>
          <div class="mono" style="font-size:12px;font-weight:600;margin-top:3px;">
            ${Number(p.Latitude).toFixed(5)}° N, ${Number(p.Longitude).toFixed(5)}° E
          </div>
          <div style="font-size:11.5px;color:var(--ink-muted);margin-top:3px;">
            Lebar ${Number(p.Lebar_m).toFixed(1)} m · Panjang ${Number(p.Panjang_m || 0).toFixed(0)} m · Elevasi ${Number(p.Elevation).toFixed(1)} mdpl
          </div>
        </div>

        <div class="drawer-stat-box" style="background:rgba(2,132,199,0.06);border-color:rgba(2,132,199,0.16);">
          <div class="drawer-stat-lbl" style="color:var(--accent-deep);">Rekomendasi Mitigasi</div>
          <div style="font-size:12px;color:var(--ink-primary);margin-top:4px;">${escapeHtml(advice)}</div>
        </div>

        <div style="display:flex;gap:8px;">
          <button type="button" class="btn-tactile" id="btn-drawer-focus" style="flex:1;padding:9px 14px;font-size:13px;">Fokus Kamera</button>
          <button type="button" class="btn-tactile-secondary" id="btn-drawer-clear" style="padding:9px 14px;font-size:13px;">Reset</button>
        </div>
      `;
    } else if (sel.layerKey === 'kelurahan' || sel.layerKey === 'spatialJoin') {
      const hasSurvey = Boolean(p.has_survey);
      const delta = hasSurvey ? (Number(p.suhu_avg) - (summary.avgTemp || 31.39)).toFixed(1) : null;
      const deltaText =
        delta == null ? 'Belum tersedia data suhu' : Number(delta) >= 0 ? `+${delta}°C di atas rata-rata` : `${delta}°C di bawah rata-rata`;
      const advice = getMitigationAdvice('kelurahan', p);

      // Extract all roads / survey points inside this kelurahan for per-road temperature breakdown
      const kelFeat = store.state.datasets?.kelurahan?.features?.find((f) => f.properties.kelurahan === p.kelurahan);
      const sq = kelFeat ? runSpatialQueryByKelurahan(store.state.datasets.titik, kelFeat) : { points: [] };
      const roadsInKel = (sq.points || [])
        .map((pt) => pt.properties)
        .sort((a, b) => Number(b.Suhu_C) - Number(a.Suhu_C));

      const roadsListHtml = roadsInKel.length
        ? `
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="ctrl-title" style="color:var(--accent-deep);">Info Suhu per Jalan (${roadsInKel.length} Ruas)</span>
              <span style="font-size:10.5px;color:var(--ink-muted);">Klik ruas untuk fokus</span>
            </div>
            ${roadsInKel
              .map((r) => {
                const rThi = r.THI != null ? `${r.THI}°` : 'N/A';
                const rHum = r.Kelembapan > 0 ? `${r.Kelembapan}%` : 'N/A';
                return `
                  <button type="button" class="road-detail-card js-drawer-road" data-fid="${r.FID}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                      <div style="display:flex;align-items:center;gap:7px;min-width:0;text-align:left;">
                        ${renderBuildingSymbolSvg(r.BangunanNorm, 20)}
                        <div style="min-width:0;">
                          <div style="font-size:12.5px;font-weight:700;color:var(--ink-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(r.Title)}</div>
                          <div style="font-size:11px;color:var(--ink-muted);">${escapeHtml(r.BangunanNorm)} · ${escapeHtml(formatDateID(r.Date_Creat))}</div>
                        </div>
                      </div>
                      <span class="mono" style="font-size:13.5px;font-weight:700;color:${getThermalColor(r.Suhu_C)};flex-shrink:0;">${Number(r.Suhu_C).toFixed(1)}°C</span>
                    </div>
                    <div class="mono" style="display:flex;flex-wrap:wrap;gap:8px;font-size:10.5px;color:var(--ink-secondary);margin-top:6px;padding-top:5px;border-top:1px dashed rgba(15,23,42,0.08);">
                      <span>RH ${rHum}</span>
                      <span>RTH ${r.Vegetasi}/9</span>
                      <span>THI ${rThi}</span>
                      <span>Lebar ${Number(r.Lebar_m).toFixed(1)}m</span>
                      <span>Elev ${Number(r.Elevation).toFixed(0)}m</span>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        `
        : '';

      html = `
        <div class="popover-head" style="padding-bottom:10px;">
          <div>
            <div class="eyebrow" style="margin-bottom:5px;">${escapeHtml(p.kecamatan)}</div>
            <h2 style="font-size:18px;font-weight:700;line-height:1.25;">${escapeHtml(p.kelurahan)}</h2>
            <div style="font-size:12px;color:var(--ink-secondary);margin-top:3px;">ID: <span class="mono">${escapeHtml(p.id_kel || '-')}</span> · Luas ${Number(p.luas_ha || 0).toFixed(1)} ha</div>
          </div>
          <button type="button" class="popover-close" id="btn-close-drawer" aria-label="Tutup Panel Detail">×</button>
        </div>

        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="zone-pill ${getZoneBadgeClass(p.zona_panas)}">${escapeHtml(p.zona_panas || 'Belum Disurvei')}</span>
          <span class="count-pill">${roadsInKel.length} jalan tersurvei</span>
        </div>

        ${
          hasSurvey
            ? `
          <div class="drawer-metric-grid">
            <div class="drawer-stat-box">
              <div class="drawer-stat-lbl">Suhu Avg (Max)</div>
              <div class="drawer-stat-val" style="color:${getThermalColor(p.suhu_avg)};">${Number(p.suhu_avg).toFixed(1)}° <span style="font-size:11.5px;color:var(--ink-muted);">(${Number(p.suhu_max).toFixed(0)}°)</span></div>
            </div>
            <div class="drawer-stat-box">
              <div class="drawer-stat-lbl">RH &amp; THI Avg</div>
              <div class="drawer-stat-val" style="font-size:14px;">${Number(p.kel_avg).toFixed(0)}% · ${p.thi_avg != null ? `${p.thi_avg}°` : 'N/A'}</div>
            </div>
            <div class="drawer-stat-box">
              <div class="drawer-stat-lbl">RTH / Vegetasi</div>
              <div class="drawer-stat-val">${Number(p.veg_avg).toFixed(1)} / 9</div>
            </div>
            <div class="drawer-stat-box">
              <div class="drawer-stat-lbl">Skor UHI · Buffer</div>
              <div class="drawer-stat-val" style="font-size:14px;">${Number(p.skor_uhi).toFixed(1)} · ${Number(p.buffer_pct || 0).toFixed(0)}%</div>
            </div>
          </div>
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Komparasi Kota (${summary.avgTemp}°C) &amp; Lahan Dominan</div>
            <div style="font-size:12.5px;font-weight:600;margin-top:3px;">${escapeHtml(deltaText)} · ${escapeHtml(p.jns_lahan || '-')}</div>
          </div>
        `
            : `
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Status Survei Lapangan</div>
            <div style="font-size:12.5px;font-weight:600;margin-top:4px;">0 Titik Pengamatan (Poligon Konteks Administratif Kota Pekanbaru)</div>
          </div>
        `
        }

        ${roadsListHtml}

        <div class="drawer-stat-box" style="background:rgba(2,132,199,0.06);border-color:rgba(2,132,199,0.16);">
          <div class="drawer-stat-lbl" style="color:var(--accent-deep);">Rekomendasi Kebijakan</div>
          <div style="font-size:12px;color:var(--ink-primary);margin-top:4px;">${escapeHtml(advice)}</div>
        </div>

        <div style="display:flex;gap:8px;">
          <button type="button" class="btn-tactile" id="btn-drawer-focus" style="flex:1;padding:9px 14px;font-size:13px;">Fokus Wilayah</button>
          <button type="button" class="btn-tactile-secondary" id="btn-drawer-clear" style="padding:9px 14px;font-size:13px;">Reset</button>
        </div>
      `;
    } else if (sel.layerKey === 'jalan') {
      const roadInfo = findPointsForRoad(
        p,
        store.state.datasets.titik,
        store.state.datasets.jalan?.features || []
      );
      const st = roadInfo.stats;
      const pts = roadInfo.points;
      const avgTemp = st.avgTemp != null ? st.avgTemp : Number(p.Suhu_C) || 30;
      const delta = (avgTemp - (summary.avgTemp || 31.39)).toFixed(1);
      const deltaText = Number(delta) >= 0 ? `+${delta}°C di atas rata-rata kota` : `${delta}°C di bawah rata-rata kota`;
      const advice = getMitigationAdvice('jalan', { avgTemp, avgVeg: st.avgVeg });
      const kelDisplay = roadInfo.kelurahans.length ? roadInfo.kelurahans.join(' · ') : 'Koridor Kota Pekanbaru';

      const roadPointsHtml = pts.length
        ? `
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="ctrl-title" style="color:var(--accent-deep);">Titik Survei pada Jalan Ini (${pts.length} Titik)</span>
              <span style="font-size:10.5px;color:var(--ink-muted);">Klik untuk fokus</span>
            </div>
            ${pts
              .map((r) => {
                const rThi = r.THI != null ? `${r.THI}°` : 'N/A';
                const rHum = r.Kelembapan > 0 ? `${r.Kelembapan}%` : 'N/A';
                return `
                  <button type="button" class="road-detail-card js-drawer-road" data-fid="${r.FID}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                      <div style="display:flex;align-items:center;gap:7px;min-width:0;text-align:left;">
                        ${renderBuildingSymbolSvg(r.BangunanNorm, 20)}
                        <div style="min-width:0;">
                          <div style="font-size:12.5px;font-weight:700;color:var(--ink-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">#${r.FID} · ${escapeHtml(r.Title)}</div>
                          <div style="font-size:11px;color:var(--ink-muted);">${escapeHtml(r.kelurahan)} · ${escapeHtml(r.BangunanNorm)} · ${escapeHtml(formatDateID(r.Date_Creat))}</div>
                        </div>
                      </div>
                      <span class="mono" style="font-size:13.5px;font-weight:700;color:${getThermalColor(r.Suhu_C)};flex-shrink:0;">${Number(r.Suhu_C).toFixed(1)}°C</span>
                    </div>
                    <div class="mono" style="display:flex;flex-wrap:wrap;gap:8px;font-size:10.5px;color:var(--ink-secondary);margin-top:6px;padding-top:5px;border-top:1px dashed rgba(15,23,42,0.08);">
                      <span>RH ${rHum}</span>
                      <span>RTH ${r.Vegetasi}/9</span>
                      <span>THI ${rThi}</span>
                      <span>Lebar ${Number(r.Lebar_m).toFixed(1)}m</span>
                      <span>Elev ${Number(r.Elevation).toFixed(0)}m</span>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        `
        : `
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Titik Terkait</div>
            <div style="font-size:12px;color:var(--ink-secondary);margin-top:3px;">Belum ada titik survei yang terhubung langsung dengan segmen ini.</div>
          </div>
        `;

      html = `
        <div class="popover-head" style="padding-bottom:10px;">
          <div>
            <div class="eyebrow" style="margin-bottom:5px;">${escapeHtml(roadInfo.roadClass.toUpperCase())}</div>
            <h2 style="font-size:18px;font-weight:700;line-height:1.25;">${escapeHtml(roadInfo.roadName)}</h2>
            <div style="font-size:12px;color:var(--ink-secondary);margin-top:3px;">${escapeHtml(kelDisplay)}</div>
          </div>
          <button type="button" class="popover-close" id="btn-close-drawer" aria-label="Tutup Panel Detail">×</button>
        </div>

        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="zone-pill ${getZoneBadgeClass(avgTemp)}">${escapeHtml(getTempCategoryLabel(avgTemp))}</span>
          <span class="count-pill">${pts.length} titik terkait</span>
          <span class="count-pill mono">${escapeHtml(formatRoadLength(roadInfo.segmentLengthM))}</span>
        </div>

        <div class="drawer-metric-grid">
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Suhu Avg ${pts.length > 1 ? '(Min–Max)' : ''}</div>
            <div class="drawer-stat-val" style="color:${getThermalColor(avgTemp)};">
              ${Number(avgTemp).toFixed(1)}°C
              ${pts.length > 1 && st.minTemp !== st.maxTemp ? `<span style="font-size:11px;color:var(--ink-muted);">(${st.minTemp}–${st.maxTemp}°)</span>` : ''}
            </div>
          </div>
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Indeks THI Avg</div>
            <div class="drawer-stat-val">${st.avgThi != null ? `${st.avgThi} °C` : 'N/A'}</div>
          </div>
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Kelembapan Avg</div>
            <div class="drawer-stat-val">${st.avgHum != null ? `${st.avgHum}%` : 'N/A'}</div>
          </div>
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Vegetasi (RTH)</div>
            <div class="drawer-stat-val">${st.avgVeg != null ? `${st.avgVeg} / 9` : '-'}</div>
          </div>
        </div>

        <div class="drawer-stat-box">
          <div class="drawer-stat-lbl">Ringkasan Koridor Jalan</div>
          <div style="font-size:12.5px;font-weight:600;margin-top:3px;">${escapeHtml(deltaText)}</div>
          <div class="mono" style="font-size:11.5px;color:var(--ink-muted);margin-top:3px;">
            Lebar avg ${st.avgWidth != null ? `${st.avgWidth} m` : '-'} · Elevasi ${st.avgElev != null ? `${st.avgElev} mdpl` : '-'}${roadInfo.segmentCount > 1 ? ` · Total ${roadInfo.segmentCount} segmen (${formatRoadLength(roadInfo.corridorLengthM)})` : ''}
          </div>
        </div>

        ${roadPointsHtml}

        <div class="drawer-stat-box" style="background:rgba(2,132,199,0.06);border-color:rgba(2,132,199,0.16);">
          <div class="drawer-stat-lbl" style="color:var(--accent-deep);">Rekomendasi Mitigasi Koridor</div>
          <div style="font-size:12px;color:var(--ink-primary);margin-top:4px;">${escapeHtml(advice)}</div>
        </div>

        <div style="display:flex;gap:8px;">
          <button type="button" class="btn-tactile" id="btn-drawer-focus" style="flex:1;padding:9px 14px;font-size:13px;">Fokus Ruas Jalan</button>
          <button type="button" class="btn-tactile-secondary" id="btn-drawer-clear" style="padding:9px 14px;font-size:13px;">Reset</button>
        </div>
      `;
    } else {
      html = `
        <div class="popover-head" style="padding-bottom:12px;">
          <div>
            <div class="eyebrow" style="margin-bottom:6px;">INSPEKSI LAYER</div>
            <h2 style="font-size:17px;font-weight:700;">${escapeHtml(p.kelurahan || p.name || p.nama_area || 'Fitur')}</h2>
          </div>
          <button type="button" class="popover-close" id="btn-close-drawer" aria-label="Tutup Panel Detail">×</button>
        </div>
        <div class="drawer-stat-box">
          <div class="drawer-stat-lbl">Atribut Utama</div>
          <div style="font-size:12.5px;margin-top:4px;color:var(--ink-secondary);">
            ${p.Luas_ha_1 != null ? `Luas fragmen buffer: <strong class="mono">${Number(p.Luas_ha_1).toFixed(2)} ha</strong>` : p.luas_ha != null ? `Luas wilayah: <strong class="mono">${Number(p.luas_ha).toFixed(2)} ha</strong>` : `ID Fitur: <strong class="mono">${escapeHtml(String(p.id_area || p.FID || '-'))}</strong>`}
          </div>
        </div>
        <button type="button" class="btn-tactile-secondary" id="btn-drawer-clear">Tutup Seleksi</button>
      `;
    }

    drawerEl.innerHTML = html;
    drawerEl.classList.add('is-open');
    drawerEl.setAttribute('aria-hidden', 'false');
    drawerEl.inert = false;
    mapStageEl?.classList.add('has-drawer-open');

    drawerEl.querySelector('#btn-close-drawer')?.addEventListener('click', () => {
      store.setSelection({ drawerOpen: false });
    });

    drawerEl.querySelector('#btn-drawer-clear')?.addEventListener('click', () => {
      store.clearSelection();
      mapCtrl2D?.setHighlightedPoints([]);
      mapCtrl2D?.setSelectedRoad(null, null);
      mapCtrl2D?.focusKelurahan(null);
      mapCtrl2D?.closePopup();
    });

    drawerEl.querySelector('#btn-drawer-focus')?.addEventListener('click', () => {
      if (sel.layerKey === 'titik' && sel.fid != null) {
        if (store.state.mapEngine === '3d') dioramaCtrl?.flyToPoint(sel.fid);
        else mapCtrl2D?.focusPoint(sel.fid);
      } else if (sel.layerKey === 'jalan') {
        mapCtrl2D?.focusRoad(sel.props?.FID, sel.props?.name || null);
      } else if (sel.kelurahanName) {
        if (store.state.mapEngine === '3d') dioramaCtrl?.flyToKelurahan(sel.kelurahanName);
        else mapCtrl2D?.focusKelurahan(sel.kelurahanName);
      }
    });

    // Clicking any road inside a kelurahan drawer flies directly to that road & opens its popup!
    drawerEl.querySelectorAll('.js-drawer-road').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = Number(btn.dataset.fid);
        if (store.state.mapEngine === '3d') {
          const ptFeat = store.state.datasets?.titik?.features?.find((f) => f.properties.FID === fid);
          if (ptFeat) handleSelectFromAnyEngine('titik', ptFeat.properties, null);
          dioramaCtrl?.flyToPoint(fid);
        } else {
          mapCtrl2D?.focusPoint(fid);
        }
      });
    });
  }

  // =========================================================================
  // ZONE & PERMUKIMAN POPOVER (MAP QUICK LIST)
  // =========================================================================
  function renderZonesPopoverBody() {
    const datasets = store.state.datasets;
    if (!datasets || !zonesBody) return;

    if (activeZoneTab === 'kecamatan') {
      const kecRows = (datasets.kecamatanSummary || []).filter((k) => k.hasSurvey);
      zonesBody.innerHTML =
        kecRows.length === 0
          ? `<div style="padding:12px;font-size:12.5px;color:var(--ink-muted);">Belum ada data survei kecamatan.</div>`
          : kecRows
        .map((k) => {
          const zCls = getZoneBadgeClass(k.zona_panas);
          return `
            <button type="button" class="road-detail-card js-pop-kec" data-kec="${escapeHtml(k.kecamatan)}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <strong style="font-size:13px;color:var(--ink-primary);">${escapeHtml(k.kecamatan)}</strong>
                <span class="zone-pill ${zCls}" style="padding:2px 8px;font-size:10.5px;">${escapeHtml(k.zona_panas.replace('Zona ', ''))}</span>
              </div>
              <div class="mono" style="display:flex;flex-wrap:wrap;gap:8px;font-size:11px;color:var(--ink-secondary);margin-top:5px;">
                <span style="color:${getThermalColor(k.suhu_avg)};font-weight:700;">Avg ${k.suhu_avg.toFixed(1)}°C</span>
                <span>RH ${k.kel_avg ?? '-'}%</span>
                <span>RTH ${k.veg_avg}/9</span>
                <span>${k.pointCount} titik (${k.surveyedKelCount} kel)</span>
              </div>
            </button>
          `;
        })
        .join('');

      zonesBody.querySelectorAll('.js-pop-kec').forEach((btn) => {
        btn.addEventListener('click', () => {
          const kecName = btn.dataset.kec;
          store.closePopover();
          if (store.state.mapEngine === '3d') dioramaCtrl?.flyToKecamatan(kecName);
          else mapCtrl2D?.focusKecamatan(kecName);
          showToast(`Fokus ke wilayah ${kecName}`, 'info');
        });
      });
    } else {
      const permPts = datasets.permukimanSummary?.points || [];
      zonesBody.innerHTML =
        permPts.length === 0
          ? `<div style="padding:12px;font-size:12.5px;color:var(--ink-muted);">Belum ada titik survei berkategori Permukiman.</div>`
          : `
        <div class="drawer-stat-box" style="padding:8px 10px;">
          <div style="font-size:11.5px;font-weight:700;color:var(--accent-deep);">Ringkasan Permukiman (${permPts.length} Titik)</div>
          <div class="mono" style="font-size:11.5px;margin-top:2px;">
            Avg <strong>${datasets.permukimanSummary?.avgTemp}°C</strong> · RH ${datasets.permukimanSummary?.avgHum}% · RTH ${datasets.permukimanSummary?.avgVeg}/9
          </div>
        </div>
        ${permPts
          .map(
            (p) => `
          <button type="button" class="road-detail-card js-pop-perm" data-fid="${p.FID}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                ${renderBuildingSymbolSvg(p.BangunanNorm, 18)}
                <div style="min-width:0;text-align:left;">
                  <div style="font-size:12.5px;font-weight:700;color:var(--ink-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(p.Title)}</div>
                  <div style="font-size:10.5px;color:var(--ink-muted);">${escapeHtml(p.kelurahan)} · ${escapeHtml(p.kecamatan)}</div>
                </div>
              </div>
              <strong class="mono" style="font-size:12.5px;color:${getThermalColor(p.Suhu_C)};flex-shrink:0;">${p.Suhu_C}°C</strong>
            </div>
          </button>
        `
          )
          .join('')}
      `;

      zonesBody.querySelectorAll('.js-pop-perm').forEach((btn) => {
        btn.addEventListener('click', () => {
          const fid = Number(btn.dataset.fid);
          store.closePopover();
          if (store.state.mapEngine === '3d') {
            const ptFeat = store.state.datasets?.titik?.features?.find((f) => f.properties.FID === fid);
            if (ptFeat) handleSelectFromAnyEngine('titik', ptFeat.properties, null);
            dioramaCtrl?.flyToPoint(fid);
          } else {
            mapCtrl2D?.focusPoint(fid);
          }
        });
      });
    }
  }

  // =========================================================================
  // DYNAMIC CARTOGRAPHIC LEGEND (SEPARATED BUILDING SYMBOLS + ZONES)
  // =========================================================================
  function renderDynamicLegend() {
    const st = store.state;
    const vis = st.layerVisibility;
    const totalUnsurveyed = st.datasets?.summary?.unsurveyedKelurahanCount ?? 44;

    let html = `<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border-hairline);padding-bottom:6px;">
      <strong style="font-family:var(--font-display);font-size:13.5px;">Legenda Peta (${st.mapEngine.toUpperCase()})</strong>
      <button type="button" class="popover-close" id="btn-close-legend" style="width:22px;height:22px;font-size:13px;" aria-label="Tutup Legenda">×</button>
    </div>`;

    if (vis.titik) {
      const cats = st.datasets?.summary?.bangunanCategories || Object.keys(BANGUNAN_COLORS);
      html += `
        <div class="legend-section">
          <div class="legend-subtitle">Simbol per Jenis Bangunan (${st.filteredPoints.length} titik)</div>
          ${cats
            .map(
              (cat) => `
            <div class="legend-row">
              ${renderBuildingSymbolSvg(cat, 19)}
              <span>${escapeHtml(getBangunanMeta(cat).shortLabel)}</span>
            </div>
          `
            )
            .join('')}
          ${
            st.pointMode === 'icon_category'
              ? `<div style="font-size:10.5px;color:var(--ink-muted);margin-top:2px;">Titik kecil di sudut kanan ikon menunjukkan warna kelas suhu.</div>`
              : ''
          }
        </div>
      `;
    }

    if (vis.kelurahan) {
      let title = 'Zona Panas & UHI (14 Kel.)';
      let swatches = [
        { c: STUDIO_PALETTE.hot, l: 'Zona Panas Tinggi' },
        { c: STUDIO_PALETTE.warm, l: 'Zona Panas Sedang' },
        { c: STUDIO_PALETTE.cool, l: 'Zona Sejuk / RTH' },
      ];
      if (st.kelurahanTheme === 'suhu_avg') {
        title = 'Rata-rata Suhu (°C)';
        swatches = [
          { c: STUDIO_PALETTE.hot, l: '≥ 33.0 °C (Hotspot)' },
          { c: STUDIO_PALETTE.warm, l: '31.5 – 32.9 °C (Hangat)' },
          { c: STUDIO_PALETTE.comfortWarm, l: '30.0 – 31.4 °C (Nyaman)' },
          { c: STUDIO_PALETTE.cool, l: '< 30.0 °C (Sejuk)' },
        ];
      } else if (st.kelurahanTheme === 'thi') {
        title = 'Indeks Kenyamanan (THI)';
        swatches = [
          { c: STUDIO_PALETTE.hot, l: '≥ 29.0 (Sangat Tdk Nyaman)' },
          { c: STUDIO_PALETTE.warm, l: '27.5 – 28.9 (Hangat)' },
          { c: STUDIO_PALETTE.comfortWarm, l: '25.5 – 27.4 (Cukup Nyaman)' },
          { c: STUDIO_PALETTE.cool, l: '< 25.5 (Nyaman / Sejuk)' },
        ];
      } else if (st.kelurahanTheme === 'veg_avg') {
        title = 'Skor Vegetasi / RTH';
        swatches = [
          { c: STUDIO_PALETTE.cool, l: 'RTH Tinggi (≥ 7.0)' },
          { c: '#22C55E', l: 'RTH Cukup (5.0 – 6.9)' },
          { c: STUDIO_PALETTE.comfortWarm, l: 'RTH Sedang (3.0 – 4.9)' },
          { c: STUDIO_PALETTE.warm, l: 'RTH Rendah (< 3.0)' },
        ];
      } else if (st.kelurahanTheme === 'kel_avg') {
        title = 'Kelembapan Relatif (%)';
        swatches = [
          { c: STUDIO_PALETTE.cool, l: '≥ 72% (Lembap Sejuk)' },
          { c: '#0284C7', l: '65% – 71% (Normal)' },
          { c: STUDIO_PALETTE.comfortWarm, l: '58% – 64% (Agak Kering)' },
          { c: STUDIO_PALETTE.warm, l: '< 58% (Kering)' },
        ];
      } else if (st.kelurahanTheme === 'priority_score') {
        title = 'Prioritas Intervensi (MCDA)';
        swatches = [
          { c: STUDIO_PALETTE.hot, l: 'Prioritas Tinggi (≥ 65)' },
          { c: STUDIO_PALETTE.warm, l: 'Prioritas Sedang (40–64)' },
          { c: STUDIO_PALETTE.cool, l: 'Terjaga (< 40)' },
        ];
      }

      html += `
        <div class="legend-section">
          <div class="legend-subtitle">${title}</div>
          ${swatches
            .map((s) => `<div class="legend-row"><span class="legend-swatch" style="background:${s.c};"></span><span>${s.l}</span></div>`)
            .join('')}
          <div class="legend-row"><span class="legend-swatch" style="background:${STUDIO_PALETTE.unsurveyedClay};"></span><span>Belum Disurvei (${totalUnsurveyed} Kel.)</span></div>
        </div>
      `;
    }

    if (st.mapEngine === '3d') {
      html += `
        <div class="legend-section">
          <div class="legend-subtitle">Elemen Diorama 3D</div>
          <div class="legend-row"><span class="legend-swatch" style="background:${STUDIO_PALETTE.riverSiak};"></span><span>Sungai Siak</span></div>
          ${st.showOrnaments ? `<div class="legend-row"><span class="dot" style="background:#10B981;"></span><span>Simbol Kanopi RTH &amp; Gedung</span></div>` : ''}
        </div>
      `;
    } else if (vis.jalan || vis.buffer50m || vis.intersect) {
      html += `<div class="legend-section"><div class="legend-subtitle">Overlay 2D</div>`;
      if (vis.jalan) html += `<div class="legend-row"><span style="width:14px;height:3px;background:#0F172A;display:inline-block;"></span><span>Jaringan Jalan</span></div>`;
      if (vis.buffer50m) html += `<div class="legend-row"><span class="legend-swatch" style="background:rgba(2,132,199,0.28);"></span><span>Buffer Jalan 50m</span></div>`;
      if (vis.intersect) html += `<div class="legend-row"><span class="legend-swatch" style="background:rgba(249,115,22,0.45);"></span><span>Intersect Buffer × Kel.</span></div>`;
      html += `</div>`;
    }

    legendPopover.innerHTML = html;
    legendPopover.querySelector('#btn-close-legend')?.addEventListener('click', () => {
      store.closePopover();
    });
  }

  // =========================================================================
  // FILTER & LAYER CONTROLS (SEPARATED BUILDING CATEGORY CONTROLS)
  // =========================================================================
  function renderFilterAndLayerControls() {
    const datasets = store.state.datasets;
    if (!datasets) return;
    const f = store.state.filters;
    const vis = store.state.layerVisibility;

    const bangunanCounts = countBy(datasets.titik.features, (pt) => pt.properties.BangunanNorm);
    const zonaCounts = countBy(datasets.titik.features, (pt) => pt.properties.zona_panas_kel);
    const tempCatCounts = countBy(datasets.titik.features, (pt) => pt.properties.tempCategory);

    filtersBody.innerHTML = `
      <div class="ctrl-group">
        <div class="ctrl-header"><label class="ctrl-title" for="filter-search">Cari Ruas / Lokasi</label></div>
        <input type="search" id="filter-search" name="map_filter_search" autocomplete="off" class="search-input" value="${escapeHtml(f.search)}" placeholder="Ketik Sudirman, Paus…" />
      </div>

      <div class="ctrl-group">
        <div class="ctrl-header">
          <label class="ctrl-title" for="filter-kelurahan-listbox">Filter Wilayah (${datasets.summary.totalKelurahanCount} Kel.)</label>
          <button type="button" class="ctrl-link-btn" id="btn-clear-kel-listbox">Semua</button>
        </div>
        <select id="filter-kelurahan-listbox" name="map_filter_kelurahan" class="listbox-select" size="5" multiple aria-label="Pilih Kelurahan">
          ${datasets.summary.kelurahanOptions
            .map((opt) => {
              const isSel = (f.selectedKels || []).includes(opt.name);
              return `<option value="${escapeHtml(opt.name)}" ${isSel ? 'selected' : ''}>${escapeHtml(opt.name)} (${opt.pointCount > 0 ? `${opt.pointCount} pt` : '0'})</option>`;
            })
            .join('')}
        </select>
      </div>

      <div class="ctrl-group">
        <div class="ctrl-header"><span class="ctrl-title">Zona Panas Kelurahan</span></div>
        <div class="check-list" id="filter-zona-checks">
          ${['Zona Panas Tinggi', 'Zona Panas Sedang', 'Zona Sejuk']
            .map(
              (z) => `
            <label class="check-item" data-tip-key="zona:${escapeHtml(z)}">
              <span class="check-item-left">
                <input type="checkbox" value="${z}" ${f.selectedZonas.includes(z) ? 'checked' : ''} />
                <span>${z}</span>
              </span>
              <span class="count-pill">${zonaCounts[z] || 0}</span>
            </label>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="ctrl-group">
        <div class="ctrl-header">
          <span class="ctrl-title">Jenis Bangunan / Lahan (Terpisah)</span>
          <button type="button" class="ctrl-link-btn" id="btn-toggle-all-bangunan">Semua</button>
        </div>
        <div class="check-list" id="filter-bangunan-checks">
          ${datasets.summary.bangunanCategories
            .map(
              (cat) => `
            <label class="check-item" data-tip-key="bgn:${escapeHtml(cat)}">
              <span class="check-item-left">
                <input type="checkbox" value="${escapeHtml(cat)}" ${(f.selectedBangunan || []).includes(cat) ? 'checked' : ''} />
                ${renderBuildingSymbolSvg(cat, 19)}
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(getBangunanMeta(cat).shortLabel)}</span>
              </span>
              <span class="count-pill">${bangunanCounts[cat] || 0}</span>
            </label>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="ctrl-group">
        <div class="ctrl-header"><span class="ctrl-title">Kelas Suhu &amp; Ambang Batas</span></div>
        <div class="check-list" id="filter-tempcat-checks">
          ${[
            { key: 'ekstrem', label: 'Panas Ekstrem (≥ 33°C)', col: STUDIO_PALETTE.hot },
            { key: 'panas', label: 'Panas (32–32.9°C)', col: STUDIO_PALETTE.warm },
            { key: 'hangat', label: 'Hangat (30–31.9°C)', col: STUDIO_PALETTE.comfortWarm },
            { key: 'sejuk', label: 'Sejuk (< 30°C)', col: STUDIO_PALETTE.cool },
          ]
            .map(
              (t) => `
            <label class="check-item" data-tip-key="temp:${t.key}">
              <span class="check-item-left">
                <input type="checkbox" value="${t.key}" ${f.selectedTempCats.includes(t.key) ? 'checked' : ''} />
                <span class="dot" style="background:${t.col};"></span>
                <span>${t.label}</span>
              </span>
              <span class="count-pill">${tempCatCounts[t.key] || 0}</span>
            </label>
          `
            )
            .join('')}
        </div>

        <div class="range-row">
          <div class="range-label">
            <label for="filter-min-temp">Suhu Minimum</label>
            <strong class="mono" id="lbl-min-temp">${f.minTemp.toFixed(1)}°C</strong>
          </div>
          <input type="range" id="filter-min-temp" name="min_temp" min="27" max="39" step="0.5" value="${f.minTemp}" />
        </div>

        <div class="range-row">
          <div class="range-label">
            <label for="filter-max-veg">Vegetasi Maksimum</label>
            <strong class="mono" id="lbl-max-veg">${f.maxVeg} / 9</strong>
          </div>
          <input type="range" id="filter-max-veg" name="max_veg" min="0" max="9" step="1" value="${f.maxVeg}" />
        </div>
      </div>
    `;

    layersBody.innerHTML = `
      <div class="ctrl-group">
        <div class="ctrl-header">
          <span class="ctrl-title">Layer Simbol per Jenis Bangunan</span>
          <button type="button" class="ctrl-link-btn" id="btn-layer-all-bangunan">Semua</button>
        </div>
        <div class="check-list" id="layer-bangunan-checks">
          ${datasets.summary.bangunanCategories
            .map(
              (cat) => `
            <label class="check-item" data-tip-key="bgn:${escapeHtml(cat)}">
              <span class="check-item-left">
                <input type="checkbox" value="${escapeHtml(cat)}" ${(f.selectedBangunan || []).includes(cat) ? 'checked' : ''} />
                ${renderBuildingSymbolSvg(cat, 20)}
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(getBangunanMeta(cat).shortLabel)}</span>
              </span>
              <span class="count-pill">${bangunanCounts[cat] || 0}</span>
            </label>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="ctrl-group">
        <div class="ctrl-header"><span class="ctrl-title">Mode Simbol Titik &amp; Choropleth</span></div>
        <select id="style-point-mode" name="point_mode" aria-label="Mode simbol titik" class="select-input" style="margin-bottom:6px;">
          <option value="icon_category" ${store.state.pointMode === 'icon_category' ? 'selected' : ''}>Simbol &amp; Warna Terpisah per Jenis Bangunan</option>
          <option value="icon_thermal" ${store.state.pointMode === 'icon_thermal' ? 'selected' : ''}>Bentuk Jenis Bangunan + Warna Suhu</option>
          <option value="proportional" ${store.state.pointMode === 'proportional' ? 'selected' : ''}>Lingkaran Proporsional Suhu (2D)</option>
        </select>

        <select id="style-kel-theme" name="kelurahan_theme" aria-label="Tema choropleth kelurahan" class="select-input" style="margin-bottom:6px;">
          <option value="zona_panas" ${store.state.kelurahanTheme === 'zona_panas' ? 'selected' : ''}>Zona Panas &amp; Skor UHI</option>
          <option value="suhu_avg" ${store.state.kelurahanTheme === 'suhu_avg' ? 'selected' : ''}>Rata-rata Suhu Survei (°C)</option>
          <option value="thi" ${store.state.kelurahanTheme === 'thi' ? 'selected' : ''}>Indeks Kenyamanan (THI)</option>
          <option value="veg_avg" ${store.state.kelurahanTheme === 'veg_avg' ? 'selected' : ''}>Skor Vegetasi / RTH</option>
          <option value="kel_avg" ${store.state.kelurahanTheme === 'kel_avg' ? 'selected' : ''}>Rata-rata Kelembapan (%)</option>
          <option value="priority_score" ${store.state.kelurahanTheme === 'priority_score' ? 'selected' : ''}>Skor Prioritas Intervensi (MCDA)</option>
        </select>

        <div class="range-row">
          <div class="range-label">
            <label for="style-poly-opacity">Opasitas Poligon 2D</label>
            <strong class="mono" id="lbl-poly-opacity">${Math.round(store.state.opacity * 100)}%</strong>
          </div>
          <input type="range" id="style-poly-opacity" name="poly_opacity" min="15" max="85" value="${Math.round(store.state.opacity * 100)}" />
        </div>

        <label class="check-item" data-tip-key="roadThermal">
          <span class="check-item-left">
            <input type="checkbox" id="style-road-thermal" ${store.state.roadThermalMode ? 'checked' : ''} />
            <span>Warnai Jaringan Jalan per Suhu (2D)</span>
          </span>
        </label>
      </div>

      <div class="ctrl-group">
        <div class="ctrl-header"><label class="ctrl-title" for="basemap-select">Basemap 2D (OpenLayers 10)</label></div>
        <select id="basemap-select" name="basemap" class="select-input">
          <option value="esri_gray" ${store.state.basemap === 'esri_gray' ? 'selected' : ''}>Esri Light Gray Canvas (Studio)</option>
          <option value="osm" ${store.state.basemap === 'osm' ? 'selected' : ''}>OpenStreetMap (Soft Studio)</option>
          <option value="esri_topo" ${store.state.basemap === 'esri_topo' ? 'selected' : ''}>Esri World Topo</option>
          <option value="satellite" ${store.state.basemap === 'satellite' ? 'selected' : ''}>Esri World Imagery (Satelit)</option>
        </select>
      </div>

      <div class="ctrl-group">
        <div class="ctrl-header"><span class="ctrl-title">Layer Data &amp; Atmosfer</span></div>
        <div class="check-list" id="layer-visibility-checks">
          ${[
            ['cityMask', 'Isolasi Wilayah Pekanbaru', 'Mask'],
            ['titik', 'Titik Pengamatan Survei', `${datasets.summary.pointCount} Pt`],
            ['jalan', 'Jaringan Jalan Survei', '30 Ln'],
            ['kelurahan', 'Seluruh Kelurahan Pekanbaru', `${datasets.summary.totalKelurahanCount} Poly`],
            ['spatialJoin', 'Hasil Spatial Join (2D)', '14 Poly'],
            ['buffer50m', 'Buffer Jalan 50m (2D)', 'Buffer'],
            ['intersect', 'Intersect Buffer × Kel. (2D)', '16 Frag'],
            ['areaKelurahan', '5 Zona Makro (2D)', '5 Area'],
          ]
            .map(
              ([k, lbl, pill]) => `
            <label class="check-item" data-tip-key="${k}">
              <span class="check-item-left">
                <input type="checkbox" data-layer="${k}" ${vis[k] ? 'checked' : ''} />
                <span>${lbl}</span>
              </span>
              <span class="count-pill">${pill}</span>
            </label>
          `
            )
            .join('')}
        </div>
        <div class="check-list" style="margin-top:4px;border-top:1px solid var(--border-hairline);padding-top:6px;">
          <label class="check-item" data-tip-key="ornaments">
            <span class="check-item-left">
              <input type="checkbox" id="toggle-3d-ornaments" ${store.state.showOrnaments ? 'checked' : ''} />
              <span>Ornamen Pohon RTH &amp; Gedung 3D</span>
            </span>
          </label>
          <label class="check-item" data-tip-key="clouds">
            <span class="check-item-left">
              <input type="checkbox" id="toggle-3d-clouds" ${store.state.showClouds ? 'checked' : ''} />
              <span>Awan Studio Atmosferik (3D)</span>
            </span>
          </label>
          <label class="check-item" data-tip-key="cursorTrail">
            <span class="check-item-left">
              <input type="checkbox" id="toggle-cursor-trail" ${store.state.showCursorTrail ? 'checked' : ''} />
              <span>Jejak Bintang Kursor</span>
            </span>
          </label>
        </div>
      </div>
    `;

    bindFilterEvents();
    bindLayerEvents();
    renderZonesPopoverBody();
  }

  function syncBangunanCheckboxesAcrossPanels(selectedList) {
    const set = new Set(selectedList || []);
    filtersBody.querySelectorAll('#filter-bangunan-checks input').forEach((i) => {
      i.checked = set.has(i.value);
    });
    layersBody.querySelectorAll('#layer-bangunan-checks input').forEach((i) => {
      i.checked = set.has(i.value);
    });
  }

  function syncFiltersFromDom() {
    const search = (filtersBody.querySelector('#filter-search')?.value || '').trim();
    const kelSelect = filtersBody.querySelector('#filter-kelurahan-listbox');
    const selectedKels = Array.from(kelSelect?.selectedOptions || []).map((o) => o.value);
    const selectedZonas = Array.from(filtersBody.querySelectorAll('#filter-zona-checks input:checked')).map((i) => i.value);
    const selectedBangunan = Array.from(filtersBody.querySelectorAll('#filter-bangunan-checks input:checked')).map((i) => i.value);
    const selectedTempCats = Array.from(filtersBody.querySelectorAll('#filter-tempcat-checks input:checked')).map((i) => i.value);
    const minTemp = Number(filtersBody.querySelector('#filter-min-temp')?.value || 27);
    const maxVeg = Number(filtersBody.querySelector('#filter-max-veg')?.value || 9);

    const lblMin = filtersBody.querySelector('#lbl-min-temp');
    const lblVeg = filtersBody.querySelector('#lbl-max-veg');
    if (lblMin) lblMin.textContent = `${minTemp.toFixed(1)}°C`;
    if (lblVeg) lblVeg.textContent = `${maxVeg} / 9`;

    syncBangunanCheckboxesAcrossPanels(selectedBangunan);

    store.updateFilters({
      search,
      selectedKels,
      selectedZonas,
      selectedBangunan,
      selectedTempCats,
      minTemp,
      maxVeg,
    });

    if (selectedKels.length === 1) {
      mapCtrl2D?.focusKelurahan(selectedKels[0]);
      if (store.state.mapEngine === '3d') dioramaCtrl?.flyToKelurahan(selectedKels[0]);
    } else if (selectedKels.length === 0) {
      mapCtrl2D?.focusKelurahan(null);
    }
  }

  function bindFilterEvents() {
    filtersBody.querySelector('#filter-search')?.addEventListener('input', syncFiltersFromDom);
    filtersBody.querySelector('#filter-kelurahan-listbox')?.addEventListener('change', syncFiltersFromDom);
    filtersBody.querySelectorAll('input[type="checkbox"]').forEach((el) => {
      el.addEventListener('change', syncFiltersFromDom);
    });
    filtersBody.querySelectorAll('input[type="range"]').forEach((el) => {
      el.addEventListener('input', syncFiltersFromDom);
    });

    filtersBody.querySelector('#btn-clear-kel-listbox')?.addEventListener('click', () => {
      const sel = filtersBody.querySelector('#filter-kelurahan-listbox');
      Array.from(sel.options).forEach((o) => {
        o.selected = false;
      });
      syncFiltersFromDom();
    });

    filtersBody.querySelector('#btn-toggle-all-bangunan')?.addEventListener('click', () => {
      const checks = Array.from(filtersBody.querySelectorAll('#filter-bangunan-checks input'));
      const allChecked = checks.every((c) => c.checked);
      checks.forEach((c) => {
        c.checked = !allChecked;
      });
      syncFiltersFromDom();
    });
  }

  function bindLayerEvents() {
    layersBody.querySelectorAll('#layer-bangunan-checks input').forEach((chk) => {
      chk.addEventListener('change', () => {
        const selectedBangunan = Array.from(layersBody.querySelectorAll('#layer-bangunan-checks input:checked')).map((i) => i.value);
        syncBangunanCheckboxesAcrossPanels(selectedBangunan);
        store.updateFilters({ selectedBangunan });
      });
    });

    layersBody.querySelector('#btn-layer-all-bangunan')?.addEventListener('click', () => {
      const checks = Array.from(layersBody.querySelectorAll('#layer-bangunan-checks input'));
      const allChecked = checks.every((c) => c.checked);
      const next = allChecked ? [] : checks.map((c) => c.value);
      syncBangunanCheckboxesAcrossPanels(next);
      store.updateFilters({ selectedBangunan: next });
    });

    layersBody.querySelector('#toggle-3d-ornaments')?.addEventListener('change', (e) => {
      store.state.showOrnaments = e.target.checked;
      dioramaCtrl?.setLayerVisibility('ornaments', e.target.checked);
      renderDynamicLegend();
    });

    layersBody.querySelector('#toggle-3d-clouds')?.addEventListener('change', (e) => {
      store.state.showClouds = e.target.checked;
      dioramaCtrl?.setLayerVisibility('clouds', e.target.checked);
    });

    layersBody.querySelector('#toggle-cursor-trail')?.addEventListener('change', (e) => {
      store.state.showCursorTrail = e.target.checked;
      cursorCtrl.setTrailEnabled(e.target.checked);
    });

    layersBody.querySelector('#basemap-select')?.addEventListener('change', (e) => {
      store.state.basemap = e.target.value;
      mapCtrl2D?.setBasemap(e.target.value);
    });

    layersBody.querySelectorAll('#layer-visibility-checks input').forEach((chk) => {
      chk.addEventListener('change', () => {
        store.setLayerVisible(chk.dataset.layer, chk.checked);
        mapCtrl2D?.setLayerVisible(chk.dataset.layer, chk.checked);
        dioramaCtrl?.setLayerVisibility(chk.dataset.layer, chk.checked);
        renderDynamicLegend();
      });
    });

    layersBody.querySelector('#style-kel-theme')?.addEventListener('change', (e) => {
      store.setKelurahanTheme(e.target.value);
    });

    layersBody.querySelector('#style-point-mode')?.addEventListener('change', (e) => {
      store.state.pointMode = e.target.value;
      mapCtrl2D?.setStyleOption('pointMode', e.target.value);
      dioramaCtrl?.setPointMode(e.target.value);
      renderDynamicLegend();
    });

    layersBody.querySelector('#style-poly-opacity')?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      store.state.opacity = val / 100;
      const lbl = layersBody.querySelector('#lbl-poly-opacity');
      if (lbl) lbl.textContent = `${val}%`;
      mapCtrl2D?.setStyleOption('opacity', val / 100);
    });

    layersBody.querySelector('#style-road-thermal')?.addEventListener('change', (e) => {
      store.state.roadThermalMode = e.target.checked;
      mapCtrl2D?.setStyleOption('roadThermalMode', e.target.checked);
      renderDynamicLegend();
    });
  }

  function handleSelectFromAnyEngine(layerKey, props, anchorCoord = null, opts = {}) {
    if (!layerKey || !props) {
      store.clearSelection();
      mapCtrl2D?.closePopup();
      mapCtrl2D?.setHighlightedPoints([]);
      mapCtrl2D?.setSelectedRoad(null, null);
      mapCtrl2D?.focusKelurahan(null);
      return;
    }

    if (layerKey === 'titik') {
      store.setSelection({
        layerKey: 'titik',
        props,
        anchorCoord,
        kelurahanName: props.kelurahan,
        fid: props.FID,
        drawerOpen: true,
      });
      mapCtrl2D?.setSelectedRoad(null, null);
      mapCtrl2D?.setHighlightedPoints([props.FID]);
      if (anchorCoord && store.state.mapEngine === '2d') {
        mapCtrl2D?.setPopupContent(formatFeaturePopupHtml('titik', props, store.state.datasets.summary), anchorCoord);
      }
      return;
    }

    if (layerKey === 'jalan') {
      const roadInfo = findPointsForRoad(
        props,
        store.state.datasets.titik,
        store.state.datasets.jalan?.features || []
      );
      store.setSelection({
        layerKey: 'jalan',
        props,
        anchorCoord,
        kelurahanName: roadInfo.kelurahans[0] || null,
        fid: null,
        drawerOpen: true,
      });
      mapCtrl2D?.focusKelurahan(null);
      mapCtrl2D?.setSelectedRoad(props.FID, props.name || null);
      mapCtrl2D?.setHighlightedPoints(roadInfo.fids);
      if (anchorCoord && store.state.mapEngine === '2d') {
        mapCtrl2D?.setPopupContent(
          formatFeaturePopupHtml('jalan', props, store.state.datasets.summary, roadInfo),
          anchorCoord
        );
      }
      return;
    }

    if (layerKey === 'kelurahan') {
      const kelFeat = store.state.datasets.kelurahan.features.find((f) => f.properties.kelurahan === props.kelurahan);
      const sq = runSpatialQueryByKelurahan(store.state.datasets.titik, kelFeat);
      const fids = sq.points.map((pt) => pt.properties.FID);
      const roadsInKel = sq.points.map((pt) => pt.properties).sort((a, b) => Number(b.Suhu_C) - Number(a.Suhu_C));

      store.setSelection({
        layerKey: 'kelurahan',
        props,
        anchorCoord,
        kelurahanName: props.kelurahan,
        fid: null,
        drawerOpen: true,
      });
      mapCtrl2D?.setSelectedRoad(null, null);
      mapCtrl2D?.setHighlightedPoints(fids);
      mapCtrl2D?.focusKelurahan(props.kelurahan);
      if (store.state.mapEngine === '2d' && (anchorCoord || opts.openKelPopupIn2D)) {
        const pos = anchorCoord || mapCtrl2D?.getKelurahanCenterCoord(props.kelurahan);
        if (pos) {
          mapCtrl2D?.setPopupContent(
            formatFeaturePopupHtml('kelurahan', props, store.state.datasets.summary, roadsInKel),
            pos
          );
        }
      } else {
        mapCtrl2D?.closePopup();
      }
      return;
    }

    mapCtrl2D?.setSelectedRoad(null, null);
    store.setSelection({
      layerKey,
      props,
      anchorCoord,
      kelurahanName: props.kelurahan || null,
      fid: null,
      drawerOpen: true,
    });
    if (anchorCoord && store.state.mapEngine === '2d') {
      mapCtrl2D?.setPopupContent(formatFeaturePopupHtml(layerKey, props, store.state.datasets.summary), anchorCoord);
    } else {
      mapCtrl2D?.closePopup();
    }
  }

  function ensureEnginesReady() {
    if (!initialized && store.state.datasets) {
      initialized = true;
      renderFilterAndLayerControls();

      mapCtrl2D = new MapController({
        targetId: 'ol-map',
        scaleTargetId: 'ol-scaleline-host',
        popupIds: {
          container: 'ol-popup',
          content: 'ol-popup-content',
          closer: 'ol-popup-closer',
        },
        onFeatureSelect: (lk, pr, anchor) => handleSelectFromAnyEngine(lk, pr, anchor),
        onHoverFeature: (lk, pr) => renderHoverText(lk, pr),
        onCoordMove: (lonLat, zoom) => {
          if (store.state.mapEngine !== '2d' || !coordBarEl) return;
          coordBarEl.textContent = `${lonLat[0].toFixed(4)}° E, ${lonLat[1].toFixed(4)}° N · Zoom ${zoom.toFixed(1)} · EPSG:3857`;
        },
        onCoordPick: (lonLat) => {
          pickBannerEl?.classList.remove('is-visible');
          hoverReadoutEl?.classList.remove('is-visible');
          onCoordPickForAdmin?.(lonLat);
        },
        onViewRotate: (deg) => {
          if (store.state.mapEngine === '2d' && needleSvgEl) {
            needleSvgEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
          }
        },
        onCursorStateChange: (nextState) => {
          if (store.state.mapEngine === '2d') {
            cursorCtrl.setCursorState(nextState);
          }
        },
      });
      mapCtrl2D.init(store.state.datasets, store.state.priorityRanked, store.state);

      dioramaCtrl = new Diorama3DMap({
        container: threeStageEl,
        tooltipEl: threeTooltipEl,
        storyMode: false,
        onFeatureSelect: (lk, pr) => handleSelectFromAnyEngine(lk, pr, null),
        onHoverFeature: (lk, pr) => renderHoverText(lk, pr),
        onCoordMove: (lonLat, camDist) => {
          if (store.state.mapEngine !== '3d' || !coordBarEl) return;
          coordBarEl.textContent = `${lonLat[0].toFixed(4)}° E, ${lonLat[1].toFixed(4)}° N · Cam ${camDist.toFixed(0)}u · Local 3D`;
        },
        onAzimuthChange: (deg) => {
          if (store.state.mapEngine === '3d' && needleSvgEl) {
            needleSvgEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
          }
        },
        onCursorStateChange: (nextState) => {
          if (store.state.mapEngine === '3d') {
            cursorCtrl.setCursorState(nextState);
          }
        },
      });

      const ok = dioramaCtrl.init(store.state.datasets, store.state.priorityRanked, store.state);
      if (!ok) {
        store.state.webglSupported = false;
        dioramaCtrl = null;
        store.setMapEngine('2d');
        showToast('WebGL tidak tersedia — dialihkan otomatis ke mode 2D OpenLayers 10.', 'warn');
      } else {
        dioramaCtrl.applyFilteredPoints(store.state.filteredPoints);
      }

      mapCtrl2D.applyFilteredPoints(store.state.filteredPoints);
      const totalPts = store.state.datasets?.summary?.pointCount || 0;
      const curPts = store.state.filteredPoints.length;
      const ratioBadge = container.querySelector('#badge-filter-ratio');
      const countLbl = container.querySelector('#filter-count-label');
      if (ratioBadge) ratioBadge.textContent = `${curPts}/${totalPts}`;
      if (countLbl) countLbl.textContent = `Menampilkan ${curPts} dari ${totalPts} titik`;
      syncEngineUI();
      renderDynamicLegend();
    }
  }

  const scaleHostEl = container.querySelector('#ol-scaleline-host');

  function syncEngineUI() {
    hideHoverReadout();
    const is3D = store.state.mapEngine === '3d' && store.state.webglSupported;
    if (is3D && mapCtrl2D?.interactionMode === 'pick_coord') {
      exitPickCoordMode(false);
    }
    threeStageEl.classList.toggle('is-hidden', !is3D);
    olStageEl.classList.toggle('is-hidden', is3D);
    scaleHostEl?.classList.toggle('is-hidden', is3D);

    const btn3d = container.querySelector('#btn-mode-3d');
    const btn2d = container.querySelector('#btn-mode-2d');
    btn3d?.classList.toggle('is-active', is3D);
    btn3d?.setAttribute('aria-pressed', is3D ? 'true' : 'false');
    btn2d?.classList.toggle('is-active', !is3D);
    btn2d?.setAttribute('aria-pressed', !is3D ? 'true' : 'false');

    if (store.state.activeView === 'map') {
      cursorCtrl.setActive(true);
      if (is3D) {
        dioramaCtrl?.handleResize();
        dioramaCtrl?.start();
        if (coordBarEl) {
          coordBarEl.textContent = '101.4520° E, 0.5320° N · Local 3D';
        }
      } else {
        dioramaCtrl?.pause();
        mapCtrl2D?.updateSize();
        const olView = mapCtrl2D?.map?.getView();
        if (olView && coordBarEl) {
          const zoom = olView.getZoom() || 12;
          coordBarEl.textContent = `101.4520° E, 0.5320° N · Zoom ${zoom.toFixed(1)} · EPSG:3857`;
        }
      }
    } else {
      if (mapCtrl2D?.interactionMode === 'pick_coord') {
        exitPickCoordMode(false);
      }
      cursorCtrl.setActive(false);
      dioramaCtrl?.pause();
    }
    renderDynamicLegend();
  }

  // Bind Popover Auto-Collapse Buttons
  const btnFilters = container.querySelector('#btn-open-filters');
  const btnLayers = container.querySelector('#btn-open-layers');
  const btnZones = container.querySelector('#btn-open-zones');
  const btnLegend = container.querySelector('#btn-open-legend');

  btnFilters?.addEventListener('click', () => store.setOpenPopover('filters'));
  btnLayers?.addEventListener('click', () => store.setOpenPopover('layers'));
  btnZones?.addEventListener('click', () => store.setOpenPopover('zones'));
  btnLegend?.addEventListener('click', () => store.setOpenPopover('legend'));

  container.querySelectorAll('[data-zonetab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeZoneTab = btn.dataset.zonetab;
      container.querySelectorAll('[data-zonetab]').forEach((b) => {
        const isAct = b === btn;
        b.classList.toggle('is-active', isAct);
        b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      });
      renderZonesPopoverBody();
    });
  });

  // Escape key handler for pick_coord, popovers, and drawer/popup
  const popoverTriggerMap = {
    filters: btnFilters,
    layers: btnLayers,
    zones: btnZones,
    legend: btnLegend,
  };
  document.addEventListener('keydown', (e) => {
    if (store.state.activeView !== 'map') return;
    if (lightboxState && lightboxEl && !lightboxEl.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePhotoLightbox();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        lightboxState.idx -= 1;
        renderLightboxSlide();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        lightboxState.idx += 1;
        renderLightboxSlide();
        return;
      }
    }
    if (e.key !== 'Escape') return;
    if (mapCtrl2D?.interactionMode === 'pick_coord') {
      e.preventDefault();
      exitPickCoordMode(true);
      return;
    }
    if (store.state.openPopover) {
      e.preventDefault();
      const trigger = popoverTriggerMap[store.state.openPopover];
      store.closePopover();
      trigger?.focus();
      return;
    }
    if (store.state.selection?.drawerOpen) {
      e.preventDefault();
      mapCtrl2D?.closePopup();
      store.setSelection({ drawerOpen: false });
    }
  });

  container.querySelectorAll('[data-close-popover]').forEach((btn) => {
    btn.addEventListener('click', () => store.closePopover());
  });

  container.querySelector('#btn-reset-filters')?.addEventListener('click', () => {
    store.resetFilters();
    renderFilterAndLayerControls();
    mapCtrl2D?.resetExtent();
    dioramaCtrl?.resetOverview();
  });

  // Top-Right Compass, Reset, Zoom
  container.querySelector('#btn-north-compass')?.addEventListener('click', () => {
    if (store.state.mapEngine === '3d') dioramaCtrl?.alignNorth();
    else mapCtrl2D?.alignNorth();
  });

  container.querySelector('#btn-reset-extent')?.addEventListener('click', () => {
    if (store.state.mapEngine === '3d') dioramaCtrl?.resetOverview();
    else mapCtrl2D?.resetExtent();
  });

  container.querySelector('#btn-zoom-in')?.addEventListener('click', () => {
    if (store.state.mapEngine === '3d') dioramaCtrl?.zoomStep(1);
    else mapCtrl2D?.zoomStep(1);
  });

  container.querySelector('#btn-zoom-out')?.addEventListener('click', () => {
    if (store.state.mapEngine === '3d') dioramaCtrl?.zoomStep(-1);
    else mapCtrl2D?.zoomStep(-1);
  });

  // Bottom Dock Engine Switcher
  container.querySelectorAll('[data-engine]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.engine === '3d' && !store.state.webglSupported) {
        showToast('Perangkat/browser tidak mendukung WebGL 3D.', 'warn');
        return;
      }
      store.setMapEngine(btn.dataset.engine);
    });
  });

  // Bottom Dock Quick Metric Switcher
  container.querySelectorAll('[data-metric]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setKelurahanTheme(btn.dataset.metric);
    });
  });

  function hideLayerTooltip() {
    layerTooltipEl?.classList.remove('is-visible');
  }

  function showCheckboxTooltipForItem(itemEl, hostPopoverEl) {
    if (!layerTooltipEl || !itemEl || !hostPopoverEl) return;
    const key = itemEl.dataset.tipKey;
    const info = getCheckboxTooltip(key);
    if (!info) {
      hideLayerTooltip();
      return;
    }

    layerTooltipEl.innerHTML = `
      <div class="layer-tip-head">
        <strong>${escapeHtml(info.title)}</strong>
        <span class="layer-tip-scope">${escapeHtml(info.scope)}</span>
      </div>
      <p class="layer-tip-desc">${escapeHtml(info.desc)}</p>
    `;
    layerTooltipEl.classList.add('is-visible');

    const popRect = hostPopoverEl.getBoundingClientRect();
    const itemRect = itemEl.getBoundingClientRect();
    const tipWidth = layerTooltipEl.offsetWidth || 268;
    const tipHeight = layerTooltipEl.offsetHeight || 86;

    let left = popRect.right + 12;
    let top = itemRect.top + itemRect.height / 2 - tipHeight / 2;

    if (left + tipWidth > window.innerWidth - 14) {
      left = Math.max(14, popRect.left);
      top = Math.max(82, itemRect.top - tipHeight - 10);
      layerTooltipEl.classList.add('is-above');
    } else {
      layerTooltipEl.classList.remove('is-above');
      top = Math.min(window.innerHeight - tipHeight - 16, Math.max(82, top));
    }

    layerTooltipEl.style.left = `${Math.round(left)}px`;
    layerTooltipEl.style.top = `${Math.round(top)}px`;
  }

  function attachCheckboxTooltips(popoverEl) {
    if (!popoverEl) return;
    popoverEl.addEventListener('pointerover', (e) => {
      const item = e.target.closest?.('[data-tip-key]');
      if (item && popoverEl.contains(item)) {
        showCheckboxTooltipForItem(item, popoverEl);
      }
    });

    popoverEl.addEventListener('pointerout', (e) => {
      const leavingItem = e.target.closest?.('[data-tip-key]');
      if (!leavingItem) return;
      const nextItem = e.relatedTarget?.closest?.('[data-tip-key]');
      if (nextItem !== leavingItem) {
        if (nextItem && popoverEl.contains(nextItem)) {
          showCheckboxTooltipForItem(nextItem, popoverEl);
        } else {
          hideLayerTooltip();
        }
      }
    });

    popoverEl.addEventListener('pointerleave', hideLayerTooltip);
    popoverEl.addEventListener('scroll', hideLayerTooltip);

    popoverEl.addEventListener('focusin', (e) => {
      const item = e.target.closest?.('[data-tip-key]');
      if (item && popoverEl.contains(item)) {
        showCheckboxTooltipForItem(item, popoverEl);
      } else {
        hideLayerTooltip();
      }
    });

    popoverEl.addEventListener('focusout', (e) => {
      const next = e.relatedTarget?.closest?.('[data-tip-key]');
      if (!next || !popoverEl.contains(next)) {
        hideLayerTooltip();
      }
    });
  }

  attachCheckboxTooltips(filtersPopover);
  attachCheckboxTooltips(layersPopover);

  // Store Subscriptions
  store.subscribe((st, eventType) => {
    if (eventType === 'popover') {
      const open = st.openPopover;
      if (open !== 'layers' && open !== 'filters') hideLayerTooltip();
      topLeftClusterEl?.classList.toggle('has-popover-open', open === 'filters' || open === 'layers' || open === 'zones');
      bottomRightClusterEl?.classList.toggle('has-popover-open', open === 'legend');
      filtersPopover.classList.toggle('is-open', open === 'filters');
      layersPopover.classList.toggle('is-open', open === 'layers');
      zonesPopover.classList.toggle('is-open', open === 'zones');
      legendPopover.classList.toggle('is-open', open === 'legend');
      btnFilters?.classList.toggle('is-active', open === 'filters');
      btnFilters?.setAttribute('aria-expanded', open === 'filters' ? 'true' : 'false');
      btnLayers?.classList.toggle('is-active', open === 'layers');
      btnLayers?.setAttribute('aria-expanded', open === 'layers' ? 'true' : 'false');
      btnZones?.classList.toggle('is-active', open === 'zones');
      btnZones?.setAttribute('aria-expanded', open === 'zones' ? 'true' : 'false');
      btnLegend?.classList.toggle('is-active', open === 'legend');
      btnLegend?.setAttribute('aria-expanded', open === 'legend' ? 'true' : 'false');
    }

    if (eventType === 'engine' || eventType === 'view') {
      if (st.activeView === 'map') {
        requestAnimationFrame(() => {
          ensureEnginesReady();
          syncEngineUI();
        });
      } else {
        if (mapCtrl2D?.interactionMode === 'pick_coord') {
          exitPickCoordMode(false);
        }
        cursorCtrl.setActive(false);
        dioramaCtrl?.pause();
      }
    }

    if (eventType === 'metric') {
      const theme = st.kelurahanTheme;
      container.querySelectorAll('[data-metric]').forEach((b) => {
        const isAct = b.dataset.metric === theme;
        b.classList.toggle('is-active', isAct);
        b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      });
      const sel = layersBody.querySelector('#style-kel-theme');
      if (sel && sel.value !== theme) sel.value = theme;

      dioramaCtrl?.setMetric(theme);
      mapCtrl2D?.setStyleOption('kelurahanTheme', theme);
      renderDynamicLegend();
    }

    if (eventType === 'filters') {
      const total = st.datasets?.summary?.pointCount || 0;
      const cur = st.filteredPoints.length;
      const ratioBadge = container.querySelector('#badge-filter-ratio');
      const countLbl = container.querySelector('#filter-count-label');
      if (ratioBadge) ratioBadge.textContent = `${cur}/${total}`;
      if (countLbl) countLbl.textContent = `Menampilkan ${cur} dari ${total} titik`;

      dioramaCtrl?.applyFilteredPoints(st.filteredPoints);
      mapCtrl2D?.applyFilteredPoints(st.filteredPoints);
      renderDynamicLegend();
    }

    if (eventType === 'selection') {
      renderDrawer();
    }

    if (eventType === 'priority') {
      dioramaCtrl?.setPriorityList(st.priorityRanked);
      mapCtrl2D?.setPriorityList(st.priorityRanked);
    }

    if (eventType === 'datasets') {
      if (initialized) {
        mapCtrl2D?.reloadData(st.datasets, st.priorityRanked);
        dioramaCtrl?.reloadData(st.datasets, st.priorityRanked);
        renderFilterAndLayerControls();
        store.recomputeFilteredPoints(true);
        renderDrawer();
      }
    }
  });

  return {
    activatePickCoordMode() {
      ensureEnginesReady();
      store.closePopover();
      store.setMapEngine('2d');
      mapCtrl2D?.setInteractionMode('pick_coord');
      hoverReadoutEl?.classList.remove('is-visible');
      pickBannerEl?.classList.add('is-visible');
      showToast('Klik lokasi pada peta Pekanbaru untuk mengisi koordinat Admin.', 'info');
    },

    flyToKelurahan(kelName, forceTheme = null) {
      ensureEnginesReady();
      store.closePopover();
      if (forceTheme) store.setKelurahanTheme(forceTheme);
      if (!kelName) return;
      if (store.state.mapEngine === '2d') mapCtrl2D?.updateSize();
      const feat = store.state.datasets?.kelurahan?.features?.find((f) => f.properties.kelurahan === kelName);
      if (feat) {
        const anchorCoord = mapCtrl2D?.getKelurahanCenterCoord(kelName) || null;
        handleSelectFromAnyEngine('kelurahan', feat.properties, anchorCoord, { openKelPopupIn2D: true });
      }
      if (store.state.mapEngine === '3d') {
        dioramaCtrl?.flyToKelurahan(kelName);
      }
    },

    clearKelurahanSearch() {
      store.clearSelection();
      mapCtrl2D?.closePopup();
      mapCtrl2D?.setHighlightedPoints([]);
      mapCtrl2D?.setSelectedRoad(null, null);
      mapCtrl2D?.focusKelurahan(null);
      if (store.state.mapEngine === '3d') dioramaCtrl?.resetOverview();
      else mapCtrl2D?.resetExtent();
    },

    flyToKecamatan(kecName) {
      ensureEnginesReady();
      if (!kecName) return;
      if (store.state.mapEngine === '3d') {
        dioramaCtrl?.flyToKecamatan(kecName);
      } else {
        mapCtrl2D?.updateSize();
        mapCtrl2D?.focusKecamatan(kecName);
      }
      showToast(`Menampilkan cakupan wilayah ${kecName}`, 'info');
    },

    flyToPoint(fid) {
      ensureEnginesReady();
      if (store.state.mapEngine === '3d') {
        const feat = store.state.datasets?.titik?.features?.find((f) => f.properties.FID === fid);
        if (feat) handleSelectFromAnyEngine('titik', feat.properties, null);
        dioramaCtrl?.flyToPoint(fid);
      } else {
        mapCtrl2D?.updateSize();
        mapCtrl2D?.focusPoint(fid);
      }
    },
  };
}
