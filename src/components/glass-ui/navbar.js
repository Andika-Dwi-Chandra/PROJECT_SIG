const NAV_TABS = [
  { id: 'home', label: 'Profil & Metodologi' },
  { id: 'map', label: 'Peta Interaktif' },
  { id: 'analysis', label: 'Analisis & Keputusan' },
  { id: 'admin', label: 'Admin & Database' },
];

export function mountFloatingNavbar(hostEl, { onNavigate }) {
  hostEl.innerHTML = `
    <header class="floating-navbar" role="banner">
      <button type="button" class="brand-btn" data-nav="home" aria-label="Beranda Atlas Mikroiklim Pekanbaru">
        <div class="brand-emblem" aria-hidden="true">
          <svg viewBox="0 0 28 28" width="22" height="22" fill="none">
            <polygon points="14,3 24,8.5 14,14 4,8.5" fill="#38BDF8" fill-opacity="0.35" stroke="#0284C7" stroke-width="1.6" stroke-linejoin="round"/>
            <polygon points="4,8.5 14,14 14,24.5 4,19" fill="#10B981" fill-opacity="0.28" stroke="#0369A1" stroke-width="1.5" stroke-linejoin="round"/>
            <polygon points="24,8.5 14,14 14,24.5 24,19" fill="#F97316" fill-opacity="0.28" stroke="#0284C7" stroke-width="1.5" stroke-linejoin="round"/>
            <circle cx="14" cy="8.5" r="2.1" fill="#EF4444" stroke="#FFFFFF" stroke-width="1"/>
          </svg>
        </div>
        <div>
          <span class="brand-title">Atlas Mikroiklim Pekanbaru</span>
          <span class="brand-sub">SIG Kelompok 8 · Politeknik Caltex Riau</span>
        </div>
      </button>

      <nav class="nav-segmented" aria-label="Navigasi Utama">
        <span class="nav-sliding-pill" id="nav-sliding-pill" aria-hidden="true"></span>
        ${NAV_TABS.map(
          (tab, idx) => `
          <button
            type="button"
            class="nav-tab ${idx === 0 ? 'is-active' : ''}"
            data-nav="${tab.id}"
            id="nav-tab-${tab.id}"
          >
            ${tab.label}
          </button>
        `
        ).join('')}
      </nav>

      <div class="telemetry-chip" id="global-telemetry-chip" title="Status Koneksi Spasial & CRS Aktif">
        <span class="live-pulse-dot" id="global-live-dot"></span>
        <span id="global-status-pill">WGS 84 · 30 Titik · 14 Kel.</span>
      </div>
    </header>
  `;

  const segmentedEl = hostEl.querySelector('.nav-segmented');
  const pillEl = hostEl.querySelector('#nav-sliding-pill');
  const tabButtons = Array.from(hostEl.querySelectorAll('.nav-tab'));
  const statusPillEl = hostEl.querySelector('#global-status-pill');
  const liveDotEl = hostEl.querySelector('#global-live-dot');

  function repositionSlidingPill() {
    const activeBtn = hostEl.querySelector('.nav-tab.is-active');
    if (!activeBtn || !pillEl || !segmentedEl) return;
    const x = activeBtn.offsetLeft;
    const w = activeBtn.offsetWidth;
    pillEl.style.width = `${w}px`;
    pillEl.style.transform = `translateX(${x}px)`;
  }

  hostEl.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onNavigate?.(btn.dataset.nav);
    });
  });

  if (typeof ResizeObserver !== 'undefined' && segmentedEl) {
    const ro = new ResizeObserver(() => repositionSlidingPill());
    ro.observe(segmentedEl);
  }
  window.addEventListener('resize', repositionSlidingPill);
  requestAnimationFrame(repositionSlidingPill);

  return {
    setActive(viewName) {
      tabButtons.forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.nav === viewName);
      });
      requestAnimationFrame(repositionSlidingPill);
    },

    updateTelemetry(datasets) {
      if (!statusPillEl || !datasets?.summary) return;
      const ptCount = datasets.summary.pointCount ?? 30;
      const kelSurveyCount = datasets.summary.kelurahanCount ?? 14;
      const isLive = datasets.dataSource === 'supabase';
      if (liveDotEl) {
        liveDotEl.classList.toggle('is-fallback', !isLive);
      }
      statusPillEl.textContent = `WGS 84 · ${ptCount} Titik · ${kelSurveyCount} Kel.`;
    },
  };
}
