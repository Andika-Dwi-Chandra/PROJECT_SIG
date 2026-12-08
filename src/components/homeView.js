import { Diorama3DMap, hasWebGLSupport } from './three/diorama3d.js';
import { mountDotFieldBackground } from './glass-ui/dotFieldBg.js';
import { escapeHtml } from '../utils/html.js';

export function mountHomeView(container, store, { onNavigate }) {
  let storyDiorama = null;
  let dotFieldCtrl = null;
  let observer = null;
  let stageHostEl = null;

  function render() {
    const datasets = store.state.datasets;
    if (!datasets) return;
    const { summary, kelurahan } = datasets;

    const zoneCounts = {
      tinggi: kelurahan.features.filter((f) => f.properties.zona_panas === 'Zona Panas Tinggi').length,
      sedang: kelurahan.features.filter((f) => f.properties.zona_panas === 'Zona Panas Sedang').length,
      sejuk: kelurahan.features.filter((f) => f.properties.zona_panas === 'Zona Sejuk').length,
    };
    const totalSurveyed = summary.kelurahanCount || 14;
    const pctTinggi = Math.round((zoneCounts.tinggi / totalSurveyed) * 100);
    const pctSedang = Math.round((zoneCounts.sedang / totalSurveyed) * 100);
    const pctSejuk = Math.max(0, 100 - pctTinggi - pctSedang);

    // Dispose any prior instance before re-rendering
    cleanupStoryResources();

    container.innerHTML = `
      <div class="home-dot-field-layer" aria-hidden="true">
        <canvas id="home-dot-field-canvas" class="home-dot-field-canvas"></canvas>
      </div>
      <div class="home-story-layout">
        <!-- LEFT COLUMN: OPEN EDITORIAL SCROLL MONOGRAPH (ZERO CARD SOUP) -->
        <div class="home-story-column">
          <!-- HERO ABOVE THE FOLD -->
          <section class="home-hero-block" id="beat-hero" data-beat="0">
            <div class="hero-meta-line">
              <span class="hero-meta-org">Politeknik Caltex Riau · SIG Kelompok 8</span>
              <span class="hero-meta-sep" aria-hidden="true">/</span>
              <span class="hero-meta-date" title="Periode pengambilan data survei lapangan">
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <rect x="2" y="3.2" width="12" height="10.8" rx="2" stroke="currentColor" stroke-width="1.5"/>
                  <path d="M5 1.8v2.6M11 1.8v2.6M2 6.8h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
                </svg>
                <span>Survei <strong>${escapeHtml(summary.surveyDateRange || '-')}</strong></span>
              </span>
            </div>

            <h1 class="hero-headline">
              Membaca Detak Mikroiklim Pekanbaru dalam Ruang 3D.
            </h1>

            <p class="hero-subheadline">
              Atlas WebGIS interaktif yang memadukan <strong>Diorama Arsitektur Three.js</strong> dan
              presisi kartografis <strong>OpenLayers 10</strong> untuk memetakan
              <strong>${summary.pointCount} titik survei lapangan</strong> di
              <strong>${summary.kelurahanCount} kelurahan tersurvei</strong> (dari
              ${summary.totalKelurahanCount} kelurahan utuh Kota Pekanbaru) berbasis
              <strong>Supabase PostgreSQL/PostGIS</strong>.
            </p>

            <div class="hero-cta-row">
              <button type="button" class="btn-tactile" id="home-cta-map">
                <span>Jelajahi Peta 3D &amp; 2D</span>
                <span aria-hidden="true">→</span>
              </button>
              <button type="button" class="btn-editorial-ghost" id="home-cta-methodology">
                <span>Pelajari Metodologi</span>
                <span aria-hidden="true">↓</span>
              </button>
            </div>

            <div class="hero-metric-strip" aria-label="Ringkasan Data Survei">
              <div class="hero-metric-cell">
                <div class="hero-metric-label">${datasets.dataSource === 'supabase' ? 'Suhu Rata-rata Live' : 'Suhu Rata-rata Survei'}</div>
                <div class="hero-metric-val" style="color:#c2410c;">${summary.avgTemp}°C</div>
                <div class="hero-metric-sub">Rentang ${summary.minTemp}–${summary.maxTemp}°C</div>
              </div>
              <div class="hero-metric-cell">
                <div class="hero-metric-label">Cakupan Wilayah</div>
                <div class="hero-metric-val" style="color:var(--accent-deep);">${summary.kelurahanCount}<span class="hero-metric-unit"> / ${summary.totalKelurahanCount} Kel.</span></div>
                <div class="hero-metric-sub">${summary.surveyedKecamatanCount} / ${summary.totalKecamatanCount} kecamatan disurvei</div>
              </div>
              <div class="hero-metric-cell">
                <div class="hero-metric-label">Titik Survei Aktif</div>
                <div class="hero-metric-val" style="color:#047857;">${summary.pointCount}<span class="hero-metric-unit"> Titik</span></div>
                <div class="hero-metric-sub">${datasets.dataSource === 'supabase' ? 'Supabase PostGIS' : 'GeoJSON Lokal'}</div>
              </div>
            </div>

            <div class="hero-schedule-line" aria-label="Jadwal Tanggal Survei Lapangan">
              <span class="hero-schedule-title">Observasi ${(summary.surveyDateBreakdown || []).length} Hari</span>
              <div class="hero-schedule-items">
                ${(summary.surveyDateBreakdown || [])
                  .map(
                    (d) => `
                  <span class="hero-schedule-entry">
                    <span class="mono" style="font-weight:600;color:var(--ink-primary);">${escapeHtml(d.label)}</span>
                    <span class="mono" style="color:var(--ink-muted);">(${d.count} titik)</span>
                  </span>
                `
                  )
                  .join('<span class="hero-schedule-dot" aria-hidden="true">·</span>')}
              </div>
            </div>
          </section>

          <!-- BABAK 1: URBAN HEAT ISLAND CONTRAST -->
          <section class="story-chapter" id="beat-1" data-beat="1">
            <h2 class="chapter-heading">Kontras Zona Panas &amp; Ruang Terbuka Hijau</h2>
            <p class="chapter-lead">
              Koridor jalan perdagangan dan permukiman padat di pusat kota cenderung menyimpan energi panas
              lebih tinggi dibanding kawasan berkanopi vegetasi rapat di pinggiran maupun koridor teduh.
              Sungai Siak menjadi penanda orientasi geografis utama yang membelah kawasan utara dan selatan.
            </p>

            <div class="uhi-distribution-block">
              <div class="uhi-dist-meta">
                <span>Distribusi ${totalSurveyed} Kelurahan Tersurvei</span>
                <span class="mono">${zoneCounts.tinggi} Tinggi · ${zoneCounts.sedang} Sedang · ${zoneCounts.sejuk} Sejuk</span>
              </div>
              <div class="uhi-dist-bar">
                <div style="width:${pctTinggi}%;background:var(--zone-hot);" title="Zona Panas Tinggi: ${zoneCounts.tinggi}"></div>
                <div style="width:${pctSedang}%;background:var(--zone-warm);" title="Zona Panas Sedang: ${zoneCounts.sedang}"></div>
                <div style="width:${pctSejuk}%;background:var(--zone-cool);" title="Zona Sejuk: ${zoneCounts.sejuk}"></div>
              </div>
              <div class="uhi-dist-legend">
                <span><span class="dot" aria-hidden="true" style="background:var(--zone-hot);"></span>Panas Tinggi: <strong class="mono">${zoneCounts.tinggi}</strong></span>
                <span><span class="dot" aria-hidden="true" style="background:var(--zone-warm);"></span>Panas Sedang: <strong class="mono">${zoneCounts.sedang}</strong></span>
                <span><span class="dot" aria-hidden="true" style="background:var(--zone-cool);"></span>Sejuk: <strong class="mono">${zoneCounts.sejuk}</strong></span>
              </div>
            </div>
          </section>

          <!-- BABAK 2: 30 TITIK SURVEI & PARAMETER MIKROIKLIM -->
          <section class="story-chapter" id="beat-2" data-beat="2">
            <h2 class="chapter-heading">Empat Parameter Pengamatan Lapangan</h2>
            <p class="chapter-lead">
              Setiap titik diukur di sepanjang ${summary.roadTotalKm} km ruas jalan survei dengan
              atribut lingkungan sekitar untuk analisis overlay koridor penyangga 50 meter.
            </p>

            <dl class="spec-ledger">
              <div class="spec-ledger-item">
                <dt class="spec-label" style="color:#b91c1c;">Suhu Udara (°C)</dt>
                <dd class="spec-value mono">${summary.minTemp}–${summary.maxTemp}°C</dd>
                <dd class="spec-desc">Rata-rata kota <strong>${summary.avgTemp}°C</strong>. Menentukan intensitas stres termal koridor jalan.</dd>
              </div>
              <div class="spec-ledger-item">
                <dt class="spec-label" style="color:var(--accent-deep);">Kelembapan Relatif (%)</dt>
                <dd class="spec-value mono">${summary.avgHum}% avg</dd>
                <dd class="spec-desc">Pengukuran valid mengecualikan titik tanpa pembacaan RH (0%).</dd>
              </div>
              <div class="spec-ledger-item">
                <dt class="spec-label" style="color:#047857;">Vegetasi / RTH (0–9)</dt>
                <dd class="spec-value mono">${summary.avgVeg} / 9</dd>
                <dd class="spec-desc">Skor kerapatan kanopi &amp; penghijauan tepi jalan hasil observasi primer.</dd>
              </div>
              <div class="spec-ledger-item">
                <dt class="spec-label" style="color:#c2410c;">Indeks Kenyamanan (THI)</dt>
                <dd class="spec-value mono">${summary.avgThi ?? '-'} °C</dd>
                <dd class="spec-desc">Dihitung dinamis (Thom Index) dari suhu &amp; kelembapan valid tanpa mengubah DB.</dd>
              </div>
            </dl>
          </section>

          <!-- BABAK 3: ARSITEKTUR SPASIAL & PIPELINE CRS -->
          <section class="story-chapter" id="beat-3" data-beat="3">
            <h2 class="chapter-heading">Pipeline Proyeksi &amp; Integrasi Database</h2>
            <p class="chapter-lead">
              Menjaga konsistensi koordinat mulai dari penyimpanan PostGIS, perhitungan luas/jarak metrik UTM,
              hingga rendering 2D OpenLayers dan diorama metrik 3D:
            </p>

            <ol class="crs-steps-list">
              <li class="crs-step-row">
                <span class="crs-step-code mono" style="color:var(--accent-deep);">EPSG:4326</span>
                <div class="crs-step-body">
                  <strong>WGS 84 — Penyimpanan Geografis</strong>
                  <p>Koordinat mentah dan kolom <code>geometry(Point, 4326)</code> di Supabase PostgreSQL/PostGIS.</p>
                </div>
              </li>
              <li class="crs-step-row">
                <span class="crs-step-code mono" style="color:#047857;">EPSG:32647</span>
                <div class="crs-step-body">
                  <strong>UTM Zone 47N — Kalkulasi Metrik</strong>
                  <p>Luas kelurahan (<code>luas_ha</code>), Buffer jalan <strong>50 m</strong>, dan 16 fragmen Intersect (<code>${summary.totalBufferIntersectHa} ha</code>).</p>
                </div>
              </li>
              <li class="crs-step-row">
                <span class="crs-step-code mono" style="color:#c2410c;">EPSG:3857</span>
                <div class="crs-step-body">
                  <strong>Web Mercator — Kartografi 2D</strong>
                  <p>Rendering tile peta web dan interaksi 10 layer vektor pada <strong>OpenLayers 10</strong>.</p>
                </div>
              </li>
              <li class="crs-step-row">
                <span class="crs-step-code mono" style="color:var(--ink-primary);">Local 3D</span>
                <div class="crs-step-body">
                  <strong>Local Metric 3D Projection</strong>
                  <p>Transformasi terpusat di <code>(101.4520° E, 0.5320° N)</code> dengan koreksi <code>cos(lat)</code> untuk ekstrusi 3D bebas distorsi.</p>
                </div>
              </li>
            </ol>
          </section>

          <!-- TIM & STACK TEKNOLOGI -->
          <section class="story-chapter story-chapter-closing">
            <h2 class="chapter-heading" style="font-size:22px;">Kelompok 8 — Sistem Informasi Geografis (PCR)</h2>
            <div class="stack-index-grid">
              <div class="stack-index-col">
                <strong>OpenLayers 10.2</strong>
                <p>Kartografi 2D presisi, ScaleLine, overlay Intersect, &amp; Spatial Query.</p>
              </div>
              <div class="stack-index-col">
                <strong>Three.js WebGL</strong>
                <p>Diorama maket clay, pencahayaan studio alami, &amp; instanced RTH.</p>
              </div>
              <div class="stack-index-col">
                <strong>Supabase PostGIS</strong>
                <p>Autentikasi Admin, RLS policy, dan sinkronisasi CRUD real-time.</p>
              </div>
            </div>
            <div class="chapter-closing-row">
              <span class="chapter-footnote">Catatan ilmiah: rata-rata suhu &amp; vegetasi merepresentasikan ${summary.pointCount} titik survei koridor jalan, bukan sensus suhu seluruh permukaan lahan.</span>
              <button type="button" class="btn-tactile" id="home-bottom-analysis" style="padding:9px 18px;font-size:13px;">Buka Matriks Keputusan →</button>
            </div>
          </section>
        </div>

        <!-- RIGHT COLUMN: SEAMLESS BORDERLESS FLOATING 3D DIORAMA (MERGED INTO PAGE) -->
        <aside class="home-sticky-stage-wrap" aria-label="Panggung Diorama 3D Pekanbaru">
          <div id="home-3d-canvas-host" class="home-3d-canvas-host"></div>
          <div class="home-stage-caption-line">
            <div class="home-stage-caption-left">
              <div class="home-stage-dots" id="home-stage-dots" aria-hidden="true">
                <span class="stage-dot is-active" data-dot="0"></span>
                <span class="stage-dot" data-dot="1"></span>
                <span class="stage-dot" data-dot="2"></span>
                <span class="stage-dot" data-dot="3"></span>
              </div>
              <div style="min-width:0;">
                <div class="home-stage-beat-tag" id="home-stage-beat-tag">Overview 3D · Pekanbaru</div>
                <div class="home-stage-caption-text" id="home-stage-caption">Maket ${summary.totalKelurahanCount} Kelurahan &amp; ${summary.pointCount} Pin Survei</div>
              </div>
            </div>
            <span class="mono home-stage-coord">101.45°E · 0.53°N</span>
          </div>
        </aside>
      </div>
    `;

    const dotCanvasEl = container.querySelector('#home-dot-field-canvas');
    dotFieldCtrl = mountDotFieldBackground({
      hostEl: container,
      canvasEl: dotCanvasEl,
      spacing: 17,
      interactive: true,
      seed: 7,
    });
    if (store.state.activeView !== 'home') {
      dotFieldCtrl.setActive(false);
    }

    stageHostEl = container.querySelector('#home-3d-canvas-host');
    const beatTagEl = container.querySelector('#home-stage-beat-tag');
    const captionEl = container.querySelector('#home-stage-caption');

    if (hasWebGLSupport() && stageHostEl) {
      storyDiorama = new Diorama3DMap({
        container: stageHostEl,
        storyMode: true,
      });
      storyDiorama.init(datasets, store.state.priorityRanked, {
        kelurahanTheme: 'zona_panas',
        diurnalHour: 10.5,
      });
      if (store.state.activeView !== 'home') {
        storyDiorama.pause();
      }
    } else if (stageHostEl) {
      stageHostEl.innerHTML = `
        <div style="height:100%;display:grid;place-items:center;padding:28px;text-align:center;">
          <div>
            <div style="font-weight:700;font-size:16px;margin-bottom:6px;">Pratinjau Spasial Pekanbaru</div>
            <p style="font-size:13px;color:var(--ink-secondary);margin:0;">Browser tidak mengaktifkan akselerasi WebGL 3D. Mode Peta 2D OpenLayers siap digunakan penuh pada tab Peta Interaktif.</p>
          </div>
        </div>
      `;
    }

    const beatMeta = [
      { tag: 'Overview 3D · Pekanbaru', cap: `Maket ${summary.totalKelurahanCount} Kelurahan & ${summary.pointCount} Pin Survei` },
      { tag: 'Babak 01 · Zona UHI', cap: 'Kontras blok panas merah-oranye & kanopi hijau RTH' },
      { tag: 'Babak 02 · 30 Titik Survei', cap: `Kluster pengukuran suhu (${summary.avgTemp}°C avg) & vegetasi` },
      { tag: 'Babak 03 · Pipeline CRS', cap: 'Proyeksi EPSG:4326 → UTM 47N → EPSG:3857 → Local 3D' },
    ];

    const beatEls = Array.from(container.querySelectorAll('[data-beat]'));
    const stageDots = Array.from(container.querySelectorAll('#home-stage-dots .stage-dot'));
    const visibleRatios = new Map();

    const applyActiveBeat = (idx) => {
      storyDiorama?.setStoryBeat(idx);
      beatEls.forEach((el) => el.classList.toggle('is-current', Number(el.dataset.beat) === idx));
      stageDots.forEach((dot) => dot.classList.toggle('is-active', Number(dot.dataset.dot) === idx));
      if (beatTagEl) beatTagEl.textContent = beatMeta[idx]?.tag || beatMeta[0].tag;
      if (captionEl) captionEl.textContent = beatMeta[idx]?.cap || beatMeta[0].cap;
    };

    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visibleRatios.set(entry.target, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        if (window.scrollY < 100) {
          applyActiveBeat(0);
          return;
        }
        let bestEl = null;
        let bestRatio = 0;
        for (const [el, ratio] of visibleRatios.entries()) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestEl = el;
          }
        }
        if (bestEl && bestRatio >= 0.28) {
          applyActiveBeat(Number(bestEl.dataset.beat) || 0);
        }
      },
      { threshold: [0, 0.25, 0.45, 0.7] }
    );
    beatEls.forEach((el) => observer.observe(el));
    applyActiveBeat(0);

    container.querySelector('#home-cta-map')?.addEventListener('click', () => onNavigate('map'));
    container.querySelector('#home-bottom-analysis')?.addEventListener('click', () => onNavigate('analysis'));
    container.querySelector('#home-cta-methodology')?.addEventListener('click', () => {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      container.querySelector('#beat-1')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
    });
  }

  function cleanupStoryResources() {
    observer?.disconnect();
    observer = null;
    storyDiorama?.dispose();
    storyDiorama = null;
    dotFieldCtrl?.dispose();
    dotFieldCtrl = null;
  }

  store.subscribe((st, eventType) => {
    if (eventType === 'datasets') {
      render();
    } else if (eventType === 'view') {
      if (st.activeView === 'home') {
        dotFieldCtrl?.setActive(true);
        storyDiorama?.handleResize();
        storyDiorama?.start();
      } else {
        dotFieldCtrl?.setActive(false);
        storyDiorama?.pause();
      }
    }
  });

  render();

  return {
    render,
    pause: () => {
      dotFieldCtrl?.setActive(false);
      storyDiorama?.pause();
    },
    resume: () => {
      dotFieldCtrl?.setActive(true);
      storyDiorama?.handleResize();
      storyDiorama?.start();
    },
    dispose: cleanupStoryResources,
  };
}
