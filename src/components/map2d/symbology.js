import { Circle as CircleStyle, Fill, Icon, Stroke, Style, Text } from 'ol/style';
import {
  BANGUNAN_COLORS,
  getKelurahanVisualState,
  getPointVisualState,
  getThermalColor,
} from '../../design-system/cartography.js';

export { BANGUNAN_COLORS, getThermalColor };

const iconCache = new Map();

function getBuildingGlyphSvg(bangunan) {
  switch (bangunan) {
    case 'Perdagangan':
      return `<path d="M9 14h14l-1.2-3.8H10.2L9 14zm1 1.5v6.5h12v-6.5h-1.8v4.5h-3.4v-4.5h-1.6v4.5h-3.4v-4.5H10z" fill="#fff"/>`;
    case 'Permukiman':
      return `<path d="M16 9.5l-7 5.8h2v6.7h4v-4h2v4h4v-6.7h2l-7-5.8z" fill="#fff"/>`;
    case 'Perkantoran':
      return `<path d="M10.5 22h11v-11h-11v11zm2-9h2v2h-2v-2zm5 0h2v2h-2v-2zm-5 3.5h2v2h-2v-2zm5 0h2v2h-2v-2z" fill="#fff"/>`;
    case 'Area terbuka':
      return `<path d="M16 9c-2.9 0-5 2.2-5 4.8 0 2 1.3 3.7 3.2 4.4V22h3.6v-3.8c1.9-.7 3.2-2.4 3.2-4.4C21 11.2 18.9 9 16 9z" fill="#fff"/>`;
    case 'Permukiman, perdagangan':
      return `<path d="M9 15.5l4-3.5 4 3.5V21H9v-5.5zm7.5-2l3.5-3 3.5 3V21h-7v-7.5z" fill="#fff"/>`;
    default:
      return `<circle cx="16" cy="16" r="4.2" fill="none" stroke="#fff" stroke-width="2"/><circle cx="16" cy="16" r="1.5" fill="#fff"/>`;
  }
}

function getMarkerSvgUri(bangunan, fillColor, isSelected) {
  const key = `${bangunan}|${fillColor}|${isSelected ? 1 : 0}`;
  if (iconCache.has(key)) return iconCache.get(key);

  const ringStroke = isSelected ? '#0F172A' : '#FFFFFF';
  const ringWidth = isSelected ? '3' : '2.5';
  const outerHalo = isSelected
    ? `<circle cx="16" cy="16" r="15" fill="none" stroke="#0284C7" stroke-width="2" stroke-dasharray="3 2"/>`
    : `<circle cx="16" cy="16" r="13.6" fill="none" stroke="rgba(15,23,42,0.16)" stroke-width="1"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    ${outerHalo}
    <circle cx="16" cy="16" r="11.8" fill="${fillColor}" stroke="${ringStroke}" stroke-width="${ringWidth}"/>
    ${getBuildingGlyphSvg(bangunan)}
  </svg>`;

  const uri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  iconCache.set(key, uri);
  return uri;
}

