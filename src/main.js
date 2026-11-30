import './design-system/components.css';
import { loadAllSpatialData } from './services/dataService.js';
import { getCurrentSession } from './services/supabaseClient.js';
import { computeWeightedDecisionScores } from './analysis/spatialAnalysis.js';
import { enrichDatasetsWithTHI } from './design-system/cartography.js';
import { createSpatialStore } from './store/spatialStore.js';
import { createNarrativePreloader } from './components/glass-ui/preloader.js';
import { mountFloatingNavbar } from './components/glass-ui/navbar.js';
import { showToast } from './components/glass-ui/toast.js';
import { mountHomeView } from './components/homeView.js';
import { createMapWorkbench } from './components/mapWorkbench.js';
import { renderAnalysisView } from './components/analysisView.js';
import { createInitialAdminState, renderAdminView } from './components/adminView.js';

async function bootstrap() {
  const preloader = createNarrativePreloader();
  const appShellEl = document.getElementById('app');
  const navHostEl = document.getElementById('floating-navbar-root');
  const homeEl = document.getElementById('view-home');
  const mapEl = document.getElementById('view-map');
  const analysisEl = document.getElementById('view-analysis');
  const adminEl = document.getElementById('view-admin');

  const store = createSpatialStore();
  const adminState = createInitialAdminState();

  let datasets;
  let adminSession = null;
  let homeController = null;
  let workbenchApi = null;

  const navbar = mountFloatingNavbar(navHostEl, {
    onNavigate: (viewName) => navigateTo(viewName),
  });

  function navigateTo(viewName, updateHash = true) {
    const valid = ['home', 'map', 'analysis', 'admin'].includes(viewName) ? viewName : 'home';
    appShellEl?.classList.toggle('is-map-view', valid === 'map');

    if (updateHash && window.location.hash !== `#${valid}`) {
      history.replaceState(null, '', `#${valid}`);
    }

    document.querySelectorAll('.view-section').forEach((el) => {
      el.classList.toggle('is-active', el.id === `view-${valid}`);
    });

    navbar.setActive(valid);
    store.setActiveView(valid);

    if (valid !== 'map') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  try {
    preloader.setStage(0); // Menghubungkan Supabase PostGIS...
    const [rawDatasets, session] = await Promise.all([
      loadAllSpatialData(),
      getCurrentSession(),
    ]);
    preloader.setStage(1); // Membangun Geometri 14 Kelurahan Pekanbaru...

    datasets = enrichDatasetsWithTHI(rawDatasets);
    adminSession = session;

    preloader.setStage(2); // Memetakan 30 Titik Survei Mikroiklim...
    const ranked = computeWeightedDecisionScores(datasets.surveyedKelurahanFeatures, store.state.weights);
    store.setDatasets(datasets, ranked);
  } catch (err) {
    preloader.finish();
    homeEl.innerHTML = `
      <div class="page-shell-container">
        <div class="ceramic-card alert-error" style="padding:20px;">
          <h2 style="margin-bottom:6px;">Gagal Memuat Dataset Spasial</h2>
          <p style="margin:0;">${err.message}</p>
        </div>
      </div>
    `;
    return;
  }

  navbar.updateTelemetry(datasets);

  function renderAnalysis() {
    renderAnalysisView(analysisEl, store.state.datasets, store.state, {
      onWeightsChange: (updatedList) => {
        store.state.priorityRanked = updatedList;
        store.emit('priority', { priorityRanked: updatedList });
      },
      onFocusKelurahanOnMap: (kelName, forceTheme) => {
        navigateTo('map');
        requestAnimationFrame(() => {
          workbenchApi?.flyToKelurahan(kelName, forceTheme);
        });
      },
      onFocusPointOnMap: (fid) => {
        navigateTo('map');
        requestAnimationFrame(() => {
          workbenchApi?.flyToPoint(fid);
        });
      },
    });
  }

  async function handleDataMutated() {
    const freshRaw = await loadAllSpatialData(true);
    datasets = enrichDatasetsWithTHI(freshRaw);
    adminSession = await getCurrentSession();
    const ranked = computeWeightedDecisionScores(datasets.surveyedKelurahanFeatures, store.state.weights);
    store.setDatasets(datasets, ranked);
    navbar.updateTelemetry(datasets);
    renderAnalysis();
    renderAdmin();
  }

  function renderAdmin() {
    renderAdminView(adminEl, store.state.datasets, adminSession, adminState, {
      onDataMutated: handleDataMutated,
      onSessionChanged: (nextSession) => {
        adminSession = nextSession;
        renderAdmin();
      },
      onPickCoordFromMap: () => {
        navigateTo('map');
        requestAnimationFrame(() => {
          workbenchApi?.activatePickCoordMode();
        });
      },
      onFocusPointOnMap: (fid) => {
        navigateTo('map');
        requestAnimationFrame(() => {
          workbenchApi?.flyToPoint(fid);
        });
      },
    });
  }

  // Mount Views cleanly
  homeController = mountHomeView(homeEl, store, {
    onNavigate: navigateTo,
  });

  workbenchApi = createMapWorkbench(mapEl, store, {
    onCoordPickForAdmin: (lonLat) => {
      adminState.draft.longitude = lonLat[0].toFixed(6);
      adminState.draft.latitude = lonLat[1].toFixed(6);
      adminState.feedback = {
        type: 'success',
        text: `Koordinat diambil dari peta: ${adminState.draft.latitude}, ${adminState.draft.longitude}`,
      };
      showToast(`Koordinat disalin: ${adminState.draft.latitude}, ${adminState.draft.longitude}`, 'success');
      renderAdmin();
      navigateTo('admin');
    },
  });

  renderAnalysis();
  renderAdmin();

  // Handle initial route hash cleanly before releasing preloader
  const initialHash = window.location.hash.replace('#', '');
  if (['map', 'analysis', 'admin'].includes(initialHash)) {
    navigateTo(initialHash, false);
  } else {
    navigateTo('home', false);
  }

  window.addEventListener('hashchange', () => {
    const h = window.location.hash.replace('#', '') || 'home';
    navigateTo(h, false);
  });

  // Finalize Narrative Preloader once initial DOM & 3D scene are mounted
  preloader.setStage(3);
  requestAnimationFrame(() => {
    preloader.finish();
  });

  // Cleanup hook if hot-reloaded in dev
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      homeController?.dispose();
    });
  }
}

bootstrap();
