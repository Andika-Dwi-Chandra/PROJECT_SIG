import { Circle as CircleStyle, Fill, Icon, Stroke, Style, Text } from 'ol/style';
import {
  BANGUNAN_COLORS,
  getBangunanMeta,
  getKelurahanVisualState,
  getPointVisualState,
  getThermalColor,
} from '../../design-system/cartography.js';

export { BANGUNAN_COLORS, getThermalColor };

// Cached HiDPI HTMLCanvasElement markers (synchronous getImageSize() -> 100% reliable OpenLayers 10 hit detection)
const canvasIconCache = new Map();

function drawBadgeShape(ctx, shape, fillColor, strokeColor, strokeWidth, isSelected) {
  const cx = 32;
  const cy = 32;

  ctx.save();
  // Soft studio drop shadow for projector contrast
  ctx.shadowColor = isSelected ? 'rgba(2, 132, 199, 0.42)' : 'rgba(15, 23, 42, 0.24)';
  ctx.shadowBlur = isSelected ? 10 : 6;
  ctx.shadowOffsetY = 2;

  ctx.beginPath();
  if (shape === 'square') {
    const x = 9;
    const y = 9;
    const w = 46;
    const h = 46;
    const r = 10;
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  } else if (shape === 'hexagon') {
    const rad = 24;
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i - Math.PI / 2;
      const px = cx + rad * Math.cos(ang);
      const py = cy + rad * Math.sin(ang);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (shape === 'diamond') {
    ctx.moveTo(cx, 6);
    ctx.lineTo(58, cy);
    ctx.lineTo(cx, 58);
    ctx.lineTo(6, cy);
    ctx.closePath();
  } else {
    ctx.arc(cx, cy, 23, 0, Math.PI * 2);
  }

  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.restore();

  // Crisp stroke rim
  ctx.save();
  ctx.beginPath();
  if (shape === 'square') {
    const x = 9;
    const y = 9;
    const w = 46;
    const h = 46;
    const r = 10;
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  } else if (shape === 'hexagon') {
    const rad = 24;
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i - Math.PI / 2;
      const px = cx + rad * Math.cos(ang);
      const py = cy + rad * Math.sin(ang);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (shape === 'diamond') {
    ctx.moveTo(cx, 6);
    ctx.lineTo(58, cy);
    ctx.lineTo(cx, 58);
    ctx.lineTo(6, cy);
    ctx.closePath();
  } else {
    ctx.arc(cx, cy, 23, 0, Math.PI * 2);
  }
  if (shape === 'dashed' && !isSelected) {
    ctx.setLineDash([6, 4]);
  }
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = strokeWidth;
  ctx.stroke();
  ctx.restore();

  // Outer selection halo when selected/highlighted
  if (isSelected) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 29.5, 0, Math.PI * 2);
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
}

function drawCategoryGlyph(ctx, shape) {
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (shape === 'square') {
    // Perdagangan: Storefront awning + windows
    ctx.beginPath();
    ctx.moveTo(18, 27);
    ctx.lineTo(21, 19);
    ctx.lineTo(43, 19);
    ctx.lineTo(46, 27);
    ctx.closePath();
    ctx.fill();

    ctx.fillRect(20, 29, 24, 15);
    ctx.fillStyle = 'rgba(225, 29, 72, 0.85)';
    ctx.fillRect(23, 33, 6, 7);
    ctx.fillRect(32, 33, 9, 11);
  } else if (shape === 'hexagon') {
    // Perkantoran: Tall civic office tower with window grid
    ctx.fillRect(21, 17, 22, 28);
    ctx.fillStyle = 'rgba(79, 70, 229, 0.9)';
    const cols = [24, 30, 36];
    const rows = [20, 26, 32];
    for (const r of rows) {
      for (const c of cols) {
        ctx.fillRect(c, r, 3.8, 3.8);
      }
    }
    ctx.fillRect(29, 38, 6, 7);
  } else if (shape === 'circle_leaf') {
    // Area terbuka: Layered park tree canopy + trunk
    ctx.beginPath();
    ctx.moveTo(32, 14);
    ctx.lineTo(20, 29);
    ctx.lineTo(26, 29);
    ctx.lineTo(18, 39);
    ctx.lineTo(46, 39);
    ctx.lineTo(38, 29);
    ctx.lineTo(44, 29);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(29.5, 39, 5, 7);
  } else if (shape === 'diamond') {
    // Permukiman, perdagangan: Dual overlapping roofs (house + shop)
    ctx.beginPath();
    ctx.moveTo(19, 33);
    ctx.lineTo(27, 25);
    ctx.lineTo(35, 33);
    ctx.lineTo(35, 43);
    ctx.lineTo(19, 43);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(31, 28);
    ctx.lineTo(38, 21);
    ctx.lineTo(45, 28);
    ctx.lineTo(45, 43);
    ctx.lineTo(31, 43);
    ctx.closePath();
    ctx.fill();
  } else if (shape === 'circle') {
    // Permukiman: Crisp pitched-roof house
    ctx.beginPath();
    ctx.moveTo(32, 16);
    ctx.lineTo(17, 29);
    ctx.lineTo(21, 29);
    ctx.lineTo(21, 44);
    ctx.lineTo(29, 44);
    ctx.lineTo(29, 35);
    ctx.lineTo(35, 35);
    ctx.lineTo(35, 44);
    ctx.lineTo(43, 44);
    ctx.lineTo(43, 29);
    ctx.lineTo(47, 29);
    ctx.closePath();
    ctx.fill();
  } else {
    // Belum Terkategori: Crosshair survey pin
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(32, 32, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(32, 32, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function getMarkerCanvas(bangunan, fillColor, thermalDotColor, isSelected) {
  const key = `${bangunan}|${fillColor}|${thermalDotColor || ''}|${isSelected ? 1 : 0}`;
  if (canvasIconCache.has(key)) return canvasIconCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  const meta = getBangunanMeta(bangunan);
  const strokeColor = isSelected ? '#0F172A' : '#FFFFFF';
  const strokeWidth = isSelected ? 4.8 : 4.0;

  drawBadgeShape(ctx, meta.shape, fillColor, strokeColor, strokeWidth, isSelected);
  drawCategoryGlyph(ctx, meta.shape);

  // Small crisp thermal indicator dot at top-right corner when colored by building category
  if (thermalDotColor) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(50, 14, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = thermalDotColor;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }

  canvasIconCache.set(key, canvas);
  return canvas;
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
    const meta = getBangunanMeta(bangunan);
    const isCategoryMode = opts.pointMode === 'icon_category';
    const fillColor = isCategoryMode ? meta.color : ptVis.color;

    if (opts.pointMode === 'proportional') {
      const radius = 8 + sizeFactor * 9.5 + (isHighlighted ? 2.5 : 0);
      return new Style({
        image: new CircleStyle({
          radius,
          fill: new Fill({
            color: hexToRgba(ptVis.color, 0.92),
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

    // HiDPI 64x64 canvas scaled smoothly to ~30-42px visual badge
    const scale = 0.48 + sizeFactor * 0.16 + (isHighlighted ? 0.08 : 0);
    const thermalDotColor = isCategoryMode ? ptVis.color : null;
    const canvas = getMarkerCanvas(bangunan, fillColor, thermalDotColor, isHighlighted);

    const styles = [
      new Style({
        image: new Icon({
          img: canvas,
          scale,
        }),
      }),
    ];

    if (resolution < 10 || isHighlighted) {
      styles.push(
        new Style({
          text: new Text({
            text: `${p.Title} (${ptVis.label})`,
            offsetY: 22,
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
    const isSelected =
      (opts.selectedRoadFid != null && opts.selectedRoadFid === p.FID) ||
      (opts.selectedRoadName && p.name && opts.selectedRoadName === p.name);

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

    if (isSelected) {
      return [
        new Style({
          zIndex: 12,
          stroke: new Stroke({
            color: 'rgba(2, 132, 199, 0.34)',
            width: width + 7,
            lineCap: 'round',
            lineJoin: 'round',
          }),
        }),
        new Style({
          zIndex: 13,
          stroke: new Stroke({
            color: '#FFFFFF',
            width: width + 3,
            lineCap: 'round',
            lineJoin: 'round',
          }),
        }),
        new Style({
          zIndex: 14,
          stroke: new Stroke({
            color: '#0284C7',
            width: width + 1.2,
            lineCap: 'round',
            lineJoin: 'round',
          }),
        }),
      ];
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
