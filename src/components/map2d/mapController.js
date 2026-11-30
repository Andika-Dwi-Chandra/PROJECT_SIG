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
  constructor({
    targetId,
    scaleTargetId,
    popupIds,
    onFeatureSelect,
    onHoverFeature,
    onCoordMove,
    onCoordPick,
    onViewRotate,
  }) {
    this.targetId = targetId;
    this.scaleTargetId = scaleTargetId;
    this.popupIds = popupIds;
    this.onFeatureSelect = onFeatureSelect;
    this.onHoverFeature = onHoverFeature;
    this.onCoordMove = onCoordMove;
    this.onCoordPick = onCoordPick;
    this.onViewRotate = onViewRotate;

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
      opacity: 0.52,
      selectedKelurahan: null,
      highlightedIds: new Set(),
      priorityMap: new globalThis.Map(),
    };

    this.basemaps = {};
    this.layers = {};
    this.hoveredFeature = null;
  }

  init(datasets, priorityRankedList, initialState = {}) {
    if (this.map) return;

    this.setPriorityList(priorityRankedList);

    if (initialState.kelurahanTheme) this.styleOptions.kelurahanTheme = initialState.kelurahanTheme;
    if (initialState.pointMode) this.styleOptions.pointMode = initialState.pointMode;
    if (initialState.sizeMetric) this.styleOptions.sizeMetric = initialState.sizeMetric;
    if (typeof initialState.roadThermalMode === 'boolean') {
      this.styleOptions.roadThermalMode = initialState.roadThermalMode;
    }
    if (typeof initialState.opacity === 'number') this.styleOptions.opacity = initialState.opacity;

    const vis = initialState.layerVisibility || {};

    // Clean daylight cartographic basemaps (zero API-key watermarks)
    this.basemaps = {
      esri_gray: new LayerGroup({
        visible: (initialState.basemap || 'esri_gray') === 'esri_gray',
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
        visible: initialState.basemap === 'osm',
        className: 'ol-layer ol-basemap-soft',
        source: new OSM(),
      }),
      esri_topo: new TileLayer({
        visible: initialState.basemap === 'esri_topo',
        source: new XYZ({
          url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
          attributions: '© Esri, HERE, Garmin, © OpenStreetMap',
        }),
      }),
      satellite: new TileLayer({
        visible: initialState.basemap === 'satellite',
        source: new XYZ({
          url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          attributions: '© Esri World Imagery',
        }),
      }),
    };

    this.allPointFeatures = geojsonFormat.readFeatures(datasets.titik);
    this.allKelurahanFeatures = geojsonFormat.readFeatures(datasets.kelurahan);
    const cityMaskFeatures = geojsonFormat.readFeatures(datasets.cityMask);
    const cityBoundaryFeatures = geojsonFormat.readFeatures(datasets.cityBoundary);
    const roadFeatures = geojsonFormat.readFeatures(datasets.jalan);
    const areaFeatures = geojsonFormat.readFeatures(datasets.areaKelurahan);
    const bufferFeatures = geojsonFormat.readFeatures(datasets.buffer50m);
    const intersectFeatures = geojsonFormat.readFeatures(datasets.intersect);
    const spatialJoinFeatures = geojsonFormat.readFeatures(datasets.spatialJoin);

    this.layers = {
      cityMask: new VectorLayer({
        visible: vis.cityMask ?? true,
        zIndex: 8,
        source: new VectorSource({ features: cityMaskFeatures }),
        style: cityMaskStyle,
      }),
      areaKelurahan: new VectorLayer({
        visible: vis.areaKelurahan ?? false,
        zIndex: 10,
        source: new VectorSource({ features: areaFeatures }),
        style: createAreaMakroStyleFn(),
      }),
      kelurahan: new VectorLayer({
        visible: vis.kelurahan ?? true,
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
        visible: vis.spatialJoin ?? false,
        zIndex: 18,
        source: new VectorSource({ features: spatialJoinFeatures }),
        style: createSpatialJoinStyleFn(),
      }),
      buffer50m: new VectorLayer({
        visible: vis.buffer50m ?? false,
        zIndex: 22,
        source: new VectorSource({ features: bufferFeatures }),
        style: buffer50mStyle,
      }),
      intersect: new VectorLayer({
        visible: vis.intersect ?? false,
        zIndex: 25,
        source: new VectorSource({ features: intersectFeatures }),
        style: createIntersectStyleFn(),
      }),
      jalan: new VectorLayer({
        visible: vis.jalan ?? true,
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
        visible: vis.titik ?? true,
        zIndex: 45,
        source: new VectorSource({ features: [...this.allPointFeatures] }),
        style: createPointStyleFn(() => this.styleOptions),
      }),
    };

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

    const popupEl = document.getElementById(this.popupIds.container);
    const closerEl = document.getElementById(this.popupIds.closer);

    this.popupOverlay = new Overlay({
      element: popupEl,
      positioning: 'bottom-center',
      stopEvent: true,
      offset: [0, -14],
      autoPan: { animation: { duration: 240 } },
    });

    if (closerEl) {
      closerEl.onclick = (e) => {
        e.preventDefault();
        this.closePopup();
        return false;
      };
    }

    const scaleTargetEl = this.scaleTargetId ? document.getElementById(this.scaleTargetId) : null;
    const scaleLineCtrl = new ScaleLine({
      units: 'metric',
      ...(scaleTargetEl ? { target: scaleTargetEl } : {}),
    });

    const kelExtent = this.layers.kelurahan.getSource().getExtent();
    const constrainedExtent =
      kelExtent && Number.isFinite(kelExtent[0]) ? bufferExtent(kelExtent, 7500) : undefined;

    this.map = new Map({
      target: this.targetId,
      controls: defaultControls({ attribution: true, zoom: false }).extend([scaleLineCtrl]),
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

    if (kelExtent && Number.isFinite(kelExtent[0])) {
      this.map.getView().fit(kelExtent, { padding: [76, 56, 86, 56], maxZoom: 13 });
    }

    this.bindEvents();
  }

  bindEvents() {
    const priorityOrder = ['titik', 'jalan', 'intersect', 'spatialJoin', 'kelurahan', 'areaKelurahan'];

    this.map.getView().on('change:rotation', () => {
      const rotRad = this.map.getView().getRotation() || 0;
      this.onViewRotate?.((rotRad * 180) / Math.PI);
    });

    this.map.getView().on('change:resolution', () => {
      const centerLonLat = toLonLat(this.map.getView().getCenter());
      const zoom = this.map.getView().getZoom();
      this.onCoordMove?.(centerLonLat, zoom);
    });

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

  applyFilteredPoints(filteredGeoFeatures) {
    if (!this.layers.titik) return;
    const allowedFids = new Set((filteredGeoFeatures || []).map((f) => f.properties.FID));
    const matched = this.allPointFeatures.filter((f) => allowedFids.has(f.get('FID')));
    const src = this.layers.titik.getSource();
    src.clear();
    src.addFeatures(matched);
  }

  setHighlightedPoints(fids) {
    this.styleOptions.highlightedIds = new Set(fids || []);
    this.layers.titik?.changed();
  }

  focusKelurahan(kelurahanName) {
    this.styleOptions.selectedKelurahan = kelurahanName || null;
    this.layers.kelurahan?.changed();

    if (!kelurahanName || !this.map) return;
    const feat = this.allKelurahanFeatures.find((f) => f.get('kelurahan') === kelurahanName);
    if (feat) {
      const ext = feat.getGeometry().getExtent();
      this.map.getView().fit(ext, { padding: [90, 360, 90, 90], duration: 700, maxZoom: 15 });
    }
  }

  focusPoint(fid) {
    if (!this.map) return;
    const feat = this.allPointFeatures.find((f) => f.get('FID') === fid);
    if (!feat) return;
    const coord = feat.getGeometry().getCoordinates();
    this.map.getView().animate({ center: coord, zoom: 16, duration: 650 });
    const props = { ...feat.getProperties() };
    delete props.geometry;
    this.setHighlightedPoints([fid]);
    this.onFeatureSelect?.('titik', props, coord);
  }

  zoomStep(delta) {
    if (!this.map) return;
    const view = this.map.getView();
    const nextZoom = Math.min(19, Math.max(11, (view.getZoom() || 12) + delta));
    view.animate({ zoom: nextZoom, duration: 240 });
  }

  alignNorth() {
    if (!this.map) return;
    this.map.getView().animate({ rotation: 0, duration: 360 });
  }

  resetExtent() {
    if (!this.map || !this.layers.kelurahan) return;
    const ext = this.layers.kelurahan.getSource().getExtent();
    this.map.getView().fit(ext, { padding: [76, 56, 86, 56], duration: 750, maxZoom: 13 });
  }

  updateSize() {
    if (this.map) {
      this.map.updateSize();
    }
  }
}