export function createPointStyleFn(getOptions) {
  return (feature, resolution) => {
    const opts = getOptions();
    const p = feature.getProperties();
    const temp = Number(p.Suhu_C) || 30;
    const veg = Number(p.Vegetasi) || 0;
    const width = Number(p.Lebar_m) || 5;
    const bangunan = p.BangunanNorm || 'Belum Terkategori';

    const isHighlighted = opts.highlightedIds && opts.highlightedIds.has(p.FID);

    let sizeFactor = 0.5;
    if (opts.sizeMetric === 'Vegetasi') {
      sizeFactor = Math.min(1, Math.max(0, veg / 9));
    } else if (opts.sizeMetric === 'Lebar_m') {
      sizeFactor = Math.min(1, Math.max(0, (width - 2.5) / 14.5));
    } else {
      sizeFactor = Math.min(1, Math.max(0, (temp - 27) / 12));
    }

    const ptVis = getPointVisualState(p, opts.kelurahanTheme);
    const color =
      opts.pointMode === 'icon_category'
        ? BANGUNAN_COLORS[bangunan] || '#64748B'
        : ptVis.color;

    if (opts.pointMode === 'proportional') {
      const radius = 7 + sizeFactor * 9.5 + (isHighlighted ? 2.5 : 0);
      return new Style({
        image: new CircleStyle({
          radius,
          fill: new Fill({
            color: hexToRgba(color, 0.92),
          }),
          stroke: new Stroke({
            color: isHighlighted ? '#0F172A' : '#FFFFFF',
            width: isHighlighted ? 3 : 2.5,
          }),
        }),
        text:
          resolution < 14
            ? new Text({
                text: `${temp}°`,
                font: '700 10px "JetBrains Mono", monospace',
                fill: new Fill({ color: '#FFFFFF' }),
              })
            : undefined,
      });
    }

    const scale = 0.8 + sizeFactor * 0.44 + (isHighlighted ? 0.16 : 0);
    const uri = getMarkerSvgUri(bangunan, color, isHighlighted);

    const styles = [
      new Style({
        image: new Icon({
          src: uri,
          scale,
        }),
      }),
    ];

    if (resolution < 10 || isHighlighted) {
      styles.push(
        new Style({
          text: new Text({
            text: `${p.Title} (${ptVis.label})`,
            offsetY: 21,
            font: '700 11px "Plus Jakarta Sans", sans-serif',
            fill: new Fill({ color: '#0F172A' }),
            stroke: new Stroke({ color: 'rgba(255, 255, 255, 0.96)', width: 4 }),
          }),
        })
      );
    }

    return styles;
  };
}

export function createKelurahanStyleFn(getOptions) {
  return (feature, resolution) => {
    const opts = getOptions();
    const p = feature.getProperties();
    const theme = opts.kelurahanTheme || 'zona_panas';
    const isSelected = opts.selectedKelurahan && opts.selectedKelurahan === p.kelurahan;
    const hasSurvey = Boolean(p.has_survey);
    const shortName = (p.kelurahan || '').replace(/^Kel\.\s*/i, '');

    if (!hasSurvey) {
      const baseAlpha = Math.min(0.62, (opts.opacity ?? 0.52) * 0.72);
      return new Style({
        fill: new Fill({
          color: isSelected
            ? 'rgba(148, 163, 184, 0.55)'
            : `rgba(226, 232, 240, ${baseAlpha})`,
        }),
        stroke: new Stroke({
          color: isSelected ? '#0284C7' : 'rgba(15, 23, 42, 0.25)',
          width: isSelected ? 2.6 : 0.9,
        }),
        text:
          resolution < 22
            ? new Text({
                text: shortName,
                font: isSelected
                  ? '700 11.5px "Plus Jakarta Sans", sans-serif'
                  : '500 10px "Plus Jakarta Sans", sans-serif',
                fill: new Fill({ color: isSelected ? '#0F172A' : '#64748B' }),
                stroke: new Stroke({ color: 'rgba(255, 255, 255, 0.92)', width: 3.2 }),
                overflow: false,
              })
            : undefined,
      });
    }

    const vis = getKelurahanVisualState(p, theme, opts.priorityMap, { clay: false });
    const alpha = isSelected ? Math.min(0.84, (opts.opacity ?? 0.52) + 0.22) : opts.opacity ?? 0.52;
    const strokeColor = isSelected ? '#0F172A' : 'rgba(15, 23, 42, 0.52)';
    const strokeWidth = isSelected ? 2.8 : 1.25;

    const showLabel = resolution < 36;

    return new Style({
      fill: new Fill({ color: hexToRgba(vis.color, alpha) }),
      stroke: new Stroke({ color: strokeColor, width: strokeWidth }),
      text: showLabel
        ? new Text({
            text: resolution < 19 ? `${shortName}\n${vis.formattedValue}` : shortName,
            font: isSelected
              ? '700 12px "Plus Jakarta Sans", sans-serif'
              : '600 11px "Plus Jakarta Sans", sans-serif',
            fill: new Fill({ color: '#0F172A' }),
            stroke: new Stroke({ color: 'rgba(255, 255, 255, 0.95)', width: 3.8 }),
            overflow: false,
          })
        : undefined,
    });
  };
}

