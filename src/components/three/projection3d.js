import * as THREE from 'three';

/**
 * Local Metric 3D Projection centered at Pekanbaru Geographic Core (101.4520° E, 0.5320° N)
 * Applies cosine-latitude correction so polygon proportions match true metric ground dimensions.
 */
export const ORIGIN_LON = 101.452;
export const ORIGIN_LAT = 0.532;
export const METERS_PER_DEG_LAT = 110574;
export const METERS_PER_DEG_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

// 2.2 Three.js world units per kilometer (~66 units across entire Pekanbaru city)
export const KM_TO_WORLD = 2.2;

export function lonLatToWorldXZ(lon, lat) {
  const eastKm = ((lon - ORIGIN_LON) * METERS_PER_DEG_LON) / 1000;
  const northKm = ((lat - ORIGIN_LAT) * METERS_PER_DEG_LAT) / 1000;
  return {
    x: eastKm * KM_TO_WORLD,
    z: -northKm * KM_TO_WORLD, // Three.js -Z points True North
  };
}

export function worldXZToLonLat(x, z) {
  const eastKm = x / KM_TO_WORLD;
  const northKm = -z / KM_TO_WORLD;
  return [
    ORIGIN_LON + (eastKm * 1000) / METERS_PER_DEG_LON,
    ORIGIN_LAT + (northKm * 1000) / METERS_PER_DEG_LAT,
  ];
}

/**
 * Shape XY coordinates designed specifically for `mesh.rotation.x = -Math.PI / 2`.
 * Under Rx(-90deg), (sx, sy, sz) transforms to (sx, sz, -sy).
 * Setting sy = -z yields z' = +z, keeping +North aligned along -Z and extrusion along +Y.
 */
export function lonLatToShapeXY(lon, lat) {
  const { x, z } = lonLatToWorldXZ(lon, lat);
  return { sx: x, sy: -z };
}

/**
 * Builds Three.js Shape array (handling MultiPolygon and Polygon holes) from GeoJSON geometry.
 */
export function buildShapesFromGeoJSON(geometry) {
  if (!geometry) return [];
  const polygons =
    geometry.type === 'Polygon'
      ? [geometry.coordinates]
      : geometry.type === 'MultiPolygon'
      ? geometry.coordinates
      : [];

  const shapes = [];

  for (const rings of polygons) {
    if (!rings || rings.length === 0) continue;
    const outer = rings[0];
    if (!outer || outer.length < 3) continue;

    const outerPts = outer.map(([lon, lat]) => {
      const { sx, sy } = lonLatToShapeXY(lon, lat);
      return new THREE.Vector2(sx, sy);
    });

    const shape = new THREE.Shape(outerPts);

    for (let i = 1; i < rings.length; i++) {
      const hole = rings[i];
      if (!hole || hole.length < 3) continue;
      const holePts = hole.map(([lon, lat]) => {
        const { sx, sy } = lonLatToShapeXY(lon, lat);
        return new THREE.Vector2(sx, sy);
      });
      shape.holes.push(new THREE.Path(holePts));
    }

    shapes.push(shape);
  }

  return shapes;
}

/**
 * Computes centroid and approximate radius in 3D world space for a GeoJSON Polygon/MultiPolygon.
 */
export function computeGeoCentroidWorld(geometry) {
  let sumX = 0;
  let sumZ = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let count = 0;

  const visit = (coords) => {
    if (typeof coords[0] === 'number') {
      const { x, z } = lonLatToWorldXZ(coords[0], coords[1]);
      sumX += x;
      sumZ += z;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      count += 1;
    } else {
      for (const child of coords) visit(child);
    }
  };

  if (geometry?.coordinates) visit(geometry.coordinates);

  if (count === 0) {
    return { x: 0, z: 0, span: 6, minX: -2, maxX: 2, minZ: -2, maxZ: 2 };
  }

  return {
    x: sumX / count,
    z: sumZ / count,
    span: Math.max(maxX - minX, maxZ - minZ),
    minX,
    maxX,
    minZ,
    maxZ,
  };
}

/**
 * Geographic channel coordinates of Sungai Siak verified from Pekanbaru north/south bank
 * administrative boundaries (Kampung Baru -> Kampung Bandar -> Pesisir -> Limbungan -> Okura).
 */
export const SUNGAI_SIAK_LONLAT = [
  [101.345, 0.5565],
  [101.3738, 0.5554],
  [101.3943, 0.5513],
  [101.4119, 0.5492],
  [101.4255, 0.5502],
  [101.4345, 0.5435],
  [101.4429, 0.5407],
  [101.4485, 0.5396],
  [101.4548, 0.5426],
  [101.4628, 0.5448],
  [101.4687, 0.5462],
  [101.4811, 0.5552],
  [101.4945, 0.561],
  [101.5231, 0.5701],
  [101.555, 0.5724],
  [101.592, 0.5782],
];

export function getSungaiSiakCurve3D(elevationY = 0.24) {
  const pts = SUNGAI_SIAK_LONLAT.map(([lon, lat]) => {
    const { x, z } = lonLatToWorldXZ(lon, lat);
    return new THREE.Vector3(x, elevationY, z);
  });
  return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
}
