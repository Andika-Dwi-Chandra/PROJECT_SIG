import { Diorama3DMap, hasWebGLSupport } from './three/diorama3d.js';
import { escapeHtml } from '../utils/html.js';

export function mountHomeView(container, store, { onNavigate }) {
  let storyDiorama = null;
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
      <div class="home-story-layout">
        <!-- LEFT COLUMN: EDITORIAL SCROLL STORYTELLING -->
        <div class="home-story-column">
          <!-- HERO ABOVE THE FOLD -->
          <section class="home-hero-block" id="beat-hero" data-beat="0">
            <div>
              <span class="eyebrow">SISTEM INFORMASI GEOGRAFIS · POLITEKNIK CALTEX RIAU</span>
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
              <button type="button" class="btn-tactile-secondary" id="home-cta-methodology">
                <span>Pelajari Metodologi</span>
                <span aria-hidden="true">↓</span>
              </button>
            </div>

            <div class="hero-floating-stats">
              <div class="glass-surface-strong stat-pill-card">
                <div class="stat-pill-label">Suhu Rata-rata Live</div>
                <div class="stat-pill-value" style="color:var(--zone-warm);">${summary.avgTemp}°C</div>
                <div style="font-size:11px;color:var(--ink-muted);">Rentang ${summary.minTemp}–${summary.maxTemp}°C</div>
              </div>
              <div class="glass-surface-strong stat-pill-card">
                <div class="stat-pill-label">Cakupan Wilayah</div>
                <div class="stat-pill-value" style="color:var(--accent-deep);">${summary.kelurahanCount} <span style="font-size:13px;font-weight:500;color:var(--ink-muted);">/ ${summary.totalKelurahanCount} Kel.</span></div>
                <div style="font-size:11px;color:var(--ink-muted);">Batas utuh Pekanbaru</div>
              </div>
              <div class="glass-surface-strong stat-pill-card">
                <div class="stat-pill-label">Titik Survei Aktif</div>
                <div class="stat-pill-value" style="color:var(--zone-cool);">${summary.pointCount} <span style="font-size:13px;font-weight:500;color:var(--ink-muted);">Titik</span></div>
                <div style="font-size:11px;color:var(--ink-muted);">${datasets.dataSource === 'supabase' ? 'Supabase PostGIS' : 'GeoJSON Lokal'}</div>
              </div>
            </div>
          </section>

          <!-- BABAK 1: URBAN HEAT ISLAND CONTRAST -->
          <section class="ceramic-card story-beat-section is-current" id="beat-1" data-beat="1">
            <span class="eyebrow">BABAK 01 · FENOMENA URBAN HEAT ISLAND</span>
            <h2 style="font-size:24px;margin:10px 0 8px;">Kontras Zona Panas &amp; Ruang Terbuka Hijau</h2>
            <p style="font-size:14.5px;color:var(--ink-secondary);margin:0 0 14px;">
              Koridor jalan perdagangan dan permukiman padat di pusat kota cenderung menyimpan energi panas
              lebih tinggi dibanding kawasan berkanopi vegetasi rapat di pinggiran maupun koridor teduh.
              Sungai Siak menjadi penanda orientasi geografis utama yang membelah kawasan utara dan selatan.
            </p>

            <div style="font-size:12px;font-weight:600;color:var(--ink-secondary);margin-bottom:6px;">
              Distribusi ${totalSurveyed} Kelurahan Tersurvei
            </div>
            <div style="display:flex;height:12px;border-radius:999px;overflow:hidden;gap:2px;margin-bottom:10px;">
              <div style="width:${pctTinggi}%;background:var(--zone-hot);" title="Zona Panas Tinggi: ${zoneCounts.tinggi}"></div>
              <div style="width:${pctSedang}%;background:var(--zone-warm);" title="Zona Panas Sedang: ${zoneCounts.sedang}"></div>
              <div style="width:${pctSejuk}%;background:var(--zone-cool);" title="Zona Sejuk: ${zoneCounts.sejuk}"></div>
            </div>
            <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;">
              <span><i class="dot" style="background:var(--zone-hot);margin-right:5px;"></i>Panas Tinggi: <strong>${zoneCounts.tinggi}</strong></span>
              <span><i class="dot" style="background:var(--zone-warm);margin-right:5px;"></i>Panas Sedang: <strong>${zoneCounts.sedang}</strong></span>
              <span><i class="dot" style="background:var(--zone-cool);margin-right:5px;"></i>Sejuk: <strong>${zoneCounts.sejuk}</strong></span>
            </div>
          </section>

          <!-- BABAK 2: 30 TITIK SURVEI & PARAMETER MIKROIKLIM -->
          <section class="ceramic-card story-beat-section" id="beat-2" data-beat="2">
            <span class="eyebrow">BABAK 02 · SURVEI ${summary.pointCount} TITIK &amp; PARAMETER</span>
            <h2 style="font-size:24px;margin:10px 0 8px;">Empat Parameter Pengamatan Lapangan</h2>
            <p style="font-size:14.5px;color:var(--ink-secondary);margin:0 0 14px;">
              Setiap titik diukur di sepanjang ${summary.roadTotalKm} km ruas jalan survei dengan
              atribut lingkungan sekitar untuk analisis overlay koridor penyangga 50 meter.
            </p>

            <div class="crs-pipeline-grid">
              <div class="crs-card">
                <div style="font-size:11.5px;font-weight:700;color:var(--zone-hot);">SUHU UDARA (°C)</div>
                <div class="mono" style="font-size:18px;font-weight:700;margin:4px 0;">${summary.minTemp}–${summary.maxTemp}°C</div>
                <div style="font-size:12px;color:var(--ink-secondary);">Rata-rata kota <strong>${summary.avgTemp}°C</strong>. Menentukan intensitas stres termal jalan.</div>
              </div>
              <div class="crs-card">
                <div style="font-size:11.5px;font-weight:700;color:var(--accent-deep);">KELEMBAPAN RELATIF (%)</div>
                <div class="mono" style="font-size:18px;font-weight:700;margin:4px 0;">${summary.avgHum}% avg</div>
                <div style="font-size:12px;color:var(--ink-secondary);">Pengukuran valid mengecualikan titik tanpa pembacaan RH (0%).</div>
              </div>
              <div class="crs-card">
                <div style="font-size:11.5px;font-weight:700;color:var(--zone-cool);">VEGETASI / RTH (0–9)</div>
                <div class="mono" style="font-size:18px;font-weight:700;margin:4px 0;">${summary.avgVeg} / 9</div>
                <div style="font-size:12px;color:var(--ink-secondary);">Skor kerapatan kanopi &amp; penghijauan tepi jalan hasil observasi primer.</div>
              </div>
              <div class="crs-card">
                <div style="font-size:11.5px;font-weight:700;color:var(--zone-warm);">INDEKS KENYAMANAN (THI)</div>
                <div class="mono" style="font-size:18px;font-weight:700;margin:4px 0;">${summary.avgThi ?? '-'} °C</div>
                <div style="font-size:12px;color:var(--ink-secondary);">Dihitung dinamis (Thom Index) dari suhu &amp; kelembapan valid tanpa mengubah DB.</div>
              </div>
            </div>
          </section>

          <!-- BABAK 3: ARSITEKTUR SPASIAL & PIPELINE CRS -->
          <section class="ceramic-card story-beat-section" id="beat-3" data-beat="3">
            <span class="eyebrow">BABAK 03 · PIPELINE ARSITEKTUR SPASIAL &amp; CRS</span>
            <h2 style="font-size:24px;margin:10px 0 8px;">Pipeline Proyeksi &amp; Integrasi Database</h2>
            <p style="font-size:14.5px;color:var(--ink-secondary);margin:0 0 12px;">
              Menjaga konsistensi koordinat mulai dari penyimpanan PostGIS, perhitungan luas/jarak metrik UTM,
              hingga rendering 2D OpenLayers dan diorama metrik 3D:
            </p>

            <div class="crs-pipeline-grid">
              <div class="crs-card">
                <div class="mono" style="font-size:12px;font-weight:700;color:var(--accent-deep);">EPSG:4326 (WGS 84)</div>
                <p style="font-size:12.5px;color:var(--ink-secondary);margin:6px 0 0;">
                  Penyimpanan koordinat geografis mentah dan kolom <code>geometry(Point, 4326)</code> di Supabase PostgreSQL/PostGIS.
                </p>
              </div>
              <div class="crs-card">
                <div class="mono" style="font-size:12px;font-weight:700;color:var(--zone-cool);">EPSG:32647 (UTM Zone 47N)</div>
                <p style="font-size:12.5px;color:var(--ink-secondary);margin:6px 0 0;">
                  Perhitungan metrik akurat untuk luas kelurahan (<code>luas_ha</code>), Buffer jalan <strong>50 m</strong>, dan 16 fragmen Intersect (<code>${summary.totalBufferIntersectHa} ha</code>).
                </p>
              </div>
              <div class="crs-card">
                <div class="mono" style="font-size:12px;font-weight:700;color:var(--zone-warm);">EPSG:3857 (Web Mercator)</div>
                <p style="font-size:12.5px;color:var(--ink-secondary);margin:6px 0 0;">
                  Proyeksi rendering tile peta web dan interaksi 10 layer vektor pada <strong>OpenLayers 10</strong>.
                </p>
              </div>
              <div class="crs-card">
                <div class="mono" style="font-size:12px;font-weight:700;color:var(--ink-primary);">Local Metric 3D Projection</div>
                <p style="font-size:12.5px;color:var(--ink-secondary);margin:6px 0 0;">
                  Transformasi terpusat di <code>(101.4520° E, 0.5320° N)</code> dengan koreksi <code>cos(lat)</code> untuk ekstrusi 3D bebas distorsi.
                </p>
              </div>
            </div>
          </section>

          <!-- TIM & STACK TEKNOLOGI -->
          <section class="ceramic-card story-beat-section">
            <span class="eyebrow">ARSITEKTUR &amp; TIM PENGEMBANG</span>
            <h2 style="font-size:21px;margin:10px 0 12px;">Kelompok 8 — Sistem Informasi Geografis (PCR)</h2>
            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;">
              <div class="crs-card">
                <div style="font-weight:700;font-size:13px;">OpenLayers 10.2</div>
                <div style="font-size:12px;color:var(--ink-secondary);margin-top:3px;">Kartografi 2D presisi, ScaleLine, overlay Intersect, &amp; Spatial Query.</div>
              </div>
              <div class="crs-card">
                <div style="font-weight:700;font-size:13px;">Three.js WebGL</div>
                <div style="font-size:12px;color:var(--ink-secondary);margin-top:3px;">Diorama maket clay, pencahayaan studio alami, &amp; instanced RTH.</div>
              </div>
              <div class="crs-card">
                <div style="font-weight:700;font-size:13px;">Supabase PostGIS</div>
                <div style="font-size:12px;color:var(--ink-secondary);margin-top:3px;">Autentikasi Admin, RLS policy, dan sinkronisasi CRUD real-time.</div>
              </div>
            </div>
            <div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--border-hairline);">
              <span style="font-size:12.5px;color:var(--ink-muted);">Catatan ilmiah: rata-rata suhu &amp; vegetasi merepresentasikan ${summary.pointCount} titik survei koridor jalan, bukan sensus suhu seluruh permukaan lahan.</span>
              <button type="button" class="btn-tactile" id="home-bottom-analysis" style="padding:8px 16px;font-size:13px;">Buka Matriks Keputusan →</button>
            </div>
          </section>
        </div>

        <!-- RIGHT COLUMN: STICKY LIVE 3D DIORAMA STAGE -->
        <aside class="home-sticky-stage-wrap" aria-label="Panggung Diorama 3D Pekanbaru">
          <div id="home-3d-canvas-host" style="width:100%;height:100%;"></div>
          <div class="glass-surface-strong home-stage-overlay">
            <div>
              <div style="font-size:11px;font-weight:700;color:var(--accent-deep);text-transform:uppercase;" id="home-stage-beat-tag">Overview 3D · Pekanbaru</div>
              <div style="font-size:12.5px;font-weight:600;color:var(--ink-primary);" id="home-stage-caption">Maket ${summary.totalKelurahanCount} Kelurahan &amp; ${summary.pointCount} Pin Survei</div>
            </div>
            <span class="mono" style="font-size:11.5px;color:var(--ink-secondary);">101.45°E · 0.53°N</span>
          </div>
        </aside>
      </div>
    `;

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
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.45) {
            const idx = Number(entry.target.dataset.beat) || 0;
            storyDiorama?.setStoryBeat(idx);
            beatEls.forEach((el) => el.classList.toggle('is-current', el === entry.target));
            if (beatTagEl) beatTagEl.textContent = beatMeta[idx]?.tag || beatMeta[0].tag;
            if (captionEl) captionEl.textContent = beatMeta[idx]?.cap || beatMeta[0].cap;
          }
        }
      },
      { threshold: [0.45, 0.7] }
    );
    beatEls.forEach((el) => observer.observe(el));

    container.querySelector('#home-cta-map')?.addEventListener('click', () => onNavigate('map'));
    container.querySelector('#home-bottom-analysis')?.addEventListener('click', () => onNavigate('analysis'));
    container.querySelector('#home-cta-methodology')?.addEventListener('click', () => {
      container.querySelector('#beat-1')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function cleanupStoryResources() {
    observer?.disconnect();
    observer = null;
    storyDiorama?.dispose();
    storyDiorama = null;
  }

  store.subscribe((st, eventType) => {
    if (eventType === 'datasets') {
      render();
    } else if (eventType === 'view') {
      if (st.activeView === 'home') {
        storyDiorama?.handleResize();
        storyDiorama?.start();
      } else {
        storyDiorama?.pause();
      }
    }
  });

  render();

  return {
    render,
    pause: () => storyDiorama?.pause(),
    resume: () => {
      storyDiorama?.handleResize();
      storyDiorama?.start();
    },
    dispose: cleanupStoryResources,
  };
}