export const cityMaskStyle = new Style({
  fill: new Fill({ color: 'rgba(241, 245, 249, 0.88)' }),
});

export const cityBoundaryStyle = new Style({
  stroke: new Stroke({ color: '#0F172A', width: 2.2 }),
});

export function createSpatialJoinStyleFn() {
  return (feature, resolution) => {
    const p = feature.getProperties();
    const count = Number(p.Join_Count) || 0;
    const temp = Number(p.Suhu_C) || Number(p.suhu_avg) || 30;
    const color = getThermalColor(temp);
    const shortName = (p.kelurahan || '').replace(/^Kel\.\s*/i, '');

    return new Style({
      fill: new Fill({ color: hexToRgba(color, 0.36) }),
      stroke: new Stroke({ color: '#0369A1', width: 1.6, lineDash: [4, 3] }),
      text:
        resolution < 35
          ? new Text({
              text: `${shortName}\n[n=${count} · ${Number(temp).toFixed(1)}°C]`,
              font: '600 10.5px "JetBrains Mono", monospace',
              fill: new Fill({ color: '#0F172A' }),
              stroke: new Stroke({ color: 'rgba(255,255,255,0.95)', width: 3.2 }),
            })
          : undefined,
    });
  };
}

export function createAreaMakroStyleFn() {
  return (feature, resolution) => {
    const p = feature.getProperties();
    return new Style({
      fill: new Fill({ color: 'rgba(2, 132, 199, 0.09)' }),
      stroke: new Stroke({ color: '#0F172A', width: 2.2, lineDash: [10, 6] }),
      text:
        resolution < 50
          ? new Text({
              text: `${p.id_area}: ${(p.nama_area || '').replace(/^Zona\s+/i, '')}`,
              font: '700 11px "Plus Jakarta Sans", sans-serif',
              fill: new Fill({ color: '#0F172A' }),
              stroke: new Stroke({ color: 'rgba(255,255,255,0.95)', width: 4 }),
            })
          : undefined,
    });
  };
}

export function createRoadStyleFn(getOptions) {
  return (feature) => {
    const opts = getOptions();
    const p = feature.getProperties();
    const rType = p.type || 'residential';

    let width = 2.4;
    let color = '#475569';
    if (rType === 'primary') {
      width = 4.2;
      color = '#0F172A';
    } else if (rType === 'secondary') {
      width = 3.2;
      color = '#334155';
    } else if (rType === 'tertiary') {
      width = 2.6;
      color = '#64748B';
    }

    if (opts.roadThermalMode) {
      color = getThermalColor(Number(p.Suhu_C) || 30);
      width += 0.6;
    }

    return [
      new Style({
        stroke: new Stroke({
          color: 'rgba(255, 255, 255, 0.92)',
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
  fill: new Fill({ color: 'rgba(2, 132, 199, 0.2)' }),
  stroke: new Stroke({ color: '#0284C7', width: 1.6, lineDash: [6, 4] }),
});

export function createIntersectStyleFn() {
  return (feature) => {
    const p = feature.getProperties();
    const area = Number(p.Luas_ha_1) || 0;
    const alpha = area > 20 ? 0.52 : area > 10 ? 0.38 : 0.25;
    return new Style({
      fill: new Fill({ color: `rgba(249, 115, 22, ${alpha})` }),
      stroke: new Stroke({ color: '#EA580C', width: 1.5 }),
    });
  };
}

export const highlightStyle = new Style({
  fill: new Fill({ color: 'rgba(2, 132, 199, 0.1)' }),
  stroke: new Stroke({ color: '#0284C7', width: 3.2 }),
});

function hexToRgba(hex, alpha) {
  const clean = String(hex || '#CBD5E1').replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
