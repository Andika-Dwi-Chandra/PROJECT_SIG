/**
 * Cartographic Map Cursor & North-Star Trail System
 * - Native zero-lag SVG cursor state management via `data-map-cursor` on `#map-stage-full`
 * - Lightweight 60fps HiDPI Canvas 2D object-pooled 4-point compass-star trail (`✦` + `◇`)
 * - Adapts star palette to hovered microclimate thermal zone (`default` | `hot` | `warm` | `cool`)
 * - Idle auto-sleep (`rAF` stops at 0 active particles) & respects `prefers-reduced-motion`
 */

const TONE_PALETTES = {
  default: [
    [2, 132, 199],   // Sky 600 (primary accent)
    [14, 165, 233],  // River Siak cyan
    [217, 119, 6],   // Sunlit studio gold
    [245, 158, 11],  // Warm amber
  ],
  hot: [
    [239, 68, 68],   // Coral hotspot
    [249, 115, 22],  // Warm orange
    [217, 119, 6],   // Sunlit gold
    [245, 158, 11],  // Amber
  ],
  warm: [
    [217, 119, 6],   // Sunlit gold
    [245, 158, 11],  // Warm amber
    [249, 115, 22],  // Orange transition
    [2, 132, 199],   // Sky accent
  ],
  cool: [
    [16, 185, 129],  // RTH Emerald
    [5, 150, 105],   // Deep Emerald
    [14, 165, 233],  // River Siak cyan
    [2, 132, 199],   // Sky 600
  ],
};

export function createStarPool(capacity = 72) {
  const particles = Array.from({ length: capacity }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    maxSize: 8,
    size: 8,
    angle: 0,
    spin: 0,
    life: 0,
    maxLife: 30,
    rgb: [2, 132, 199],
    shape: 'star4',
    twinklePhase: 0,
  }));

  let cursorIdx = 0;

  function acquire() {
    for (let i = 0; i < capacity; i++) {
      const idx = (cursorIdx + i) % capacity;
      if (!particles[idx].active) {
        cursorIdx = (idx + 1) % capacity;
        return particles[idx];
      }
    }
    const recycled = particles[cursorIdx];
    cursorIdx = (cursorIdx + 1) % capacity;
    return recycled;
  }

  function spawn(x, y, tone = 'default', opts = {}) {
    const p = acquire();
    const palette = TONE_PALETTES[tone] || TONE_PALETTES.default;
    const rgb = palette[Math.floor(Math.random() * palette.length)];
    const burst = Boolean(opts.burst);

    const spreadAngle = opts.angle != null ? opts.angle : Math.random() * Math.PI * 2;
    const speed = burst ? 0.85 + Math.random() * 1.15 : 0.25 + Math.random() * 0.7;

    p.active = true;
    p.x = x + (burst ? 0 : (Math.random() - 0.5) * 6);
    p.y = y + (burst ? 0 : (Math.random() - 0.5) * 6);
    p.vx = Math.cos(spreadAngle) * speed;
    p.vy = Math.sin(spreadAngle) * speed - (burst ? 0.15 : 0.32);
    p.maxSize = burst ? 8.5 + Math.random() * 5.5 : 6.5 + Math.random() * 6.5;
    p.size = p.maxSize;
    p.angle = Math.random() * Math.PI * 0.5;
    p.spin = (Math.random() - 0.5) * 0.065;
    p.life = 0;
    p.maxLife = burst ? 26 + Math.random() * 14 : 24 + Math.random() * 14;
    p.rgb = rgb;
    p.shape = burst || Math.random() < 0.76 ? 'star4' : 'diamond';
    p.twinklePhase = Math.random() * Math.PI * 2;
    return p;
  }

  function step(dtScale = 1) {
    let activeCount = 0;
    for (let i = 0; i < capacity; i++) {
      const p = particles[i];
      if (!p.active) continue;

      p.life += dtScale;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }

      const progress = p.life / p.maxLife;
      // Gentle studio drag deceleration
      p.vx *= 0.965;
      p.vy *= 0.965;
      p.x += p.vx * dtScale;
      p.y += p.vy * dtScale;
      p.angle += p.spin * dtScale;

      // Subtle pop-in (first 16%) then graceful taper-out
      const scaleEnv = progress < 0.16 ? 0.55 + (progress / 0.16) * 0.45 : 1 - (progress - 0.16) / 0.84;
      p.size = Math.max(0.5, p.maxSize * scaleEnv);
      activeCount++;
    }
    return activeCount;
  }

  function clear() {
    for (let i = 0; i < capacity; i++) {
      particles[i].active = false;
    }
  }

  return {
    capacity,
    particles,
    spawn,
    step,
    clear,
  };
}

