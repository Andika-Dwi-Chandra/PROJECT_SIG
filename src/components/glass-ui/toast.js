import { escapeHtml } from '../../utils/html.js';

let stackEl = null;

function ensureStack() {
  if (stackEl && document.body.contains(stackEl)) return stackEl;
  stackEl = document.getElementById('toast-stack');
  if (!stackEl) {
    stackEl = document.createElement('div');
    stackEl.id = 'toast-stack';
    stackEl.className = 'toast-stack';
    stackEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(stackEl);
  }
  return stackEl;
}

export function showToast(message, type = 'info', durationMs = 3600) {
  const host = ensureStack();
  const item = document.createElement('div');
  item.className = `toast-item is-${type}`;
  item.setAttribute('role', type === 'error' ? 'alert' : 'status');
  item.innerHTML = `
    <span class="toast-dot" aria-hidden="true"></span>
    <span class="toast-msg">${escapeHtml(message)}</span>
  `;
  host.appendChild(item);

  let timer = null;
  const dismiss = () => {
    item.classList.add('is-leaving');
    setTimeout(() => item.remove(), 260);
  };
  const schedule = () => {
    timer = setTimeout(dismiss, durationMs);
  };
  item.addEventListener('pointerenter', () => {
    if (timer) clearTimeout(timer);
  });
  item.addEventListener('pointerleave', schedule);
  schedule();
}
