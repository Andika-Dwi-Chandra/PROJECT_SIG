import {
  BANGUNAN_COLORS,
  STUDIO_PALETTE,
  computeTHI,
  getKelurahanVisualState,
  getTHICategoryLabel,
  getThermalColor,
} from '../design-system/cartography.js';
import { runSpatialQueryByKelurahan } from '../analysis/spatialAnalysis.js';
import { getTempCategoryLabel } from '../services/dataService.js';
import { escapeHtml } from '../utils/html.js';
import { Diorama3DMap } from './three/diorama3d.js';
import { MapController } from './map2d/mapController.js';
import { showToast } from './glass-ui/toast.js';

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

  return 'Gunakan perbandingan layer Buffer 50m dan Intersect untuk perencanaan mitigasi koridor.';
}

export function formatFeaturePopupHtml(layerKey, p, summary) {
  if (layerKey === 'titik') {
    const temp = Number(p.Suhu_C);
    const delta = (temp - summary.avgTemp).toFixed(1);
    const deltaStr = Number(delta) >= 0 ? `+${delta}°C di atas rata-rata` : `${delta}°C di bawah rata-rata`;
    const humText = p.Kelembapan > 0 ? `${p.Kelembapan}%` : 'Tdk tercatat';
    const thiVal = p.THI != null ? p.THI : computeTHI(temp, p.Kelembapan);
    return `
      <div style="font-size:10.5px;font-weight:700;color:var(--accent-deep);text-transform:uppercase;">TITIK #${p.FID} · ${escapeHtml(p.kelurahan)}</div>
      <div style="font-family:var(--font-display);font-size:14.5px;font-weight:700;margin:2px 0 8px;">${escapeHtml(p.Title)}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">
        <div class="drawer-stat-box" style="padding:6px 8px;">
          <div class="drawer-stat-lbl">Suhu</div>
          <div class="mono" style="font-size:14px;font-weight:700;color:${getThermalColor(temp)};">${temp}°C</div>
        </div>
        <div class="drawer-stat-box" style="padding:6px 8px;">
          <div class="drawer-stat-lbl">RH / THI</div>
          <div class="mono" style="font-size:12.5px;font-weight:700;">${humText} · ${thiVal != null ? `${thiVal}` : 'N/A'}</div>
        </div>
      </div>
      <div style="font-size:11.5px;color:var(--ink-secondary);">${escapeHtml(getTempCategoryLabel(temp))} (${deltaStr})</div>
    `;
  }

  if (layerKey === 'kelurahan' || layerKey === 'spatialJoin') {
    if (layerKey === 'kelurahan' && !p.has_survey) {
      return `
        <div style="font-size:10.5px;font-weight:700;color:var(--ink-muted);">${escapeHtml(p.kecamatan)}</div>
        <div style="font-family:var(--font-display);font-size:14.5px;font-weight:700;margin:2px 0 6px;">${escapeHtml(p.kelurahan)}</div>
        <div style="font-size:12px;color:var(--ink-secondary);">Belum disurvei (0 titik) · Luas ${Number(p.luas_ha || 0).toFixed(1)} ha</div>
      `;
    }
    return `
      <div style="font-size:10.5px;font-weight:700;color:var(--accent-deep);">${escapeHtml(p.kecamatan)}</div>
      <div style="font-family:var(--font-display);font-size:14.5px;font-weight:700;margin:2px 0 6px;">${escapeHtml(p.kelurahan)}</div>
      <div class="mono" style="font-size:12.5px;">Avg <strong>${Number(p.suhu_avg).toFixed(1)}°C</strong> · Veg ${Number(p.veg_avg).toFixed(1)}/9 · UHI ${p.skor_uhi}</div>
    `;
  }

  return `
    <div style="font-family:var(--font-display);font-size:14px;font-weight:700;">${escapeHtml(p.kelurahan || p.name || p.nama_area || 'Fitur Spasial')}</div>
    <div style="font-size:12px;color:var(--ink-secondary);margin-top:4px;">Lihat rincian lengkap pada panel kanan.</div>
  `;
}

