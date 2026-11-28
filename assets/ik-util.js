/* Interaction Kit: shared helpers (plain-JS port of components/src/util.js). Defines window.IK. */
(() => {
  const IK = (window.IK = window.IK || {});

  /** Join class names, skipping falsy values. */
  IK.cx = (...names) => names.filter(Boolean).join(' ');

  const reducedQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  /** True when the visitor asked the OS for reduced motion. */
  IK.reducedMotion = () => Boolean(reducedQuery && reducedQuery.matches);

  /** Rupees by default, Indian digit grouping (1,24,580). */
  IK.formatMoney = (amount, { currency = 'INR', locale = 'en-IN', decimals = 0 } = {}) => {
    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(amount);
    } catch (e) {
      return '₹' + Math.round(amount).toLocaleString();
    }
  };

  /** A short horizontal shake through the Web Animations API (skipped for reduced motion). */
  IK.shake = (el) => {
    if (!el || IK.reducedMotion() || !el.animate) return;
    el.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-6px)' },
        { transform: 'translateX(5px)' },
        { transform: 'translateX(-3px)' },
        { transform: 'translateX(2px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
  };

  /** Escape text for safe use inside innerHTML. */
  IK.escape = (text) =>
    String(text).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
})();
