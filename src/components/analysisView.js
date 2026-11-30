import { computeWeightedDecisionScores } from '../analysis/spatialAnalysis.js';
import { getThermalColor } from '../map/symbology.js';
import { escapeHtml } from '../utils/html.js';

export function renderAnalysisView(
  container,
  datasets,
  state,
  { onWeightsChange, onFocusKelurahanOnMap, onFocusPointOnMap }
) {
  const ranked = computeWeightedDecisionScores(datasets.surveyedKelurahanFeatures, state.weights);
  const sumW = (state.weights.temp + state.weights.veg + state.weights.buffer) || 1;
  const pctT = Math.round((state.weights.temp / sumW) * 100);
  const pctV = Math.round((state.weights.veg / sumW) * 100);
  const pctB = 100 - pctT - pctV;

  const intersectRows = Array.from(datasets.intersectByKel.values()).sort(
    (a, b) => b.bufferPct - a.bufferPct
  );

  container.innerHTML = `
    <div class="analysis-container">
      <!-- HEADER -->
      <section>
        <div class="eyebrow">ANALISIS SPASIAL &amp; PENGAMBILAN KEPUTUSAN</div>
        <h1 class="masthead-title" style="font-size:clamp(26px,3vw,36px);margin-bottom:8px;">
          Matriks Prioritas Intervensi &amp; Audit Data Survei
        </h1>
        <p class="masthead-lead" style="margin-bottom:0;">
          Menggabungkan hasil <strong>Spatial Join</strong> (suhu &amp; vegetasi per kelurahan) dan
          <strong>Intersect Buffer 50m</strong> (intensitas koridor jalan) menggunakan pembobotan
          <em>Weighted Overlay</em> untuk menentukan kelurahan prioritas penanaman pohon peneduh
          dan mitigasi panas koridor jalan.
        </p>
      </section>

      <!-- WEIGHTED OVERLAY CONTROLS -->
      <section>
        <div class="section-heading-row" style="margin-bottom:12px;">
          <div>
            <h2 class="section-title" style="font-size:21px;">1. Simulasi Pembobotan Kriteria (Weighted Overlay)</h2>
            <p class="section-desc">
              Geser bobot kriteria sesuai fokus kebijakan. Perubahan otomatis memperbarui peringkat tabel dan
              mode tema <strong>Skor Prioritas (MCDA)</strong> pada peta OpenLayers.
            </p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn-sm" data-preset="45,35,20">Seimbang (45/35/20)</button>
            <button type="button" class="btn-sm" data-preset="65,25,10">Fokus Suhu (65/25/10)</button>
            <button type="button" class="btn-sm" data-preset="30,55,15">Fokus Vegetasi (30/55/15)</button>
          </div>
        </div>

        <div class="decision-weights-bar">
          <div class="range-row" style="margin-top:0;">
            <div class="range-label">
              <span>Bobot Suhu Rata-rata</span>
              <strong class="mono" id="lbl-w-temp">${pctT}%</strong>
            </div>
            <input type="range" id="w-temp" min="0" max="100" value="${state.weights.temp}" />
          </div>
          <div class="range-row" style="margin-top:0;">
            <div class="range-label">
              <span>Bobot Defisit Vegetasi</span>
              <strong class="mono" id="lbl-w-veg">${pctV}%</strong>
            </div>
            <input type="range" id="w-veg" min="0" max="100" value="${state.weights.veg}" />
          </div>
          <div class="range-row" style="margin-top:0;">
            <div class="range-label">
              <span>Bobot Kepadatan Buffer Jalan</span>
              <strong class="mono" id="lbl-w-buffer">${pctB}%</strong>
            </div>
            <input type="range" id="w-buffer" min="0" max="100" value="${state.weights.buffer}" />
          </div>
          <button type="button" class="btn-primary" id="btn-view-priority-map" style="white-space:nowrap;">
            Tampilkan di Peta
          </button>
        </div>
      </section>

      <!-- RANKED DECISION MATRIX -->
      <section>
        <div class="data-table-wrap">
          <table class="data-table" id="decision-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Kelurahan &amp; Lahan</th>
                <th>Titik</th>
                <th>Suhu Avg (Max)</th>
                <th>Veg</th>
                <th>Buffer 50m</th>
                <th>Skor</th>
                <th>Kategori</th>
                <th>Rekomendasi Intervensi</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody id="decision-tbody"></tbody>
          </table>
        </div>
      </section>

      <!-- INTERSECT BREAKDOWN -->
      <section>
        <div class="section-heading-row" style="margin-bottom:12px;">
          <div>
            <h2 class="section-title" style="font-size:21px;">
              2. Audit Hasil Overlay Intersect (Buffer 50m × 14 Kelurahan)
            </h2>
            <p class="section-desc">
              Layer <code>Hasil_Intersect_Buffer_Kelurahan</code> memiliki <strong>16 record geometri</strong>
              karena <em>Kel. Kota Tinggi</em> (19,83 ha + 0,00007 ha) dan <em>Kel. Rintis</em> (19,16 ha + 0,00007 ha)
              masing-masing terpotong menjadi 2 fragmen di perbatasan poligon.
            </p>
          </div>
        </div>

        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Kelurahan</th>
                <th>Kecamatan</th>
                <th>Fragmen Intersect</th>
                <th>Luas Kelurahan (ha)</th>
                <th>Luas Irisan Buffer 50m (Luas_ha_1)</th>
                <th>% Wilayah dlm Buffer 50m</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${intersectRows
                .map(
                  (r) => `
                <tr>
                  <td><strong>${r.kelurahan}</strong></td>
                  <td>${r.kecamatan}</td>
                  <td class="mono">${r.fragmentCount} fragmen</td>
                  <td class="mono">${r.kelHa.toFixed(2)} ha</td>
                  <td class="mono"><strong>${r.totalBufferHa.toFixed(2)} ha</strong></td>
                  <td>
                    <div class="score-bar-track">
                      <div class="score-bar-fill" style="width:${Math.min(100, r.bufferPct)}%;background:#2A5C82;"></div>
                    </div>
                    <span class="mono">${r.bufferPct.toFixed(2)}%</span>
                  </td>
                  <td>
                    <button type="button" class="btn-sm js-jump-kel" data-kel="${r.kelurahan}">
                      Fokus Peta
                    </button>
                  </td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>

      <!-- 30 SURVEY POINTS EXPLORER -->
      <section>
        <div class="section-heading-row" style="margin-bottom:12px;">
          <div>
            <h2 class="section-title" style="font-size:21px;">3. Eksplorasi 30 Titik Pengamatan Survei Lapangan</h2>
            <p class="section-desc">
              Daftar seluruh ruas pengamatan yang telah dipadankan dengan kelurahan masing-masing melalui
              <strong>Spatial Query (Point-in-Polygon)</strong>.
            </p>
          </div>
        </div>

        <div class="table-toolbar">
          <input
            type="search"
            id="survey-table-search"
            class="search-input"
            style="max-width:300px;"
            placeholder="Cari nama jalan, kelurahan, atau bangunan..."
          />
          <select id="survey-table-sort" class="select-input" style="max-width:240px;">
            <option value="fid-asc">Urutkan: FID (0 → 29)</option>
            <option value="temp-desc">Urutkan: Suhu Tertinggi</option>
            <option value="temp-asc">Urutkan: Suhu Terendah</option>
            <option value="veg-asc">Urutkan: Vegetasi Terendah</option>
            <option value="veg-desc">Urutkan: Vegetasi Tertinggi</option>
            <option value="width-desc">Urutkan: Jalan Terlebar</option>
          </select>
        </div>

        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>FID</th>
                <th>Nama Ruas / Lokasi</th>
                <th>Kelurahan (Spatial Query)</th>
                <th>Kategori Bangunan</th>
                <th>Suhu</th>
                <th>Kelembapan</th>
                <th>Vegetasi</th>
                <th>Lebar / Elevasi</th>
                <th>Peta</th>
              </tr>
            </thead>
            <tbody id="survey-points-tbody"></tbody>
          </table>
        </div>
      </section>
    </div>
  `;

  function updateDecisionTable() {
    const updated = computeWeightedDecisionScores(datasets.surveyedKelurahanFeatures, state.weights);
    const s = (state.weights.temp + state.weights.veg + state.weights.buffer) || 1;
    const pT = Math.round((state.weights.temp / s) * 100);
    const pV = Math.round((state.weights.veg / s) * 100);
    const pB = 100 - pT - pV;

    container.querySelector('#lbl-w-temp').textContent = `${pT}%`;
    container.querySelector('#lbl-w-veg').textContent = `${pV}%`;
    container.querySelector('#lbl-w-buffer').textContent = `${pB}%`;

    const tbody = container.querySelector('#decision-tbody');
    tbody.innerHTML = updated
      .map((row) => {
        const tierCls =
          row.tier === 'Prioritas Tinggi'
            ? 'tier-high'
            : row.tier === 'Prioritas Sedang'
            ? 'tier-mid'
            : 'tier-low';
        const barColor =
          row.tier === 'Prioritas Tinggi'
            ? '#B33224'
            : row.tier === 'Prioritas Sedang'
            ? '#D48A29'
            : '#2C7559';
        return `
          <tr>
            <td class="mono"><strong>#${row.rank}</strong></td>
            <td><strong>${escapeHtml(row.kelurahan)}</strong><br><span style="font-size:11.5px;color:var(--ink-muted);">${escapeHtml(row.kecamatan)} · ${escapeHtml(row.jns_lahan)}</span></td>
            <td class="mono">${row.jml_titik}</td>
            <td class="mono">${row.suhu_avg.toFixed(1)}°C <span style="color:var(--ink-muted);">(${row.suhu_max.toFixed(1)}°)</span></td>
            <td class="mono">${row.veg_avg.toFixed(2)}</td>
            <td class="mono">${row.buffer_ha.toFixed(1)} ha<br><span style="font-size:11px;color:var(--ink-muted);">(${row.buffer_pct.toFixed(1)}%)</span></td>
            <td>
              <div class="score-bar-track" style="width:66px;">
                <div class="score-bar-fill" style="width:${row.priorityScore}%;background:${barColor};"></div>
              </div>
              <strong class="mono">${row.priorityScore}</strong>
            </td>
            <td><span class="tier-badge ${tierCls}">${row.tier}</span></td>
            <td style="max-width:215px;font-size:12px;color:var(--ink-secondary);">${escapeHtml(row.recommendation)}</td>
            <td>
              <button type="button" class="btn-sm js-jump-kel" data-kel="${escapeHtml(row.kelurahan)}">
                Peta
              </button>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('.js-jump-kel').forEach((btn) => {
      btn.addEventListener('click', () => onFocusKelurahanOnMap(btn.dataset.kel));
    });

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
      if (sortMode === 'width-desc') return b.Lebar_m - a.Lebar_m;
      return a.FID - b.FID;
    });

    const tbody = container.querySelector('#survey-points-tbody');
    tbody.innerHTML = rows
      .map((p) => {
        const tCol = getThermalColor(p.Suhu_C);
        const humDisplay =
          p.Kelembapan > 0
            ? `${p.Kelembapan}%`
            : `<span style="color:var(--ink-muted);" title="Data kelembapan tidak tercatat (0)">0% (N/A)</span>`;
        return `
          <tr>
            <td class="mono">${p.FID}</td>
            <td><strong>${escapeHtml(p.Title)}</strong></td>
            <td>${escapeHtml(p.kelurahan)}</td>
            <td>${escapeHtml(p.BangunanNorm)}</td>
            <td class="mono"><strong style="color:${tCol};">${p.Suhu_C}°C</strong></td>
            <td class="mono">${humDisplay}</td>
            <td class="mono">${p.Vegetasi} / 9</td>
            <td class="mono">${Number(p.Lebar_m).toFixed(1)} m · ${Number(p.Elevation).toFixed(1)} mdpl</td>
            <td>
              <button type="button" class="btn-sm js-jump-pt" data-fid="${p.FID}">
                Lihat
              </button>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('.js-jump-pt').forEach((btn) => {
      btn.addEventListener('click', () => onFocusPointOnMap(Number(btn.dataset.fid)));
    });
  }

  // Bind sliders
  const wTempEl = container.querySelector('#w-temp');
  const wVegEl = container.querySelector('#w-veg');
  const wBufEl = container.querySelector('#w-buffer');

  [wTempEl, wVegEl, wBufEl].forEach((el) => {
    el.addEventListener('input', () => {
      state.weights.temp = Number(wTempEl.value);
      state.weights.veg = Number(wVegEl.value);
      state.weights.buffer = Number(wBufEl.value);
      updateDecisionTable();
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
      updateDecisionTable();
    });
  });

  container.querySelector('#btn-view-priority-map')?.addEventListener('click', () => {
    onFocusKelurahanOnMap(null, 'priority_score');
  });

  container.querySelectorAll('.js-jump-kel').forEach((btn) => {
    btn.addEventListener('click', () => onFocusKelurahanOnMap(btn.dataset.kel));
  });

  container.querySelector('#survey-table-search')?.addEventListener('input', updateSurveyTable);
  container.querySelector('#survey-table-sort')?.addEventListener('change', updateSurveyTable);

  updateDecisionTable();
  updateSurveyTable();
}