export function createMapWorkbench(container, store, { onCoordPickForAdmin }) {
  container.innerHTML = `
    <div class="map-stage-full" id="map-stage-full">
      <!-- Engine 1: Three.js 3D Diorama -->
      <div id="three-diorama-stage" class="engine-canvas-slot"></div>
      <div id="three-tooltip" class="three-tooltip"></div>

      <!-- Engine 2: OpenLayers 10 2D Cartography -->
      <div id="ol-map" class="engine-canvas-slot is-hidden"></div>

      <!-- Top-Left Pill Triggers & Auto-Collapse Popover -->
      <div class="hud-cluster-topleft">
        <div class="hud-pill-row">
          <button type="button" class="glass-pill-btn" id="btn-open-filters">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2 3.5h12l-4.5 5v4l-3 1.5V8.5L2 3.5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
            </svg>
            <span>Filter Data</span>
            <span class="pill-counter-badge" id="badge-filter-ratio">30/30</span>
          </button>

          <button type="button" class="glass-pill-btn" id="btn-open-layers">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <polygon points="8,2 14,5.5 8,9 2,5.5" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
              <polyline points="2,8.5 8,12 14,8.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
              <polyline points="2,11.5 8,15 14,11.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span>Layer &amp; Gaya</span>
          </button>
        </div>

        <div id="popover-filters" class="glass-surface-strong hud-popover-card" role="dialog" aria-label="Panel Filter Data">
          <div class="popover-head">
            <div>
              <div class="popover-title">Filter Data Spasial</div>
              <div class="mono" style="font-size:11.5px;color:var(--accent-deep);" id="filter-count-label">Menampilkan 30 dari 30 titik</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="ctrl-link-btn" id="btn-reset-filters">Reset Filter</button>
              <button type="button" class="popover-close" data-close-popover aria-label="Tutup">×</button>
            </div>
          </div>
          <div id="panel-filters-body" style="display:flex;flex-direction:column;gap:12px;"></div>
        </div>

        <div id="popover-layers" class="glass-surface-strong hud-popover-card" role="dialog" aria-label="Panel Layer & Gaya">
          <div class="popover-head">
            <div>
              <div class="popover-title">Layer &amp; Gaya Visual</div>
              <div style="font-size:11.5px;color:var(--ink-muted);">Sinkronisasi 3D Diorama &amp; OpenLayers</div>
            </div>
            <button type="button" class="popover-close" data-close-popover aria-label="Tutup">×</button>
          </div>
          <div id="panel-layers-body" style="display:flex;flex-direction:column;gap:12px;"></div>
        </div>
      </div>

      <!-- Center-Top Live Hover Readout -->
      <div id="map-hover-readout" class="hud-hover-banner">
        Arahkan kursor ke blok kelurahan atau klik pin titik survei
      </div>

      <!-- Top-Right Cartographic HUD: North Compass, Reset Extent, Zoom Pill -->
      <div class="hud-cluster-topright">
        <button type="button" class="compass-btn" id="btn-north-compass" title="Arah Utara Sejati — Klik untuk sejajarkan ke Utara" aria-label="Kompas Utara">
          <svg class="compass-needle" id="compass-needle-svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10.5" stroke="rgba(15,23,42,0.16)" stroke-width="1"/>
            <polygon points="12,3 14.8,12 12,10.5 9.2,12" fill="#EF4444"/>
            <polygon points="12,21 14.8,12 12,13.5 9.2,12" fill="#64748B"/>
            <circle cx="12" cy="12" r="1.4" fill="#0F172A"/>
          </svg>
        </button>

        <button type="button" class="glass-pill-btn" id="btn-reset-extent" title="Kembali ke cakupan penuh 14 kelurahan Pekanbaru">
          Reset Cakupan
        </button>

        <div class="zoom-glass-pill" aria-label="Kontrol Zoom">
          <button type="button" id="btn-zoom-in" title="Perbesar" aria-label="Perbesar">+</button>
          <button type="button" id="btn-zoom-out" title="Perkecil" aria-label="Perkecil">−</button>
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
          <button type="button" class="dock-seg-btn is-active" data-engine="3d" id="btn-mode-3d">
            3D Diorama
          </button>
          <button type="button" class="dock-seg-btn" data-engine="2d" id="btn-mode-2d">
            2D OpenLayers
          </button>
        </div>

        <span class="dock-divider" aria-hidden="true"></span>

        <div class="dock-segment" role="group" aria-label="Metrik Visual">
          <button type="button" class="dock-seg-btn is-active" data-metric="zona_panas">UHI</button>
          <button type="button" class="dock-seg-btn" data-metric="suhu_avg">Suhu</button>
          <button type="button" class="dock-seg-btn" data-metric="thi">THI</button>
          <button type="button" class="dock-seg-btn" data-metric="kel_avg">RH</button>
          <button type="button" class="dock-seg-btn" data-metric="veg_avg">RTH</button>
        </div>
      </div>

      <!-- Bottom-Right Legend Toggle & Auto-Collapse Card -->
      <div class="hud-cluster-bottomright">
        <div id="map-legend" class="glass-surface-strong legend-popover-card" role="dialog" aria-label="Legenda Peta"></div>
        <button type="button" class="glass-pill-btn" id="btn-open-legend">
          <span>Legenda</span>
        </button>
      </div>

      <!-- Right Detail Inspection Glass Drawer (340px) -->
      <aside id="detail-inspection-drawer" class="glass-surface-strong inspection-drawer" aria-label="Panel Detail Lokasi"></aside>

      <!-- Lightweight OpenLayers Anchor Popup -->
      <div id="ol-popup" class="ol-popup" style="display:none;">
        <button type="button" id="ol-popup-closer" class="ol-popup-closer" aria-label="Tutup popup">×</button>
        <div id="ol-popup-content"></div>
      </div>
    </div>
  `;

  const threeStageEl = container.querySelector('#three-diorama-stage');
  const olStageEl = container.querySelector('#ol-map');
  const threeTooltipEl = container.querySelector('#three-tooltip');
  const hoverReadoutEl = container.querySelector('#map-hover-readout');
  const coordBarEl = container.querySelector('#map-coord-bar');
  const needleSvgEl = container.querySelector('#compass-needle-svg');
  const drawerEl = container.querySelector('#detail-inspection-drawer');
  const filtersPopover = container.querySelector('#popover-filters');
  const layersPopover = container.querySelector('#popover-layers');
  const legendPopover = container.querySelector('#map-legend');
  const filtersBody = container.querySelector('#panel-filters-body');
  const layersBody = container.querySelector('#panel-layers-body');
  const olPopupEl = container.querySelector('#ol-popup');

  let dioramaCtrl = null;
  let mapCtrl2D = null;
  let initialized = false;

  function renderHoverText(layerKey, props) {
    if (!hoverReadoutEl) return;
    if (mapCtrl2D?.interactionMode === 'pick_coord') return;
    if (!layerKey || !props) {
      hoverReadoutEl.textContent = 'Arahkan kursor ke blok kelurahan atau klik pin titik survei';
      return;
    }
    if (layerKey === 'titik') {
      const thiStr = props.THI != null ? ` · THI ${props.THI}` : '';
      hoverReadoutEl.textContent = `${props.Title} · ${props.Suhu_C}°C${thiStr} · Veg ${props.Vegetasi}/9`;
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
  }

  function renderDrawer() {
    const sel = store.state.selection;
    if (!sel.drawerOpen || !sel.props) {
      drawerEl.classList.remove('is-open');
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

      html = `
        <div class="popover-head" style="padding-bottom:12px;">
          <div>
            <div class="eyebrow" style="margin-bottom:6px;">TITIK SURVEI #${p.FID}</div>
            <h2 style="font-size:18px;font-weight:700;line-height:1.25;">${escapeHtml(p.Title)}</h2>
            <div style="font-size:12.5px;color:var(--ink-secondary);margin-top:3px;">${escapeHtml(p.kelurahan)} · ${escapeHtml(p.kecamatan)}</div>
          </div>
          <button type="button" class="popover-close" id="btn-close-drawer" aria-label="Tutup Panel Detail">×</button>
        </div>

        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="zone-pill ${getZoneBadgeClass(temp)}">${escapeHtml(getTempCategoryLabel(temp))}</span>
          <span class="count-pill">${escapeHtml(p.BangunanNorm)}</span>
        </div>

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
          <div style="font-size:13px;font-weight:600;margin-top:3px;">${escapeHtml(deltaText)} · ${escapeHtml(getTHICategoryLabel(thi))}</div>
        </div>

        <div class="drawer-stat-box">
          <div class="drawer-stat-lbl">Koordinat WGS 84 &amp; Ruas</div>
          <div class="mono" style="font-size:12.5px;font-weight:600;margin-top:3px;">
            ${Number(p.Latitude).toFixed(5)}° N, ${Number(p.Longitude).toFixed(5)}° E
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-top:3px;">
            Lebar ${Number(p.Lebar_m).toFixed(1)} m · Elevasi ${Number(p.Elevation).toFixed(1)} mdpl
          </div>
        </div>

        <div class="drawer-stat-box" style="background:rgba(2,132,199,0.06);border-color:rgba(2,132,199,0.16);">
          <div class="drawer-stat-lbl" style="color:var(--accent-deep);">Rekomendasi Mitigasi</div>
          <div style="font-size:12.5px;color:var(--ink-primary);margin-top:4px;">${escapeHtml(advice)}</div>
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

      html = `
        <div class="popover-head" style="padding-bottom:12px;">
          <div>
            <div class="eyebrow" style="margin-bottom:6px;">${escapeHtml(p.kecamatan)}</div>
            <h2 style="font-size:18px;font-weight:700;line-height:1.25;">${escapeHtml(p.kelurahan)}</h2>
            <div style="font-size:12.5px;color:var(--ink-secondary);margin-top:3px;">ID Wilayah: <span class="mono">${escapeHtml(p.id_kel || '-')}</span> · Luas ${Number(p.luas_ha || 0).toFixed(1)} ha</div>
          </div>
          <button type="button" class="popover-close" id="btn-close-drawer" aria-label="Tutup Panel Detail">×</button>
        </div>

        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="zone-pill ${getZoneBadgeClass(p.zona_panas)}">${escapeHtml(p.zona_panas || 'Belum Disurvei')}</span>
          <span class="count-pill">${Number(p.jml_titik || 0)} titik survei</span>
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
              <div class="drawer-stat-lbl">Indeks THI Avg</div>
              <div class="drawer-stat-val">${p.thi_avg != null ? `${p.thi_avg}°` : 'N/A'}</div>
            </div>
            <div class="drawer-stat-box">
              <div class="drawer-stat-lbl">RTH / Vegetasi</div>
              <div class="drawer-stat-val">${Number(p.veg_avg).toFixed(1)} / 9</div>
            </div>
            <div class="drawer-stat-box">
              <div class="drawer-stat-lbl">Skor UHI · Buffer</div>
              <div class="drawer-stat-val">${Number(p.skor_uhi).toFixed(1)} · ${Number(p.buffer_pct || 0).toFixed(0)}%</div>
            </div>
          </div>
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Posisi Relatif terhadap Pekanbaru (${summary.avgTemp}°C)</div>
            <div style="font-size:13px;font-weight:600;margin-top:3px;">${escapeHtml(deltaText)} · Lahan: ${escapeHtml(p.jns_lahan || '-')}</div>
          </div>
        `
            : `
          <div class="drawer-stat-box">
            <div class="drawer-stat-lbl">Status Survei Lapangan</div>
            <div style="font-size:13px;font-weight:600;margin-top:4px;">0 Titik Pengamatan (Poligon Konteks Administratif Kota Pekanbaru)</div>
          </div>
        `
        }

        <div class="drawer-stat-box" style="background:rgba(2,132,199,0.06);border-color:rgba(2,132,199,0.16);">
          <div class="drawer-stat-lbl" style="color:var(--accent-deep);">Rekomendasi Kebijakan</div>
          <div style="font-size:12.5px;color:var(--ink-primary);margin-top:4px;">${escapeHtml(advice)}</div>
        </div>

        <div style="display:flex;gap:8px;">
          <button type="button" class="btn-tactile" id="btn-drawer-focus" style="flex:1;padding:9px 14px;font-size:13px;">Fokus Wilayah</button>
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
          <div class="mono" style="font-size:12px;margin-top:4px;">${escapeHtml(JSON.stringify({ id: p.id_area || p.FID, luas_ha: p.Luas_ha_1 || p.luas_ha || p.Shape_Leng }).slice(0, 120))}</div>
        </div>
        <button type="button" class="btn-tactile-secondary" id="btn-drawer-clear">Tutup Seleksi</button>
      `;
    }

    drawerEl.innerHTML = html;
    drawerEl.classList.add('is-open');

    drawerEl.querySelector('#btn-close-drawer')?.addEventListener('click', () => {
      store.setSelection({ drawerOpen: false });
    });

    drawerEl.querySelector('#btn-drawer-clear')?.addEventListener('click', () => {
      store.clearSelection();
      mapCtrl2D?.setHighlightedPoints([]);
      mapCtrl2D?.focusKelurahan(null);
      mapCtrl2D?.closePopup();
    });

    drawerEl.querySelector('#btn-drawer-focus')?.addEventListener('click', () => {
      if (sel.layerKey === 'titik' && sel.fid != null) {
        if (store.state.mapEngine === '3d') dioramaCtrl?.flyToPoint(sel.fid);
        else mapCtrl2D?.focusPoint(sel.fid);
      } else if (sel.kelurahanName) {
        if (store.state.mapEngine === '3d') dioramaCtrl?.flyToKelurahan(sel.kelurahanName);
        else mapCtrl2D?.focusKelurahan(sel.kelurahanName);
      }
    });
  }

  function renderDynamicLegend() {
    const st = store.state;
    const vis = st.layerVisibility;
    const totalUnsurveyed = st.datasets?.summary?.unsurveyedKelurahanCount ?? 44;

    let html = `<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border-hairline);padding-bottom:6px;">
      <strong style="font-family:var(--font-display);font-size:13.5px;">Legenda Peta (${st.mapEngine.toUpperCase()})</strong>
      <button type="button" class="popover-close" id="btn-close-legend" style="width:22px;height:22px;font-size:13px;" aria-label="Tutup Legenda">×</button>
    </div>`;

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

    if (vis.titik) {
      html += `
        <div class="legend-section">
          <div class="legend-subtitle">Pin Survei (${st.filteredPoints.length} aktif)</div>
          ${
            st.pointMode === 'icon_category' && st.mapEngine === '2d'
              ? Object.entries(BANGUNAN_COLORS)
                  .map(([k, col]) => `<div class="legend-row"><span class="dot" style="background:${col};"></span><span>${k}</span></div>`)
                  .join('')
              : `
                <div class="legend-row"><span class="dot" style="background:${STUDIO_PALETTE.hot};"></span><span>Zona Panas / Hotspot</span></div>
                <div class="legend-row"><span class="dot" style="background:${STUDIO_PALETTE.warm};"></span><span>Zona Hangat / Transisi</span></div>
                <div class="legend-row"><span class="dot" style="background:${STUDIO_PALETTE.comfortWarm};"></span><span>Zona Nyaman / Normal</span></div>
                <div class="legend-row"><span class="dot" style="background:${STUDIO_PALETTE.cool};"></span><span>Zona Sejuk / RTH</span></div>
              `
          }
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
        <div class="ctrl-header"><span class="ctrl-title">Cari Ruas / Lokasi</span></div>
        <input type="search" id="filter-search" class="search-input" value="${escapeHtml(f.search)}" placeholder="Ketik Sudirman, Paus..." />
      </div>

      <div class="ctrl-group">
        <div class="ctrl-header">
          <span class="ctrl-title">Filter Wilayah (${datasets.summary.totalKelurahanCount} Kel.)</span>
          <button type="button" class="ctrl-link-btn" id="btn-clear-kel-listbox">Semua</button>
        </div>
        <select id="filter-kelurahan-listbox" class="listbox-select" size="5" multiple aria-label="Pilih Kelurahan">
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
            <label class="check-item">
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
          <span class="ctrl-title">Kategori Bangunan / Lahan</span>
          <button type="button" class="ctrl-link-btn" id="btn-toggle-all-bangunan">Semua</button>
        </div>
        <div class="check-list" id="filter-bangunan-checks">
          ${datasets.summary.bangunanCategories
            .map(
              (cat) => `
            <label class="check-item">
              <span class="check-item-left">
                <input type="checkbox" value="${escapeHtml(cat)}" ${(f.selectedBangunan || []).includes(cat) ? 'checked' : ''} />
                <span class="dot" style="background:${BANGUNAN_COLORS[cat] || '#64748B'};"></span>
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(cat)}</span>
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
            <label class="check-item">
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
            <span>Suhu Minimum</span>
            <strong class="mono" id="lbl-min-temp">${f.minTemp.toFixed(1)}°C</strong>
          </div>
          <input type="range" id="filter-min-temp" min="27" max="39" step="0.5" value="${f.minTemp}" />
        </div>

        <div class="range-row">
          <div class="range-label">
            <span>Vegetasi Maksimum</span>
            <strong class="mono" id="lbl-max-veg">${f.maxVeg} / 9</strong>
          </div>
          <input type="range" id="filter-max-veg" min="0" max="9" step="1" value="${f.maxVeg}" />
        </div>
      </div>
    `;

    layersBody.innerHTML = `
      <div class="ctrl-group">
        <div class="ctrl-header"><span class="ctrl-title">Atmosfer Diorama 3D</span></div>
        <div class="check-list">
          <label class="check-item">
            <span class="check-item-left">
              <input type="checkbox" id="toggle-3d-ornaments" ${store.state.showOrnaments ? 'checked' : ''} />
              <span>Simbol Pohon RTH &amp; Gedung Mini</span>
            </span>
          </label>
          <label class="check-item">
            <span class="check-item-left">
              <input type="checkbox" id="toggle-3d-clouds" ${store.state.showClouds ? 'checked' : ''} />
              <span>Awan Studio Atmosferik</span>
            </span>
          </label>
        </div>
      </div>

      <div class="ctrl-group">
        <div class="ctrl-header"><span class="ctrl-title">Basemap 2D (OpenLayers 10)</span></div>
        <select id="basemap-select" class="select-input">
          <option value="esri_gray" ${store.state.basemap === 'esri_gray' ? 'selected' : ''}>Esri Light Gray Canvas (Studio)</option>
          <option value="osm" ${store.state.basemap === 'osm' ? 'selected' : ''}>OpenStreetMap (Soft Studio)</option>
          <option value="esri_topo" ${store.state.basemap === 'esri_topo' ? 'selected' : ''}>Esri World Topo</option>
          <option value="satellite" ${store.state.basemap === 'satellite' ? 'selected' : ''}>Esri World Imagery (Satelit)</option>
        </select>
      </div>

      <div class="ctrl-group">
        <div class="ctrl-header"><span class="ctrl-title">Layer Data &amp; Overlay (8 Layer)</span></div>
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
            <label class="check-item">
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
      </div>

      <div class="ctrl-group">
        <div class="ctrl-header"><span class="ctrl-title">Simbologi Titik &amp; Choropleth</span></div>
        <select id="style-kel-theme" class="select-input" style="margin-bottom:6px;">
          <option value="zona_panas" ${store.state.kelurahanTheme === 'zona_panas' ? 'selected' : ''}>Zona Panas &amp; Skor UHI</option>
          <option value="suhu_avg" ${store.state.kelurahanTheme === 'suhu_avg' ? 'selected' : ''}>Rata-rata Suhu Survei (°C)</option>
          <option value="thi" ${store.state.kelurahanTheme === 'thi' ? 'selected' : ''}>Indeks Kenyamanan (THI)</option>
          <option value="veg_avg" ${store.state.kelurahanTheme === 'veg_avg' ? 'selected' : ''}>Skor Vegetasi / RTH</option>
          <option value="kel_avg" ${store.state.kelurahanTheme === 'kel_avg' ? 'selected' : ''}>Rata-rata Kelembapan (%)</option>
          <option value="priority_score" ${store.state.kelurahanTheme === 'priority_score' ? 'selected' : ''}>Skor Prioritas Intervensi (MCDA)</option>
        </select>

        <select id="style-point-mode" class="select-input" style="margin-bottom:6px;">
          <option value="icon_thermal" ${store.state.pointMode === 'icon_thermal' ? 'selected' : ''}>Ikon Kategori + Warna Metrik</option>
          <option value="icon_category" ${store.state.pointMode === 'icon_category' ? 'selected' : ''}>Ikon + Warna Kategori Bangunan</option>
          <option value="proportional" ${store.state.pointMode === 'proportional' ? 'selected' : ''}>Lingkaran Proporsional (2D)</option>
        </select>

        <div class="range-row">
          <div class="range-label">
            <span>Opasitas Poligon 2D</span>
            <strong class="mono" id="lbl-poly-opacity">${Math.round(store.state.opacity * 100)}%</strong>
          </div>
          <input type="range" id="style-poly-opacity" min="15" max="85" value="${Math.round(store.state.opacity * 100)}" />
        </div>

        <label class="check-item">
          <span class="check-item-left">
            <input type="checkbox" id="style-road-thermal" ${store.state.roadThermalMode ? 'checked' : ''} />
            <span>Warnai Jaringan Jalan per Suhu (2D)</span>
          </span>
        </label>
      </div>
    `;

    bindFilterEvents();
    bindLayerEvents();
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
    filtersBody.querySelectorAll('input[type="checkbox"], input[type="range"]').forEach((el) => {
      el.addEventListener('input', syncFiltersFromDom);
      el.addEventListener('change', syncFiltersFromDom);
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
    layersBody.querySelector('#toggle-3d-ornaments')?.addEventListener('change', (e) => {
      store.state.showOrnaments = e.target.checked;
      dioramaCtrl?.setLayerVisibility('ornaments', e.target.checked);
      renderDynamicLegend();
    });

    layersBody.querySelector('#toggle-3d-clouds')?.addEventListener('change', (e) => {
      store.state.showClouds = e.target.checked;
      dioramaCtrl?.setLayerVisibility('clouds', e.target.checked);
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

  function handleSelectFromAnyEngine(layerKey, props, anchorCoord = null) {
    if (!layerKey || !props) {
      store.clearSelection();
      mapCtrl2D?.closePopup();
      mapCtrl2D?.setHighlightedPoints([]);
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
      mapCtrl2D?.setHighlightedPoints([props.FID]);
      if (anchorCoord && store.state.mapEngine === '2d') {
        olPopupEl.style.display = 'block';
        mapCtrl2D?.setPopupContent(formatFeaturePopupHtml('titik', props, store.state.datasets.summary), anchorCoord);
      }
      return;
    }

    if (layerKey === 'kelurahan') {
      const kelFeat = store.state.datasets.kelurahan.features.find((f) => f.properties.kelurahan === props.kelurahan);
      const sq = runSpatialQueryByKelurahan(store.state.datasets.titik, kelFeat);
      const fids = sq.points.map((pt) => pt.properties.FID);
      store.setSelection({
        layerKey: 'kelurahan',
        props,
        anchorCoord,
        kelurahanName: props.kelurahan,
        fid: null,
        drawerOpen: true,
      });
      mapCtrl2D?.setHighlightedPoints(fids);
      mapCtrl2D?.focusKelurahan(props.kelurahan);
      return;
    }

    store.setSelection({
      layerKey,
      props,
      anchorCoord,
      kelurahanName: props.kelurahan || null,
      fid: null,
      drawerOpen: true,
    });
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
          onCoordPickForAdmin?.(lonLat);
        },
        onViewRotate: (deg) => {
          if (store.state.mapEngine === '2d' && needleSvgEl) {
            needleSvgEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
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
      syncEngineUI();
      renderDynamicLegend();
    }
  }

  const scaleHostEl = container.querySelector('#ol-scaleline-host');

  function syncEngineUI() {
    const is3D = store.state.mapEngine === '3d' && store.state.webglSupported;
    threeStageEl.classList.toggle('is-hidden', !is3D);
    olStageEl.classList.toggle('is-hidden', is3D);
    scaleHostEl?.classList.toggle('is-hidden', is3D);

    container.querySelector('#btn-mode-3d')?.classList.toggle('is-active', is3D);
    container.querySelector('#btn-mode-2d')?.classList.toggle('is-active', !is3D);

    if (store.state.activeView === 'map') {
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
      dioramaCtrl?.pause();
    }
    renderDynamicLegend();
  }

  // Bind Popover Auto-Collapse Buttons
  const btnFilters = container.querySelector('#btn-open-filters');
  const btnLayers = container.querySelector('#btn-open-layers');
  const btnLegend = container.querySelector('#btn-open-legend');

  btnFilters?.addEventListener('click', () => store.setOpenPopover('filters'));
  btnLayers?.addEventListener('click', () => store.setOpenPopover('layers'));
  btnLegend?.addEventListener('click', () => store.setOpenPopover('legend'));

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

  // Store Subscriptions
  store.subscribe((st, eventType) => {
    if (eventType === 'popover') {
      const open = st.openPopover;
      filtersPopover.classList.toggle('is-open', open === 'filters');
      layersPopover.classList.toggle('is-open', open === 'layers');
      legendPopover.classList.toggle('is-open', open === 'legend');
      btnFilters?.classList.toggle('is-active', open === 'filters');
      btnLayers?.classList.toggle('is-active', open === 'layers');
      btnLegend?.classList.toggle('is-active', open === 'legend');
    }

    if (eventType === 'engine' || eventType === 'view') {
      if (st.activeView === 'map') {
        requestAnimationFrame(() => {
          ensureEnginesReady();
          syncEngineUI();
        });
      } else {
        dioramaCtrl?.pause();
      }
    }

    if (eventType === 'metric') {
      const theme = st.kelurahanTheme;
      container.querySelectorAll('[data-metric]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.metric === theme);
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
      // Switching to OpenLayers 2D ensures pinpoint geodesic accuracy when clicking coordinate for Admin CRUD
      store.setMapEngine('2d');
      mapCtrl2D?.setInteractionMode('pick_coord');
      if (hoverReadoutEl) {
        hoverReadoutEl.textContent = 'Mode Pilih Koordinat: Klik lokasi pada peta Kota Pekanbaru untuk menyalin Lat/Lon';
      }
      showToast('Klik lokasi pada peta Pekanbaru untuk mengisi koordinat Admin.', 'info');
    },

    flyToKelurahan(kelName, forceTheme = null) {
      ensureEnginesReady();
      if (forceTheme) store.setKelurahanTheme(forceTheme);
      const feat = store.state.datasets?.kelurahan?.features?.find((f) => f.properties.kelurahan === kelName);
      if (feat) {
        handleSelectFromAnyEngine('kelurahan', feat.properties, null);
      }
      if (store.state.mapEngine === '3d') {
        dioramaCtrl?.flyToKelurahan(kelName);
      } else {
        mapCtrl2D?.focusKelurahan(kelName);
      }
    },

    flyToPoint(fid) {
      ensureEnginesReady();
      const feat = store.state.datasets?.titik?.features?.find((f) => f.properties.FID === fid);
      if (feat) {
        handleSelectFromAnyEngine('titik', feat.properties, null);
      }
      if (store.state.mapEngine === '3d') {
        dioramaCtrl?.flyToPoint(fid);
      } else {
        mapCtrl2D?.focusPoint(fid);
      }
    },
  };
}
