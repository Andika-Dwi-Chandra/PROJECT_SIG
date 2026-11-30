import './styles/main.css';
import { loadAllSpatialData } from './services/dataService.js';
import { getCurrentSession } from './services/supabaseClient.js';
import { computeWeightedDecisionScores } from './analysis/spatialAnalysis.js';
import { MapController } from './map/mapController.js';
import { renderHomeView } from './components/homeView.js';
import { renderAnalysisView } from './components/analysisView.js';
import { formatFeaturePopupHtml, setupMapWorkbench } from './components/mapWorkbench.js';
import { createInitialAdminState, renderAdminView } from './components/adminView.js';

const appState = {
  activeView: 'home',
  pointMode: 'icon_thermal',
  sizeMetric: 'Suhu_C',
  kelurahanTheme: 'zona_panas',
  roadThermalMode: false,
  weights: { temp: 45, veg: 35, buffer: 20 },
};

async function bootstrap() {
  const homeEl = document.getElementById('view-home');
  const analysisEl = document.getElementById('view-analysis');
  const adminEl = document.getElementById('view-admin');
  const statusPill = document.getElementById('global-status-pill');

  homeEl.innerHTML = `<div class="home-container"><p class="mono">Memuat dataset geospasial Pekanbaru...</p></div>`;

  let datasets;
  let adminSession = null;
  const adminState = createInitialAdminState();

  try {
    [datasets, adminSession] = await Promise.all([
      loadAllSpatialData(),
      getCurrentSession(),
    ]);
  } catch (err) {
    homeEl.innerHTML = `
      <div class="home-container">
        <div class="limitations-box" style="border-left-color:#C4492D;">
          <h3>Gagal Memuat Data GeoJSON</h3>
          <p>${err.message}</p>
        </div>
      </div>
    `;
    return;
  }

  let priorityRanked = computeWeightedDecisionScores(datasets.surveyedKelurahanFeatures, appState.weights);
  let workbenchApi = null;
  let mapInitialized = false;

  const hoverReadoutEl = document.getElementById('map-hover-readout');
  const coordBarEl = document.getElementById('map-coord-bar');

  function updateGlobalStatusPill() {
    if (!statusPill) return;
    const srcTag = datasets.dataSource === 'supabase' ? 'Supabase Live' : 'Pekanbaru Only';
    statusPill.textContent = `${srcTag} · ${datasets.summary.pointCount} Titik · ${datasets.summary.totalKelurahanCount} Kel.`;
  }

  const mapCtrl = new MapController({
    targetId: 'ol-map',
    popupIds: {
      container: 'ol-popup',
      content: 'ol-popup-content',
      closer: 'ol-popup-closer',
    },
    onFeatureSelect: (layerKey, props, anchorCoord) => {
      if (!layerKey || !props) {
        mapCtrl.closePopup();
        return;
      }
      const html = formatFeaturePopupHtml(layerKey, props, datasets.summary);
      mapCtrl.setPopupContent(html, anchorCoord);

      if (layerKey === 'kelurahan' && workbenchApi) {
        workbenchApi.executeSpatialQueryUI(props.kelurahan);
      }
    },
    onHoverFeature: (layerKey, props) => {
      if (!hoverReadoutEl || mapCtrl.interactionMode === 'pick_coord') {
        return;
      }
      if (!layerKey || !props) {
        hoverReadoutEl.textContent = 'Arahkan kursor ke kelurahan atau klik titik survei';
        return;
      }
      if (layerKey === 'titik') {
        hoverReadoutEl.textContent = `${props.Title} · ${props.Suhu_C}°C · Veg ${props.Vegetasi}/9 · ${props.BangunanNorm}`;
      } else if (layerKey === 'kelurahan' || layerKey === 'spatialJoin') {
        if (layerKey === 'kelurahan' && !props.has_survey) {
          hoverReadoutEl.textContent = `${props.kelurahan} (${props.kecamatan}) · Belum ada titik survei (0 pt)`;
        } else {
          hoverReadoutEl.textContent = `${props.kelurahan} (${props.kecamatan}) · Avg ${Number(props.suhu_avg).toFixed(1)}°C · ${props.zona_panas}`;
        }
      } else if (layerKey === 'intersect') {
        hoverReadoutEl.textContent = `Intersect: ${props.kelurahan} · ${Number(props.Luas_ha_1).toFixed(2)} ha`;
      } else if (layerKey === 'jalan') {
        hoverReadoutEl.textContent = `Ruas: ${props.name || props.Title} (${props.type || '-'})`;
      } else {
        hoverReadoutEl.textContent = props.nama_area || 'Kawasan';
      }
    },
    onCoordMove: (lonLat, zoom) => {
      if (!coordBarEl) return;
      coordBarEl.textContent = `${lonLat[0].toFixed(4)}° E, ${lonLat[1].toFixed(4)}° N · Zoom ${zoom.toFixed(1)} · EPSG:3857`;
    },
    onCoordPick: (lonLat) => {
      adminState.draft.longitude = lonLat[0].toFixed(6);
      adminState.draft.latitude = lonLat[1].toFixed(6);
      adminState.feedback = {
        type: 'success',
        text: `Koordinat diambil dari peta: ${adminState.draft.latitude}, ${adminState.draft.longitude}`,
      };
      if (hoverReadoutEl) {
        hoverReadoutEl.textContent = 'Arahkan kursor ke kelurahan atau klik titik survei';
      }
      renderAdmin();
      navigateTo('admin');
    },
  });

  const appShellEl = document.getElementById('app');
  const sidebarEl = document.getElementById('map-sidebar');
  const legendEl = document.getElementById('map-legend');

  function ensureMapReady() {
    if (!mapInitialized) {
      if (window.innerWidth <= 780) {
        sidebarEl?.classList.add('is-collapsed');
        legendEl?.classList.add('is-hidden');
      }
      mapCtrl.init(datasets, priorityRanked);
      workbenchApi = setupMapWorkbench({
        datasets,
        mapCtrl,
        state: appState,
      });
      mapInitialized = true;
    } else {
      mapCtrl.updateSize();
    }
  }

  function navigateTo(viewName, updateHash = true) {
    const valid = ['home', 'map', 'analysis', 'admin'].includes(viewName) ? viewName : 'home';
    appState.activeView = valid;
    appShellEl?.classList.toggle('is-map-view', valid === 'map');
    if (updateHash && window.location.hash !== `#${valid}`) {
      history.replaceState(null, '', `#${valid}`);
    }
    document.querySelectorAll('.view-section').forEach((el) => {
      el.classList.toggle('is-active', el.id === `view-${valid}`);
    });
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.nav === valid);
    });

    if (valid === 'map') {
      requestAnimationFrame(() => {
        ensureMapReady();
        mapCtrl.updateSize();
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function renderAllViews() {
    updateGlobalStatusPill();
    renderHomeView(homeEl, datasets, { onNavigate: navigateTo });
    renderAnalysis();
    renderAdmin();
  }

  function renderAnalysis() {
    renderAnalysisView(analysisEl, datasets, appState, {
      onWeightsChange: (updatedList) => {
        priorityRanked = updatedList;
        if (mapInitialized) {
          mapCtrl.setPriorityList(priorityRanked);
          workbenchApi?.updateLegend();
        }
      },
      onFocusKelurahanOnMap: (kelName, forceTheme) => {
        navigateTo('map');
        requestAnimationFrame(() => {
          ensureMapReady();
          if (forceTheme) {
            workbenchApi?.setKelurahanThemeSelect(forceTheme);
          }
          if (kelName) {
            workbenchApi?.executeSpatialQueryUI(kelName);
          } else {
            mapCtrl.resetExtent();
          }
        });
      },
      onFocusPointOnMap: (fid) => {
        navigateTo('map');
        requestAnimationFrame(() => {
          ensureMapReady();
          mapCtrl.focusPoint(fid);
        });
      },
    });
  }

  async function handleDataMutated() {
    datasets = await loadAllSpatialData(true);
    adminSession = await getCurrentSession();
    priorityRanked = computeWeightedDecisionScores(datasets.surveyedKelurahanFeatures, appState.weights);

    if (mapInitialized) {
      mapCtrl.reloadData(datasets, priorityRanked);
      workbenchApi = setupMapWorkbench({
        datasets,
        mapCtrl,
        state: appState,
      });
    }

    renderAllViews();
  }

  function renderAdmin() {
    renderAdminView(adminEl, datasets, adminSession, adminState, {
      onDataMutated: handleDataMutated,
      onSessionChanged: (nextSession) => {
        adminSession = nextSession;
        renderAdmin();
      },
      onPickCoordFromMap: () => {
        navigateTo('map');
        requestAnimationFrame(() => {
          ensureMapReady();
          mapCtrl.setInteractionMode('pick_coord');
          if (hoverReadoutEl) {
            hoverReadoutEl.textContent =
              'Mode Pilih Koordinat: Klik lokasi pada peta Kota Pekanbaru untuk mengisi form admin';
          }
        });
      },
      onFocusPointOnMap: (fid) => {
        navigateTo('map');
        requestAnimationFrame(() => {
          ensureMapReady();
          mapCtrl.focusPoint(fid);
        });
      },
    });
  }

  renderAllViews();

  // Top Navigation Bindings
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
  });

  // Sidebar Tab Bindings
  document.querySelectorAll('.sidebar-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.panel;
      document.querySelectorAll('.sidebar-tab').forEach((t) => t.classList.toggle('is-active', t === tab));
      document.querySelectorAll('.sidebar-panel').forEach((p) => {
        p.classList.toggle('is-active', p.id === `panel-${target}`);
      });
    });
  });

  // Map HUD Buttons
  document.getElementById('btn-toggle-sidebar')?.addEventListener('click', () => {
    sidebarEl?.classList.toggle('is-collapsed');
    setTimeout(() => mapCtrl.updateSize(), 220);
  });

  document.getElementById('btn-close-sidebar')?.addEventListener('click', () => {
    sidebarEl?.classList.add('is-collapsed');
    setTimeout(() => mapCtrl.updateSize(), 220);
  });

  document.getElementById('btn-reset-extent')?.addEventListener('click', () => {
    mapCtrl.resetExtent();
  });

  document.getElementById('btn-toggle-legend')?.addEventListener('click', () => {
    legendEl?.classList.toggle('is-hidden');
  });

  // Support optional URL hash navigation while defaulting to Home profile
  const initialHash = window.location.hash.replace('#', '');
  if (['map', 'analysis', 'admin'].includes(initialHash)) {
    navigateTo(initialHash, false);
  }
  window.addEventListener('hashchange', () => {
    const h = window.location.hash.replace('#', '') || 'home';
    navigateTo(h, false);
  });
}

bootstrap();
