import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import LayerGroup from 'ol/layer/Group';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import OSM from 'ol/source/OSM';
import XYZ from 'ol/source/XYZ';
import GeoJSON from 'ol/format/GeoJSON';
import Overlay from 'ol/Overlay';
import { buffer as bufferExtent } from 'ol/extent';
import { fromLonLat, toLonLat } from 'ol/proj';
import { defaults as defaultControls, ScaleLine } from 'ol/control';

import {
  buffer50mStyle,
  cityBoundaryStyle,
  cityMaskStyle,
  createAreaMakroStyleFn,
  createIntersectStyleFn,
  createKelurahanStyleFn,
  createPointStyleFn,
  createRoadStyleFn,
  createSpatialJoinStyleFn,
  highlightStyle,
} from './symbology.js';

const PEKANBARU_CENTER = [101.452, 0.532];
const geojsonFormat = new GeoJSON({
  dataProjection: 'EPSG:4326',
  featureProjection: 'EPSG:3857',
});

export class MapController {
  constructor({ targetId, popupIds, onFeatureSelect, onHoverFeature, onCoordMove, onCoordPick }) {
    this.targetId = targetId;
    this.popupIds = popupIds;
    this.onFeatureSelect = onFeatureSelect;
    this.onHoverFeature = onHoverFeature;
    this.onCoordMove = onCoordMove;
    this.onCoordPick = onCoordPick;

    this.map = null;
    this.popupOverlay = null;
    this.allPointFeatures = [];
    this.allKelurahanFeatures = [];
    this.interactionMode = 'inspect'; // 'inspect' | 'pick_coord'

    this.styleOptions = {
      pointMode: 'icon_thermal',
      sizeMetric: 'Suhu_C',
      kelurahanTheme: 'zona_panas',
      roadThermalMode: false,
      opacity: 0.44,
      selectedKelurahan: null,
      highlightedIds: new Set(),
      priorityMap: new globalThis.Map(),
    };

    this.basemaps = {};
    this.layers = {};
    this.hoveredFeature = null;
  }

  init(datasets, priorityRankedList) {
    if (this.map) return;

    this.setPriorityList(priorityRankedList);

    // 1. Basemaps (API-key free, clean cartographic tiles)
    this.basemaps = {
      esri_gray: new LayerGroup({
        visible: true,
        layers: [
          new TileLayer({
            source: new XYZ({
              url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
              attributions: '© Esri, HERE, Garmin, © OpenStreetMap',
            }),
          }),
          new TileLayer({
            source: new XYZ({
              url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
            }),
          }),
        ],
      }),
      osm: new TileLayer({
        visible: false,
        source: new OSM(),
      }),
      esri_topo: new TileLayer({
        visible: false,
        source: new XYZ({
          url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
          attributions: '© Esri, HERE, Garmin, © OpenStreetMap',
        }),
      }),
      satellite: new TileLayer({
        visible: false,
        source: new XYZ({
          url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          attributions: '© Esri World Imagery',
        }),
      }),
    };

    // 2. Read GeoJSON features
    this.allPointFeatures = geojsonFormat.readFeatures(datasets.titik);
    this.allKelurahanFeatures = geojsonFormat.readFeatures(datasets.kelurahan);
    const cityMaskFeatures = geojsonFormat.readFeatures(datasets.cityMask);
    const cityBoundaryFeatures = geojsonFormat.readFeatures(datasets.cityBoundary);
    const roadFeatures = geojsonFormat.readFeatures(datasets.jalan);
    const areaFeatures = geojsonFormat.readFeatures(datasets.areaKelurahan);
    const bufferFeatures = geojsonFormat.readFeatures(datasets.buffer50m);
    const intersectFeatures = geojsonFormat.readFeatures(datasets.intersect);
    const spatialJoinFeatures = geojsonFormat.readFeatures(datasets.spatialJoin);

    // 3. Vector Layers
    this.layers = {
      cityMask: new VectorLayer({
        visible: true,
        zIndex: 8,
        source: new VectorSource({ features: cityMaskFeatures }),
        style: cityMaskStyle,
      }),
      areaKelurahan: new VectorLayer({
        visible: false,
        zIndex: 10,
        source: new VectorSource({ features: areaFeatures }),
        style: createAreaMakroStyleFn(),
      }),
      kelurahan: new VectorLayer({
        visible: true,
        zIndex: 15,
        source: new VectorSource({ features: this.allKelurahanFeatures }),
        style: createKelurahanStyleFn(() => this.styleOptions),
      }),
      cityBoundary: new VectorLayer({
        visible: true,
        zIndex: 17,
        source: new VectorSource({ features: cityBoundaryFeatures }),
        style: cityBoundaryStyle,
      }),
      spatialJoin: new VectorLayer({
        visible: false,
        zIndex: 18,
        source: new VectorSource({ features: spatialJoinFeatures }),
        style: createSpatialJoinStyleFn(),
      }),
      buffer50m: new VectorLayer({
        visible: false,
        zIndex: 22,
        source: new VectorSource({ features: bufferFeatures }),
        style: buffer50mStyle,
      }),
      intersect: new VectorLayer({
        visible: false,
        zIndex: 25,
        source: new VectorSource({ features: intersectFeatures }),
        style: createIntersectStyleFn(),
      }),
      jalan: new VectorLayer({
        visible: true,
        zIndex: 30,
        source: new VectorSource({ features: roadFeatures }),
        style: createRoadStyleFn(() => this.styleOptions),
      }),
      hover: new VectorLayer({
        visible: true,
        zIndex: 38,
        source: new VectorSource(),
        style: highlightStyle,
      }),
      titik: new VectorLayer({
        visible: true,
        zIndex: 45,
        source: new VectorSource({ features: [...this.allPointFeatures] }),
        style: createPointStyleFn(() => this.styleOptions),
      }),
    };

    // Tag layer identities on features for unambiguous click inspection
    for (const [layerKey, layer] of Object.entries(this.layers)) {
      if (
        layerKey === 'hover' ||
        layerKey === 'cityMask' ||
        layerKey === 'cityBoundary'
      ) {
        continue;
      }
      for (const f of layer.getSource().getFeatures()) {
        f.set('__layerKey', layerKey);
      }
    }

    // 4. Popup Overlay (following Modul 7 & Modul 8)
    const popupEl = document.getElementById(this.popupIds.container);
    const closerEl = document.getElementById(this.popupIds.closer);

    this.popupOverlay = new Overlay({
      element: popupEl,
      positioning: 'bottom-center',
      stopEvent: true,
      offset: [0, -14],
      autoPan: { animation: { duration: 220 } },
    });

    if (closerEl) {
      closerEl.onclick = (e) => {
        e.preventDefault();
        this.closePopup();
        return false;
      };
    }

    // 5. Initialize Map constrained strictly to Kota Pekanbaru bounds
    const kelExtent = this.layers.kelurahan.getSource().getExtent();
    const constrainedExtent =
      kelExtent && Number.isFinite(kelExtent[0]) ? bufferExtent(kelExtent, 7500) : undefined;

    this.map = new Map({
      target: this.targetId,
      controls: defaultControls({ attribution: true, zoom: true }).extend([
        new ScaleLine({ units: 'metric' }),
      ]),
      layers: [...Object.values(this.basemaps), ...Object.values(this.layers)],
      overlays: [this.popupOverlay],
      view: new View({
        center: fromLonLat(PEKANBARU_CENTER),
        zoom: 12,
        minZoom: 11,
        maxZoom: 19,
        extent: constrainedExtent,
      }),
    });

    // Fit tightly to all 58 Pekanbaru kelurahan bounds on first render
    if (kelExtent && Number.isFinite(kelExtent[0])) {
      this.map.getView().fit(kelExtent, { padding: [24, 24, 24, 24], maxZoom: 13 });
    }

    this.bindEvents();
  }

