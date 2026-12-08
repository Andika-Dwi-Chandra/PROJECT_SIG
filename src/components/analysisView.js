import { computeWeightedDecisionScores } from '../analysis/spatialAnalysis.js';
import {
  STUDIO_PALETTE,
  formatDateID,
  getThermalColor,
  renderBuildingSymbolSvg,
} from '../design-system/cartography.js';
import { escapeHtml } from '../utils/html.js';

function getZonaPillCls(zona) {
  if (zona === 'Zona Panas Tinggi') return 'is-hot';
  if (zona === 'Zona Panas Sedang') return 'is-warm';
  if (zona === 'Zona Sejuk') return 'is-cool';
  return 'is-neutral';
}

export function renderAnalysisView(
  container,
  datasets,
  state,
  { onWeightsChange, onFocusKelurahanOnMap, onFocusKecamatanOnMap }
) {
  let rankSortMode = state.analysisRankSort || 'priority'; // 'priority' | 'temp' | 'veg'
  let showAllKecamatan = false;
  const ranked = computeWeightedDecisionScores(datasets.surveyedKelurahanFeatures, state.weights);
  const kecList = datasets.kecamatanSummary || [];

  const hotspotsByTemp = [...ranked].sort((a, b) => b.suhu_avg - a.suhu_avg || b.skor_uhi - a.skor_uhi);
  const coolestByVeg = [...ranked].sort((a, b) => a.suhu_avg - b.suhu_avg || b.veg_avg - a.veg_avg);
  const topHotspot = hotspotsByTemp[0] || { kelurahan: '-', suhu_avg: 0, skor_uhi: 0 };
  const topCool = coolestByVeg[0] || { kelurahan: '-', suhu_avg: 0, veg_avg: 0 };

  const computeWeightPercents = (w) => {
    const sum = (w.temp || 0) + (w.veg || 0) + (w.buffer || 0);
    if (sum <= 0) return { pctT: 0, pctV: 0, pctB: 0 };
    const pctT = Math.round((w.temp / sum) * 100);
    const pctV = Math.round((w.veg / sum) * 100);
    return { pctT, pctV, pctB: Math.max(0, 100 - pctT - pctV) };
  };

  const { pctT, pctV, pctB } = computeWeightPercents(state.weights);

  container.innerHTML = `
    <div class="bento-dashboard">
      <!-- HEADER -->
      <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;">
        <h1 style="font-size:clamp(26px,3vw,36px);font-weight:800;">
          Analisis Spasial &amp; Dukungan Keputusan
        </h1>
        <button type="button" class="btn-tactile" id="btn-view-priority-map">
          <span>Lihat Choropleth Prioritas di Peta</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>

      <!-- ROW 1: UNIFIED ARCHITECTURAL KPI RIBBON (NO 4 FLOATING CARDS) -->
      <section class="analysis-kpi-ribbon" aria-label="Ringkasan KPI Mikroiklim Live">
        <div class="kpi-ribbon-cell">
          <div class="kpi-ribbon-label">Suhu Rata-rata Kota</div>
          <div class="bento-kpi-val">${datasets.summary.avgTemp}°C</div>
          <div class="kpi-ribbon-sub">
            Rentang <span class="mono">${datasets.summary.minTemp}° – ${datasets.summary.maxTemp}°C</span> · THI ${datasets.summary.avgThi}°
          </div>
        </div>

        <button type="button" class="kpi-ribbon-cell is-interactive js-kpi-jump" data-kel="${escapeHtml(topHotspot.kelurahan)}">
          <div class="kpi-ribbon-label">Hotspot Tertinggi</div>
          <div class="kpi-ribbon-title" style="color:#b91c1c;">
            ${escapeHtml(topHotspot.kelurahan)}
          </div>
          <div class="kpi-ribbon-sub">
            Avg <span class="mono"><strong>${Number(topHotspot.suhu_avg).toFixed(1)}°C</strong></span> · Klik untuk terbang →
          </div>
        </button>

        <button type="button" class="kpi-ribbon-cell is-interactive js-kpi-jump" data-kel="${escapeHtml(topCool.kelurahan)}">
          <div class="kpi-ribbon-label">Zona Ternyaman / Sejuk</div>
          <div class="kpi-ribbon-title" style="color:#047857;">
            ${escapeHtml(topCool.kelurahan)}
          </div>
          <div class="kpi-ribbon-sub">
            Avg <span class="mono"><strong>${Number(topCool.suhu_avg).toFixed(1)}°C</strong></span> · RTH ${topCool.veg_avg}/9 →
          </div>
        </button>

        <div class="kpi-ribbon-cell">
          <div class="kpi-ribbon-label">Sebaran Titik &amp; Zona</div>
          <div class="bento-kpi-val">${datasets.summary.pointCount} <span style="font-size:14px;font-weight:500;color:var(--ink-muted);">titik</span></div>
          <div id="kpi-tier-summary" class="kpi-ribbon-sub"></div>
        </div>
      </section>

      <!-- WEIGHTED OVERLAY CONTROL BAND -->
      <section class="editorial-band">
        <div class="editorial-band-head">
          <div>
            <h2 style="font-size:19px;">Simulasi Pembobotan Kriteria (Weighted Overlay MCDA)</h2>
            <p style="font-size:13.5px;color:var(--ink-secondary);margin:3px 0 0;">
              Menggabungkan Suhu Rata-rata, Defisit Vegetasi (10 − RTH), dan Kepadatan Buffer Jalan 50m.
            </p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;" role="group" aria-label="Preset Bobot MCDA">
            <button type="button" class="btn-sm" data-preset="45,35,20" aria-pressed="false">Seimbang (45/35/20)</button>
            <button type="button" class="btn-sm" data-preset="65,25,10" aria-pressed="false">Fokus Suhu (65/25/10)</button>
            <button type="button" class="btn-sm" data-preset="30,55,15" aria-pressed="false">Fokus Vegetasi (30/55/15)</button>
          </div>
        </div>

        <div class="mcda-sliders-grid">
          <div class="range-row" style="margin:0;">
            <div class="range-label">
              <label for="w-temp">Bobot Suhu Udara</label>
              <strong class="mono" id="lbl-w-temp">${pctT}%</strong>
            </div>
            <input type="range" id="w-temp" name="weight_temp" min="0" max="100" value="${state.weights.temp}" />
          </div>
          <div class="range-row" style="margin:0;">
            <div class="range-label">
              <label for="w-veg">Bobot Defisit Vegetasi</label>
              <strong class="mono" id="lbl-w-veg">${pctV}%</strong>
            </div>
            <input type="range" id="w-veg" name="weight_veg" min="0" max="100" value="${state.weights.veg}" />
          </div>
          <div class="range-row" style="margin:0;">
            <div class="range-label">
              <label for="w-buffer">Bobot Kepadatan Buffer 50m</label>
              <strong class="mono" id="lbl-w-buffer">${pctB}%</strong>
            </div>
            <input type="range" id="w-buffer" name="weight_buffer" min="0" max="100" value="${state.weights.buffer}" />
          </div>
        </div>
      </section>

      <!-- ROW 2: RANKING 14 KELURAHAN -->
      <section class="editorial-band">
        <div class="editorial-band-head">
          <div>
            <h2 style="font-size:19px;">Peringkat ${ranked.length} Kelurahan (Klik untuk Terbang ke Peta)</h2>
            <div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">Pilih urutan peringkat interaktif</div>
          </div>
          <div style="display:flex;gap:4px;" role="group" aria-label="Urutan Peringkat Kelurahan">
            <button type="button" class="btn-sm ${rankSortMode === 'priority' ? 'is-active' : ''}" data-ranksort="priority" aria-pressed="${rankSortMode === 'priority'}">MCDA</button>
            <button type="button" class="btn-sm ${rankSortMode === 'temp' ? 'is-active' : ''}" data-ranksort="temp" aria-pressed="${rankSortMode === 'temp'}">Suhu °C</button>
            <button type="button" class="btn-sm ${rankSortMode === 'veg' ? 'is-active' : ''}" data-ranksort="veg" aria-pressed="${rankSortMode === 'veg'}">RTH Tertinggi</button>
          </div>
        </div>
        <div id="bento-ranking-bars" class="ranking-bars-grid"></div>
      </section>

      <!-- ROW 3: 3-COLUMN ARCHITECTURAL DECISION MATRIX (LIVE SYNC WITH MCDA WEIGHTS) -->
      <section id="dss-cards-grid" class="dss-matrix-row" aria-label="Matriks Rekomendasi Kebijakan"></section>

      <!-- ROW 3B: LIST RATA-RATA HASIL SURVEI PER KECAMATAN -->
      <section class="editorial-band" aria-label="List Rata-rata Survei per Kecamatan">
        <div class="editorial-band-head">
          <div>
            <h2 style="font-size:19px;">List Rata-rata Hasil Survei per Kecamatan</h2>
            <div style="font-size:13px;color:var(--ink-secondary);margin-top:3px;">
              Menampilkan nilai rata-rata suhu, kelembapan, vegetasi/RTH, indeks THI, dan klasifikasi zona mikroiklim per kecamatan di Kota Pekanbaru.
            </div>
          </div>
          <div style="display:flex;gap:6px;" role="group" aria-label="Filter Kecamatan">
            <button type="button" class="btn-sm is-active" id="btn-kec-surveyed" aria-pressed="true">Tersurvei (${datasets.summary.surveyedKecamatanCount})</button>
            <button type="button" class="btn-sm" id="btn-kec-all" aria-pressed="false">Semua (${datasets.summary.totalKecamatanCount})</button>
          </div>
        </div>

        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Kecamatan &amp; Cakupan</th>
                <th>Titik</th>
                <th>Suhu Avg (Min–Max)</th>
                <th>RH Avg</th>
                <th>RTH Avg</th>
                <th>THI Avg</th>
                <th>UHI Avg</th>
                <th>Status Zona</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody id="kecamatan-summary-tbody"></tbody>
          </table>
        </div>
      </section>

      <!-- DETAIL DATA EXPLORER TABLE -->
      <section class="editorial-band">
        <div class="editorial-band-head">
          <div>
            <h2 style="font-size:19px;">Daftar Lengkap Titik Survei (${datasets.summary.pointCount} Titik)</h2>
            <div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">Padanan Point-in-Polygon dan Indeks Kenyamanan (THI)</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="search" id="survey-table-search" name="survey_search" autocomplete="off" aria-label="Cari jalan atau kelurahan pada tabel titik survei" class="search-input" style="width:220px;" placeholder="Cari jalan / kelurahan…" />
            <select id="survey-table-sort" name="survey_sort" aria-label="Urutkan tabel titik survei" class="select-input" style="width:200px;">
              <option value="fid-asc">Urutan FID (Menaik)</option>
              <option value="temp-desc">Suhu Tertinggi</option>
              <option value="temp-asc">Suhu Terendah</option>
              <option value="veg-asc">Vegetasi Terendah</option>
              <option value="veg-desc">Vegetasi Tertinggi</option>
            </select>
          </div>
        </div>
        <div class="data-table-wrap" style="max-height:360px;overflow-y:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>FID</th>
                <th>Nama Ruas</th>
                <th>Kelurahan</th>
                <th>Bangunan</th>
                <th>Suhu</th>
                <th>THI</th>
                <th>RH</th>
                <th>RTH</th>
              </tr>
            </thead>
            <tbody id="survey-points-tbody"></tbody>
          </table>
        </div>
      </section>
    </div>
  `;

  function renderDssAndTierSummary(updated) {
    const tierHigh = updated.filter((r) => r.tier === 'Prioritas Tinggi');
    const tierMid = updated.filter((r) => r.tier === 'Prioritas Sedang');
    const tierLow = updated.filter((r) => r.tier === 'Terjaga');

    const tierKpiEl = container.querySelector('#kpi-tier-summary');
    if (tierKpiEl) {
      tierKpiEl.innerHTML = `
        <span style="color:var(--zone-hot);font-weight:700;">${tierHigh.length} Tinggi</span> ·
        <span style="color:var(--zone-warm);font-weight:700;">${tierMid.length} Sedang</span> ·
        <span style="color:var(--zone-cool);font-weight:700;">${tierLow.length} Terjaga</span>
      `;
    }

    const dssGrid = container.querySelector('#dss-cards-grid');
    if (!dssGrid) return;

    const renderChips = (list, emptyText) =>
      list.length
        ? list
            .map(
              (r) =>
                `<button type="button" class="btn-sm js-jump-kel" data-kel="${escapeHtml(r.kelurahan)}">${escapeHtml(r.kelurahan.replace(/^Kel\.\s*/i, ''))} (${r.priorityScore})</button>`
            )
            .join('')
        : `<span style="font-size:12px;color:var(--ink-muted);">${emptyText}</span>`;

    dssGrid.innerHTML = `
      <article class="dss-matrix-col">
        <div class="dss-col-head">
          <span class="zone-pill is-hot">Prioritas Tinggi</span>
          <span class="mono" style="font-size:12px;font-weight:700;color:var(--ink-secondary);">${tierHigh.length} Kel.</span>
        </div>
        <h3 style="font-size:16.5px;margin:12px 0 6px;">Intervensi RTH Intensif &amp; Kanopi</h3>
        <p style="font-size:13px;color:var(--ink-secondary);margin:0 0 12px;">
          Fokus penanaman pohon peneduh bertajuk lebar di koridor komersial-arteri dan penggunaan material permukaan reflektif (cool pavement).
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${renderChips(tierHigh, 'Tidak ada kelurahan berstatus Prioritas Tinggi.')}
        </div>
      </article>

      <article class="dss-matrix-col">
        <div class="dss-col-head">
          <span class="zone-pill is-warm">Prioritas Sedang</span>
          <span class="mono" style="font-size:12px;font-weight:700;color:var(--ink-secondary);">${tierMid.length} Kel.</span>
        </div>
        <h3 style="font-size:16.5px;margin:12px 0 6px;">Koridor Hijau &amp; Pemantauan</h3>
        <p style="font-size:13px;color:var(--ink-secondary);margin:0 0 12px;">
          Optimalisasi jalur hijau median serta sempadan jalan pada kawasan permukiman-perdagangan dengan tekanan buffer 50m menengah.
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${renderChips(tierMid, 'Tidak ada kelurahan pada tier Sedang.')}
        </div>
      </article>

      <article class="dss-matrix-col">
        <div class="dss-col-head">
          <span class="zone-pill is-cool">Zona Konservasi RTH</span>
          <span class="mono" style="font-size:12px;font-weight:700;color:var(--ink-secondary);">${tierLow.length} Kel.</span>
        </div>
        <h3 style="font-size:16.5px;margin:12px 0 6px;">Perlindungan Tutupan Vegetasi</h3>
        <p style="font-size:13px;color:var(--ink-secondary);margin:0 0 12px;">
          Pertahankan ruang terbuka hijau eksisting agar tidak terkonversi menjadi area kedap air, sekaligus dijadikan sabuk penyangga termal.
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${renderChips(tierLow, 'Tidak ada kelurahan pada tier Terjaga.')}
        </div>
      </article>
    `;

    dssGrid.querySelectorAll('.js-jump-kel').forEach((el) => {
      el.addEventListener('click', () => onFocusKelurahanOnMap?.(el.dataset.kel));
    });
  }

  function syncPresetButtons() {
    const curKey = `${state.weights.temp},${state.weights.veg},${state.weights.buffer}`;
    container.querySelectorAll('[data-preset]').forEach((btn) => {
      const match = btn.dataset.preset === curKey;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  }

  function updateRankingAndWeights() {
    const updated = computeWeightedDecisionScores(datasets.surveyedKelurahanFeatures, state.weights);
    const { pctT: pT, pctV: pV, pctB: pB } = computeWeightPercents(state.weights);

    container.querySelector('#lbl-w-temp').textContent = `${pT}%`;
    container.querySelector('#lbl-w-veg').textContent = `${pV}%`;
    container.querySelector('#lbl-w-buffer').textContent = `${pB}%`;
    syncPresetButtons();

    let displayRows = [...updated];
    if (rankSortMode === 'temp') {
      displayRows.sort((a, b) => b.suhu_avg - a.suhu_avg);
    } else if (rankSortMode === 'veg') {
      displayRows.sort((a, b) => b.veg_avg - a.veg_avg);
    }

    const barsHost = container.querySelector('#bento-ranking-bars');
    if (displayRows.length === 0) {
      barsHost.innerHTML = `<div style="padding:14px;font-size:13px;color:var(--ink-muted);">Belum ada kelurahan tersurvei untuk dihitung peringkatnya.</div>`;
    } else {
      barsHost.innerHTML = displayRows
        .map((row) => {
          let pct = row.priorityScore;
          let valText = `${row.priorityScore}`;
          let fillCol =
            row.tier === 'Prioritas Tinggi'
              ? STUDIO_PALETTE.hot
              : row.tier === 'Prioritas Sedang'
              ? STUDIO_PALETTE.warm
              : STUDIO_PALETTE.cool;

          if (rankSortMode === 'temp') {
            pct = Math.min(100, Math.max(15, ((row.suhu_avg - 25) / 10) * 100));
            valText = `${row.suhu_avg.toFixed(1)}°C`;
            fillCol = getThermalColor(row.suhu_avg);
          } else if (rankSortMode === 'veg') {
            pct = Math.min(100, Math.max(12, (row.veg_avg / 9) * 100));
            valText = `${row.veg_avg.toFixed(1)}/9`;
            fillCol = row.veg_avg >= 6 ? STUDIO_PALETTE.cool : row.veg_avg >= 4 ? STUDIO_PALETTE.comfortWarm : STUDIO_PALETTE.warm;
          }

          return `
            <button type="button" class="ranking-bar-row js-jump-kel" data-kel="${escapeHtml(row.kelurahan)}" title="Klik untuk fokus ke ${escapeHtml(row.kelurahan)} di peta">
              <span style="font-size:12.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                ${escapeHtml(row.kelurahan.replace(/^Kel\.\s*/i, ''))}
              </span>
              <span class="ranking-track" aria-hidden="true">
                <span class="ranking-fill" style="transform:scaleX(${(pct / 100).toFixed(3)});background:${fillCol};"></span>
              </span>
              <span class="mono" style="font-size:12px;font-weight:700;text-align:right;color:${fillCol};">
                ${valText}
              </span>
            </button>
          `;
        })
        .join('');

      barsHost.querySelectorAll('.js-jump-kel').forEach((el) => {
        el.addEventListener('click', () => onFocusKelurahanOnMap?.(el.dataset.kel));
      });
    }

    renderDssAndTierSummary(updated);
    onWeightsChange?.(updated);
  }

  function updateSurveyTable() {
    const query = (container.querySelector('#survey-table-search')?.value || '').trim().toLowerCase();
    const sortMode = container.querySelector('#survey-table-sort')?.value || 'fid-asc';

    let rows = datasets.titik.features.map((f) => f.properties);
    if (query) {
      rows = rows.filter(
        (p) =>
          p.Title.toLowerCase().includes(query) ||
          p.kelurahan.toLowerCase().includes(query) ||
          p.BangunanNorm.toLowerCase().includes(query)
      );
    }

    rows = [...rows].sort((a, b) => {
      if (sortMode === 'temp-desc') return b.Suhu_C - a.Suhu_C;
      if (sortMode === 'temp-asc') return a.Suhu_C - b.Suhu_C;
      if (sortMode === 'veg-asc') return a.Vegetasi - b.Vegetasi;
      if (sortMode === 'veg-desc') return b.Vegetasi - a.Vegetasi;
      return a.FID - b.FID;
    });

    const tbody = container.querySelector('#survey-points-tbody');
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:20px;color:var(--ink-muted);">Tidak ditemukan titik survei yang cocok dengan pencarian Anda.</td></tr>`;
      return;
    }

    tbody.innerHTML = rows
      .map((p) => {
        const tCol = getThermalColor(p.Suhu_C);
        const humDisplay = p.Kelembapan > 0 ? `${p.Kelembapan}%` : `<span style="color:var(--ink-muted);">N/A</span>`;
        const thiDisplay = p.THI != null ? `${p.THI}°` : `<span style="color:var(--ink-muted);">-</span>`;
        return `
          <tr>
            <td class="mono">${p.FID}</td>
            <td><strong>${escapeHtml(p.Title)}</strong><div style="font-size:11.5px;color:var(--ink-muted);">${escapeHtml(formatDateID(p.Date_Creat))}</div></td>
            <td>${escapeHtml(p.kelurahan)}</td>
            <td style="font-size:12px;">
              <span style="display:inline-flex;align-items:center;gap:6px;">
                ${renderBuildingSymbolSvg(p.BangunanNorm, 18)}
                <span>${escapeHtml(p.BangunanNorm)}</span>
              </span>
            </td>
            <td class="mono"><strong style="color:${tCol};">${p.Suhu_C}°C</strong></td>
            <td class="mono">${thiDisplay}</td>
            <td class="mono">${humDisplay}</td>
            <td class="mono">${p.Vegetasi}/9</td>
          </tr>
        `;
      })
      .join('');
  }

  // Event bindings
  const wTempEl = container.querySelector('#w-temp');
  const wVegEl = container.querySelector('#w-veg');
  const wBufEl = container.querySelector('#w-buffer');

  [wTempEl, wVegEl, wBufEl].forEach((el) => {
    el?.addEventListener('input', () => {
      state.weights.temp = Number(wTempEl.value);
      state.weights.veg = Number(wVegEl.value);
      state.weights.buffer = Number(wBufEl.value);
      updateRankingAndWeights();
    });
  });

  container.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [t, v, b] = btn.dataset.preset.split(',').map(Number);
      state.weights.temp = t;
      state.weights.veg = v;
      state.weights.buffer = b;
      wTempEl.value = t;
      wVegEl.value = v;
      wBufEl.value = b;
      updateRankingAndWeights();
    });
  });

  container.querySelectorAll('[data-ranksort]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rankSortMode = btn.dataset.ranksort;
      state.analysisRankSort = rankSortMode;
      container.querySelectorAll('[data-ranksort]').forEach((b) => {
        const isAct = b === btn;
        b.classList.toggle('is-active', isAct);
        b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      });
      updateRankingAndWeights();
    });
  });

  container.querySelectorAll('.js-kpi-jump').forEach((el) => {
    el.addEventListener('click', () => onFocusKelurahanOnMap?.(el.dataset.kel));
  });

  container.querySelector('#btn-view-priority-map')?.addEventListener('click', () => {
    onFocusKelurahanOnMap?.(null, 'priority_score');
  });

  function renderKecamatanTable() {
    const tbody = container.querySelector('#kecamatan-summary-tbody');
    if (!tbody) return;
    const rows = showAllKecamatan ? kecList : kecList.filter((k) => k.hasSurvey);

    tbody.innerHTML = rows
      .map((k) => {
        const zCls = getZonaPillCls(k.zona_panas);
        const tempCell = k.hasSurvey
          ? `<strong class="mono" style="color:${getThermalColor(k.suhu_avg)};">${k.suhu_avg.toFixed(1)}°C</strong> <span class="mono" style="font-size:11.5px;color:var(--ink-muted);">(${k.suhu_min}–${k.suhu_max}°)</span>`
          : `<span style="color:var(--ink-muted);">-</span>`;
        const kelChips = k.surveyedKelNames.length
          ? k.surveyedKelNames.map((n) => n.replace(/^Kel\.\s*/i, '')).join(', ')
          : `${k.totalKelCount} kelurahan (belum disurvei)`;
        return `
          <tr>
            <td>
              <strong>${escapeHtml(k.kecamatan)}</strong>
              <div style="font-size:11.5px;color:var(--ink-muted);max-width:250px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(kelChips)}">
                ${escapeHtml(kelChips)}
              </div>
            </td>
            <td class="mono">${k.pointCount} pt <span style="font-size:11.5px;color:var(--ink-muted);">(${k.surveyedKelCount}/${k.totalKelCount} kel)</span></td>
            <td>${tempCell}</td>
            <td class="mono">${k.kel_avg != null ? `${k.kel_avg}%` : '-'}</td>
            <td class="mono">${k.veg_avg != null ? `${k.veg_avg}/9` : '-'}</td>
            <td class="mono">${k.thi_avg != null ? `${k.thi_avg}°` : '-'}</td>
            <td class="mono">${k.skor_uhi_avg != null ? k.skor_uhi_avg : '-'}</td>
            <td><span class="zone-pill ${zCls}">${escapeHtml(k.zona_panas)}</span></td>
            <td>
              <button type="button" class="btn-sm js-jump-kec" data-kec="${escapeHtml(k.kecamatan)}">Fokus</button>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('.js-jump-kec').forEach((btn) => {
      btn.addEventListener('click', () => onFocusKecamatanOnMap?.(btn.dataset.kec));
    });
  }

  container.querySelector('#btn-kec-surveyed')?.addEventListener('click', () => {
    showAllKecamatan = false;
    const btnS = container.querySelector('#btn-kec-surveyed');
    const btnA = container.querySelector('#btn-kec-all');
    btnS?.classList.add('is-active');
    btnS?.setAttribute('aria-pressed', 'true');
    btnA?.classList.remove('is-active');
    btnA?.setAttribute('aria-pressed', 'false');
    renderKecamatanTable();
  });

  container.querySelector('#btn-kec-all')?.addEventListener('click', () => {
    showAllKecamatan = true;
    const btnS = container.querySelector('#btn-kec-surveyed');
    const btnA = container.querySelector('#btn-kec-all');
    btnA?.classList.add('is-active');
    btnA?.setAttribute('aria-pressed', 'true');
    btnS?.classList.remove('is-active');
    btnS?.setAttribute('aria-pressed', 'false');
    renderKecamatanTable();
  });

  container.querySelector('#survey-table-search')?.addEventListener('input', updateSurveyTable);
  container.querySelector('#survey-table-sort')?.addEventListener('change', updateSurveyTable);

  updateRankingAndWeights();
  renderKecamatanTable();
  updateSurveyTable();
}
