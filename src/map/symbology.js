import { Circle as CircleStyle, Fill, Icon, Stroke, Style, Text } from 'ol/style';

// Cached SVG data-URI icons for instant OpenLayers rendering
const iconCache = new Map();

export const BANGUNAN_COLORS = {
  Perdagangan: '#C4492D',
  Permukiman: '#2A5C82',
  Perkantoran: '#6B4C8C',
  'Area terbuka': '#1F5D46',
  'Permukiman, perdagangan': '#C97A2B',
  'Belum Terkategori': '#6C736F',
};

export function getThermalColor(temp) {
  if (temp >= 33) return '#9A251B'; // Panas Ekstrem
  if (temp >= 32) return '#C84B31'; // Panas
  if (temp >= 30) return '#D48A29'; // Hangat
  return '#2B7A67'; // Sejuk
}

function getVegColor(veg) {
  if (veg >= 7) return '#1B5E42';
  if (veg >= 5) return '#3E8463';
  if (veg >= 3) return '#85B386';
  return '#C6D4B8';
}

function getHumidityColor(hum) {
  if (hum >= 72) return '#1D4E75';
  if (hum >= 65) return '#39739D';
  if (hum >= 58) return '#6FA0C1';
  return '#BED5E3';
}

function getZonaPanasColor(zona) {
  if (zona === 'Zona Panas Tinggi') return '#C4492D';
  if (zona === 'Zona Panas Sedang') return '#D69135';
  return '#2C7559';
}

function getPriorityTierColor(tier) {
  if (tier === 'Prioritas Tinggi') return '#B33224';
  if (tier === 'Prioritas Sedang') return '#D48A29';
  return '#2C7559';
}

function getBuildingGlyphSvg(bangunan) {
  // Minimal 14x14 crisp white icon centered in a 32x32 viewBox
  switch (bangunan) {
    case 'Perdagangan':
      // Storefront awning
      return `<path d="M9 14h14l-1.2-3.8H10.2L9 14zm1 1.5v6.5h12v-6.5h-1.8v4.5h-3.4v-4.5h-1.6v4.5h-3.4v-4.5H10z" fill="#fff"/>`;
    case 'Permukiman':
      // House roof + body
      return `<path d="M16 9.5l-7 5.8h2v6.7h4v-4h2v4h4v-6.7h2l-7-5.8z" fill="#fff"/>`;
    case 'Perkantoran':
      // Civic building
      return `<path d="M10.5 22h11v-11h-11v11zm2-9h2v2h-2v-2zm5 0h2v2h-2v-2zm-5 3.5h2v2h-2v-2zm5 0h2v2h-2v-2z" fill="#fff"/>`;
    case 'Area terbuka':
      // Tree / canopy leaf
      return `<path d="M16 9c-2.9 0-5 2.2-5 4.8 0 2 1.3 3.7 3.2 4.4V22h3.6v-3.8c1.9-.7 3.2-2.4 3.2-4.4C21 11.2 18.9 9 16 9z" fill="#fff"/>`;
    case 'Permukiman, perdagangan':
      // Dual overlapping roofs
      return `<path d="M9 15.5l4-3.5 4 3.5V21H9v-5.5zm7.5-2l3.5-3 3.5 3V21h-7v-7.5z" fill="#fff"/>`;
    default:
      // Survey crosshair pin
      return `<circle cx="16" cy="16" r="4.2" fill="none" stroke="#fff" stroke-width="2"/><circle cx="16" cy="16" r="1.5" fill="#fff"/>`;
  }
}

