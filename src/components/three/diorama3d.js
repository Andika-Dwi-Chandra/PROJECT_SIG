import * as THREE from 'three';
import * as turf from '@turf/turf';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  buildShapesFromGeoJSON,
  computeGeoCentroidWorld,
  getSungaiSiakCurve3D,
  lonLatToWorldXZ,
  worldXZToLonLat,
} from './projection3d.js';
import {
  getBangunanMeta,
  getKelurahanVisualState,
  getPointVisualState,
} from '../../design-system/cartography.js';

export function hasWebGLSupport() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

function createRoundedPlinthShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function buildRiverRibbonGeometry(curve, halfWidth = 0.48, segments = 140) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const side = new THREE.Vector3().crossVectors(up, tangent).normalize().multiplyScalar(halfWidth);

    positions.push(p.x - side.x, p.y, p.z - side.z);
    positions.push(p.x + side.x, p.y, p.z + side.z);
    uvs.push(t, 0, t, 1);

    if (i < segments) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = i * 2 + 2;
      const d = i * 2 + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// Deterministic seeded PRNG for consistent ornament placement
function mulberry32(seed) {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Diorama3DMap {
  /**
   * @param {Object} opts
   * @param {HTMLElement} opts.container
   * @param {HTMLElement} [opts.tooltipEl]
   * @param {boolean} [opts.storyMode=false] True when embedded inside Tab 1 Profil Storytelling
   * @param {Function} [opts.onFeatureSelect]
   * @param {Function} [opts.onHoverFeature]
   * @param {Function} [opts.onCoordMove]
   * @param {Function} [opts.onAzimuthChange]
   */
  constructor({
    container,
    tooltipEl = null,
    storyMode = false,
    onFeatureSelect = null,
    onHoverFeature = null,
    onCoordMove = null,
    onAzimuthChange = null,
    onCursorStateChange = null,
  }) {
    this.container = container;
    this.tooltipEl = tooltipEl;
    this.storyMode = storyMode;
    this.onFeatureSelect = onFeatureSelect;
    this.onHoverFeature = onHoverFeature;
    this.onCoordMove = onCoordMove;
    this.onAzimuthChange = onAzimuthChange;
    this.onCursorStateChange = onCursorStateChange;

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2(-9, -9);
    this.pointerClient = { x: 0, y: 0 };

    this.sunLight = null;
    this.hemiLight = null;
    this.fillLight = null;
    this.riverMesh = null;
    this.riverMat = null;

    this.rootGroup = new THREE.Group();
    this.kelurahanGroup = new THREE.Group();
    this.pinsGroup = new THREE.Group();
    this.ornamentsGroup = new THREE.Group();
    this.cloudsGroup = new THREE.Group();

    this.kelRecords = []; // { feature, props, isSurvey, group, meshes, materials, edgeLines, baseColor, targetColor, currentHeight, targetHeight, hoverBoost, centroid }
    this.kelRecordByName = new Map();
    this.kelInteractiveMeshes = [];

    this.pinRecords = []; // { feature, props, group, headMesh, headMat, ringMesh, fid, worldX, worldZ, phase, visible }
    this.pinInteractiveMeshes = [];

    this.treeInstanced = null;
    this.treeSlots = []; // { kelRecord, localX, localZ, scale }
    this.buildingInstanced = null;
    this.buildingSlots = [];

    this.cloudClusters = []; // { group, speed, baseZ }

    this.hoveredKel = null;
    this.hoveredPin = null;
    this.selectedKelName = null;
    this.selectedFid = null;

    this.metric = 'zona_panas';
    this.pointMode = 'icon_category';
    this.priorityMap = new Map();
    this.filteredFids = null; // Set or null

    this.diurnalHour = 10.5;
    this.showClouds = true;
    this.showOrnaments = true;

    // Smooth camera fly-to / story beat state
    this.cameraAnim = null;
    this.storyParallax = { x: 0, y: 0 };
    this.storyTargetCamera = new THREE.Vector3(40, 32, 48);
    this.storyTargetLook = new THREE.Vector3(1.5, 0.8, -3.5);

    this.isRunning = false;
    this.isDisposed = false;
    this.rafId = null;
    this.clock = new THREE.Clock();
    this.resizeObserver = null;
    this.pointerDownPos = null;
  }

  init(datasets, priorityRanked = [], initialOpts = {}) {
    if (!this.container || this.isDisposed) return false;
    if (!hasWebGLSupport()) return false;

    this.metric = initialOpts.kelurahanTheme || 'zona_panas';
    this.pointMode = initialOpts.pointMode || 'icon_category';
    this.diurnalHour = initialOpts.diurnalHour ?? 10.5;
    this.showClouds = initialOpts.showClouds ?? true;
    this.showOrnaments = initialOpts.showOrnaments ?? true;
    this.setPriorityList(priorityRanked);

    const w = this.container.clientWidth || 1000;
    const h = this.container.clientHeight || 640;

    // Scene & Sunlit Studio Atmosphere
    this.scene = new THREE.Scene();
    if (this.storyMode) {
      // Seamless transparent canvas on Home so the sculptural 3D city floats directly on the page
      this.scene.background = null;
      this.scene.fog = null;
    } else {
      this.scene.background = new THREE.Color('#EAF2F8');
      this.scene.fog = new THREE.FogExp2('#EAF2F8', 0.0052);
    }

    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.5, 320);
    if (this.storyMode) {
      this.camera.position.set(40, 32, 48);
    } else {
      this.camera.position.set(18, 35, 38);
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: this.storyMode,
      powerPreference: 'high-performance',
    });
    if (this.storyMode) {
      this.renderer.setClearColor(0x000000, 0);
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.43;
    this.controls.minPolarAngle = 0.18;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 98;
    this.controls.target.set(this.storyMode ? 1.5 : 2.0, this.storyMode ? 0.8 : 1.0, this.storyMode ? -3.5 : -4.5);
    this.controls.enableZoom = !this.storyMode;
    this.controls.enablePan = !this.storyMode;
    this.controls.enableRotate = !this.storyMode;
    this.controls.update();

    // Lighting
    this.hemiLight = new THREE.HemisphereLight('#F0F9FF', '#E2E8F0', 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFF7ED', 1.45);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 140;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight('#BAE6FD', 0.34);
    this.fillLight.position.set(-28, 20, -24);
    this.scene.add(this.fillLight);

    this.scene.add(this.rootGroup);
    this.rootGroup.add(this.kelurahanGroup);
    this.rootGroup.add(this.ornamentsGroup);
    this.rootGroup.add(this.pinsGroup);
    this.rootGroup.add(this.cloudsGroup);

    this.buildStudioPlinthAndRiver();
    this.buildKelurahanDiorama(datasets.kelurahan);
    this.buildSymbolicOrnaments(datasets);
    this.buildSurveyPins(datasets.titik);
    this.buildStudioClouds();

    this.setDiurnalHour(this.diurnalHour);
    this.setLayerVisibility('clouds', this.showClouds);
    this.setLayerVisibility('ornaments', this.showOrnaments);

    this.bindEvents();
    this.start();
    return true;
  }

  buildStudioPlinthAndRiver() {
    if (this.storyMode) {
      // Transparent shadow-catcher plane so the extruded Pekanbaru relief floats directly on the page
      const shadowGeo = new THREE.PlaneGeometry(240, 240);
      const shadowMat = new THREE.ShadowMaterial({
        color: '#0f172a',
        opacity: 0.13,
      });
      const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -0.05;
      shadowPlane.receiveShadow = true;
      this.rootGroup.add(shadowPlane);
    } else {
      // Soft infinite daylight studio plane underneath floating plinth (Full-bleed Map 3D Mode)
      const floorGeo = new THREE.PlaneGeometry(360, 360);
      const floorMat = new THREE.MeshStandardMaterial({
        color: '#F1F5F9',
        roughness: 0.95,
        metalness: 0.0,
      });
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = -2.0;
      floorMesh.receiveShadow = true;
      this.rootGroup.add(floorMesh);

      // Architectural Ceramic Clay Plinth sized with breathing room for all 58 Pekanbaru kelurahan
      const plinthShape = createRoundedPlinthShape(78, 76, 4.2);
      const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, {
        depth: 1.5,
        bevelEnabled: true,
        bevelThickness: 0.16,
        bevelSize: 0.18,
        bevelSegments: 3,
      });
      plinthGeo.translate(0, 0, -1.5);

      const plinthMat = new THREE.MeshStandardMaterial({
        color: '#E8ECEF',
        roughness: 0.86,
        metalness: 0.03,
      });
      const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
      plinthMesh.rotation.x = -Math.PI / 2;
      plinthMesh.position.set(2.5, 0, -5.5); // Top rests cleanly at Y = 0
      plinthMesh.castShadow = true;
      plinthMesh.receiveShadow = true;
      this.rootGroup.add(plinthMesh);

      // Subtle crisp architectural grid frame around plinth surface
      const ringGeo = new THREE.RingGeometry(35.2, 35.42, 96);
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#CBD5E1',
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(2.5, 0.015, -5.5);
      this.rootGroup.add(ringMesh);
    }

    // Sungai Siak animated reflective channel
    const riverCurve = getSungaiSiakCurve3D(0.54);
    const riverGeo = buildRiverRibbonGeometry(riverCurve, 0.44, 150);
    this.riverMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#BAE6FD',
      emissiveIntensity: 0.18,
      roughness: 0.14,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });
    this.riverMesh = new THREE.Mesh(riverGeo, this.riverMat);
    this.riverMesh.receiveShadow = true;
    this.rootGroup.add(this.riverMesh);
  }

  buildKelurahanDiorama(kelurahanFC) {
    // Clear existing
    while (this.kelurahanGroup.children.length > 0) {
      const ch = this.kelurahanGroup.children[0];
      this.kelurahanGroup.remove(ch);
    }
    this.kelRecords = [];
    this.kelRecordByName.clear();
    this.kelInteractiveMeshes = [];

    const edgeLineMat = new THREE.LineBasicMaterial({
      color: this.storyMode ? '#94A3B8' : '#CBD5E1',
      transparent: true,
      opacity: this.storyMode ? 0.34 : 0.24,
    });
    const surveyEdgeMat = new THREE.LineBasicMaterial({
      color: '#334155',
      transparent: true,
      opacity: 0.48,
    });

    for (const feature of kelurahanFC?.features || []) {
      const p = feature.properties;
      const isSurvey = Boolean(p.has_survey);
      const shapes = buildShapesFromGeoJSON(feature.geometry);
      if (shapes.length === 0) continue;

      const geo = new THREE.ExtrudeGeometry(shapes, {
        depth: 1,
        bevelEnabled: isSurvey,
        bevelThickness: isSurvey ? 0.045 : 0,
        bevelSize: isSurvey ? 0.04 : 0,
        bevelSegments: isSurvey ? 2 : 1,
      });

      const vis = getKelurahanVisualState(p, this.metric, this.priorityMap, { clay: true });
      const targetHeight = isSurvey ? 0.95 + vis.normHeight * 2.55 : this.storyMode ? 0.22 : 0.34;
      const initColor = new THREE.Color(vis.color);

      // In Home storyMode, render unsurveyed context polygons as airy translucent clay so the page & Dot Field breathe right through
      const isStoryContext = this.storyMode && !isSurvey;
      const mat = new THREE.MeshStandardMaterial({
        color: isStoryContext ? new THREE.Color('#E2E8F0') : initColor.clone(),
        roughness: isSurvey ? 0.72 : 0.92,
        metalness: isSurvey ? 0.04 : 0.0,
        transparent: isStoryContext,
        opacity: isStoryContext ? 0.36 : 1.0,
        depthWrite: !isStoryContext,
        polygonOffset: !isSurvey,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });

      const group = new THREE.Group();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.castShadow = isSurvey || !this.storyMode;
      mesh.receiveShadow = true;

      // Subtle architectural outline on top perimeter
      const edgesGeo = new THREE.EdgesGeometry(geo, 32);
      const edges = new THREE.LineSegments(edgesGeo, isSurvey ? surveyEdgeMat : edgeLineMat);
      edges.rotation.x = -Math.PI / 2;

      group.add(mesh);
      group.add(edges);
      group.scale.y = targetHeight;

      const centroid = computeGeoCentroidWorld(feature.geometry);

      const record = {
        feature,
        props: p,
        isSurvey,
        group,
        mesh,
        mat,
        edgesGeo,
        geo,
        targetColor: initColor.clone(),
        currentHeight: targetHeight,
        targetHeight,
        baseTargetHeight: targetHeight,
        centroid,
      };

      mesh.userData = { type: 'kelurahan', record };
      this.kelInteractiveMeshes.push(mesh);
      this.kelRecords.push(record);
      this.kelRecordByName.set(p.kelurahan, record);
      this.kelurahanGroup.add(group);
    }
  }

  buildSymbolicOrnaments(datasets) {
    // Dispose old instanced meshes if rebuilding
    while (this.ornamentsGroup.children.length > 0) {
      const obj = this.ornamentsGroup.children[0];
      this.ornamentsGroup.remove(obj);
      obj.geometry?.dispose();
      obj.material?.dispose();
    }
    this.treeSlots = [];
    this.buildingSlots = [];

    const rng = mulberry32(8042);

    for (const rec of this.kelRecords) {
      if (!rec.isSurvey) continue;
      const p = rec.props;
      const veg = Number(p.veg_avg) || 0;
      const uhi = Number(p.skor_uhi) || 35;

      // Determine sample counts bounded tightly for clean minimalist look
      const treeGoal = veg >= 6.5 ? 7 : veg >= 4.5 ? 4 : veg >= 3 ? 2 : 1;
      const bldGoal = uhi >= 52 ? 6 : uhi >= 40 ? 4 : 2;

      const bbox = turf.bbox(rec.feature);
      let placedTrees = 0;
      let attempts = 0;
      while (placedTrees < treeGoal && attempts < 40) {
        attempts++;
        const lon = bbox[0] + rng() * (bbox[2] - bbox[0]);
        const lat = bbox[1] + rng() * (bbox[3] - bbox[1]);
        if (turf.booleanPointInPolygon([lon, lat], rec.feature)) {
          const { x, z } = lonLatToWorldXZ(lon, lat);
          this.treeSlots.push({
            kelRecord: rec,
            x,
            z,
            scale: 0.72 + rng() * 0.45,
          });
          placedTrees++;
        }
      }

      let placedBlds = 0;
      attempts = 0;
      while (placedBlds < bldGoal && attempts < 40) {
        attempts++;
        const lon = bbox[0] + rng() * (bbox[2] - bbox[0]);
        const lat = bbox[1] + rng() * (bbox[3] - bbox[1]);
        if (turf.booleanPointInPolygon([lon, lat], rec.feature)) {
          const { x, z } = lonLatToWorldXZ(lon, lat);
          this.buildingSlots.push({
            kelRecord: rec,
            x,
            z,
            sx: 0.34 + rng() * 0.28,
            sy: 0.45 + rng() * (uhi > 50 ? 0.95 : 0.45),
            sz: 0.34 + rng() * 0.28,
            rotY: rng() * Math.PI,
          });
          placedBlds++;
        }
      }
    }

    if (this.treeSlots.length > 0) {
      const treeGeo = new THREE.ConeGeometry(0.28, 0.75, 6);
      treeGeo.translate(0, 0.375, 0);
      const treeMat = new THREE.MeshStandardMaterial({
        color: '#10B981',
        roughness: 0.76,
        metalness: 0.02,
      });
      this.treeInstanced = new THREE.InstancedMesh(treeGeo, treeMat, this.treeSlots.length);
      this.treeInstanced.castShadow = true;
      this.treeInstanced.receiveShadow = true;
      this.ornamentsGroup.add(this.treeInstanced);
    }

    if (this.buildingSlots.length > 0) {
      const bldGeo = new THREE.BoxGeometry(1, 1, 1);
      bldGeo.translate(0, 0.5, 0);
      const bldMat = new THREE.MeshStandardMaterial({
        color: '#F8FAFC',
        roughness: 0.65,
        metalness: 0.05,
      });
      this.buildingInstanced = new THREE.InstancedMesh(bldGeo, bldMat, this.buildingSlots.length);
      this.buildingInstanced.castShadow = true;
      this.buildingInstanced.receiveShadow = true;
      this.ornamentsGroup.add(this.buildingInstanced);
    }

    this.syncOrnamentsToSurface();
  }

  syncOrnamentsToSurface() {
    const dummy = new THREE.Object3D();

    if (this.treeInstanced) {
      for (let i = 0; i < this.treeSlots.length; i++) {
        const s = this.treeSlots[i];
        const surfaceY = s.kelRecord.group.scale.y + 0.03;
        dummy.position.set(s.x, surfaceY, s.z);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.setScalar(s.scale);
        dummy.updateMatrix();
        this.treeInstanced.setMatrixAt(i, dummy.matrix);
      }
      this.treeInstanced.instanceMatrix.needsUpdate = true;
    }

    if (this.buildingInstanced) {
      for (let i = 0; i < this.buildingSlots.length; i++) {
        const s = this.buildingSlots[i];
        const surfaceY = s.kelRecord.group.scale.y + 0.02;
        dummy.position.set(s.x, surfaceY, s.z);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(s.sx, s.sy, s.sz);
        dummy.updateMatrix();
        this.buildingInstanced.setMatrixAt(i, dummy.matrix);
      }
      this.buildingInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  buildSurveyPins(titikFC) {
    while (this.pinsGroup.children.length > 0) {
      const ch = this.pinsGroup.children[0];
      this.pinsGroup.remove(ch);
      ch.traverse((n) => {
        n.geometry?.dispose();
        if (Array.isArray(n.material)) n.material.forEach((m) => m.dispose());
        else n.material?.dispose();
      });
    }
    this.pinRecords = [];
    this.pinInteractiveMeshes = [];

    const stemGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.35, 10);
    stemGeo.translate(0, 0.675, 0);
    const baseRingGeo = new THREE.RingGeometry(0.18, 0.36, 20);
    const collarGeo = new THREE.TorusGeometry(0.36, 0.055, 10, 20);

    // Distinct 3D pin head geometries per building/land-use type
    const houseBodyGeo = new THREE.BoxGeometry(0.46, 0.32, 0.46);
    const houseRoofGeo = new THREE.ConeGeometry(0.38, 0.28, 4);
    houseRoofGeo.rotateY(Math.PI / 4);
    houseRoofGeo.translate(0, 0.29, 0);

    const shopGeo = new THREE.BoxGeometry(0.56, 0.38, 0.44);
    const officeGeo = new THREE.BoxGeometry(0.38, 0.68, 0.38);
    officeGeo.translate(0, 0.14, 0);
    const treeHeadGeo = new THREE.ConeGeometry(0.36, 0.72, 7);
    treeHeadGeo.translate(0, 0.12, 0);
    const mixedGeo = new THREE.OctahedronGeometry(0.38, 0);
    const fallbackGeo = new THREE.SphereGeometry(0.32, 18, 14);

    const stemMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.35,
      metalness: 0.25,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.25,
      metalness: 0.1,
    });

    const features = titikFC?.features || [];
    features.forEach((feat, idx) => {
      const p = feat.properties;
      const [lon, lat] = feat.geometry.coordinates;
      const { x, z } = lonLatToWorldXZ(lon, lat);
      const ptVis = getPointVisualState(p, this.metric);
      const bMeta = getBangunanMeta(p.BangunanNorm);
      const headColor = this.pointMode === 'icon_category' ? bMeta.color : ptVis.color;

      const pinGroup = new THREE.Group();
      const baseKel = this.kelRecordByName.get(p.kelurahan);
      const startY = baseKel ? baseKel.currentHeight : 0.4;
      pinGroup.position.set(x, startY, z);

      const baseRing = new THREE.Mesh(
        baseRingGeo,
        new THREE.MeshBasicMaterial({
          color: ptVis.color,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
        })
      );
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.y = 0.03;

      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.castShadow = true;

      const headHolder = new THREE.Group();
      headHolder.position.y = 1.48;

      const headMat = new THREE.MeshStandardMaterial({
        color: headColor,
        emissive: '#000000',
        roughness: 0.32,
        metalness: 0.08,
      });

      let headMesh;
      if (bMeta.shape === 'circle') {
        headMesh = new THREE.Mesh(houseBodyGeo, headMat);
        const roof = new THREE.Mesh(houseRoofGeo, headMat);
        roof.castShadow = true;
        headMesh.add(roof);
      } else if (bMeta.shape === 'square') {
        headMesh = new THREE.Mesh(shopGeo, headMat);
      } else if (bMeta.shape === 'hexagon') {
        headMesh = new THREE.Mesh(officeGeo, headMat);
      } else if (bMeta.shape === 'circle_leaf') {
        headMesh = new THREE.Mesh(treeHeadGeo, headMat);
      } else if (bMeta.shape === 'diamond') {
        headMesh = new THREE.Mesh(mixedGeo, headMat);
      } else {
        headMesh = new THREE.Mesh(fallbackGeo, headMat);
      }
      headMesh.castShadow = true;

      const collarMesh = new THREE.Mesh(collarGeo, collarMat);
      collarMesh.rotation.x = Math.PI / 2;
      collarMesh.position.y = -0.14;

      headHolder.add(headMesh, collarMesh);
      pinGroup.add(baseRing, stem, headHolder);

      const rec = {
        feature: feat,
        props: p,
        fid: p.FID,
        group: pinGroup,
        headHolder,
        headMesh,
        headMat,
        baseRing,
        kelRecord: baseKel || null,
        worldX: x,
        worldZ: z,
        phase: idx * 0.65,
        visible: true,
      };

      headMesh.traverse((n) => {
        n.userData = { type: 'titik', record: rec };
        if (n.isMesh) this.pinInteractiveMeshes.push(n);
      });
      stem.userData = { type: 'titik', record: rec };
      this.pinInteractiveMeshes.push(stem);
      this.pinRecords.push(rec);
      this.pinsGroup.add(pinGroup);
    });
  }

  buildStudioClouds() {
    while (this.cloudsGroup.children.length > 0) {
      const c = this.cloudsGroup.children[0];
      this.cloudsGroup.remove(c);
    }
    this.cloudClusters = [];

    const puffGeo = new THREE.SphereGeometry(1, 14, 12);
    const puffMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 0.62,
    });

    const configs = [
      { x: -24, y: 17.5, z: -20, s: 1.35, speed: 0.24 },
      { x: 18, y: 18.8, z: -24, s: 1.5, speed: 0.2 },
      { x: -12, y: 16.8, z: 10, s: 1.2, speed: 0.28 },
      { x: 24, y: 18.2, z: -4, s: 1.3, speed: 0.22 },
      { x: 0, y: 19.2, z: -10, s: 1.4, speed: 0.18 },
      { x: -30, y: 17.8, z: 0, s: 1.1, speed: 0.26 },
    ];

    for (const cfg of configs) {
      const grp = new THREE.Group();
      const offsets = [
        [0, 0, 0, 1.4, 0.72, 1.1],
        [1.1, -0.1, 0.25, 1.0, 0.58, 0.9],
        [-1.05, -0.12, -0.2, 0.95, 0.55, 0.85],
      ];
      for (const [ox, oy, oz, sx, sy, sz] of offsets) {
        const m = new THREE.Mesh(puffGeo, puffMat);
        m.position.set(ox, oy, oz);
        m.scale.set(sx, sy, sz);
        grp.add(m);
      }
      grp.position.set(cfg.x, cfg.y, cfg.z);
      grp.scale.setScalar(cfg.s);
      this.cloudsGroup.add(grp);
      this.cloudClusters.push({ group: grp, speed: cfg.speed });
    }
  }

  // =========================================================================
  // STATE SYNCHRONIZATION APIS
  // =========================================================================

  reloadData(datasets, priorityRanked) {
    if (this.isDisposed || !this.scene) return;
    this.setPriorityList(priorityRanked);
    this.buildKelurahanDiorama(datasets.kelurahan);
    this.buildSymbolicOrnaments(datasets);
    this.buildSurveyPins(datasets.titik);
    this.applyFilteredPoints(datasets.titik.features);
  }

  setPriorityList(rankedList) {
    const m = new Map();
    for (const item of rankedList || []) {
      m.set(item.kelurahan, item);
    }
    this.priorityMap = m;
    this.refreshMetricsAndColors();
  }

  setMetric(metricKey) {
    this.metric = metricKey || 'zona_panas';
    this.refreshMetricsAndColors();
  }

  setPointMode(pointMode) {
    this.pointMode = pointMode || 'icon_category';
    this.refreshMetricsAndColors();
  }

  refreshMetricsAndColors() {
    for (const rec of this.kelRecords) {
      const vis = getKelurahanVisualState(rec.props, this.metric, this.priorityMap, { clay: true });
      rec.targetColor.set(vis.color);
      rec.baseTargetHeight = rec.isSurvey ? 0.95 + vis.normHeight * 2.55 : this.storyMode ? 0.22 : 0.34;
      rec.targetHeight = rec.baseTargetHeight;
    }

    for (const pin of this.pinRecords) {
      const ptVis = getPointVisualState(pin.props, this.metric);
      const bMeta = getBangunanMeta(pin.props.BangunanNorm);
      pin.headMat.color.set(this.pointMode === 'icon_category' ? bMeta.color : ptVis.color);
      pin.baseRing.material.color.set(ptVis.color);
    }
  }

  applyFilteredPoints(filteredGeoFeatures) {
    const allowed = new Set((filteredGeoFeatures || []).map((f) => f.properties.FID));
    for (const pin of this.pinRecords) {
      const show = allowed.has(pin.fid);
      pin.visible = show;
      pin.group.visible = show;
    }
  }

  setLayerVisibility(key, visible) {
    if (key === 'titik') this.pinsGroup.visible = visible;
    else if (key === 'kelurahan') this.kelurahanGroup.visible = visible;
    else if (key === 'clouds') {
      this.showClouds = visible;
      this.cloudsGroup.visible = visible;
    } else if (key === 'ornaments') {
      this.showOrnaments = visible;
      this.ornamentsGroup.visible = visible;
    }
  }

  setDiurnalHour(hour) {
    this.diurnalHour = Math.min(17.5, Math.max(7, Number(hour) || 10.5));
    if (!this.sunLight || !this.scene) return;

    // Normalized sun progression across 07:00 .. 17:30 WIB
    const t = (this.diurnalHour - 7.0) / 10.5; // 0..1
    const azimuth = THREE.MathUtils.lerp(-Math.PI * 0.72, Math.PI * 0.72, t);
    const elevation = Math.sin(t * Math.PI) * 0.95 + 0.28; // Peak at solar noon ~12:15

    const dist = 54;
    const y = Math.sin(elevation) * dist;
    const horiz = Math.cos(elevation) * dist;
    this.sunLight.position.set(Math.sin(azimuth) * horiz, y, Math.cos(azimuth) * horiz * 0.55);

    // Warm golden light in morning/late afternoon -> crisp studio daylight at noon
    const morningMix = Math.max(0, 1 - t * 2.4);
    const afternoonMix = Math.max(0, (t - 0.58) * 2.4);
    const warmth = Math.min(1, morningMix + afternoonMix);

    const noonSun = new THREE.Color('#FFFDF8');
    const warmSun = new THREE.Color('#FDBA74');
    this.sunLight.color.copy(noonSun).lerp(warmSun, warmth * 0.55);
    this.sunLight.intensity = THREE.MathUtils.lerp(1.52, 1.18, warmth);

    const daySky = new THREE.Color('#EAF2F8');
    const goldenSky = new THREE.Color('#FBF3E8');
    const skyCol = daySky.clone().lerp(goldenSky, warmth * 0.52);
    if (!this.storyMode) {
      this.scene.background?.copy(skyCol);
      this.scene.fog?.color.copy(skyCol);
    }
  }

  flyToKelurahan(kelName) {
    this.selectedKelName = kelName || null;
    this.selectedFid = null;
    if (!kelName) return;
    const rec = this.kelRecordByName.get(kelName);
    if (!rec) return;
    const { x, z, span } = rec.centroid;
    const zoomDist = Math.max(13, Math.min(26, span * 1.45));
    this.animateCameraTo(
      new THREE.Vector3(x + zoomDist * 0.42, zoomDist * 0.85, z + zoomDist * 0.92),
      new THREE.Vector3(x, rec.targetHeight * 0.5, z),
      820
    );
  }

  flyToKecamatan(kecName) {
    if (!kecName) return;
    const matches = this.kelRecords.filter((r) => r.props.kecamatan === kecName);
    if (matches.length === 0) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const r of matches) {
      if (r.centroid.minX < minX) minX = r.centroid.minX;
      if (r.centroid.maxX > maxX) maxX = r.centroid.maxX;
      if (r.centroid.minZ < minZ) minZ = r.centroid.minZ;
      if (r.centroid.maxZ > maxZ) maxZ = r.centroid.maxZ;
    }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const span = Math.max(maxX - minX, maxZ - minZ, 10);
    const zoomDist = Math.max(18, Math.min(38, span * 1.3));
    this.selectedKelName = null;
    this.selectedFid = null;
    this.animateCameraTo(
      new THREE.Vector3(cx + zoomDist * 0.42, zoomDist * 0.9, cz + zoomDist * 0.95),
      new THREE.Vector3(cx, 1.2, cz),
      850
    );
  }

  flyToPoint(fid) {
    this.selectedFid = fid;
    const pin = this.pinRecords.find((p) => p.fid === fid);
    if (!pin) return;
    this.selectedKelName = pin.props.kelurahan || null;
    const yTop = pin.group.position.y + 1.2;
    this.animateCameraTo(
      new THREE.Vector3(pin.worldX + 5.5, yTop + 6.8, pin.worldZ + 9.2),
      new THREE.Vector3(pin.worldX, yTop, pin.worldZ),
      780
    );
  }

  resetOverview() {
    this.selectedKelName = null;
    this.selectedFid = null;
    this.animateCameraTo(
      new THREE.Vector3(18, 35, 38),
      new THREE.Vector3(2.0, 1.0, -4.5),
      800
    );
  }

  alignNorth() {
    if (!this.controls || !this.camera) return;
    const target = this.controls.target.clone();
    const offset = this.camera.position.clone().sub(target);
    const radiusXZ = Math.hypot(offset.x, offset.z);
    this.animateCameraTo(
      new THREE.Vector3(target.x, target.y + offset.y, target.z + radiusXZ),
      target,
      520
    );
  }

  zoomStep(deltaSign) {
    if (!this.controls || !this.camera) return;
    const target = this.controls.target.clone();
    const dir = this.camera.position.clone().sub(target);
    const nextLen = Math.max(12, Math.min(82, dir.length() * (deltaSign > 0 ? 0.82 : 1.22)));
    dir.setLength(nextLen);
    this.animateCameraTo(target.clone().add(dir), target, 280);
  }

  /**
   * Used exclusively in Tab 1 (Profil & Metodologi) for PeachWeb Scroll Choreography.
   * Beat 0: Hero wide overview
   * Beat 1: Thermal Hotspot vs RTH Contrast
   * Beat 2: Close-up 30 Survey Pins cluster
   * Beat 3: Topographic Cartographic CRS overview
   */
  setStoryBeat(beatIdx) {
    if (!this.storyMode) return;
    if (beatIdx === 0) {
      this.storyTargetCamera.set(40, 32, 48);
      this.storyTargetLook.set(1.5, 0.8, -3.5);
    } else if (beatIdx === 1) {
      this.storyTargetCamera.set(28, 22, 31);
      this.storyTargetLook.set(2.0, 1.5, -1.5);
    } else if (beatIdx === 2) {
      this.storyTargetCamera.set(-14, 18, 26);
      this.storyTargetLook.set(-0.5, 1.8, -2.5);
    } else {
      this.storyTargetCamera.set(6, 46, 34);
      this.storyTargetLook.set(1.5, 0.8, -3.5);
    }
  }

  animateCameraTo(targetPos, targetLook, durationMs = 750) {
    this.cameraAnim = {
      startPos: this.camera.position.clone(),
      endPos: targetPos.clone(),
      startLook: this.controls.target.clone(),
      endLook: targetLook.clone(),
      elapsed: 0,
      duration: durationMs / 1000,
    };
  }

  bindEvents() {
    const dom = this.renderer.domElement;

    this._onPointerMove = (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointerClient = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (this.storyMode) {
        this.storyParallax.x = this.pointerNDC.x * 2.2;
        this.storyParallax.y = this.pointerNDC.y * 1.1;
      }
    };

    this._onPointerDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    this._onPointerUp = (e) => {
      if (this.storyMode || !this.pointerDownPos) return;
      const moveDist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      this.pointerDownPos = null;
      if (moveDist > 5) return; // Was an orbit drag, not a click

      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const pinHits = this.pinsGroup.visible
        ? this.raycaster.intersectObjects(this.pinInteractiveMeshes, false)
        : [];
      if (pinHits.length > 0) {
        const rec = pinHits[0].object.userData.record;
        this.flyToPoint(rec.fid);
        this.onFeatureSelect?.('titik', rec.props);
        return;
      }

      const kelHits = this.kelurahanGroup.visible
        ? this.raycaster.intersectObjects(this.kelInteractiveMeshes, false)
        : [];
      if (kelHits.length > 0) {
        const rec = kelHits[0].object.userData.record;
        this.flyToKelurahan(rec.props.kelurahan);
        this.onFeatureSelect?.('kelurahan', rec.props);
        return;
      }

      this.onFeatureSelect?.(null, null);
    };

    this._onPointerLeave = () => {
      this.pointerNDC.set(-9, -9);
      this.hideTooltip();
      this.onCursorStateChange?.('explore');
    };

    dom.addEventListener('pointermove', this._onPointerMove);
    dom.addEventListener('pointerdown', this._onPointerDown);
    dom.addEventListener('pointerup', this._onPointerUp);
    dom.addEventListener('pointerleave', this._onPointerLeave);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    this._onWindowResize = () => this.handleResize();
    window.addEventListener('resize', this._onWindowResize);
  }

  handleResize() {
    if (this.isDisposed || !this.container || !this.renderer || !this.camera) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w < 10 || h < 10) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  updateHoverRaycast() {
    if (this.storyMode || !this.camera || this.pointerNDC.x < -2) return;

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    // Priority 1: Survey Pins
    const pinHits = this.pinsGroup.visible
      ? this.raycaster.intersectObjects(this.pinInteractiveMeshes, false)
      : [];
    if (pinHits.length > 0) {
      const rec = pinHits[0].object.userData.record;
      this.hoveredPin = rec;
      this.hoveredKel = null;
      if (this.onCursorStateChange) this.onCursorStateChange('inspect');
      else this.renderer.domElement.style.cursor = 'pointer';
      this.onHoverFeature?.('titik', rec.props);
      this.showPinTooltip(rec);
      return;
    }

    this.hoveredPin = null;
    this.hideTooltip();

    // Priority 2: Kelurahan Blocks
    const kelHits = this.kelurahanGroup.visible
      ? this.raycaster.intersectObjects(this.kelInteractiveMeshes, false)
      : [];
    if (kelHits.length > 0) {
      const rec = kelHits[0].object.userData.record;
      this.hoveredKel = rec;
      if (this.onCursorStateChange) this.onCursorStateChange('inspect');
      else this.renderer.domElement.style.cursor = 'pointer';
      this.onHoverFeature?.('kelurahan', rec.props);
      return;
    }

    this.hoveredKel = null;
    if (this.onCursorStateChange) this.onCursorStateChange('explore');
    else this.renderer.domElement.style.cursor = 'grab';
    this.onHoverFeature?.(null, null);
  }

  showPinTooltip(rec) {
    if (!this.tooltipEl) return;
    const worldPos = new THREE.Vector3();
    rec.headMesh.getWorldPosition(worldPos);
    worldPos.y += 0.45;
    worldPos.project(this.camera);

    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const sx = (worldPos.x * 0.5 + 0.5) * w;
    const sy = (-worldPos.y * 0.5 + 0.5) * h;

    const vis = getPointVisualState(rec.props, this.metric);
    this.tooltipEl.style.left = `${sx}px`;
    this.tooltipEl.style.top = `${sy}px`;
    this.tooltipEl.innerHTML = `
      <div style="font-weight:700;font-size:12.5px;">${rec.props.Title}</div>
      <div style="font-size:11px;color:#475569;">${rec.props.kelurahan} · <strong class="mono" style="color:${vis.color};">${vis.label}</strong></div>
    `;
    this.tooltipEl.classList.add('is-visible');
  }

  hideTooltip() {
    this.tooltipEl?.classList.remove('is-visible');
  }

  start() {
    if (this.isDisposed || this.isRunning) return;
    this.isRunning = true;
    this.clock.start();
    const tick = () => {
      if (!this.isRunning || this.isDisposed) return;
      this.rafId = requestAnimationFrame(tick);
      this.renderFrame();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  pause() {
    this.isRunning = false;
    if (this.rafId != null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.hideTooltip();
  }

  renderFrame() {
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    const lerpSpeed = Math.min(1, dt * 8.5);

    // 1. Animate kelurahan clay heights, hover lift (+0.35), and metric colors
    let ornamentsNeedSync = false;
    for (const rec of this.kelRecords) {
      const isHovered = this.hoveredKel === rec;
      const isSelected = this.selectedKelName && this.selectedKelName === rec.props.kelurahan;
      const lift = isHovered ? 0.35 : isSelected ? 0.25 : 0;
      const desiredY = rec.baseTargetHeight + lift;

      if (Math.abs(rec.group.scale.y - desiredY) > 0.002) {
        rec.group.scale.y = THREE.MathUtils.lerp(rec.group.scale.y, desiredY, lerpSpeed);
        ornamentsNeedSync = true;
      }
      rec.mat.color.lerp(rec.targetColor, lerpSpeed);

      const targetEmissive = isHovered ? 0.08 : isSelected ? 0.06 : 0;
      rec.mat.emissive.setRGB(targetEmissive, targetEmissive, targetEmissive);
    }
    if (ornamentsNeedSync) {
      this.syncOrnamentsToSurface();
    }

    // 2. Sync survey pins onto morphing kelurahan tops + subtle bobbing
    for (const pin of this.pinRecords) {
      if (!pin.visible) continue;
      const surfaceY = pin.kelRecord ? pin.kelRecord.group.scale.y : 0.38;
      pin.group.position.y = surfaceY;
      pin.headHolder.position.y = 1.48 + Math.sin(elapsed * 2.1 + pin.phase) * 0.075;

      const isActive = this.hoveredPin === pin || this.selectedFid === pin.fid;
      const targetScale = isActive ? 1.32 : 1.0;
      pin.headHolder.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), lerpSpeed);
    }

    // 3. Gentle Sungai Siak shimmer & clouds drift
    if (this.riverMat) {
      this.riverMat.emissiveIntensity = 0.14 + Math.sin(elapsed * 1.6) * 0.05;
    }
    if (this.showClouds) {
      for (const cl of this.cloudClusters) {
        cl.group.position.x += cl.speed * dt;
        if (cl.group.position.x > 36) cl.group.position.x = -36;
      }
    }

    // 4. Story choreography vs interactive OrbitControls
    if (this.storyMode) {
      const desiredCam = new THREE.Vector3(
        this.storyTargetCamera.x + this.storyParallax.x,
        this.storyTargetCamera.y + this.storyParallax.y,
        this.storyTargetCamera.z
      );
      this.camera.position.lerp(desiredCam, Math.min(1, dt * 3.5));
      this.controls.target.lerp(this.storyTargetLook, Math.min(1, dt * 3.5));
      this.controls.update();
    } else {
      if (this.cameraAnim) {
        this.cameraAnim.elapsed += dt;
        const p = Math.min(1, this.cameraAnim.elapsed / this.cameraAnim.duration);
        const ease = 1 - Math.pow(1 - p, 3); // Cubic smooth ease-out
        this.camera.position.lerpVectors(this.cameraAnim.startPos, this.cameraAnim.endPos, ease);
        this.controls.target.lerpVectors(this.cameraAnim.startLook, this.cameraAnim.endLook, ease);
        if (p >= 1) this.cameraAnim = null;
      }
      this.controls.update();
      this.updateHoverRaycast();

      // Update North Compass & Center Telemetry
      const azimuthRad = this.controls.getAzimuthalAngle();
      this.onAzimuthChange?.((-azimuthRad * 180) / Math.PI);
      const centerLonLat = worldXZToLonLat(this.controls.target.x, this.controls.target.z);
      const camDist = this.camera.position.distanceTo(this.controls.target);
      this.onCoordMove?.(centerLonLat, camDist);
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.isDisposed = true;
    this.pause();

    const dom = this.renderer?.domElement;
    if (dom) {
      dom.removeEventListener('pointermove', this._onPointerMove);
      dom.removeEventListener('pointerdown', this._onPointerDown);
      dom.removeEventListener('pointerup', this._onPointerUp);
      dom.removeEventListener('pointerleave', this._onPointerLeave);
    }

    this.resizeObserver?.disconnect();
    if (this._onWindowResize) {
      window.removeEventListener('resize', this._onWindowResize);
    }
    this.controls?.dispose();

    this.scene?.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });

    this.renderer?.dispose();
    if (this.container) this.container.innerHTML = '';
  }
}