function drawCompassStar(ctx, p) {
  const progress = p.life / p.maxLife;
  const fade = Math.pow(1 - progress, 1.55);
  const twinkle = 0.82 + 0.18 * Math.sin(p.twinklePhase + p.life * 0.45);
  const alpha = Math.max(0, Math.min(1, fade * twinkle * 0.92));
  if (alpha <= 0.01) return;

  const r = p.size * 0.5;
  const [cr, cg, cb] = p.rgb;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);

  ctx.beginPath();
  if (p.shape === 'star4') {
    // Sleek 4-pointed concave compass-rose star (✦)
    const ctrl = r * 0.22;
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(ctrl, -ctrl, r, 0);
    ctx.quadraticCurveTo(ctrl, ctrl, 0, r);
    ctx.quadraticCurveTo(-ctrl, ctrl, -r, 0);
    ctx.quadraticCurveTo(-ctrl, -ctrl, 0, -r);
  } else {
    // Delicate miniature cartographic diamond (◇)
    const rx = r * 0.72;
    ctx.moveTo(0, -rx);
    ctx.lineTo(rx * 0.78, 0);
    ctx.lineTo(0, rx);
    ctx.lineTo(-rx * 0.78, 0);
  }
  ctx.closePath();

  // Subtle white halo stroke so starlets gleam cleanly over both light studio clay and dark satellite tiles
  ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.78).toFixed(3)})`;
  ctx.lineWidth = 1.15;
  ctx.stroke();

  ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
  ctx.fill();

  // Crisp studio highlight pinpoint at center for star4
  if (p.shape === 'star4' && r > 2.6) {
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.7, r * 0.19), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.92).toFixed(3)})`;
    ctx.fill();
  }

  ctx.restore();
}