  bindEvents() {
    const priorityOrder = ['titik', 'jalan', 'intersect', 'spatialJoin', 'kelurahan', 'areaKelurahan'];

    this.map.on('singleclick', (evt) => {
      if (this.interactionMode === 'pick_coord') {
        const lonLat = toLonLat(evt.coordinate);
        this.setInteractionMode('inspect');
        this.onCoordPick?.(lonLat);
        return;
      }

      const hits = [];
      this.map.forEachFeatureAtPixel(
        evt.pixel,
        (feature) => {
          const lk = feature.get('__layerKey');
          if (lk) hits.push({ feature, layerKey: lk });
        },
        { hitTolerance: 6 }
      );

      if (hits.length === 0) {
        this.closePopup();
        this.onFeatureSelect?.(null, null);
        return;
      }

      hits.sort((a, b) => priorityOrder.indexOf(a.layerKey) - priorityOrder.indexOf(b.layerKey));
      const top = hits[0];
      const props = { ...top.feature.getProperties() };
      delete props.geometry;

      let anchorCoord = evt.coordinate;
      if (top.layerKey === 'titik') {
        anchorCoord = top.feature.getGeometry().getCoordinates();
      }

      this.onFeatureSelect?.(top.layerKey, props, anchorCoord);
    });

    this.map.on('pointermove', (evt) => {
      const lonLat = toLonLat(evt.coordinate);
      const zoom = this.map.getView().getZoom();
      this.onCoordMove?.(lonLat, zoom);

      if (evt.dragging) return;

      const pixel = this.map.getEventPixel(evt.originalEvent);
      let topHit = null;

      this.map.forEachFeatureAtPixel(
        pixel,
        (feature) => {
          const lk = feature.get('__layerKey');
          if (!lk) return;
          if (!topHit || priorityOrder.indexOf(lk) < priorityOrder.indexOf(topHit.layerKey)) {
            topHit = { feature, layerKey: lk };
          }
        },
        { hitTolerance: 5 }
      );

      const targetEl = this.map.getTargetElement();
      if (targetEl) {
        targetEl.style.cursor = this.interactionMode === 'pick_coord' ? 'crosshair' : topHit ? 'pointer' : '';
      }

      if (topHit && topHit.layerKey !== 'titik') {
        if (this.hoveredFeature !== topHit.feature) {
          this.layers.hover.getSource().clear();
          this.layers.hover.getSource().addFeature(topHit.feature);
          this.hoveredFeature = topHit.feature;
        }
      } else if (this.hoveredFeature) {
        this.layers.hover.getSource().clear();
        this.hoveredFeature = null;
      }

      if (topHit) {
        const props = topHit.feature.getProperties();
        this.onHoverFeature?.(topHit.layerKey, props);
      } else {
        this.onHoverFeature?.(null, null);
      }
    });
  }

