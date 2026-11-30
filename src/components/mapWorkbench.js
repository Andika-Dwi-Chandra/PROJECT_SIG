import {
  BANGUNAN_COLORS,
  getThermalColor,
} from '../map/symbology.js';
import { runSpatialQueryByKelurahan } from '../analysis/spatialAnalysis.js';
import { getTempCategoryLabel } from '../services/dataService.js';
import { escapeHtml } from '../utils/html.js';

export function setupMapWorkbench({
  datasets,
  mapCtrl,
  state,
}) {
  const filtersEl = document.getElementById('panel-filters');
  const layersEl = document.getElementById('panel-layers');
  const legendEl = document.getElementById('map-legend');

  const bangunanCounts = countBy(datasets.titik.features, (f) => f.properties.BangunanNorm);
  const zonaCounts = countBy(datasets.titik.features, (f) => f.properties.zona_panas_kel);
  const tempCatCounts = countBy(datasets.titik.features, (f) => f.properties.tempCategory);

  // ==============================================================
  // 1. RENDER FILTER PANEL
  // ==============================================================
  filtersEl.innerHTML = `
    <div class="filter-status-bar">
      <span id="filter-count-label">Menampilkan ${datasets.summary.pointCount} / ${datasets.summary.pointCount} titik</span>
      <button type="button" class="ctrl-link-btn" id="btn-reset-filters">Reset</button>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-header">
        <h3 class="ctrl-title">Cari Lokasi / Ruas</h3>
      </div>
      <input
        type="search"
        id="filter-search"
        class="search-input"
        placeholder="Ketik nama jalan (mis. Sudirman, Paus)..."
      />
    </div>

    <div class="ctrl-group">
      <div class="ctrl-header">
        <h3 class="ctrl-title">Filter Wilayah Kelurahan (Listbox)</h3>
        <button type="button" class="ctrl-link-btn" id="btn-clear-kel-listbox">Semua</button>
      </div>
      <select id="filter-kelurahan-listbox" class="listbox-select" size="5" multiple aria-label="Pilih Kelurahan">
        ${datasets.summary.kelurahanOptions
          .map(
            (opt) =>
              `<option value="${opt.name}">${opt.name} (${opt.pointCount > 0 ? `${opt.pointCount} titik` : '0'})</option>`
          )
          .join('')}
      </select>
      <div style="font-size:11px;color:var(--ink-muted);margin-top:5px;">
        Klik untuk fokus 1 kelurahan, atau Ctrl+Klik untuk beberapa wilayah.
      </div>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-header">
        <h3 class="ctrl-title">Zona Panas Kelurahan</h3>
      </div>
      <div class="check-list" id="filter-zona-checks">
        ${['Zona Panas Tinggi', 'Zona Panas Sedang', 'Zona Sejuk']
          .map(
            (z) => `
          <label class="check-item">
            <span class="check-item-left">
              <input type="checkbox" value="${z}" checked />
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
        <h3 class="ctrl-title">Kategori Bangunan / Lahan</h3>
        <button type="button" class="ctrl-link-btn" id="btn-toggle-all-bangunan">Semua</button>
      </div>
      <div class="check-list" id="filter-bangunan-checks">
        ${datasets.summary.bangunanCategories
          .map(
            (cat) => `
          <label class="check-item">
            <span class="check-item-left">
              <input type="checkbox" value="${cat}" checked />
              <span class="dot" style="background:${BANGUNAN_COLORS[cat] || '#6C736F'};margin-right:2px;"></span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${cat}</span>
            </span>
            <span class="count-pill">${bangunanCounts[cat] || 0}</span>
          </label>
        `
          )
          .join('')}
      </div>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-header">
        <h3 class="ctrl-title">Kelas Suhu &amp; Rentang Nilai</h3>
      </div>
      <div class="check-list" id="filter-tempcat-checks">
        ${[
          { key: 'ekstrem', label: 'Panas Ekstrem (≥ 33°C)', col: '#9A251B' },
          { key: 'panas', label: 'Panas (32–32.9°C)', col: '#C84B31' },
          { key: 'hangat', label: 'Hangat (30–31.9°C)', col: '#D48A29' },
          { key: 'sejuk', label: 'Sejuk (< 30°C)', col: '#2B7A67' },
        ]
          .map(
            (t) => `
          <label class="check-item">
            <span class="check-item-left">
              <input type="checkbox" value="${t.key}" checked />
              <span class="dot" style="background:${t.col};margin-right:2px;"></span>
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
          <strong class="mono" id="lbl-min-temp">27.0°C</strong>
        </div>
        <input type="range" id="filter-min-temp" min="27" max="39" step="0.5" value="27" />
      </div>

      <div class="range-row">
        <div class="range-label">
          <span>Vegetasi Maksimum</span>
          <strong class="mono" id="lbl-max-veg">9 / 9</strong>
        </div>
        <input type="range" id="filter-max-veg" min="0" max="9" step="1" value="9" />
      </div>
    </div>
  `;

  // ==============================================================
  // 2. RENDER LAYERS & SYMBOLOGY PANEL
  // ==============================================================
  layersEl.innerHTML = `
    <div class="ctrl-group">
      <div class="ctrl-header">
        <h3 class="ctrl-title">Basemap Service</h3>
      </div>
      <select id="basemap-select" class="select-input">
        <option value="esri_gray" selected>Esri Light Gray Canvas (Bersih &amp; Kontras)</option>
        <option value="osm">OpenStreetMap (Standar Modul)</option>
        <option value="esri_topo">Esri World Topo (Detail Jalan &amp; Kontur)</option>
        <option value="satellite">Esri World Imagery (Citra Satelit)</option>
      </select>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-header">
        <h3 class="ctrl-title">Layer Data &amp; Analisis (8 Layer)</h3>
      </div>
      <div class="check-list" id="layer-visibility-checks">
        <label class="check-item">
          <span class="check-item-left">
            <input type="checkbox" data-layer="cityMask" checked />
            <span>Fokus Wilayah Pekanbaru Only</span>
          </span>
          <span class="count-pill">Mask</span>
        </label>
        <label class="check-item">
          <span class="check-item-left">
            <input type="checkbox" data-layer="titik" checked />
            <span>Titik Pengamatan Survei</span>
          </span>
          <span class="count-pill">${datasets.summary.pointCount} Pt</span>
        </label>
        <label class="check-item">
          <span class="check-item-left">
            <input type="checkbox" data-layer="jalan" checked />
            <span>Jaringan Jalan Survei</span>
          </span>
          <span class="count-pill">30 Ln</span>
        </label>
        <label class="check-item">
          <span class="check-item-left">
            <input type="checkbox" data-layer="kelurahan" checked />
            <span>Semua Kelurahan Pekanbaru</span>
          </span>
          <span class="count-pill">58 Poly</span>
        </label>
        <label class="check-item">
          <span class="check-item-left">
            <input type="checkbox" data-layer="spatialJoin" />
            <span>Hasil Spatial Join (14 Kel.)</span>
          </span>
          <span class="count-pill">14 Poly</span>
        </label>
        <label class="check-item">
          <span class="check-item-left">
            <input type="checkbox" data-layer="buffer50m" />
            <span>Hasil Buffer Jalan 50m</span>
          </span>
          <span class="count-pill">Buffer</span>
        </label>
        <label class="check-item">
          <span class="check-item-left">
            <input type="checkbox" data-layer="intersect" />
            <span>Hasil Intersect (Buffer × Kel.)</span>
          </span>
          <span class="count-pill">16 Frag</span>
        </label>
        <label class="check-item">
          <span class="check-item-left">
            <input type="checkbox" data-layer="areaKelurahan" />
            <span>5 Zona Makro Kawasan</span>
          </span>
          <span class="count-pill">5 Area</span>
        </label>
      </div>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-header">
        <h3 class="ctrl-title">Simbologi Titik &amp; Ukuran Point</h3>
      </div>
      <label style="font-size:12px;color:var(--ink-secondary);display:block;margin-bottom:4px;">
        Mode Visualisasi Titik
      </label>
      <select id="style-point-mode" class="select-input" style="margin-bottom:10px;">
        <option value="icon_thermal" selected>Ikon Kategori Bangunan + Warna Suhu</option>
        <option value="icon_category">Ikon + Warna Kategori Bangunan</option>
        <option value="proportional">Lingkaran Proporsional + Angka Suhu</option>
      </select>

      <label style="font-size:12px;color:var(--ink-secondary);display:block;margin-bottom:4px;">
        Skala Ukuran Titik Berdasarkan
      </label>
      <select id="style-size-metric" class="select-input">
        <option value="Suhu_C" selected>Suhu Pengamatan (°C)</option>
        <option value="Vegetasi">Skor Vegetasi (0–9)</option>
        <option value="Lebar_m">Lebar Jalan (meter)</option>
      </select>
    </div>

    <div class="ctrl-group">
      <div class="ctrl-header">
        <h3 class="ctrl-title">Tema Choropleth &amp; Jalan</h3>
      </div>
      <label style="font-size:12px;color:var(--ink-secondary);display:block;margin-bottom:4px;">
        Pewarnaan Polygon 14 Kelurahan
      </label>
      <select id="style-kel-theme" class="select-input" style="margin-bottom:10px;">
        <option value="zona_panas" selected>Zona Panas &amp; Skor UHI</option>
        <option value="suhu_avg">Rata-rata Suhu Survei (°C)</option>
        <option value="veg_avg">Rata-rata Skor Vegetasi</option>
        <option value="kel_avg">Rata-rata Kelembapan (%)</option>
        <option value="priority_score">Skor Prioritas Intervensi (MCDA)</option>
      </select>

      <div class="range-row" style="margin-bottom:10px;">
        <div class="range-label">
          <span>Transparansi Polygon</span>
          <strong class="mono" id="lbl-poly-opacity">44%</strong>
        </div>
        <input type="range" id="style-poly-opacity" min="15" max="85" value="44" />
      </div>

      <label class="check-item">
        <span class="check-item-left">
          <input type="checkbox" id="style-road-thermal" />
          <span>Warnai Jaringan Jalan berdasarkan Suhu</span>
        </span>
      </label>
    </div>
  `;

  // ==============================================================
  // FILTER STATE LOGIC
  // ==============================================================
  function getFilterState() {
    const search = (filtersEl.querySelector('#filter-search')?.value || '').trim().toLowerCase();
    const kelSelect = filtersEl.querySelector('#filter-kelurahan-listbox');
    const selectedKels = Array.from(kelSelect?.selectedOptions || []).map((o) => o.value);

    const selectedZonas = new Set(
      Array.from(filtersEl.querySelectorAll('#filter-zona-checks input:checked')).map((i) => i.value)
    );
    const selectedBangunan = new Set(
      Array.from(filtersEl.querySelectorAll('#filter-bangunan-checks input:checked')).map((i) => i.value)
    );
    const selectedTempCats = new Set(
      Array.from(filtersEl.querySelectorAll('#filter-tempcat-checks input:checked')).map((i) => i.value)
    );
    const minTemp = Number(filtersEl.querySelector('#filter-min-temp')?.value || 27);
    const maxVeg = Number(filtersEl.querySelector('#filter-max-veg')?.value || 9);

    return { search, selectedKels, selectedZonas, selectedBangunan, selectedTempCats, minTemp, maxVeg };
  }

  function applyFilters() {
    const f = getFilterState();
    filtersEl.querySelector('#lbl-min-temp').textContent = `${f.minTemp.toFixed(1)}°C`;
    filtersEl.querySelector('#lbl-max-veg').textContent = `${f.maxVeg} / 9`;

    const matched = mapCtrl.applyPointFilter((p) => {
      if (f.search) {
        const hay = `${p.Title} ${p.kelurahan} ${p.BangunanNorm}`.toLowerCase();
        if (!hay.includes(f.search)) return false;
      }
      if (f.selectedKels.length > 0 && !f.selectedKels.includes(p.kelurahan)) return false;
      if (!f.selectedZonas.has(p.zona_panas_kel)) return false;
      if (!f.selectedBangunan.has(p.BangunanNorm)) return false;
      if (!f.selectedTempCats.has(p.tempCategory)) return false;
      if (Number(p.Suhu_C) < f.minTemp) return false;
      if (Number(p.Vegetasi) > f.maxVeg) return false;
      return true;
    });

    filtersEl.querySelector('#filter-count-label').textContent =
      `Menampilkan ${matched.length} / ${datasets.summary.pointCount} titik`;

    if (f.selectedKels.length === 1) {
      mapCtrl.focusKelurahan(f.selectedKels[0]);
    } else if (f.selectedKels.length === 0) {
      mapCtrl.focusKelurahan(null);
    }
  }

  // Bind Filter Listeners
  filtersEl.querySelector('#filter-search')?.addEventListener('input', applyFilters);
  filtersEl.querySelector('#filter-kelurahan-listbox')?.addEventListener('change', applyFilters);
  filtersEl.querySelectorAll('input[type="checkbox"], input[type="range"]').forEach((el) => {
    el.addEventListener('input', applyFilters);
    el.addEventListener('change', applyFilters);
  });

  filtersEl.querySelector('#btn-clear-kel-listbox')?.addEventListener('click', () => {
    const sel = filtersEl.querySelector('#filter-kelurahan-listbox');
    Array.from(sel.options).forEach((o) => {
      o.selected = false;
    });
    applyFilters();
    mapCtrl.resetExtent();
  });

  filtersEl.querySelector('#btn-toggle-all-bangunan')?.addEventListener('click', () => {
    const checks = Array.from(filtersEl.querySelectorAll('#filter-bangunan-checks input'));
    const allChecked = checks.every((c) => c.checked);
    checks.forEach((c) => {
      c.checked = !allChecked;
    });
    applyFilters();
  });

  filtersEl.querySelector('#btn-reset-filters')?.addEventListener('click', () => {
    filtersEl.querySelector('#filter-search').value = '';
    Array.from(filtersEl.querySelector('#filter-kelurahan-listbox').options).forEach((o) => {
      o.selected = false;
    });
    filtersEl.querySelectorAll('input[type="checkbox"]').forEach((c) => {
      c.checked = true;
    });
    filtersEl.querySelector('#filter-min-temp').value = 27;
    filtersEl.querySelector('#filter-max-veg').value = 9;
    applyFilters();
    mapCtrl.resetExtent();
  });

  // ==============================================================
  // LAYERS & SYMBOLOGY LISTENERS
  // ==============================================================
  layersEl.querySelector('#basemap-select')?.addEventListener('change', (e) => {
    mapCtrl.setBasemap(e.target.value);
  });

  layersEl.querySelectorAll('#layer-visibility-checks input').forEach((chk) => {
    const layer = mapCtrl.layers[chk.dataset.layer];
    if (layer) {
      chk.checked = layer.getVisible();
    }
    chk.addEventListener('change', () => {
      mapCtrl.setLayerVisible(chk.dataset.layer, chk.checked);
      updateLegend();
    });
  });

  layersEl.querySelector('#style-point-mode')?.addEventListener('change', (e) => {
    state.pointMode = e.target.value;
    mapCtrl.setStyleOption('pointMode', state.pointMode);
    updateLegend();
  });

  layersEl.querySelector('#style-size-metric')?.addEventListener('change', (e) => {
    state.sizeMetric = e.target.value;
    mapCtrl.setStyleOption('sizeMetric', state.sizeMetric);
    updateLegend();
  });

  layersEl.querySelector('#style-kel-theme')?.addEventListener('change', (e) => {
    state.kelurahanTheme = e.target.value;
    mapCtrl.setStyleOption('kelurahanTheme', state.kelurahanTheme);
    updateLegend();
  });

  layersEl.querySelector('#style-poly-opacity')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    layersEl.querySelector('#lbl-poly-opacity').textContent = `${val}%`;
    mapCtrl.setStyleOption('opacity', val / 100);
  });

  layersEl.querySelector('#style-road-thermal')?.addEventListener('change', (e) => {
    state.roadThermalMode = e.target.checked;
    mapCtrl.setStyleOption('roadThermalMode', state.roadThermalMode);
    updateLegend();
  });

  // ==============================================================
  // KELURAHAN SPATIAL FOCUS HELPER
  // ==============================================================
  function executeSpatialQueryUI(kelName) {
    if (!kelName) {
      mapCtrl.setHighlightedPoints([]);
      mapCtrl.focusKelurahan(null);
      return;
    }

    const kelFeature = datasets.kelurahan.features.find((f) => f.properties.kelurahan === kelName);
    const res = runSpatialQueryByKelurahan(datasets.titik, kelFeature);
    const fids = res.points.map((pt) => pt.properties.FID);
    mapCtrl.setHighlightedPoints(fids);
    mapCtrl.focusKelurahan(kelName);
  }

  // ==============================================================
  // DYNAMIC CARTOGRAPHIC LEGEND
  // ==============================================================
  function updateLegend() {
    const chk = (key) => layersEl.querySelector(`[data-layer="${key}"]`)?.checked;
    const kelVisible = chk('kelurahan');
    const ptVisible = chk('titik');
    const bufVisible = chk('buffer50m');
    const intVisible = chk('intersect');
    const roadVisible = chk('jalan');

    let html = `<div class="legend-title">Legenda Peta</div>`;

    if (kelVisible) {
      let kelSectionTitle = 'Zona Panas Kelurahan';
      let swatches = [
        { c: '#C4492D', l: 'Zona Panas Tinggi' },
        { c: '#D69135', l: 'Zona Panas Sedang' },
        { c: '#2C7559', l: 'Zona Sejuk' },
      ];
      if (state.kelurahanTheme === 'suhu_avg') {
        kelSectionTitle = 'Rata-rata Suhu Kelurahan';
        swatches = [
          { c: '#9A251B', l: '≥ 33.0 °C (Ekstrem)' },
          { c: '#C84B31', l: '32.0 – 32.9 °C' },
          { c: '#D48A29', l: '30.0 – 31.9 °C' },
          { c: '#2B7A67', l: '< 30.0 °C (Sejuk)' },
        ];
      } else if (state.kelurahanTheme === 'veg_avg') {
        kelSectionTitle = 'Rata-rata Skor Vegetasi';
        swatches = [
          { c: '#1B5E42', l: 'Tinggi (≥ 7.0)' },
          { c: '#3E8463', l: 'Cukup (5.0 – 6.9)' },
          { c: '#85B386', l: 'Sedang (3.0 – 4.9)' },
          { c: '#C6D4B8', l: 'Rendah (< 3.0)' },
        ];
      } else if (state.kelurahanTheme === 'kel_avg') {
        kelSectionTitle = 'Rata-rata Kelembapan';
        swatches = [
          { c: '#1D4E75', l: '≥ 72%' },
          { c: '#39739D', l: '65% – 71%' },
          { c: '#6FA0C1', l: '58% – 64%' },
          { c: '#BED5E3', l: '< 58%' },
        ];
      } else if (state.kelurahanTheme === 'priority_score') {
        kelSectionTitle = 'Skor Prioritas (MCDA)';
        swatches = [
          { c: '#B33224', l: 'Prioritas Tinggi (≥ 65)' },
          { c: '#D48A29', l: 'Prioritas Sedang (40–64)' },
          { c: '#2C7559', l: 'Terjaga (< 40)' },
        ];
      }
      html += `
        <div class="legend-section">
          <div class="legend-subtitle">${kelSectionTitle}</div>
          ${swatches
            .map(
              (s) =>
                `<div class="legend-row"><span class="legend-swatch" style="background:${s.c};opacity:0.75;"></span><span>${s.l}</span></div>`
            )
            .join('')}
          <div class="legend-row"><span class="legend-swatch" style="background:#DED9CC;opacity:0.8;"></span><span>Belum Disurvei (${datasets.summary.unsurveyedKelurahanCount} Kel.)</span></div>
        </div>
      `;
    }

    if (ptVisible) {
      const sizeTxt =
        state.sizeMetric === 'Vegetasi'
          ? 'Skor Vegetasi'
          : state.sizeMetric === 'Lebar_m'
          ? 'Lebar Jalan (m)'
          : 'Suhu (°C)';
      if (state.pointMode === 'icon_category') {
        html += `
          <div class="legend-section">
            <div class="legend-subtitle">Simbol Titik (Kategori Lahan)</div>
            ${Object.entries(BANGUNAN_COLORS)
              .map(
                ([k, col]) =>
                  `<div class="legend-row"><span class="dot" style="background:${col};"></span><span>${k}</span></div>`
              )
              .join('')}
            <div style="font-size:10.5px;color:var(--ink-muted);margin-top:3px;">Ukuran ikon ∝ ${sizeTxt}</div>
          </div>
        `;
      } else {
        html += `
          <div class="legend-section">
            <div class="legend-subtitle">Titik Survei (${state.pointMode === 'proportional' ? 'Lingkaran' : 'Ikon'})</div>
            <div class="legend-row"><span class="dot" style="background:#9A251B;"></span><span>≥ 33°C (Ekstrem)</span></div>
            <div class="legend-row"><span class="dot" style="background:#C84B31;"></span><span>32–32.9°C (Panas)</span></div>
            <div class="legend-row"><span class="dot" style="background:#D48A29;"></span><span>30–31.9°C (Hangat)</span></div>
            <div class="legend-row"><span class="dot" style="background:#2B7A67;"></span><span>&lt; 30°C (Sejuk)</span></div>
            <div style="font-size:10.5px;color:var(--ink-muted);margin-top:3px;">Ukuran titik ∝ ${sizeTxt}</div>
          </div>
        `;
      }
    }

    if (roadVisible || bufVisible || intVisible) {
      html += `<div class="legend-section"><div class="legend-subtitle">Jaringan &amp; Overlay</div>`;
      if (roadVisible) {
        html += `<div class="legend-row"><span style="width:16px;height:3px;background:#2C3531;display:inline-block;"></span><span>Ruas Jalan ${state.roadThermalMode ? '(Suhu)' : '(Kelas)'}</span></div>`;
      }
      if (bufVisible) {
        html += `<div class="legend-row"><span class="legend-swatch" style="background:rgba(42,92,130,0.28);border:1px dashed #2A5C82;"></span><span>Buffer Jalan 50m</span></div>`;
      }
      if (intVisible) {
        html += `<div class="legend-row"><span class="legend-swatch" style="background:rgba(196,73,45,0.42);border:1px solid #8F2D19;"></span><span>Intersect Buffer × Kel.</span></div>`;
      }
      html += `</div>`;
    }

    legendEl.innerHTML = html;
  }

  updateLegend();

  return {
    applyFilters,
    executeSpatialQueryUI,
    updateLegend,
    setKelurahanThemeSelect(theme) {
      const el = layersEl.querySelector('#style-kel-theme');
      if (el) {
        el.value = theme;
        state.kelurahanTheme = theme;
        mapCtrl.setStyleOption('kelurahanTheme', theme);
        updateLegend();
      }
    },
  };
}

