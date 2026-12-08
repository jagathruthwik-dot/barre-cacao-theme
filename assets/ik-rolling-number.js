/*
  Interaction Kit: RollingNumber (plain-JS port of components/src/RollingNumber.jsx).
  A number whose digits roll like an odometer when it changes.

  IK.rollingNumber(el, { value, format, prefix, suffix, live, animateOnMount })
  returns { set(value) }. `format` is Intl.NumberFormat options or a function.
*/
(() => {
  const IK = (window.IK = window.IK || {});
  const DIGITS = '0123456789'.split('');

  const formatValue = (value, format, locale) => {
    if (typeof format === 'function') return format(value);
    try {
      return new Intl.NumberFormat(locale, format || {}).format(value);
    } catch (e) {
      return String(value);
    }
  };

  IK.rollingNumber = (el, { value = 0, format, locale = 'en-IN', prefix = '', suffix = '', live = false, animateOnMount = true } = {}) => {
    el.classList.add('ik-roll');
    el.innerHTML = '';
    const sr = document.createElement('span');
    sr.className = 'ik-sr';
    if (live) sr.setAttribute('aria-live', 'polite');
    const vis = document.createElement('span');
    vis.className = 'ik-roll-vis';
    vis.setAttribute('aria-hidden', 'true');
    el.append(sr, vis);

    // Columns are keyed from the right, so a new leading digit slides in without re-rolling the rest.
    let cells = new Map();

    const render = (next, first) => {
      const full = `${prefix}${formatValue(next, format, locale)}${suffix}`;
      sr.textContent = full;
      const chars = Array.from(full);
      const n = chars.length;
      const nextCells = new Map();
      const frag = [];
      chars.forEach((ch, i) => {
        const isDigit = /\d/.test(ch);
        const key = `${isDigit ? 'd' : 's'}${n - i}`;
        let cell = cells.get(key);
        if (!cell) {
          cell = document.createElement('span');
          if (isDigit) {
            cell.className = 'ik-roll-col';
            const strip = document.createElement('span');
            strip.className = 'ik-roll-strip';
            strip.innerHTML = DIGITS.map((d) => `<span>${d}</span>`).join('');
            // A new column starts at 0 (or its own digit on first paint) and rolls to its digit.
            strip.style.setProperty('--d', first && !animateOnMount ? ch : 0);
            // At rest only the shown digit is drawn; the others come back while it rolls.
            strip.addEventListener('transitionend', () => strip.classList.add('is-rest'));
            cell.append(strip);
          } else {
            cell.className = 'ik-roll-sym';
          }
        }
        if (isDigit) {
          const strip = cell.firstChild;
          Array.from(strip.children).forEach((s, k) => s.classList.toggle('is-on', String(k) === ch));
          if (strip.style.getPropertyValue('--d').trim() === ch) {
            strip.classList.add('is-rest');
          } else {
            strip.classList.remove('is-rest');
            requestAnimationFrame(() => strip.style.setProperty('--d', ch));
            clearTimeout(strip.restTimer);
            strip.restTimer = setTimeout(() => strip.classList.add('is-rest'), 1500);
          }
        } else {
          // A plain space inside an inline-block collapses to nothing; keep it visible.
          cell.textContent = ch === ' ' ? '\u00a0' : ch;
        }
        nextCells.set(key, cell);
        frag.push(cell);
      });
      vis.replaceChildren(...frag);
      cells = nextCells;
    };

    let current = value;
    render(current, true);
    return {
      get value() {
        return current;
      },
      set(next) {
        if (next === current) return;
        current = next;
        render(next, false);
      },
    };
  };
})();