export function createMapCursorController({ stageEl, canvasEl, initialTrailEnabled = true }) {
  const ctx = canvasEl?.getContext('2d') || null;
  const pool = createStarPool(72);

  const reducedMotionQuery =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  const coarsePointerQuery =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(pointer: coarse)')
      : null;

  let engineState = 'explore'; // 'explore' | 'inspect' | 'pick_coord'
  let isDragging = false;
  let trailEnabled = Boolean(initialTrailEnabled);
  let isActive = false;
  let currentTone = 'default';
  let rafId = null;
  let lastFrameTs = 0;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let lastSpawnX = -9999;
  let lastSpawnY = -9999;
  const MIN_DIST_SQ = 15 * 15;

  function canAnimateTrail() {
    if (!ctx || !trailEnabled || !isActive) return false;
    if (reducedMotionQuery?.matches) return false;
    if (coarsePointerQuery?.matches) return false;
    return true;
  }

  function applyCursorAttr() {
    if (!stageEl) return;
    const effective =
      engineState === 'pick_coord'
        ? 'pick_coord'
        : isDragging
        ? 'panning'
        : engineState;
    if (stageEl.dataset.mapCursor !== effective) {
      stageEl.dataset.mapCursor = effective;
    }
  }

  function resize() {
    if (!canvasEl || !stageEl || !ctx) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = rect.width;
    height = rect.height;
    canvasEl.width = Math.round(width * dpr);
    canvasEl.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function stopLoop() {
    if (rafId != null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrameTs = 0;
  }

  function clearCanvas() {
    if (ctx && width > 0 && height > 0) {
      ctx.clearRect(0, 0, width, height);
    }
  }

  function ensureLoopRunning() {
    if (rafId != null || !canAnimateTrail()) return;
    lastFrameTs = performance.now();
    const tick = (now) => {
      if (!canAnimateTrail()) {
        pool.clear();
        clearCanvas();
        stopLoop();
        return;
      }

      const dtMs = Math.min(40, Math.max(4, now - lastFrameTs));
      lastFrameTs = now;
      const dtScale = dtMs / 16.6667;

      const activeCount = pool.step(dtScale);
      clearCanvas();

      if (activeCount > 0) {
        for (let i = 0; i < pool.capacity; i++) {
          const p = pool.particles[i];
          if (p.active) drawCompassStar(ctx, p);
        }
        rafId = requestAnimationFrame(tick);
      } else {
        // Idle Auto-Sleep: 0% CPU/GPU when all stars have faded out
        stopLoop();
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  function isTargetOnMapCanvas(target) {
    if (!target || typeof target.closest !== 'function') return false;
    if (!target.closest('.engine-canvas-slot')) return false;
    if (
      target.closest(
        '.ol-popup, .ol-control, .hud-cluster-topleft, .hud-cluster-topright, .hud-cluster-bottomleft, .hud-cluster-bottomright, .hud-dock-bottom, .inspection-drawer'
      )
    ) {
      return false;
    }
    return true;
  }

  function onPointerMove(e) {
    if (e.pointerType === 'touch') return;
    if (!stageEl || !isActive) return;

    if (!isTargetOnMapCanvas(e.target)) {
      lastSpawnX = -9999;
      lastSpawnY = -9999;
      return;
    }

    if (!canAnimateTrail()) return;
    if (width === 0) resize();

    const rect = stageEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const dx = x - lastSpawnX;
    const dy = y - lastSpawnY;
    if (dx * dx + dy * dy >= MIN_DIST_SQ) {
      pool.spawn(x, y, currentTone);
      if (Math.random() < 0.38) {
        pool.spawn(x, y, currentTone);
      }
      lastSpawnX = x;
      lastSpawnY = y;
      ensureLoopRunning();
    }
  }

  function onPointerDown(e) {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    if (!isTargetOnMapCanvas(e.target)) return;

    isDragging = true;
    applyCursorAttr();

    // Subtle 5-star compass shimmer burst at click coordinates
    if (canAnimateTrail() && stageEl) {
      if (width === 0) resize();
      const rect = stageEl.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const count = 5;
      const baseAng = Math.random() * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        pool.spawn(x, y, currentTone, {
          burst: true,
          angle: baseAng + (i * Math.PI * 2) / count + (Math.random() - 0.5) * 0.35,
        });
      }
      ensureLoopRunning();
    }
  }

  function onPointerUp() {
    if (!isDragging) return;
    isDragging = false;
    applyCursorAttr();
  }

  function onPointerLeave() {
    lastSpawnX = -9999;
    lastSpawnY = -9999;
    if (isDragging) {
      isDragging = false;
      applyCursorAttr();
    }
  }

  stageEl?.addEventListener('pointermove', onPointerMove, { passive: true });
  stageEl?.addEventListener('pointerdown', onPointerDown, { passive: true });
  stageEl?.addEventListener('pointerleave', onPointerLeave, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', onPointerUp, { passive: true });

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined' && stageEl) {
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(stageEl);
  }
  window.addEventListener('resize', resize, { passive: true });

  applyCursorAttr();
  resize();

  return {
    setCursorState(nextState) {
      const valid = ['explore', 'inspect', 'pick_coord'].includes(nextState) ? nextState : 'explore';
      engineState = valid;
      applyCursorAttr();
    },

    setTrailTone(tone) {
      currentTone = TONE_PALETTES[tone] ? tone : 'default';
    },

    setTrailEnabled(enabled) {
      trailEnabled = Boolean(enabled);
      if (!trailEnabled) {
        pool.clear();
        clearCanvas();
        stopLoop();
      }
    },

    setActive(active) {
      isActive = Boolean(active);
      if (isActive) {
        resize();
      } else {
        isDragging = false;
        applyCursorAttr();
        pool.clear();
        clearCanvas();
        stopLoop();
      }
    },

    dispose() {
      stopLoop();
      pool.clear();
      stageEl?.removeEventListener('pointermove', onPointerMove);
      stageEl?.removeEventListener('pointerdown', onPointerDown);
      stageEl?.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('resize', resize);
      resizeObserver?.disconnect();
    },
  };
}