export function formatFeaturePopupHtml(layerKey, p, summary) {
  if (layerKey === 'titik') {
    const temp = Number(p.Suhu_C);
    const delta = (temp - summary.avgTemp).toFixed(1);
    const deltaStr = Number(delta) >= 0 ? `+${delta}°C di atas rata-rata` : `${delta}°C di bawah rata-rata`;
    const humText = p.Kelembapan > 0 ? `${p.Kelembapan}%` : 'Tdk tercatat';
    return `
      <div class="popup-eyebrow">TITIK SURVEI #${p.FID} · ${escapeHtml(p.kelurahan)}</div>
      <h3 class="popup-title">${escapeHtml(p.Title)}</h3>
      <div class="popup-metrics">
        <div class="popup-stat">
          <div class="popup-stat-lbl">Suhu Pengamatan</div>
          <div class="popup-stat-val" style="color:${getThermalColor(temp)};">${temp}°C</div>
        </div>
        <div class="popup-stat">
          <div class="popup-stat-lbl">Kelembapan / Veg</div>
          <div class="popup-stat-val">${humText} · Veg ${p.Vegetasi}/9</div>
        </div>
        <div class="popup-stat">
          <div class="popup-stat-lbl">Tata Guna Lahan</div>
          <div class="popup-stat-val" style="font-family:var(--font-sans);font-size:12px;">${escapeHtml(p.BangunanNorm)}</div>
        </div>
        <div class="popup-stat">
          <div class="popup-stat-lbl">Lebar / Elevasi</div>
          <div class="popup-stat-val">${Number(p.Lebar_m).toFixed(1)} m · ${Number(p.Elevation).toFixed(1)} m</div>
        </div>
      </div>
      <p class="popup-note">
        <strong>${getTempCategoryLabel(temp)}</strong> (${deltaStr}). ${escapeHtml(p.Descriptio || '')}
      </p>
    `;
  }

  if (layerKey === 'kelurahan' || layerKey === 'spatialJoin') {
    if (layerKey === 'kelurahan' && !p.has_survey) {
      return `
        <div class="popup-eyebrow">KELURAHAN PEKANBARU · ${escapeHtml(p.kecamatan)}</div>
        <h3 class="popup-title">${escapeHtml(p.kelurahan)}</h3>
        <div class="popup-metrics">
          <div class="popup-stat">
            <div class="popup-stat-lbl">Titik Pengamatan</div>
            <div class="popup-stat-val">0 titik</div>
          </div>
          <div class="popup-stat">
            <div class="popup-stat-lbl">Luas Wilayah</div>
            <div class="popup-stat-val">${Number(p.luas_ha || 0).toFixed(2)} ha</div>
          </div>
        </div>
        <p class="popup-note">
          Status: <strong>Belum Disurvei</strong> — poligon kelurahan ditampilkan sebagai konteks batas administratif lengkap Kota Pekanbaru.
        </p>
      `;
    }
    return `
      <div class="popup-eyebrow">${layerKey === 'spatialJoin' ? 'HASIL SPATIAL JOIN' : 'BATAS KELURAHAN'} · ${escapeHtml(p.kecamatan)}</div>
      <h3 class="popup-title">${escapeHtml(p.kelurahan)}</h3>
      <div class="popup-metrics">
        <div class="popup-stat">
          <div class="popup-stat-lbl">Suhu Avg (Max)</div>
          <div class="popup-stat-val">${Number(p.suhu_avg).toFixed(1)}°C (${Number(p.suhu_max).toFixed(1)}°)</div>
        </div>
        <div class="popup-stat">
          <div class="popup-stat-lbl">Vegetasi &amp; Kelembapan</div>
          <div class="popup-stat-val">Veg ${Number(p.veg_avg).toFixed(1)} · ${Number(p.kel_avg).toFixed(0)}%</div>
        </div>
        <div class="popup-stat">
          <div class="popup-stat-lbl">Skor UHI / Zona</div>
          <div class="popup-stat-val">${p.skor_uhi} · ${escapeHtml(String(p.zona_panas || '').replace('Zona ', ''))}</div>
        </div>
        <div class="popup-stat">
          <div class="popup-stat-lbl">Buffer 50m / Titik</div>
          <div class="popup-stat-val">${p.buffer_ha ?? '-'} ha · ${p.jml_titik ?? p.Join_Count} pt</div>
        </div>
      </div>
      <p class="popup-note">
        Lahan dominan: <strong>${escapeHtml(p.jns_lahan)}</strong> · Luas wilayah ${Number(p.luas_ha).toFixed(2)} ha.
      </p>
    `;
  }

  if (layerKey === 'intersect') {
    const pct = p.luas_ha > 0 ? ((Number(p.Luas_ha_1) / Number(p.luas_ha)) * 100).toFixed(2) : '-';
    return `
      <div class="popup-eyebrow">FRAGMEN INTERSECT BUFFER 50M</div>
      <h3 class="popup-title">${escapeHtml(p.kelurahan)}</h3>
      <div class="popup-metrics">
        <div class="popup-stat">
          <div class="popup-stat-lbl">Luas Irisan (Luas_ha_1)</div>
          <div class="popup-stat-val">${Number(p.Luas_ha_1).toFixed(4)} ha</div>
        </div>
        <div class="popup-stat">
          <div class="popup-stat-lbl">Proporsi vs Kelurahan</div>
          <div class="popup-stat-val">${pct}%</div>
        </div>
      </div>
      <p class="popup-note">
        Luas total kelurahan: ${Number(p.luas_ha).toFixed(2)} ha (${escapeHtml(p.kecamatan)}).
      </p>
    `;
  }

  if (layerKey === 'jalan') {
    return `
      <div class="popup-eyebrow">RUAS JALAN (${escapeHtml((p.type || 'road').toUpperCase())})</div>
      <h3 class="popup-title">${escapeHtml(p.name || p.Title)}</h3>
      <div class="popup-metrics">
        <div class="popup-stat">
          <div class="popup-stat-lbl">Panjang Segmen</div>
          <div class="popup-stat-val">${Number(p.Shape_Leng || 0).toFixed(1)} m</div>
        </div>
        <div class="popup-stat">
          <div class="popup-stat-lbl">Suhu / Lebar</div>
          <div class="popup-stat-val">${p.Suhu_C}°C · ${Number(p.Lebar_m).toFixed(1)} m</div>
        </div>
      </div>
      <p class="popup-note">Atribut survei terhubung: ${escapeHtml(p.Bangunan || '-')} · Vegetasi ${p.Vegetasi}/9.</p>
    `;
  }

  return `
    <div class="popup-eyebrow">ZONA MAKRO · ${escapeHtml(p.id_area || '')}</div>
    <h3 class="popup-title">${escapeHtml(p.nama_area || 'Kawasan')}</h3>
    <p class="popup-note">${escapeHtml(p.kelurahan || '')}</p>
  `;
}

function countBy(items, fn) {
  const counts = {};
  for (const it of items) {
    const key = fn(it);
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}