function getMarkerSvgUri(bangunan, fillColor, isSelected) {
  const key = `${bangunan}|${fillColor}|${isSelected ? 1 : 0}`;
  if (iconCache.has(key)) return iconCache.get(key);

  const ringStroke = isSelected ? '#17211C' : '#FFFFFF';
  const ringWidth = isSelected ? '3' : '2.2';
  const outerGlow = isSelected
    ? `<circle cx="16" cy="16" r="15" fill="none" stroke="#17211C" stroke-width="1.5" stroke-dasharray="3 2"/>`
    : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    ${outerGlow}
    <circle cx="16" cy="16" r="12" fill="${fillColor}" stroke="${ringStroke}" stroke-width="${ringWidth}"/>
    ${getBuildingGlyphSvg(bangunan)}
  </svg>`;

  const uri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  iconCache.set(key, uri);
  return uri;
}

/**
 * Dynamic Point Symbology:
 * Modes:
 *  - 'icon_thermal': Custom building category SVG icon + thermal color + size scaled by Suhu_C
 *  - 'icon_category': Custom building category SVG icon + building color + size scaled by Suhu_C
 *  - 'proportional': Graduated circles scaled by Suhu_C / Vegetasi / Lebar_m with text badge
 */
export function createPointStyleFn(getOptions) {
  return (feature, resolution) => {
    const opts = getOptions();
    const p = feature.getProperties();
    const temp = Number(p.Suhu_C) || 30;
    const veg = Number(p.Vegetasi) || 0;
    const width = Number(p.Lebar_m) || 5;
    const bangunan = p.BangunanNorm || 'Belum Terkategori';

    const isHighlighted = opts.highlightedIds && opts.highlightedIds.has(p.FID);

    // Compute proportional scale factor based on selected size metric
    let sizeFactor = 0.5;
    if (opts.sizeMetric === 'Vegetasi') {
      sizeFactor = Math.min(1, Math.max(0, veg / 9));
    } else if (opts.sizeMetric === 'Lebar_m') {
      sizeFactor = Math.min(1, Math.max(0, (width - 2.5) / 14.5));
    } else {
      // Default Suhu_C (27..39°C)
      sizeFactor = Math.min(1, Math.max(0, (temp - 27) / 12));
    }

    const color =
      opts.pointMode === 'icon_category'
        ? BANGUNAN_COLORS[bangunan] || '#6C736F'
        : getThermalColor(temp);

    if (opts.pointMode === 'proportional') {
      const radius = 6.5 + sizeFactor * 10 + (isHighlighted ? 2.5 : 0);
      return new Style({
        image: new CircleStyle({
          radius,
          fill: new Fill({
            color: hexToRgba(color, 0.88),
          }),
          stroke: new Stroke({
            color: isHighlighted ? '#17211C' : '#FFFFFF',
            width: isHighlighted ? 2.8 : 1.8,
          }),
        }),
        text:
          resolution < 14
            ? new Text({
                text: `${temp}°`,
                font: '600 10px "IBM Plex Mono", monospace',
                fill: new Fill({ color: '#FFFFFF' }),
              })
            : undefined,
      });
    }

    const scale = 0.78 + sizeFactor * 0.48 + (isHighlighted ? 0.14 : 0);
    const uri = getMarkerSvgUri(bangunan, color, isHighlighted);

    const styles = [
      new Style({
        image: new Icon({
          src: uri,
          scale,
        }),
      }),
    ];

    if (resolution < 10) {
      styles.push(
        new Style({
          text: new Text({
            text: `${p.Title} (${temp}°C)`,
            offsetY: 20,
            font: '600 11px "Plus Jakarta Sans", sans-serif',
            fill: new Fill({ color: '#17211C' }),
            stroke: new Stroke({ color: 'rgba(255,255,255,0.92)', width: 3.5 }),
          }),
        })
      );
    }

    return styles;
  };
}

/**
 * Choropleth Styling for ALL 58 Pekanbaru Kelurahan Polygons
 * Surveyed kelurahan (14) receive thematic color ramps; unsurveyed kelurahan (44)
 * render with a neutral archival stone fill & subtle outline so every kelurahan stays visible.
 */
export function createKelurahanStyleFn(getOptions) {
  return (feature, resolution) => {
    const opts = getOptions();
    const p = feature.getProperties();
    const theme = opts.kelurahanTheme || 'zona_panas';
    const isSelected = opts.selectedKelurahan && opts.selectedKelurahan === p.kelurahan;
    const hasSurvey = Boolean(p.has_survey);
    const shortName = (p.kelurahan || '').replace(/^Kel\.\s*/i, '');

    if (!hasSurvey) {
      const baseAlpha = Math.min(0.6, (opts.opacity ?? 0.44) * 0.8);
      return new Style({
        fill: new Fill({
          color: isSelected
            ? 'rgba(190, 182, 165, 0.65)'
            : `rgba(222, 217, 204, ${baseAlpha})`,
        }),
        stroke: new Stroke({
          color: isSelected ? '#17211C' : 'rgba(23, 33, 28, 0.36)',
          width: isSelected ? 2.4 : 0.9,
        }),
        text:
          resolution < 22
            ? new Text({
                text: shortName,
                font: isSelected
                  ? '700 11.5px "Plus Jakarta Sans", sans-serif'
                  : '500 10px "Plus Jakarta Sans", sans-serif',
                fill: new Fill({ color: isSelected ? '#17211C' : '#526058' }),
                stroke: new Stroke({ color: 'rgba(255, 255, 255, 0.88)', width: 3 }),
                overflow: false,
              })
            : undefined,
      });
    }

    let baseColor = '#2C7559';
    let labelMetric = p.zona_panas;

    if (theme === 'suhu_avg') {
      baseColor = getThermalColor(Number(p.suhu_avg));
      labelMetric = `${p.suhu_avg}°C`;
    } else if (theme === 'veg_avg') {
      baseColor = getVegColor(Number(p.veg_avg));
      labelMetric = `Veg ${p.veg_avg}`;
    } else if (theme === 'kel_avg') {
      baseColor = getHumidityColor(Number(p.kel_avg));
      labelMetric = `${p.kel_avg}%`;
    } else if (theme === 'priority_score') {
      const item = opts.priorityMap?.get(p.kelurahan);
      baseColor = item ? getPriorityTierColor(item.tier) : '#6C736F';
      labelMetric = item ? `Skor ${item.priorityScore}` : '';
    } else {
      baseColor = getZonaPanasColor(p.zona_panas);
      labelMetric = `UHI ${p.skor_uhi}`;
    }

    const alpha = isSelected ? 0.66 : opts.opacity ?? 0.48;
    const strokeColor = isSelected ? '#17211C' : 'rgba(23, 33, 28, 0.6)';
    const strokeWidth = isSelected ? 2.6 : 1.15;

    const showLabel = resolution < 35;

    return new Style({
      fill: new Fill({ color: hexToRgba(baseColor, alpha) }),
      stroke: new Stroke({ color: strokeColor, width: strokeWidth }),
      text: showLabel
        ? new Text({
            text: resolution < 18 ? `${shortName}\n${labelMetric}` : shortName,
            font: isSelected
              ? '700 12px "Plus Jakarta Sans", sans-serif'
              : '600 11px "Plus Jakarta Sans", sans-serif',
            fill: new Fill({ color: '#17211C' }),
            stroke: new Stroke({ color: 'rgba(255, 255, 255, 0.9)', width: 3.5 }),
            overflow: false,
          })
        : undefined,
    });
  };
}

export const cityMaskStyle = new Style({
  fill: new Fill({ color: '#F5F2EB' }),
});

export const cityBoundaryStyle = new Style({
  stroke: new Stroke({ color: '#17211C', width: 2.2 }),
});

/**
 * Spatial Join Layer Style (Hasil_SpatialJoin_Kelurahan)
 */
export function createSpatialJoinStyleFn() {
  return (feature, resolution) => {
    const p = feature.getProperties();
    const count = Number(p.Join_Count) || 0;
    const temp = Number(p.Suhu_C) || Number(p.suhu_avg) || 30;
    const color = getThermalColor(temp);
    const shortName = (p.kelurahan || '').replace(/^Kel\.\s*/i, '');

    return new Style({
      fill: new Fill({ color: hexToRgba(color, 0.34) }),
      stroke: new Stroke({ color: '#4A2B22', width: 1.5, lineDash: [4, 3] }),
      text:
        resolution < 35
          ? new Text({
              text: `${shortName}\n[n=${count} · ${Number(temp).toFixed(1)}°C]`,
              font: '600 10.5px "IBM Plex Mono", monospace',
              fill: new Fill({ color: '#17211C' }),
              stroke: new Stroke({ color: 'rgba(255,255,255,0.92)', width: 3.2 }),
            })
          : undefined,
    });
  };
}

/**
 * 5 Macro Area Kelurahan Style
 */
export function createAreaMakroStyleFn() {
  return (feature, resolution) => {
    const p = feature.getProperties();
    return new Style({
      fill: new Fill({ color: 'rgba(42, 92, 130, 0.08)' }),
      stroke: new Stroke({ color: '#17211C', width: 2.2, lineDash: [10, 6] }),
      text:
        resolution < 50
          ? new Text({
              text: `${p.id_area}: ${(p.nama_area || '').replace(/^Zona\s+/i, '')}`,
              font: '700 11px "Plus Jakarta Sans", sans-serif',
              fill: new Fill({ color: '#17211C' }),
              stroke: new Stroke({ color: 'rgba(255,255,255,0.95)', width: 4 }),
            })
          : undefined,
    });
  };
}

/**
 * Road Network Style (by Road Class or Temperature)
 */
export function createRoadStyleFn(getOptions) {
  return (feature) => {
    const opts = getOptions();
    const p = feature.getProperties();
    const rType = p.type || 'residential';

    let width = 2.4;
    let color = '#4F5A54';
    if (rType === 'primary') {
      width = 4.2;
      color = '#2C3531';
    } else if (rType === 'secondary') {
      width = 3.2;
      color = '#424F48';
    } else if (rType === 'tertiary') {
      width = 2.6;
      color = '#5C6962';
    }

    if (opts.roadThermalMode) {
      color = getThermalColor(Number(p.Suhu_C) || 30);
      width += 0.6;
    }

    return [
      new Style({
        stroke: new Stroke({
          color: 'rgba(255, 255, 255, 0.85)',
          width: width + 2,
          lineCap: 'round',
        }),
      }),
      new Style({
        stroke: new Stroke({
          color,
          width,
          lineCap: 'round',
        }),
      }),
    ];
  };
}

export const buffer50mStyle = new Style({
  fill: new Fill({ color: 'rgba(42, 92, 130, 0.20)' }),
  stroke: new Stroke({ color: '#2A5C82', width: 1.6, lineDash: [6, 4] }),
});

export function createIntersectStyleFn() {
  return (feature) => {
    const p = feature.getProperties();
    const area = Number(p.Luas_ha_1) || 0;
    const alpha = area > 20 ? 0.52 : area > 10 ? 0.38 : 0.25;
    return new Style({
      fill: new Fill({ color: `rgba(196, 73, 45, ${alpha})` }),
      stroke: new Stroke({ color: '#8F2D19', width: 1.4 }),
    });
  };
}

export const highlightStyle = new Style({
  fill: new Fill({ color: 'rgba(23, 33, 28, 0.08)' }),
  stroke: new Stroke({ color: '#17211C', width: 2.8 }),
});

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
