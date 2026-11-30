export function renderHomeView(container, datasets, { onNavigate }) {
  const { summary, kelurahan } = datasets;

  const zoneCounts = {
    tinggi: kelurahan.features.filter((f) => f.properties.zona_panas === 'Zona Panas Tinggi').length,
    sedang: kelurahan.features.filter((f) => f.properties.zona_panas === 'Zona Panas Sedang').length,
    sejuk: kelurahan.features.filter((f) => f.properties.zona_panas === 'Zona Sejuk').length,
  };
  const totalKel = summary.kelurahanCount || 14;
  const pctTinggi = ((zoneCounts.tinggi / totalKel) * 100).toFixed(0);
  const pctSedang = ((zoneCounts.sedang / totalKel) * 100).toFixed(0);
  const pctSejuk = ((zoneCounts.sejuk / totalKel) * 100).toFixed(0);

  container.innerHTML = `
    <div class="home-container">
      <!-- EDITORIAL MASTHEAD -->
      <section class="atlas-masthead">
        <div>
          <div class="eyebrow">0°31'N 101°27'E · KOTA PEKANBARU, RIAU · WEB GIS KELOMPOK 8</div>
          <h1 class="masthead-title">
            Atlas Mikroiklim Koridor Jalan &amp; Tutupan Vegetasi Perkotaan Pekanbaru
          </h1>
          <p class="masthead-lead">
            Platform Sistem Informasi Geografis berbasis <strong>OpenLayers</strong> yang difokuskan khusus pada
            wilayah <strong>Kota Pekanbaru (${summary.totalKelurahanCount} kelurahan)</strong> untuk memetakan
            variasi suhu koridor jalan, kelembapan relatif, skor vegetasi, dan tata guna lahan
            pada <strong>${summary.kelurahanCount} kelurahan tersurvei</strong> (serta menampilkan seluruh
            ${summary.unsurveyedKelurahanCount} kelurahan lainnya sebagai konteks administratif).
          </p>
          <div class="masthead-actions">
            <button type="button" class="btn-primary" id="home-cta-map">
              <span>Buka Peta Interaktif</span>
              <span aria-hidden="true">→</span>
            </button>
            <button type="button" class="btn-secondary" id="home-cta-analysis">
              Eksplorasi Matriks Keputusan
            </button>
          </div>
          <div class="masthead-meta-strip">
            <span><strong>Basemap:</strong> OpenLayers + OSM / Esri Canvas / Topo / Imagery</span>
            <span><strong>CRS Survei:</strong> WGS 84 (EPSG:4326)</span>
            <span><strong>CRS Geometri:</strong> UTM Zone 47N (EPSG:32647)</span>
          </div>
        </div>

        <!-- LIVE SURVEY BENCHMARK FOLIO -->
        <aside class="folio-card" aria-label="Ringkasan Data Survei">
          <div class="folio-card-header">
            <h2 class="folio-card-title">Ringkasan Observasi Lapangan</h2>
            <span class="folio-tag">Data Primer</span>
          </div>

          <div class="metric-grid">
            <div class="metric-cell">
              <div class="metric-label">Titik Pengamatan</div>
              <div class="metric-value">${summary.pointCount} <span style="font-size:13px;font-weight:400;">lokasi</span></div>
              <div class="metric-sub">${summary.kelurahanCount} / ${summary.totalKelurahanCount} kelurahan disurvei</div>
            </div>
            <div class="metric-cell">
              <div class="metric-label">Rentang Suhu Survei</div>
              <div class="metric-value">${summary.minTemp}–${summary.maxTemp}°C</div>
              <div class="metric-sub">Rata-rata ${summary.avgTemp}°C</div>
            </div>
            <div class="metric-cell">
              <div class="metric-label">Jaringan Jalan &amp; Buffer</div>
              <div class="metric-value">${summary.roadTotalKm} km</div>
              <div class="metric-sub">${summary.roadCount} ruas · ${summary.totalBufferIntersectHa} ha (50m)</div>
            </div>
            <div class="metric-cell">
              <div class="metric-label">Kelembapan &amp; Vegetasi</div>
              <div class="metric-value">${summary.avgHum}% · ${summary.avgVeg}</div>
              <div class="metric-sub">Skor vegetasi rata-rata</div>
            </div>
          </div>

          <div class="zone-strip-title">Distribusi Klasifikasi Zona Panas (${totalKel} Tersurvei dari ${summary.totalKelurahanCount} Kel.)</div>
          <div class="zone-bar" role="img" aria-label="Proporsi Zona Panas Kelurahan">
            <div style="width:${pctTinggi}%;background:#C4492D;" title="Zona Panas Tinggi: ${zoneCounts.tinggi}"></div>
            <div style="width:${pctSedang}%;background:#D69135;" title="Zona Panas Sedang: ${zoneCounts.sedang}"></div>
            <div style="width:${pctSejuk}%;background:#2C7559;" title="Zona Sejuk: ${zoneCounts.sejuk}"></div>
          </div>
          <div class="zone-legend-row">
            <span><i class="dot" style="background:#C4492D"></i>Panas Tinggi: <strong>${zoneCounts.tinggi}</strong></span>
            <span><i class="dot" style="background:#D69135"></i>Panas Sedang: <strong>${zoneCounts.sedang}</strong></span>
            <span><i class="dot" style="background:#2C7559"></i>Sejuk: <strong>${zoneCounts.sejuk}</strong></span>
          </div>
        </aside>
      </section>

      <!-- 4-STAGE SPATIAL ANALYSIS PIPELINE -->
      <section class="home-section">
        <div class="section-heading-row">
          <div>
            <h2 class="section-title">Alur Empat Analisis Spasial Terintegrasi</h2>
            <p class="section-desc">
              Keempat metode analisis spasial dari dokumen kerja ArcMap dijalankan berurutan karena menjawab
              pertanyaan keruangan yang saling melengkapi — bukan saling menggantikan.
            </p>
          </div>
        </div>

        <div class="pipeline-grid">
          <article class="pipeline-card">
            <div class="pipeline-top">
              <span class="pipeline-step">01 · SPATIAL QUERY</span>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <polygon points="3,6 19,3 21,18 5,21" fill="#E5EFEA" stroke="#1F5D46" stroke-width="1.4"/>
                <circle cx="10" cy="11" r="2.1" fill="#C4492D"/>
                <circle cx="15" cy="14" r="2.1" fill="#C4492D"/>
                <circle cx="13" cy="8" r="2.1" fill="#C4492D"/>
              </svg>
            </div>
            <h3>Select By Location</h3>
            <p class="pipeline-question">
              “Titik pengamatan mana yang berada di dalam cakupan wilayah 14 kelurahan?”
            </p>
            <p class="pipeline-detail">
              Relasi <code>Are within source layer feature</code> memverifikasi seluruh <strong>30 titik</strong>
              survei masuk dalam area kajian administratif tanpa ada titik di luar batas.
            </p>
            <div class="pipeline-io">DataKel8 (Point) + 14 Kelurahan → 30 Titik Terpilih</div>
          </article>

          <article class="pipeline-card">
            <div class="pipeline-top">
              <span class="pipeline-step">02 · BUFFER 50M</span>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4 18 L12 10 L20 6" stroke="#2A5C82" stroke-width="8" stroke-linecap="round" stroke-opacity="0.25"/>
                <path d="M4 18 L12 10 L20 6" stroke="#2A5C82" stroke-width="2" stroke-linecap="round"/>
              </svg>
            </div>
            <h3>Buffer Jaringan Jalan</h3>
            <p class="pipeline-question">
              “Area mana saja yang berada dalam jarak 50 meter dari jaringan jalan?”
            </p>
            <p class="pipeline-detail">
              Dihitung pada CRS proyeksi metrik <code>EPSG:32647</code> dengan parameter
              <code>50m · FULL · ROUND · PLANAR · Dissolve ALL</code>.
            </p>
            <div class="pipeline-io">Jalan_Final_KEL8 (30 ruas) → MultiPolygon Buffer</div>
          </article>

          <article class="pipeline-card">
            <div class="pipeline-top">
              <span class="pipeline-step">03 · INTERSECT</span>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="4" width="12" height="14" fill="#E7EFF5" stroke="#2A5C82" stroke-width="1.3"/>
                <rect x="9" y="7" width="12" height="13" fill="#F9E9E4" fill-opacity="0.7" stroke="#C4492D" stroke-width="1.3"/>
              </svg>
            </div>
            <h3>Overlay / Intersect</h3>
            <p class="pipeline-question">
              “Berapa luas bagian buffer 50m yang masuk ke masing-masing kelurahan?”
            </p>
            <p class="pipeline-detail">
              Memotong buffer jalan terhadap batas kelurahan menghasilkan <strong>16 fragmen</strong>
              (2 kelurahan terbelah di tepi) dengan kolom luas irisan <code>Luas_ha_1</code>.
            </p>
            <div class="pipeline-io">Buffer 50m ∩ Kelurahan → 16 Fragmen (${summary.totalBufferIntersectHa} ha)</div>
          </article>

          <article class="pipeline-card">
            <div class="pipeline-top">
              <span class="pipeline-step">04 · SPATIAL JOIN</span>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <polygon points="3,5 20,4 19,19 4,18" fill="#FBF1E3" stroke="#C97A2B" stroke-width="1.4"/>
                <text x="8" y="14" font-size="7" font-family="monospace" fill="#17211C">MEAN</text>
              </svg>
            </div>
            <h3>Agregasi Wilayah</h3>
            <p class="pipeline-question">
              “Berapa jumlah titik, rata-rata suhu, kelembapan &amp; vegetasi per kelurahan?”
            </p>
            <p class="pipeline-detail">
              Operasi <code>JOIN_ONE_TO_ONE</code> (Merge Rule: <code>MEAN</code>) merangkum
              <code>Join_Count = 30</code> untuk peta koroplet tematik dan pembobotan keputusan.
            </p>
            <div class="pipeline-io">14 Kelurahan + DataKel8 → Peta Tematik Wilayah</div>
          </article>
        </div>
      </section>

      <!-- DATA INVENTORY + METHODOLOGICAL LIMITATIONS -->
      <section class="home-section">
        <div class="two-col-split">
          <div>
            <div class="section-heading-row" style="margin-bottom:14px;">
              <div>
                <h2 class="section-title">Inventaris Layer Data GeoJSON</h2>
                <p class="section-desc">
                  Seluruh data berproyeksi UTM Zone 47N telah dikonversi ke WGS 84 (<code>EPSG:4326</code>)
                  agar presisi saat dirender pada OpenLayers (<code>EPSG:3857</code>).
                </p>
              </div>
            </div>

            <div class="data-table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Layer WebGIS</th>
                    <th>Geometri</th>
                    <th>Jumlah</th>
                    <th>Sumber &amp; CRS Asal</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Titik Pengamatan Survei</strong><br><span style="font-size:11.5px;color:var(--ink-muted);">Suhu, Kelembapan, Vegetasi, Bangunan</span></td>
                    <td><span class="geom-badge">Point</span></td>
                    <td class="mono">${summary.pointCount}</td>
                    <td class="mono" style="font-size:11.5px;">DataKel8 · EPSG:4326</td>
                  </tr>
                  <tr>
                    <td><strong>Jaringan Jalan Terukur</strong><br><span style="font-size:11.5px;color:var(--ink-muted);">Kelas jalan &amp; panjang ruas</span></td>
                    <td><span class="geom-badge">LineString</span></td>
                    <td class="mono">${summary.roadCount}</td>
                    <td class="mono" style="font-size:11.5px;">Jalan_Final_KEL8 · UTM 47N → 4326</td>
                  </tr>
                  <tr>
                    <td><strong>Seluruh Kelurahan Pekanbaru</strong><br><span style="font-size:11.5px;color:var(--ink-muted);">${summary.kelurahanCount} tersurvei + ${summary.unsurveyedKelurahanCount} tanpa titik + mask kota</span></td>
                    <td><span class="geom-badge">Polygon</span></td>
                    <td class="mono">${summary.totalKelurahanCount}</td>
                    <td class="mono" style="font-size:11.5px;">map-pku + c_polygon_14 · EPSG:4326</td>
                  </tr>
                  <tr>
                    <td><strong>Buffer Jalan 50 Meter</strong><br><span style="font-size:11.5px;color:var(--ink-muted);">Zona penyangga kedekatan jalan</span></td>
                    <td><span class="geom-badge">MultiPolygon</span></td>
                    <td class="mono">1</td>
                    <td class="mono" style="font-size:11.5px;">Hasil_Buffer_50m · UTM 47N → 4326</td>
                  </tr>
                  <tr>
                    <td><strong>Intersect Buffer × Kelurahan</strong><br><span style="font-size:11.5px;color:var(--ink-muted);">Fragmen irisan &amp; Luas_ha_1</span></td>
                    <td><span class="geom-badge">Polygon</span></td>
                    <td class="mono">${summary.intersectRecordCount}</td>
                    <td class="mono" style="font-size:11.5px;">Hasil_Intersect · UTM 47N → 4326</td>
                  </tr>
                  <tr>
                    <td><strong>Spatial Join Kelurahan</strong><br><span style="font-size:11.5px;color:var(--ink-muted);">Join_Count &amp; agregat MEAN</span></td>
                    <td><span class="geom-badge">Polygon</span></td>
                    <td class="mono">${summary.kelurahanCount}</td>
                    <td class="mono" style="font-size:11.5px;">Hasil_SpatialJoin · EPSG:4326</td>
                  </tr>
                  <tr>
                    <td><strong>5 Zona Makro Kawasan</strong><br><span style="font-size:11.5px;color:var(--ink-muted);">Pengelompokan 5 area besar</span></td>
                    <td><span class="geom-badge">Polygon</span></td>
                    <td class="mono">${summary.areaCount}</td>
                    <td class="mono" style="font-size:11.5px;">c_polygon_5_area · EPSG:4326</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <aside class="limitations-box">
            <h3>Batasan Interpretasi Ilmiah</h3>
            <ol class="limitations-list">
              <li>
                <strong>Representasi Titik Survei:</strong> Rata-rata suhu dan vegetasi pada
                Spatial Join hanya mewakili titik pengamatan lapangan yang tersedia (total 30 titik),
                bukan sensus suhu seluruh permukaan kelurahan.
              </li>
              <li>
                <strong>Parameter Buffer 50 Meter:</strong> Jarak 50 m adalah parameter analisis
                kedekatan ruang terhadap jalan, bukan batas fisik pengaruh panas atau radius Urban
                Heat Island yang dibuktikan secara termodinamika.
              </li>
              <li>
                <strong>Makna Geometri Intersect:</strong> Luas irisan (<code>Luas_ha_1</code>)
                menunjukkan porsi wilayah kelurahan yang berada di dalam koridor 50m jalan,
                bukan klasifikasi tutupan lahan atau luas aspal.
              </li>
              <li>
                <strong>Skala Indeks Vegetasi:</strong> Nilai <code>Vegetasi</code> (0–9) berasal
                dari pencatatan skor observasi lapangan (3 titik paling akhir mencatat 0/belum
                terkategori), bukan indeks satelit NDVI.
              </li>
              <li>
                <strong>Fragmen 16 Record Intersect:</strong> Terdapat 16 baris karena Kel. Kota
                Tinggi dan Kel. Rintis terpotong di tepi batas sehingga masing-masing membentuk 2
                fragmen geometri.
              </li>
              <li>
                <strong>Sifat Eksploratif:</strong> Pola korelasi suhu, vegetasi, dan jalan pada
                sistem ini mendukung prioritas intervensi awal dan tidak mengklaim hubungan
                sebab-akibat UHI secara tunggal.
              </li>
            </ol>
          </aside>
        </div>
      </section>
    </div>
  `;

  container.querySelector('#home-cta-map')?.addEventListener('click', () => onNavigate('map'));
  container.querySelector('#home-cta-analysis')?.addEventListener('click', () => onNavigate('analysis'));
}
