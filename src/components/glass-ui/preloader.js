const PRELOADER_STAGES = [
  { pct: 24, text: 'Menghubungkan Supabase PostGIS…' },
  { pct: 54, text: 'Membangun Geometri Kelurahan Pekanbaru…' },
  { pct: 82, text: 'Memetakan Titik Survei Mikroiklim…' },
  { pct: 100, text: 'Menyiapkan Pencahayaan Studio 3D…' },
];

export function createNarrativePreloader() {
  const existing = document.getElementById('narrative-preloader');
  const root = existing || document.createElement('div');
  root.id = 'narrative-preloader';
  root.className = 'narrative-preloader';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');

  root.innerHTML = `
    <div class="preloader-card">
      <div class="preloader-prism-wrap" aria-hidden="true">
        <svg class="preloader-prism" viewBox="0 0 64 64" fill="none">
          <polygon points="32,6 56,19 32,32 8,19" fill="#38BDF8" fill-opacity="0.28" stroke="#0284C7" stroke-width="2" stroke-linejoin="round"/>
          <polygon points="8,19 32,32 32,57 8,44" fill="#10B981" fill-opacity="0.22" stroke="#0369A1" stroke-width="2" stroke-linejoin="round"/>
          <polygon points="56,19 32,32 32,57 56,44" fill="#F97316" fill-opacity="0.22" stroke="#0284C7" stroke-width="2" stroke-linejoin="round"/>
          <circle cx="32" cy="19" r="3.5" fill="#EF4444" stroke="#FFFFFF" stroke-width="1.5"/>
        </svg>
      </div>
      <div>
        <div class="preloader-brand">Atlas Mikroiklim Pekanbaru</div>
        <div class="preloader-sub">WebGIS 3D Diorama &amp; OpenLayers 10 · SIG Kelompok 8 PCR</div>
      </div>
      <div class="preloader-track">
        <div class="preloader-fill" id="preloader-fill"></div>
      </div>
      <div class="preloader-stage-text" id="preloader-stage-text">${PRELOADER_STAGES[0].text}</div>
    </div>
  `;

  if (!existing) {
    document.body.prepend(root);
  }

  const fillEl = root.querySelector('#preloader-fill');
  const textEl = root.querySelector('#preloader-stage-text');
  let dismissed = false;

  const setStage = (stageIndex, customText = null) => {
    if (dismissed) return;
    const item = PRELOADER_STAGES[Math.min(stageIndex, PRELOADER_STAGES.length - 1)] || PRELOADER_STAGES[0];
    if (fillEl) fillEl.style.transform = `scaleX(${(item.pct / 100).toFixed(2)})`;
    if (textEl) textEl.textContent = customText || item.text;
  };

  const finish = () => {
    if (dismissed) return;
    dismissed = true;
    setStage(3);
    if (fillEl) fillEl.style.transform = 'scaleX(1)';
    requestAnimationFrame(() => {
      root.classList.add('is-done');
      setTimeout(() => {
        root.remove();
      }, 480);
    });
  };

  // Hard ceiling: never block users for more than 1.4s even if slow network
  const maxCapTimer = setTimeout(finish, 1400);

  return {
    setStage,
    finish() {
      clearTimeout(maxCapTimer);
      finish();
    },
  };
}
