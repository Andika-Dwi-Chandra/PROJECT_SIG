/**
 * Shared Reactive Spatial State Store
 * Synchronizes Tab 1-4, Dual-Engine Mode ([3D Diorama] | [2D OpenLayers]),
 * Active Metric, Filters, Feature Selection & Supabase Mutations.
 */

export function createInitialSpatialState() {
  return {
    activeView: 'home', // 'home' | 'map' | 'analysis' | 'admin'
    mapEngine: '3d', // '3d' | '2d'
    webglSupported: true,

    // Synchronized theme/metric across 3D Extrusion, 2D Choropleth & Legend
    kelurahanTheme: 'zona_panas', // 'zona_panas' | 'suhu_avg' | 'thi' | 'veg_avg' | 'kel_avg' | 'priority_score'
    pointMode: 'icon_category',
    sizeMetric: 'Suhu_C',
    roadThermalMode: false,
    opacity: 0.52,
    basemap: 'esri_gray',

    // Layer visibility (preserves all 8 OpenLayers datasets)
    layerVisibility: {
      cityMask: true,
      titik: true,
      jalan: true,
      kelurahan: true,
      spatialJoin: false,
      buffer50m: false,
      intersect: false,
      areaKelurahan: false,
    },

    // Ambient 3D Living World & Map Cursor options
    showClouds: true,
    showOrnaments: true,
    showCursorTrail: true,
    diurnalHour: 10.5,

    // Map Workbench Popover (enforces auto-collapse: at most one open!)
    openPopover: null, // 'filters' | 'layers' | 'legend' | null

    // Active Point/Kelurahan Filters (shared 3D + 2D)
    filters: {
      search: '',
      selectedKels: [],
      selectedZonas: ['Zona Panas Tinggi', 'Zona Panas Sedang', 'Zona Sejuk'],
      selectedBangunan: null, // initialized once datasets load
      selectedTempCats: ['ekstrem', 'panas', 'hangat', 'sejuk'],
      minTemp: 27,
      maxVeg: 9,
    },

    // Current Selection & Inspector Drawer
    selection: {
      layerKey: null, // 'titik' | 'kelurahan' | 'intersect' | 'jalan' | 'areaKelurahan'
      props: null,
      anchorCoord: null,
      kelurahanName: null,
      fid: null,
      drawerOpen: false,
    },

    // MCDA Weighted Overlay weights
    weights: { temp: 45, veg: 35, buffer: 20 },

    // Live datasets & ranked priority
    datasets: null,
    priorityRanked: [],
    filteredPoints: [],
    highlightedFids: new Set(),
  };
}

export function createSpatialStore() {
  const state = createInitialSpatialState();
  const listeners = new Set();

  function notify(eventType, detail = {}) {
    for (const cb of listeners) {
      cb(state, eventType, detail);
    }
  }

  return {
    state,

    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    emit(eventType, detail = {}) {
      notify(eventType, detail);
    },

    setDatasets(datasets, priorityRanked) {
      state.datasets = datasets;
      state.priorityRanked = priorityRanked;

      if (!state.filters.selectedBangunan) {
        state.filters.selectedBangunan = [...(datasets.summary?.bangunanCategories || [])];
      } else {
        // Ensure newly created building categories from Supabase CRUD appear immediately
        const known = new Set(state.filters.selectedBangunan);
        for (const cat of datasets.summary?.bangunanCategories || []) {
          if (!known.has(cat)) state.filters.selectedBangunan.push(cat);
        }
      }
      this.recomputeFilteredPoints(false);
      notify('datasets', { datasets, priorityRanked });
    },

    setActiveView(viewName) {
      if (state.activeView === viewName) return;
      state.activeView = viewName;
      notify('view', { viewName });
    },

    setMapEngine(engine) {
      const target = engine === '3d' && !state.webglSupported ? '2d' : engine;
      if (state.mapEngine === target) return;
      state.mapEngine = target;
      notify('engine', { engine: target });
    },

    setKelurahanTheme(theme) {
      state.kelurahanTheme = theme;
      notify('metric', { kelurahanTheme: theme });
    },

    setLayerVisible(layerKey, visible) {
      state.layerVisibility[layerKey] = visible;
      notify('layer', { layerKey, visible });
    },

    setOpenPopover(panelId) {
      state.openPopover = state.openPopover === panelId ? null : panelId;
      notify('popover', { openPopover: state.openPopover });
    },

    closePopover() {
      if (state.openPopover !== null) {
        state.openPopover = null;
        notify('popover', { openPopover: null });
      }
    },

    setSelection(selectionPatch) {
      state.selection = {
        ...state.selection,
        ...selectionPatch,
      };
      notify('selection', state.selection);
    },

    clearSelection() {
      state.selection = {
        layerKey: null,
        props: null,
        anchorCoord: null,
        kelurahanName: null,
        fid: null,
        drawerOpen: false,
      };
      state.highlightedFids = new Set();
      notify('selection', state.selection);
    },

    updateFilters(partial) {
      state.filters = { ...state.filters, ...partial };
      this.recomputeFilteredPoints(true);
    },

    resetFilters() {
      state.filters = {
        search: '',
        selectedKels: [],
        selectedZonas: ['Zona Panas Tinggi', 'Zona Panas Sedang', 'Zona Sejuk'],
        selectedBangunan: [...(state.datasets?.summary?.bangunanCategories || [])],
        selectedTempCats: ['ekstrem', 'panas', 'hangat', 'sejuk'],
        minTemp: 27,
        maxVeg: 9,
      };
      this.recomputeFilteredPoints(true);
    },

    recomputeFilteredPoints(emitEvent = true) {
      const features = state.datasets?.titik?.features || [];
      const f = state.filters;
      const q = (f.search || '').trim().toLowerCase();
      const kelSet = new Set(f.selectedKels || []);
      const zonaSet = new Set(f.selectedZonas || []);
      const bangSet = f.selectedBangunan ? new Set(f.selectedBangunan) : null;
      const tempSet = new Set(f.selectedTempCats || []);

      state.filteredPoints = features.filter((feat) => {
        const p = feat.properties;
        if (q) {
          const hay = `${p.Title} ${p.kelurahan} ${p.BangunanNorm}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (kelSet.size > 0 && !kelSet.has(p.kelurahan)) return false;
        if (zonaSet.size > 0 && p.zona_panas_kel && p.zona_panas_kel !== '-' && !zonaSet.has(p.zona_panas_kel)) {
          return false;
        }
        if (bangSet && !bangSet.has(p.BangunanNorm)) return false;
        if (tempSet.size > 0 && !tempSet.has(p.tempCategory)) return false;
        if (Number(p.Suhu_C) < f.minTemp) return false;
        if (Number(p.Vegetasi) > f.maxVeg) return false;
        return true;
      });

      if (emitEvent) {
        notify('filters', { filteredPoints: state.filteredPoints });
      }
      return state.filteredPoints;
    },
  };
}
