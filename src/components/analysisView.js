import { computeWeightedDecisionScores } from '../analysis/spatialAnalysis.js';
import {
  STUDIO_PALETTE,
  getThermalColor,
} from '../design-system/cartography.js';
import { escapeHtml } from '../utils/html.js';

function attachBentoMicroTilt(container) {
  container.querySelectorAll('.bento-tilt-card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const rect = card.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      const rotY = nx * 6.5; // max +-3.25 deg
      const rotX = -ny * 6.5;
      card.style.transform = `perspective(900px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-2px)`;
    });
    card.addEventListener('pointerleave', () => {
      card.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px)';
    });
  });
}

function buildCorrelationSvg(points) {
  const valid = points.filter((p) => Number.isFinite(Number(p.Suhu_C)) && Number.isFinite(Number(p.Vegetasi)));
  const w = 440;
  const h = 235;
  const padL = 42;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const toX = (veg) => padL + (Math.min(9, Math.max(0, veg)) / 9) * plotW;
  const toY = (temp) => padT + ((39.5 - Math.min(39.5, Math.max(26.5, temp))) / 13) * plotH;

  // Gridlines
  const yTicks = [27, 30, 33, 36, 39];
  const xTicks = [0, 3, 6, 9];

  const dots = valid
    .map((p) => {
      const cx = toX(Number(p.Vegetasi)).toFixed(1);
      const cy = toY(Number(p.Suhu_C)).toFixed(1);
      const col = getThermalColor(p.Suhu_C);
      return `<circle
        class="js-scatter-dot"
        data-fid="${p.FID}"
        cx="${cx}"
        cy="${cy}"
        r="5.6"
        fill="${col}"
        fill-opacity="0.88"
        stroke="#FFFFFF"
        stroke-width="1.8"
        style="cursor:pointer;"
      ><title>${escapeHtml(p.Title)} (${p.kelurahan}) · ${p.Suhu_C}°C · Veg ${p.Vegetasi}/9</title></circle>`;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block;overflow:visible;" role="img" aria-label="Grafik Korelasi Vegetasi terhadap Suhu">
      ${yTicks
        .map((t) => {
          const y = toY(t).toFixed(1);
          return `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="rgba(15,23,42,0.08)" stroke-dasharray="3 3"/>
            <text x="${padL - 8}" y="${Number(y) + 4}" text-anchor="end" font-size="10.5" font-family="JetBrains Mono, monospace" fill="#64748B">${t}°</text>`;
        })
        .join('')}
      ${xTicks
        .map((v) => {
          const x = toX(v).toFixed(1);
          return `<line x1="${x}" y1="${padT}" x2="${x}" y2="${h - padB}" stroke="rgba(15,23,42,0.06)" stroke-dasharray="3 3"/>
            <text x="${x}" y="${h - padB + 15}" text-anchor="middle" font-size="10.5" font-family="JetBrains Mono, monospace" fill="#64748B">Veg ${v}</text>`;
        })
        .join('')}
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${h - padB}" stroke="rgba(15,23,42,0.22)"/>
      <line x1="${padL}" y1="${h - padB}" x2="${w - padR}" y2="${h - padB}" stroke="rgba(15,23,42,0.22)"/>
      ${dots}
    </svg>
  `;
}

export function renderAnalysisView(
  container,
  datasets,
  state,
  { onWeightsChange, onFocusKelurahanOnMap, onFocusPointOnMap }
) {
  let rankSortMode = state.analysisRankSort || 'priority'; // 'priority' | 'temp' | 'veg'
  const ranked = computeWeightedDecisionScores(datasets.surveyedKelurahanFeatures, state.weights);

  const hotspotsByTemp = [...ranked].sort((a, b) => b.suhu_avg - a.suhu_avg || b.skor_uhi - a.skor_uhi);
  const coolestByVeg = [...ranked].sort((a, b) => a.suhu_avg - b.suhu_avg || b.veg_avg - a.veg_avg);
  const topHotspot = hotspotsByTemp[0] || { kelurahan: '-', suhu_avg: 0, skor_uhi: 0 };
  const topCool = coolestByVeg[0] || { kelurahan: '-', suhu_avg: 0, veg_avg: 0 };

  const tierHigh = ranked.filter((r) => r.tier === 'Prioritas Tinggi');
  const tierMid = ranked.filter((r) => r.tier === 'Prioritas Sedang');
  const tierLow = ranked.filter((r) => r.tier === 'Terjaga');

  const sumW = state.weights.temp + state.weights.veg + state.weights.buffer || 1;
  const pctT = Math.round((state.weights.temp / sumW) * 100);
  const pctV = Math.round((state.weights.veg / sumW) * 100);
  const pctB = 100 - pctT - pctV;

  const intersectRows = Array.from(datasets.intersectByKel.values()).sort((a, b) => b.bufferPct - a.bufferPct);

  container.innerHTML = `
    <div class="bento-dashboard">
      <!-- HEADER -->
      <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:14px;flex-wrap:wrap;">
        <div>
          <span class="eyebrow">TACTILE SPATIAL BENTO DASHBOARD</span>
          <h1 style="font-size:clamp(26px,3vw,36px);font-weight:800;margin-top:8px;">
            Analisis Spasial &amp; Dukungan Keputusan
          </h1>
          <p style="font-size:14.5px;color:var(--ink-secondary);max-width:740px;margin:6px 0 0;">
            Klik salah satu kelurahan pada grafik peringkat atau kartu prioritas untuk langsung
            menerbangkan kamera Peta 3D / OpenLayers 2D ke wilayah tersebut dan membuka panel inspeksinya.
          </p>
        </div>
        <button type="button" class="btn-tactile" id="btn-view-priority-map">
          <span>Lihat Choropleth Prioritas di Peta</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>

      <!-- ROW 1: 4 LIVE KPI BENTO CARDS -->
      <section class="bento-kpi-row" aria-label="Ringkasan KPI Mikroiklim Live">
        <article class="ceramic-card bento-card bento-tilt-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:12px;font-weight:700;color:var(--ink-muted);">SUHU RATA-RATA KOTA</span>
            <span class="zone-pill is-warm">Live DB</span>
          </div>
          <div class="bento-kpi-val" style="margin:10px 0 4px;">${datasets.summary.avgTemp}°C</div>
          <div style="font-size:12px;color:var(--ink-secondary);">
            Rentang <span class="mono">${datasets.summary.minTemp}° – ${datasets.summary.maxTemp}°C</span> · THI ${datasets.summary.avgThi}°
          </div>
        </article>

        <article class="ceramic-card bento-card bento-tilt-card js-kpi-jump" data-kel="${escapeHtml(topHotspot.kelurahan)}" style="cursor:pointer;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:12px;font-weight:700;color:var(--ink-muted);">HOTSPOT TERTINGGI</span>
            <span class="zone-pill is-hot">UHI ${topHotspot.skor_uhi}</span>
          </div>
          <div style="font-family:var(--font-display);font-size:18px;font-weight:700;margin:10px 0 4px;color:var(--zone-hot);">
            ${escapeHtml(topHotspot.kelurahan)}
          </div>
          <div style="font-size:12px;color:var(--ink-secondary);">
            Avg <span class="mono"><strong>${Number(topHotspot.suhu_avg).toFixed(1)}°C</strong></span> · Klik untuk terbang →
          </div>
        </article>

        <article class="ceramic-card bento-card bento-tilt-card js-kpi-jump" data-kel="${escapeHtml(topCool.kelurahan)}" style="cursor:pointer;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:12px;font-weight:700;color:var(--ink-muted);">ZONA TERNYAMAN / SEJUK</span>
            <span class="zone-pill is-cool">Konservasi</span>
          </div>
          <div style="font-family:var(--font-display);font-size:18px;font-weight:700;margin:10px 0 4px;color:var(--zone-cool);">
            ${escapeHtml(topCool.kelurahan)}
          </div>
          <div style="font-size:12px;color:var(--ink-secondary);">
            Avg <span class="mono"><strong>${Number(topCool.suhu_avg).toFixed(1)}°C</strong></span> · RTH ${topCool.veg_avg}/9 →
          </div>
        </article>

        <article class="ceramic-card bento-card bento-tilt-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:12px;font-weight:700;color:var(--ink-muted);">SEBARAN TITIK &amp; ZONA</span>
            <span class="count-pill">${datasets.summary.kelurahanCount} Kel.</span>
          </div>
          <div class="bento-kpi-val" style="margin:10px 0 4px;">${datasets.summary.pointCount} <span style="font-size:14px;font-weight:500;color:var(--ink-muted);">titik</span></div>
          <div style="font-size:12px;color:var(--ink-secondary);">
            <span style="color:var(--zone-hot);font-weight:700;">${tierHigh.length} Tinggi</span> ·
            <span style="color:var(--zone-warm);font-weight:700;">${tierMid.length} Sedang</span> ·
            <span style="color:var(--zone-cool);font-weight:700;">${tierLow.length} Terjaga</span>
          </div>
        </article>
      </section>

      <!-- WEIGHTED OVERLAY CONTROL BAR -->
      <section class="ceramic-card bento-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h2 style="font-size:18px;">Simulasi Pembobotan Kriteria (Weighted Overlay MCDA)</h2>
            <p style="font-size:13px;color:var(--ink-secondary);margin:2px 0 0;">
              Menggabungkan Suhu Rata-rata, Defisit Vegetasi (10 − RTH), dan Kepadatan Buffer Jalan 50m.
            </p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn-sm" data-preset="45,35,20">Seimbang (45/35/20)</button>
            <button type="button" class="btn-sm" data-preset="65,25,10">Fokus Suhu (65/25/10)</button>
            <button type="button" class="btn-sm" data-preset="30,55,15">Fokus Vegetasi (30/55/15)</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;">
          <div class="range-row" style="margin:0;">
            <div class="range-label">
              <span>Bobot Suhu Udara</span>
              <strong class="mono" id="lbl-w-temp">${pctT}%</strong>
            </div>
            <input type="range" id="w-temp" min="0" max="100" value="${state.weights.temp}" />
          </div>
          <div class="range-row" style="margin:0;">
            <div class="range-label">
              <span>Bobot Defisit Vegetasi</span>
              <strong class="mono" id="lbl-w-veg">${pctV}%</strong>
            </div>
            <input type="range" id="w-veg" min="0" max="100" value="${state.weights.veg}" />
          </div>
          <div class="range-row" style="margin:0;">
            <div class="range-label">
              <span>Bobot Kepadatan Buffer 50m</span>
              <strong class="mono" id="lbl-w-buffer">${pctB}%</strong>
            </div>
            <input type="range" id="w-buffer" min="0" max="100" value="${state.weights.buffer}" />
          </div>
        </div>
      </section>

      <!-- ROW 2: RANKING 14 KELURAHAN + KORELASI SPASIAL -->
      <section class="bento-viz-row">
        <article class="ceramic-card bento-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <div>
              <h2 style="font-size:18px;">Peringkat ${ranked.length} Kelurahan (Klik untuk Terbang ke Peta)</h2>
              <div style="font-size:12px;color:var(--ink-muted);">Pilih urutan peringkat interaktif</div>
            </div>
            <div style="display:flex;gap:4px;">
              <button type="button" class="btn-sm ${rankSortMode === 'priority' ? 'is-active' : ''}" data-ranksort="priority">MCDA</button>
              <button type="button" class="btn-sm ${rankSortMode === 'temp' ? 'is-active' : ''}" data-ranksort="temp">Suhu °C</button>
              <button type="button" class="btn-sm ${rankSortMode === 'veg' ? 'is-active' : ''}" data-ranksort="veg">RTH ↑</button>
            </div>
          </div>
          <div id="bento-ranking-bars" style="display:flex;flex-direction:column;gap:4px;"></div>
        </article>

        <article class="ceramic-card bento-card" style="display:flex;flex-direction:column;gap:12px;">
          <div>
            <h2 style="font-size:18px;">Korelasi Vegetasi vs Suhu (${datasets.summary.pointCount} Titik)</h2>
            <p style="font-size:12.5px;color:var(--ink-secondary);margin:3px 0 0;">
              Klik salah satu titik sebaran untuk melihat lokasi persisnya di peta interaktif.
            </p>
          </div>
          <div id="scatter-chart-host">
            ${buildCorrelationSvg(datasets.titik.features.map((f) => f.properties))}
          </div>
          <div style="border-top:1px solid var(--border-hairline);padding-top:10px;">
            <div style="font-size:11.5px;font-weight:700;color:var(--ink-secondary);margin-bottom:6px;">TOP 3 KEPADATAN BUFFER 50M (INTERSECT)</div>
            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;">
              ${intersectRows
                .slice(0, 3)
                .map(
                  (r) => `
                <button type="button" class="crs-card js-jump-kel" data-kel="${escapeHtml(r.kelurahan)}" style="text-align:left;cursor:pointer;">
                  <div style="font-size:12px;font-weight:700;color:var(--ink-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(r.kelurahan)}</div>
                  <div class="mono" style="font-size:13px;font-weight:700;color:var(--accent-deep);margin-top:2px;">${r.bufferPct.toFixed(1)}%</div>
                  <div style="font-size:11px;color:var(--ink-muted);">${r.totalBufferHa.toFixed(1)} ha</div>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        </article>
      </section>

      <!-- ROW 3: 3 KARTU KEPUTUSAN (DECISION SUPPORT SYSTEM) -->
      <section class="bento-dss-row" aria-label="Matriks Rekomendasi Kebijakan">
        <article class="ceramic-card bento-card bento-tilt-card" style="border-top:4px solid var(--zone-hot);">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="zone-pill is-hot">Prioritas Tinggi</span>
            <span class="mono" style="font-size:12px;font-weight:700;">${tierHigh.length} Kel.</span>
          </div>
          <h3 style="font-size:16.5px;margin:10px 0 6px;">Intervensi RTH Intensif &amp; Kanopi</h3>
          <p style="font-size:13px;color:var(--ink-secondary);margin:0 0 10px;">
            Fokus penanaman pohon peneduh bertajuk lebar di koridor komersial-arteri dan penggunaan material permukaan reflektif (cool pavement).
          </p>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${
              tierHigh.length
                ? tierHigh
                    .map(
                      (r) =>
                        `<button type="button" class="btn-sm js-jump-kel" data-kel="${escapeHtml(r.kelurahan)}">${escapeHtml(r.kelurahan.replace(/^Kel\.\s*/i, ''))} (${r.priorityScore})</button>`
                    )
                    .join('')
                : `<span style="font-size:12px;color:var(--ink-muted);">Tidak ada kelurahan berstatus Prioritas Tinggi.</span>`
            }
          </div>
        </article>

        <article class="ceramic-card bento-card bento-tilt-card" style="border-top:4px solid var(--zone-warm);">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="zone-pill is-warm">Prioritas Sedang</span>
            <span class="mono" style="font-size:12px;font-weight:700;">${tierMid.length} Kel.</span>
          </div>
          <h3 style="font-size:16.5px;margin:10px 0 6px;">Koridor Hijau &amp; Pemantauan</h3>
          <p style="font-size:13px;color:var(--ink-secondary);margin:0 0 10px;">
            Optimalisasi jalur hijau median serta sempadan jalan pada kawasan permukiman-perdagangan dengan tekanan buffer 50m menengah.
          </p>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${
              tierMid.length
                ? tierMid
                    .map(
                      (r) =>
                        `<button type="button" class="btn-sm js-jump-kel" data-kel="${escapeHtml(r.kelurahan)}">${escapeHtml(r.kelurahan.replace(/^Kel\.\s*/i, ''))} (${r.priorityScore})</button>`
                    )
                    .join('')
                : `<span style="font-size:12px;color:var(--ink-muted);">Tidak ada kelurahan pada tier Sedang.</span>`
            }
          </div>
        </article>

        <article class="ceramic-card bento-card bento-tilt-card" style="border-top:4px solid var(--zone-cool);">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="zone-pill is-cool">Zona Konservasi RTH</span>
            <span class="mono" style="font-size:12px;font-weight:700;">${tierLow.length} Kel.</span>
          </div>
          <h3 style="font-size:16.5px;margin:10px 0 6px;">Perlindungan Tutupan Vegetasi</h3>
          <p style="font-size:13px;color:var(--ink-secondary);margin:0 0 10px;">
            Pertahankan ruang terbuka hijau eksisting agar tidak terkonversi menjadi area kedap air, sekaligus dijadikan sabuk penyangga termal.
          </p>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${
              tierLow.length
                ? tierLow
                    .map(
                      (r) =>
                        `<button type="button" class="btn-sm js-jump-kel" data-kel="${escapeHtml(r.kelurahan)}">${escapeHtml(r.kelurahan.replace(/^Kel\.\s*/i, ''))} (${r.priorityScore})</button>`
                    )
                    .join('')
                : `<span style="font-size:12px;color:var(--ink-muted);">Tidak ada kelurahan pada tier Terjaga.</span>`
            }
          </div>
        </article>
      </section>

      <!-- DETAIL DATA EXPLORER TABLE -->
      <section class="ceramic-card bento-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h2 style="font-size:18px;">Daftar Lengkap Titik Survei (${datasets.summary.pointCount} Titik)</h2>
            <div style="font-size:12.5px;color:var(--ink-muted);">Padanan Point-in-Polygon dan Indeks Kenyamanan (THI)</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="search" id="survey-table-search" class="search-input" style="width:220px;" placeholder="Cari jalan / kelurahan..." />
            <select id="survey-table-sort" class="select-input" style="width:200px;">
              <option value="fid-asc">FID (0 → 29)</option>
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
                <th>Peta</th>
              </tr>
            </thead>
            <tbody id="survey-points-tbody"></tbody>
          </table>
        </div>
      </section>
    </div>
  `;

  function updateRankingAndWeights() {
    const updated = computeWeightedDecisionScores(datasets.surveyedKelurahanFeatures, state.weights);
    const s = state.weights.temp + state.weights.veg + state.weights.buffer || 1;
    const pT = Math.round((state.weights.temp / s) * 100);
    const pV = Math.round((state.weights.veg / s) * 100);
    const pB = 100 - pT - pV;

    container.querySelector('#lbl-w-temp').textContent = `${pT}%`;
    container.querySelector('#lbl-w-veg').textContent = `${pV}%`;
    container.querySelector('#lbl-w-buffer').textContent = `${pB}%`;

    let displayRows = [...updated];
    if (rankSortMode === 'temp') {
      displayRows.sort((a, b) => b.suhu_avg - a.suhu_avg);
    } else if (rankSortMode === 'veg') {
      displayRows.sort((a, b) => b.veg_avg - a.veg_avg);
    }

    const barsHost = container.querySelector('#bento-ranking-bars');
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
          <div class="ranking-bar-row js-jump-kel" data-kel="${escapeHtml(row.kelurahan)}" title="Klik untuk fokus ke ${escapeHtml(row.kelurahan)} di peta">
            <div style="font-size:12.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              ${escapeHtml(row.kelurahan.replace(/^Kel\.\s*/i, ''))}
            </div>
            <div class="ranking-track">
              <div class="ranking-fill" style="width:${pct.toFixed(1)}%;background:${fillCol};"></div>
            </div>
            <div class="mono" style="font-size:12px;font-weight:700;text-align:right;color:${fillCol};">
              ${valText}
            </div>
          </div>
        `;
      })
      .join('');

    barsHost.querySelectorAll('.js-jump-kel').forEach((el) => {
      el.addEventListener('click', () => onFocusKelurahanOnMap?.(el.dataset.kel));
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
      return a.FID - b.FID;
    });

    const tbody = container.querySelector('#survey-points-tbody');
    tbody.innerHTML = rows
      .map((p) => {
        const tCol = getThermalColor(p.Suhu_C);
        const humDisplay = p.Kelembapan > 0 ? `${p.Kelembapan}%` : `<span style="color:var(--ink-muted);">N/A</span>`;
        const thiDisplay = p.THI != null ? `${p.THI}°` : `<span style="color:var(--ink-muted);">-</span>`;
        return `
          <tr>
            <td class="mono">${p.FID}</td>
            <td><strong>${escapeHtml(p.Title)}</strong></td>
            <td>${escapeHtml(p.kelurahan)}</td>
            <td style="font-size:12px;">${escapeHtml(p.BangunanNorm)}</td>
            <td class="mono"><strong style="color:${tCol};">${p.Suhu_C}°C</strong></td>
            <td class="mono">${thiDisplay}</td>
            <td class="mono">${humDisplay}</td>
            <td class="mono">${p.Vegetasi}/9</td>
            <td><button type="button" class="btn-sm js-jump-pt" data-fid="${p.FID}">Terbang</button></td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('.js-jump-pt').forEach((btn) => {
      btn.addEventListener('click', () => onFocusPointOnMap?.(Number(btn.dataset.fid)));
    });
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
      container.querySelectorAll('[data-ranksort]').forEach((b) => b.classList.toggle('is-active', b === btn));
      updateRankingAndWeights();
    });
  });

  container.querySelectorAll('.js-kpi-jump, .js-jump-kel').forEach((el) => {
    el.addEventListener('click', () => onFocusKelurahanOnMap?.(el.dataset.kel));
  });

  container.querySelectorAll('.js-scatter-dot').forEach((dot) => {
    dot.addEventListener('click', () => onFocusPointOnMap?.(Number(dot.dataset.fid)));
  });

  container.querySelector('#btn-view-priority-map')?.addEventListener('click', () => {
    onFocusKelurahanOnMap?.(null, 'priority_score');
  });

  container.querySelector('#survey-table-search')?.addEventListener('input', updateSurveyTable);
  container.querySelector('#survey-table-sort')?.addEventListener('change', updateSurveyTable);

  attachBentoMicroTilt(container);
  updateRankingAndWeights();
  updateSurveyTable();
}
