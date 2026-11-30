import {
  createPointInSupabase,
  deletePointInSupabase,
  getSupabaseConfig,
  seedInitialPointsToSupabase,
  signInAdmin,
  signOutAdmin,
  updatePointInSupabase,
} from '../services/supabaseClient.js';
import { getThermalColor } from '../design-system/cartography.js';
import { escapeHtml } from '../utils/html.js';
import { showToast } from './glass-ui/toast.js';

const BANGUNAN_OPTIONS = [
  'Permukiman',
  'Perdagangan',
  'Perkantoran',
  'Area terbuka',
  'Permukiman, perdagangan',
  'Belum Terkategori',
];

// Official Pekanbaru geospatial validation bounds requested by Tab 4 spec
const PKU_BOUNDS = {
  latMin: 0.35,
  latMax: 0.7,
  lonMin: 101.25,
  lonMax: 101.65,
};

export function createInitialAdminState() {
  return {
    editingDbId: null,
    editingFid: null,
    confirmDeleteId: null,
    demoGuard: false, // Optional read-only safety lock during presentation demos
    isSyncing: false,
    feedback: null,
    searchQuery: '',
    kelFilter: '',
    draft: {
      title: '',
      latitude: '0.5314',
      longitude: '101.4476',
      suhu_c: '31.5',
      kelembapan: '65',
      vegetasi: '5',
      bangunan: 'Permukiman',
      lebar_m: '8.0',
      panjang_m: '500',
      elevation: '16.0',
      descriptio: '',
    },
  };
}

function getZonePillClass(suhu) {
  const t = Number(suhu);
  if (t >= 33) return 'is-hot';
  if (t >= 31.5) return 'is-warm';
  if (t >= 30) return 'is-comfort';
  return 'is-cool';
}

function validatePekanbaruCoords(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return 'Latitude dan Longitude harus berupa angka desimal valid.';
  }
  // Detect swapped Lat/Lon (e.g., user typed 101.45 into Latitude and 0.53 into Longitude)
  if (lat > 90 && lon >= -5 && lon <= 5) {
    return 'Latitude dan Longitude tampak tertukar! Di Pekanbaru, Latitude berada di 0.35–0.70 dan Longitude di 101.25–101.65.';
  }
  if (
    lat < PKU_BOUNDS.latMin ||
    lat > PKU_BOUNDS.latMax ||
    lon < PKU_BOUNDS.lonMin ||
    lon > PKU_BOUNDS.lonMax
  ) {
    return `Koordinat di luar bounding box Kota Pekanbaru (Lat ${PKU_BOUNDS.latMin}–${PKU_BOUNDS.latMax}, Lon ${PKU_BOUNDS.lonMin}–${PKU_BOUNDS.lonMax}). Gunakan "Pilih di Peta" untuk akurasi penuh.`;
  }
  return null;
}

function renderMiniCoordPreviewSvg(latStr, lonStr, pointsFeatures) {
  const lat = Number(latStr);
  const lon = Number(lonStr);
  const w = 310;
  const h = 92;
  const xMin = PKU_BOUNDS.lonMin;
  const xMax = PKU_BOUNDS.lonMax;
  const yMin = PKU_BOUNDS.latMin;
  const yMax = PKU_BOUNDS.latMax;

  const toX = (v) => ((v - xMin) / (xMax - xMin)) * w;
  const toY = (v) => h - ((v - yMin) / (yMax - yMin)) * h;

  const valid = !validatePekanbaruCoords(lat, lon);
  const cx = valid ? toX(lon).toFixed(1) : -10;
  const cy = valid ? toY(lat).toFixed(1) : -10;

  const refDots = (pointsFeatures || [])
    .slice(0, 40)
    .map((f) => {
      const [plon, plat] = f.geometry.coordinates;
      return `<circle cx="${toX(plon).toFixed(1)}" cy="${toY(plat).toFixed(1)}" r="2" fill="#94A3B8" opacity="0.65" />`;
    })
    .join('');

  return `
    <div style="border-radius:12px;background:#F8FAFC;border:1px solid var(--border-hairline);padding:8px 10px;margin-top:6px;">
      <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--ink-muted);margin-bottom:4px;">
        <span>Pratinjau Bounding Box Pekanbaru</span>
        <span class="mono" style="color:${valid ? 'var(--zone-cool)' : 'var(--zone-hot)'};">${valid ? 'Valid WGS 84' : 'Di Luar Batas'}</span>
      </div>
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="76" style="display:block;background:#EFF6FF;border-radius:8px;">
        <rect x="0" y="0" width="${w}" height="${h}" fill="none" stroke="rgba(2,132,199,0.22)" stroke-dasharray="4 3"/>
        ${refDots}
        ${
          valid
            ? `<circle cx="${cx}" cy="${cy}" r="7" fill="rgba(2,132,199,0.2)"/><circle cx="${cx}" cy="${cy}" r="3.6" fill="#0284C7" stroke="#FFFFFF" stroke-width="1.5"/>`
            : ''
        }
      </svg>
    </div>
  `;
}

