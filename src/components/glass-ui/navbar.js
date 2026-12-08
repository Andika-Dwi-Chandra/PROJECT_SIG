import { getThermalColor } from '../../design-system/cartography.js';
import { escapeHtml } from '../../utils/html.js';

const NAV_TABS = [
  { id: 'home', label: 'Profil & Metodologi', shortLabel: 'Profil' },
  { id: 'map', label: 'Peta Interaktif', shortLabel: 'Peta' },
  { id: 'analysis', label: 'Analisis & Keputusan', shortLabel: 'Analisis' },
  { id: 'admin', label: 'Admin & Database', shortLabel: 'Admin' },
];

function getZoneBadgeClass(zona) {
  const s = String(zona || '');
  if (s.includes('Tinggi')) return 'is-hot';
  if (s.includes('Sedang')) return 'is-warm';
  if (s.includes('Sejuk')) return 'is-cool';
  return 'is-neutral';
}

export function mountFloatingNavbar(hostEl, { onNavigate, onSelectKelurahan, onClearKelurahan }) {
  hostEl.innerHTML = `
    <header class="floating-navbar" role="banner">
      <a href="#home" class="brand-btn" data-nav="home" aria-label="Beranda Atlas Mikroiklim Pekanbaru">
        <div class="brand-emblem" aria-hidden="true">
          <svg viewBox="0 0 28 28" width="22" height="22" fill="none">
            <polygon points="14,3 24,8.5 14,14 4,8.5" fill="#38BDF8" fill-opacity="0.35" stroke="#0284C7" stroke-width="1.6" stroke-linejoin="round"/>
            <polygon points="4,8.5 14,14 14,24.5 4,19" fill="#10B981" fill-opacity="0.28" stroke="#0369A1" stroke-width="1.5" stroke-linejoin="round"/>
            <polygon points="24,8.5 14,14 14,24.5 24,19" fill="#F97316" fill-opacity="0.28" stroke="#0284C7" stroke-width="1.5" stroke-linejoin="round"/>
            <circle cx="14" cy="8.5" r="2.1" fill="#EF4444" stroke="#FFFFFF" stroke-width="1"/>
          </svg>
        </div>
        <div style="min-width:0;">
          <span class="brand-title">Atlas Mikroiklim Pekanbaru</span>
          <span class="brand-sub">SIG Kelompok 8 · Politeknik Caltex Riau</span>
        </div>
      </a>

      <nav class="nav-segmented" aria-label="Navigasi Utama">
        <span class="nav-sliding-pill" id="nav-sliding-pill" aria-hidden="true"></span>
        ${NAV_TABS.map(
          (tab, idx) => `
          <a
            href="#${tab.id}"
            class="nav-tab ${idx === 0 ? 'is-active' : ''}"
            data-nav="${tab.id}"
            id="nav-tab-${tab.id}"
            aria-label="${tab.label}"
            ${idx === 0 ? 'aria-current="page"' : ''}
          >
            <span class="nav-label-full" aria-hidden="true">${tab.label}</span>
            <span class="nav-label-short" aria-hidden="true">${tab.shortLabel}</span>
          </a>
        `
        ).join('')}
      </nav>

      <div class="nav-kel-search" id="nav-kel-search">
        <div class="nav-kel-search-box">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style="color:var(--accent-deep);flex-shrink:0;" aria-hidden="true">
            <circle cx="7.2" cy="7.2" r="5" stroke="currentColor" stroke-width="1.6"/>
            <path d="M11 11l3 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
          </svg>
          <input
            type="search"
            id="kel-search-input"
            name="kelurahan_search"
            class="kel-search-input"
            placeholder="Cari kelurahan…"
            autocomplete="off"
            spellcheck="false"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded="false"
            aria-controls="kel-search-dropdown"
            aria-label="Cari berdasarkan nama kelurahan"
          />
          <button type="button" id="kel-search-clear" class="kel-search-clear" title="Bersihkan pencarian" aria-label="Bersihkan pencarian kelurahan" style="display:none;">×</button>
        </div>
        <div id="kel-search-dropdown" class="glass-surface-strong nav-kel-dropdown" role="listbox" aria-label="Hasil pencarian kelurahan"></div>
      </div>
    </header>
  `;

  const segmentedEl = hostEl.querySelector('.nav-segmented');
  const pillEl = hostEl.querySelector('#nav-sliding-pill');
  const tabLinks = Array.from(hostEl.querySelectorAll('.nav-tab'));
  const searchWrapEl = hostEl.querySelector('#nav-kel-search');
  const searchInputEl = hostEl.querySelector('#kel-search-input');
  const searchClearEl = hostEl.querySelector('#kel-search-clear');
  const searchDropdownEl = hostEl.querySelector('#kel-search-dropdown');

  let kelurahanOptions = [];
  let surveyedCount = 14;
  let activeOptionIndex = -1;

  function repositionSlidingPill() {
    const activeBtn = hostEl.querySelector('.nav-tab.is-active');
    if (!activeBtn || !pillEl || !segmentedEl) return;
    const x = activeBtn.offsetLeft;
    const w = activeBtn.offsetWidth;
    pillEl.style.width = `${w}px`;
    pillEl.style.transform = `translateX(${x}px)`;
  }

  function setDropdownOpen(isOpen) {
    searchDropdownEl.classList.toggle('is-open', isOpen);
    searchInputEl?.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    if (!isOpen) {
      activeOptionIndex = -1;
      searchInputEl?.removeAttribute('aria-activedescendant');
    }
  }

  function highlightOption(nextIdx) {
    const items = Array.from(searchDropdownEl.querySelectorAll('[data-search-kel]'));
    if (items.length === 0) return;
    activeOptionIndex = ((nextIdx % items.length) + items.length) % items.length;
    items.forEach((btn, idx) => {
      const isAct = idx === activeOptionIndex;
      btn.classList.toggle('is-focused', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      if (isAct) {
        searchInputEl?.setAttribute('aria-activedescendant', btn.id);
        btn.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function renderSearchDropdown(queryText) {
    const q = (queryText || '').trim().toLowerCase();
    const matches = kelurahanOptions
      .filter((o) => {
        if (!q) return o.hasSurvey;
        return o.name.toLowerCase().includes(q) || (o.kecamatan || '').toLowerCase().includes(q);
      })
      .slice(0, 12);

    activeOptionIndex = -1;
    searchInputEl?.removeAttribute('aria-activedescendant');

    if (matches.length === 0) {
      searchDropdownEl.innerHTML = `<div role="status" style="padding:10px 12px;font-size:12.5px;color:var(--ink-muted);">Tidak ditemukan kelurahan untuk “${escapeHtml(queryText)}”.</div>`;
      setDropdownOpen(true);
      return;
    }

    searchDropdownEl.innerHTML = `
      <div role="presentation" style="padding:6px 12px 4px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--ink-muted);border-bottom:1px solid var(--border-hairline);">
        ${q ? `Hasil Pencarian (${matches.length})` : `${surveyedCount} Kelurahan Tersurvei — Klik untuk Zoom & Info Jalan`}
      </div>
      ${matches
        .map((opt, idx) => {
          const zCls = getZoneBadgeClass(opt.zona_panas);
          const rightInfo = opt.hasSurvey
            ? `<span class="mono" style="font-weight:700;color:${getThermalColor(opt.suhu_avg)};font-size:12px;">${Number(opt.suhu_avg).toFixed(1)}°C</span>
               <span class="count-pill">${opt.pointCount} jalan</span>`
            : `<span class="count-pill">Belum disurvei</span>`;
          return `
            <button type="button" id="kel-opt-${idx}" class="kel-search-item" data-search-kel="${escapeHtml(opt.name)}" role="option" aria-selected="false">
              <div style="text-align:left;min-width:0;">
                <div style="font-weight:700;font-size:13px;color:var(--ink-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(opt.name)}</div>
                <div style="font-size:11.5px;color:var(--ink-muted);display:flex;align-items:center;gap:6px;">
                  <span>${escapeHtml(opt.kecamatan)}</span>
                  ${opt.hasSurvey ? `<span class="zone-pill ${zCls}" style="padding:1px 6px;font-size:10.5px;">${escapeHtml(opt.zona_panas.replace('Zona ', ''))}</span>` : ''}
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                ${rightInfo}
              </div>
            </button>
          `;
        })
        .join('')}
    `;
    setDropdownOpen(true);

    searchDropdownEl.querySelectorAll('[data-search-kel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectKelurahan(btn.dataset.searchKel);
      });
    });
  }

  function selectKelurahan(kelName) {
    if (!kelName) return;
    if (searchInputEl) searchInputEl.value = kelName;
    if (searchClearEl) searchClearEl.style.display = 'grid';
    setDropdownOpen(false);
    onSelectKelurahan?.(kelName);
  }

  searchInputEl?.addEventListener('focus', () => {
    renderSearchDropdown(searchInputEl.value);
  });

  searchInputEl?.addEventListener('input', () => {
    const val = searchInputEl.value;
    if (searchClearEl) searchClearEl.style.display = val ? 'grid' : 'none';
    renderSearchDropdown(val);
  });

  searchInputEl?.addEventListener('keydown', (e) => {
    const isOpen = searchDropdownEl.classList.contains('is-open');
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) renderSearchDropdown(searchInputEl.value);
      highlightOption(activeOptionIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) renderSearchDropdown(searchInputEl.value);
      highlightOption(activeOptionIndex <= 0 ? -1 : activeOptionIndex - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const items = searchDropdownEl.querySelectorAll('[data-search-kel]');
      const target = activeOptionIndex >= 0 ? items[activeOptionIndex] : items[0];
      if (target) {
        selectKelurahan(target.dataset.searchKel);
      }
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
      searchInputEl.blur();
    }
  });

  searchClearEl?.addEventListener('click', () => {
    if (searchInputEl) searchInputEl.value = '';
    searchClearEl.style.display = 'none';
    setDropdownOpen(false);
    onClearKelurahan?.();
  });

  document.addEventListener('pointerdown', (e) => {
    if (searchWrapEl && !searchWrapEl.contains(e.target)) {
      setDropdownOpen(false);
    }
  });

  hostEl.querySelectorAll('[data-nav]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      setDropdownOpen(false);
      onNavigate?.(link.dataset.nav);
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
      tabLinks.forEach((link) => {
        const isAct = link.dataset.nav === viewName;
        link.classList.toggle('is-active', isAct);
        if (isAct) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
      requestAnimationFrame(repositionSlidingPill);
    },

    updateDatasets(datasets) {
      kelurahanOptions = datasets?.summary?.kelurahanOptions || [];
      surveyedCount = datasets?.summary?.kelurahanCount ?? 14;
    },

    setSearchValue(kelName) {
      const val = kelName || '';
      if (searchInputEl) searchInputEl.value = val;
      if (searchClearEl) searchClearEl.style.display = val ? 'grid' : 'none';
    },
  };
}