  setPopupContent(html, coordinate) {
    const contentEl = document.getElementById(this.popupIds.content);
    if (contentEl) contentEl.innerHTML = html;
    if (coordinate && this.popupOverlay) {
      this.popupOverlay.setPosition(coordinate);
    }
  }

  closePopup() {
    this.popupOverlay?.setPosition(undefined);
  }

  setBasemap(key) {
    for (const [k, layer] of Object.entries(this.basemaps)) {
      layer.setVisible(k === key);
    }
  }

  setLayerVisible(layerKey, visible) {
    if (this.layers[layerKey]) {
      this.layers[layerKey].setVisible(visible);
    }
  }

  setStyleOption(key, value) {
    this.styleOptions[key] = value;
    this.layers.titik?.changed();
    this.layers.kelurahan?.changed();
    this.layers.jalan?.changed();
  }

  setPriorityList(rankedList) {
    const map = new globalThis.Map();
    for (const item of rankedList || []) {
      map.set(item.kelurahan, item);
    }
    this.styleOptions.priorityMap = map;
    this.layers.kelurahan?.changed();
  }

  setInteractionMode(mode) {
    this.interactionMode = mode;
    const targetEl = this.map?.getTargetElement();
    if (targetEl) {
      targetEl.style.cursor = mode === 'pick_coord' ? 'crosshair' : '';
    }
  }

  reloadData(datasets, priorityRankedList) {
    if (!this.map) return;
    this.setPriorityList(priorityRankedList);

    this.allPointFeatures = geojsonFormat.readFeatures(datasets.titik);
    for (const f of this.allPointFeatures) {
      f.set('__layerKey', 'titik');
    }
    const ptSrc = this.layers.titik?.getSource();
    if (ptSrc) {
      ptSrc.clear();
      ptSrc.addFeatures([...this.allPointFeatures]);
    }

    this.allKelurahanFeatures = geojsonFormat.readFeatures(datasets.kelurahan);
    for (const f of this.allKelurahanFeatures) {
      f.set('__layerKey', 'kelurahan');
    }
    const kelSrc = this.layers.kelurahan?.getSource();
    if (kelSrc) {
      kelSrc.clear();
      kelSrc.addFeatures(this.allKelurahanFeatures);
    }

    this.closePopup();
  }

  applyPointFilter(predicate) {
    if (!this.layers.titik) return [];
    const filtered = this.allPointFeatures.filter((f) => {
      const p = f.getProperties();
      return predicate(p);
    });
    const src = this.layers.titik.getSource();
    src.clear();
    src.addFeatures(filtered);
    return filtered.map((f) => {
      const p = { ...f.getProperties() };
      delete p.geometry;
      return p;
    });
  }

  setHighlightedPoints(fids) {
    this.styleOptions.highlightedIds = new Set(fids || []);
    this.layers.titik?.changed();
  }

  focusKelurahan(kelurahanName) {
    this.styleOptions.selectedKelurahan = kelurahanName || null;
    this.layers.kelurahan?.changed();

    if (!kelurahanName || !this.map) return;
    const feat = this.allKelurahanFeatures.find(
      (f) => f.get('kelurahan') === kelurahanName
    );
    if (feat) {
      const ext = feat.getGeometry().getExtent();
      this.map.getView().fit(ext, { padding: [70, 70, 70, 70], duration: 550, maxZoom: 15 });
    }
  }

  focusPoint(fid) {
    if (!this.map) return;
    const feat = this.allPointFeatures.find((f) => f.get('FID') === fid);
    if (!feat) return;
    const coord = feat.getGeometry().getCoordinates();
    this.map.getView().animate({ center: coord, zoom: 16, duration: 500 });
    const props = { ...feat.getProperties() };
    delete props.geometry;
    this.setHighlightedPoints([fid]);
    this.onFeatureSelect?.('titik', props, coord);
  }

  resetExtent() {
    if (!this.map || !this.layers.kelurahan) return;
    const ext = this.layers.kelurahan.getSource().getExtent();
    this.map.getView().fit(ext, { padding: [36, 36, 36, 36], duration: 450, maxZoom: 13 });
  }

  updateSize() {
    if (this.map) {
      this.map.updateSize();
    }
  }
}