export function renderAdminView(
  container,
  datasets,
  session,
  adminState,
  { onDataMutated, onSessionChanged, onPickCoordFromMap, onFocusPointOnMap }
) {
  const cfg = getSupabaseConfig();
  const isLive = datasets.dataSource === 'supabase';
  const statusBadge = isLive
    ? `<span class="status-badge is-live">Terhubung: Supabase PostGIS (${datasets.supabaseRowCount} titik live)</span>`
    : cfg.url
    ? `<span class="status-badge is-fallback">Mode Fallback GeoJSON (${datasets.supabaseEmpty ? 'Tabel 0 baris' : 'Periksa koneksi'})</span>`
    : `<span class="status-badge is-fallback">Mode Lokal GeoJSON (Supabase belum dikonfigurasi)</span>`;

  const feedbackHtml = adminState.feedback
    ? `<div class="alert-box alert-${adminState.feedback.type === 'error' ? 'error' : adminState.feedback.type === 'warn' ? 'warn' : 'success'}">${escapeHtml(adminState.feedback.text)}</div>`
    : '';

  const errorConnHtml = datasets.supabaseError
    ? `<div class="alert-box alert-error"><strong>Catatan Koneksi Supabase:</strong> ${escapeHtml(datasets.supabaseError)}</div>`
    : '';

  const renderSelf = () =>
    renderAdminView(container, datasets, session, adminState, {
      onDataMutated,
      onSessionChanged,
      onPickCoordFromMap,
      onFocusPointOnMap,
    });

  // =========================================================================
  // AUTHENTICATED ADMIN CRUD WORKSPACE
  // =========================================================================
  if (session && cfg.url) {
    const d = adminState.draft;
    const isEditing = adminState.editingDbId != null;
    const locked = Boolean(adminState.demoGuard);

    const allPoints = datasets.titik.features.map((f) => f.properties);
    const kelNames = [...new Set(allPoints.map((p) => p.kelurahan).filter(Boolean))].sort();
    const q = adminState.searchQuery.trim().toLowerCase();

    const filteredPoints = allPoints.filter((p) => {
      if (adminState.kelFilter && p.kelurahan !== adminState.kelFilter) return false;
      if (q) {
        const hay = `${p.Title} ${p.kelurahan} ${p.BangunanNorm}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const skeletonRows = Array.from({ length: 5 })
      .map(
        () => `
      <tr>
        <td colspan="6"><div class="skeleton-shimmer" style="height:26px;width:100%;"></div></td>
      </tr>
    `
      )
      .join('');

    container.innerHTML = `
      <div class="admin-container">
        <div class="ceramic-card admin-status-strip">
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            ${statusBadge}
            <span class="mono" style="font-size:12px;color:var(--ink-secondary);">
              Admin: <strong>${escapeHtml(session.user?.email || 'Authenticated')}</strong>
            </span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn-sm ${locked ? 'is-active' : ''}" id="btn-toggle-demo-guard" title="Kunci mutasi CRUD agar aman saat presentasi demo">
              ${locked ? 'Demo Guard: TERKUNCI' : 'Demo Guard: Terbuka'}
            </button>
            <button type="button" class="btn-sm" id="btn-admin-refresh">Sinkronkan DB</button>
            <button type="button" class="btn-danger-sm" id="btn-admin-logout">Keluar</button>
          </div>
        </div>

        ${feedbackHtml}
        ${errorConnHtml}

        ${
          datasets.supabaseEmpty
            ? `
          <div class="alert-box alert-warn" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
            <div>
              <strong>Tabel <code>observation_points</code> di Supabase masih kosong (0 baris).</strong>
              Impor 30 titik awal ke Supabase sekarang:
            </div>
            <button type="button" class="btn-tactile" id="btn-seed-supabase">Impor 30 Titik Awal</button>
          </div>`
            : ''
        }

        <div class="admin-crud-grid">
          <!-- LEFT: CREATE / UPDATE FORM -->
          <form id="admin-point-form" class="ceramic-card form-card">
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border-hairline);padding-bottom:10px;">
              <div>
                <span class="eyebrow" style="margin-bottom:4px;">${isEditing ? `EDIT TITIK #${adminState.editingDbId}` : 'TAMBAH TITIK BARU'}</span>
                <h2 style="font-size:18px;margin-top:4px;">${isEditing ? escapeHtml(d.title || 'Ubah Titik') : 'Input Pengamatan PostGIS'}</h2>
              </div>
              ${isEditing ? `<button type="button" class="btn-sm" id="btn-cancel-edit">Batal</button>` : ''}
            </div>

            <div>
              <label class="field-label" for="inp-title">Nama Lokasi / Ruas Jalan *</label>
              <input id="inp-title" class="field-input" type="text" required value="${escapeHtml(d.title)}" placeholder="Mis. Jalan Tuanku Tambusai" ${locked ? 'disabled' : ''} />
            </div>

            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <span class="field-label" style="margin-bottom:0;">Koordinat WGS 84 *</span>
                <button type="button" class="ctrl-link-btn" id="btn-pick-on-map" ${locked ? 'disabled' : ''}>Pilih di Peta →</button>
              </div>
              <div class="form-grid-2">
                <input id="inp-lat" class="field-input mono" type="number" step="0.000001" required value="${escapeHtml(d.latitude)}" placeholder="Latitude (0.53...)" ${locked ? 'disabled' : ''} />
                <input id="inp-lon" class="field-input mono" type="number" step="0.000001" required value="${escapeHtml(d.longitude)}" placeholder="Longitude (101.44...)" ${locked ? 'disabled' : ''} />
              </div>
              <div id="mini-coord-preview">
                ${renderMiniCoordPreviewSvg(d.latitude, d.longitude, datasets.titik.features)}
              </div>
            </div>

            <div class="form-grid-3">
              <div>
                <label class="field-label" for="inp-suhu">Suhu (°C) *</label>
                <input id="inp-suhu" class="field-input mono" type="number" step="0.1" min="15" max="55" required value="${escapeHtml(d.suhu_c)}" ${locked ? 'disabled' : ''} />
              </div>
              <div>
                <label class="field-label" for="inp-hum">RH (%)</label>
                <input id="inp-hum" class="field-input mono" type="number" step="1" min="0" max="100" required value="${escapeHtml(d.kelembapan)}" ${locked ? 'disabled' : ''} />
              </div>
              <div>
                <label class="field-label" for="inp-veg">RTH (0–9)</label>
                <input id="inp-veg" class="field-input mono" type="number" step="0.5" min="0" max="9" required value="${escapeHtml(d.vegetasi)}" ${locked ? 'disabled' : ''} />
              </div>
            </div>

            <div>
              <label class="field-label" for="inp-bangunan">Kategori Bangunan / Lahan</label>
              <select id="inp-bangunan" class="field-input" ${locked ? 'disabled' : ''}>
                ${BANGUNAN_OPTIONS.map((opt) => `<option value="${opt}" ${d.bangunan === opt ? 'selected' : ''}>${opt}</option>`).join('')}
              </select>
            </div>

            <div class="form-grid-3">
              <div>
                <label class="field-label" for="inp-lebar">Lebar (m)</label>
                <input id="inp-lebar" class="field-input mono" type="number" step="0.1" min="0" value="${escapeHtml(d.lebar_m)}" ${locked ? 'disabled' : ''} />
              </div>
              <div>
                <label class="field-label" for="inp-panjang">Panjang (m)</label>
                <input id="inp-panjang" class="field-input mono" type="number" step="10" min="0" value="${escapeHtml(d.panjang_m)}" ${locked ? 'disabled' : ''} />
              </div>
              <div>
                <label class="field-label" for="inp-elev">Elevasi (m)</label>
                <input id="inp-elev" class="field-input mono" type="number" step="0.1" value="${escapeHtml(d.elevation)}" ${locked ? 'disabled' : ''} />
              </div>
            </div>

            <div>
              <label class="field-label" for="inp-desc">Catatan Lapangan</label>
              <textarea id="inp-desc" class="field-textarea" rows="2" placeholder="Keterangan tambahan ruas..." ${locked ? 'disabled' : ''}>${escapeHtml(d.descriptio)}</textarea>
            </div>

            <button type="submit" class="btn-tactile" id="btn-submit-point" ${locked ? 'disabled' : ''}>
              ${locked ? 'Terkunci oleh Demo Guard' : isEditing ? 'Simpan Perubahan & Sinkron 2D/3D' : 'Tambah Titik ke Supabase'}
            </button>
          </form>

          <!-- RIGHT: DATA TABLE -->
          <div class="ceramic-card bento-card" style="padding:18px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
              <div>
                <h2 style="font-size:18px;">Tabel Titik Pengamatan (${filteredPoints.length})</h2>
                <span style="font-size:12px;color:var(--ink-muted);">
                  ${isLive ? 'Sinkron langsung dengan Supabase PostgreSQL/PostGIS' : 'Menampilkan data fallback GeoJSON lokal'}
                </span>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <select id="admin-filter-kel" class="select-input" style="width:175px;">
                  <option value="">Semua Kelurahan</option>
                  ${kelNames.map((k) => `<option value="${escapeHtml(k)}" ${adminState.kelFilter === k ? 'selected' : ''}>${escapeHtml(k)}</option>`).join('')}
                </select>
                <input
                  type="search"
                  id="admin-table-search"
                  class="search-input"
                  style="width:190px;"
                  value="${escapeHtml(adminState.searchQuery)}"
                  placeholder="Cari ruas / lahan..."
                />
              </div>
            </div>

            <div class="data-table-wrap" style="max-height:600px;overflow-y:auto;">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>FID</th>
                    <th>Lokasi &amp; Kelurahan</th>
                    <th>Koordinat</th>
                    <th>Status Termal &amp; RTH</th>
                    <th>Lahan</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    adminState.isSyncing
                      ? skeletonRows
                      : filteredPoints
                          .map((p) => {
                            const canMutate = isLive && p.dbId != null && !locked;
                            const isDeleting = adminState.confirmDeleteId === p.dbId && canMutate;
                            const pillCls = getZonePillClass(p.Suhu_C);
                            return `
                        <tr>
                          <td class="mono">${p.FID}</td>
                          <td>
                            <strong>${escapeHtml(p.Title)}</strong><br>
                            <span style="font-size:11.5px;color:var(--ink-muted);">${escapeHtml(p.kelurahan)}</span>
                          </td>
                          <td class="mono" style="font-size:11px;">
                            ${Number(p.Latitude).toFixed(4)},<br>${Number(p.Longitude).toFixed(4)}
                          </td>
                          <td>
                            <span class="zone-pill ${pillCls} mono">${p.Suhu_C}°C</span>
                            <div class="mono" style="font-size:11px;color:var(--ink-muted);margin-top:3px;">
                              RH ${p.Kelembapan > 0 ? `${p.Kelembapan}%` : 'N/A'} · Veg ${p.Vegetasi}
                            </div>
                          </td>
                          <td style="font-size:12px;">${escapeHtml(p.BangunanNorm)}</td>
                          <td style="white-space:nowrap;">
                            ${
                              isDeleting
                                ? `<div style="display:flex;gap:4px;">
                                     <button type="button" class="btn-danger-sm js-confirm-del" data-dbid="${p.dbId}">Ya, Hapus</button>
                                     <button type="button" class="btn-sm js-cancel-del">Batal</button>
                                   </div>`
                                : `<div style="display:flex;gap:4px;">
                                     <button type="button" class="btn-sm js-admin-edit" data-fid="${p.FID}" ${canMutate ? '' : 'disabled'}>Edit</button>
                                     <button type="button" class="btn-sm js-admin-map" data-fid="${p.FID}">Peta</button>
                                     <button type="button" class="btn-danger-sm js-admin-del" data-dbid="${p.dbId ?? ''}" ${canMutate ? '' : 'disabled'}>Hapus</button>
                                   </div>`
                            }
                          </td>
                        </tr>
                      `;
                          })
                          .join('')
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;

    const syncDraftFromDom = () => {
      adminState.draft = {
        title: container.querySelector('#inp-title')?.value || '',
        latitude: container.querySelector('#inp-lat')?.value || '',
        longitude: container.querySelector('#inp-lon')?.value || '',
        suhu_c: container.querySelector('#inp-suhu')?.value || '',
        kelembapan: container.querySelector('#inp-hum')?.value || '',
        vegetasi: container.querySelector('#inp-veg')?.value || '',
        bangunan: container.querySelector('#inp-bangunan')?.value || 'Permukiman',
        lebar_m: container.querySelector('#inp-lebar')?.value || '5',
        panjang_m: container.querySelector('#inp-panjang')?.value || '500',
        elevation: container.querySelector('#inp-elev')?.value || '15',
        descriptio: container.querySelector('#inp-desc')?.value || '',
      };
    };

    const updateCoordPreview = () => {
      const latV = container.querySelector('#inp-lat')?.value || '';
      const lonV = container.querySelector('#inp-lon')?.value || '';
      const host = container.querySelector('#mini-coord-preview');
      if (host) host.innerHTML = renderMiniCoordPreviewSvg(latV, lonV, datasets.titik.features);
    };

    container.querySelector('#inp-lat')?.addEventListener('input', updateCoordPreview);
    container.querySelector('#inp-lon')?.addEventListener('input', updateCoordPreview);

    container.querySelector('#btn-toggle-demo-guard')?.addEventListener('click', () => {
      adminState.demoGuard = !adminState.demoGuard;
      showToast(
        adminState.demoGuard
          ? 'Demo Guard aktif — data survei terkunci aman selama presentasi.'
          : 'Demo Guard dibuka — form CRUD siap menyunting database.',
        'info'
      );
      renderSelf();
    });

    container.querySelector('#btn-admin-logout')?.addEventListener('click', async () => {
      await signOutAdmin();
      adminState.feedback = { type: 'success', text: 'Berhasil keluar dari sesi admin.' };
      showToast('Berhasil logout dari akun Administrator.', 'info');
      onSessionChanged?.(null);
    });

    container.querySelector('#btn-admin-refresh')?.addEventListener('click', async () => {
      adminState.isSyncing = true;
      renderSelf();
      await onDataMutated?.();
      adminState.isSyncing = false;
      showToast('Database Supabase PostGIS berhasil disinkronkan.', 'success');
    });

    container.querySelector('#btn-seed-supabase')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Mengimpor...';
      try {
        const count = await seedInitialPointsToSupabase(datasets.fallbackTitik.features);
        adminState.feedback = { type: 'success', text: `Berhasil mengimpor ${count} titik survei awal ke Supabase.` };
        showToast(`${count} titik survei berhasil diimpor ke Supabase!`, 'success');
        await onDataMutated?.();
      } catch (err) {
        adminState.feedback = { type: 'error', text: `Gagal impor: ${err.message}` };
        renderSelf();
      }
    });

    container.querySelector('#btn-pick-on-map')?.addEventListener('click', () => {
      syncDraftFromDom();
      onPickCoordFromMap?.();
    });

    container.querySelector('#btn-cancel-edit')?.addEventListener('click', () => {
      adminState.editingDbId = null;
      adminState.editingFid = null;
      adminState.draft = createInitialAdminState().draft;
      adminState.feedback = null;
      renderSelf();
    });

    container.querySelector('#admin-point-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (adminState.demoGuard) return;
      syncDraftFromDom();
      const dVal = adminState.draft;
      const lat = Number(dVal.latitude);
      const lon = Number(dVal.longitude);
      const coordErr = validatePekanbaruCoords(lat, lon);
      if (coordErr) {
        adminState.feedback = { type: 'warn', text: coordErr };
        showToast(coordErr, 'warn', 4500);
        renderSelf();
        return;
      }

      adminState.isSyncing = true;
      renderSelf();

      try {
        if (isEditing) {
          await updatePointInSupabase(adminState.editingDbId, dVal);
          adminState.feedback = { type: 'success', text: `Data "${dVal.title}" berhasil diperbarui di Supabase.` };
          showToast(`Titik "${dVal.title}" diperbarui — Peta 2D, 3D & Bento tersinkron.`, 'success');
          adminState.editingDbId = null;
          adminState.editingFid = null;
          adminState.draft = createInitialAdminState().draft;
        } else {
          await createPointInSupabase(dVal);
          adminState.feedback = { type: 'success', text: `Titik baru "${dVal.title}" ditambahkan ke Supabase.` };
          showToast(`Titik baru "${dVal.title}" live di Peta 3D & OpenLayers!`, 'success');
          adminState.draft = createInitialAdminState().draft;
        }
        adminState.isSyncing = false;
        await onDataMutated?.();
      } catch (err) {
        adminState.isSyncing = false;
        adminState.feedback = { type: 'error', text: `Gagal menyimpan ke Supabase: ${err.message}` };
        showToast(`Gagal menyimpan: ${err.message}`, 'error');
        renderSelf();
      }
    });

    container.querySelector('#admin-filter-kel')?.addEventListener('change', (e) => {
      adminState.kelFilter = e.target.value;
      renderSelf();
    });

    container.querySelector('#admin-table-search')?.addEventListener('input', (e) => {
      adminState.searchQuery = e.target.value;
      renderSelf();
      const el = container.querySelector('#admin-table-search');
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });

    container.querySelectorAll('.js-admin-edit').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = Number(btn.dataset.fid);
        const feat = datasets.titik.features.find((f) => f.properties.FID === fid);
        if (!feat) return;
        const p = feat.properties;
        adminState.editingDbId = p.dbId;
        adminState.editingFid = p.FID;
        adminState.confirmDeleteId = null;
        adminState.feedback = null;
        adminState.draft = {
          title: p.Title,
          latitude: String(p.Latitude),
          longitude: String(p.Longitude),
          suhu_c: String(p.Suhu_C),
          kelembapan: String(p.Kelembapan),
          vegetasi: String(p.Vegetasi),
          bangunan: p.BangunanNorm,
          lebar_m: String(p.Lebar_m),
          panjang_m: String(p.Panjang_m),
          elevation: String(p.Elevation),
          descriptio: p.Descriptio || '',
        };
        renderSelf();
      });
    });

    container.querySelectorAll('.js-admin-map').forEach((btn) => {
      btn.addEventListener('click', () => onFocusPointOnMap?.(Number(btn.dataset.fid)));
    });

    container.querySelectorAll('.js-admin-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        adminState.confirmDeleteId = Number(btn.dataset.dbid);
        renderSelf();
      });
    });

    container.querySelectorAll('.js-cancel-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        adminState.confirmDeleteId = null;
        renderSelf();
      });
    });

    container.querySelectorAll('.js-confirm-del').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const dbId = Number(btn.dataset.dbid);
        adminState.isSyncing = true;
        renderSelf();
        try {
          await deletePointInSupabase(dbId);
          adminState.confirmDeleteId = null;
          if (adminState.editingDbId === dbId) {
            adminState.editingDbId = null;
            adminState.draft = createInitialAdminState().draft;
          }
          adminState.feedback = { type: 'success', text: `Data titik #${dbId} berhasil dihapus dari Supabase.` };
          showToast(`Titik #${dbId} dihapus — Peta 2D & 3D diperbarui.`, 'success');
          adminState.isSyncing = false;
          await onDataMutated?.();
        } catch (err) {
          adminState.isSyncing = false;
          adminState.feedback = { type: 'error', text: `Gagal menghapus: ${err.message}` };
          showToast(`Gagal menghapus: ${err.message}`, 'error');
          renderSelf();
        }
      });
    });

    return;
  }

  // =========================================================================
  // LOGIN GATE
  // =========================================================================
  container.innerHTML = `
    <div class="admin-container">
      <div class="ceramic-card admin-status-strip">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          ${statusBadge}
          <span style="font-size:12.5px;color:var(--ink-secondary);">
            Autentikasi Administrator menggunakan <strong>Supabase Auth</strong> + kebijakan Row Level Security (RLS).
          </span>
        </div>
      </div>

      ${feedbackHtml}
      ${errorConnHtml}

      <div class="admin-auth-single">
        <form id="admin-login-form" class="ceramic-card form-card">
          <div>
            <span class="eyebrow">PORTAL ADMINISTRATOR SIG</span>
            <h1 style="font-size:26px;margin:8px 0 6px;">Login Dashboard CRUD</h1>
            <p style="font-size:13.5px;color:var(--ink-secondary);margin:0;">
              Masuk menggunakan akun Administrator yang terdaftar di <strong>Supabase Authentication</strong>
              untuk menambah, menyunting, atau menghapus titik pengamatan mikroiklim secara live.
            </p>
          </div>

          <div>
            <label class="field-label" for="login-email">Email Administrator</label>
            <input id="login-email" class="field-input" type="email" required placeholder="admin@kampus.ac.id" ${cfg.url ? '' : 'disabled'} />
          </div>

          <div>
            <label class="field-label" for="login-password">Kata Sandi</label>
            <input id="login-password" class="field-input" type="password" required placeholder="••••••••" ${cfg.url ? '' : 'disabled'} />
          </div>

          <button type="submit" class="btn-tactile" id="btn-login-submit" ${cfg.url ? '' : 'disabled'}>
            Masuk ke Dashboard CRUD
          </button>

          ${
            !cfg.url
              ? `<p style="font-size:12px;color:var(--ink-muted);margin:0;">Konfigurasi <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> di file <code>.env</code> belum terdeteksi.</p>`
              : ''
          }
        </form>
      </div>
    </div>
  `;

  container.querySelector('#admin-login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = container.querySelector('#login-email').value;
    const password = container.querySelector('#login-password').value;
    const btn = container.querySelector('#btn-login-submit');
    btn.disabled = true;
    btn.textContent = 'Memverifikasi...';
    try {
      const nextSession = await signInAdmin(email, password);
      adminState.feedback = { type: 'success', text: `Selamat datang, ${nextSession.user?.email}.` };
      showToast(`Login berhasil: ${nextSession.user?.email}`, 'success');
      onSessionChanged?.(nextSession);
    } catch (err) {
      adminState.feedback = { type: 'error', text: `Login gagal: ${err.message}` };
      showToast(`Login gagal: ${err.message}`, 'error');
      renderSelf();
    }
  });
}
