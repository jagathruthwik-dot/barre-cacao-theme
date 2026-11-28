/*
  Interaction Kit: FreeShippingMeter (plain-JS port of components/src/FreeShippingMeter.jsx).
  "Add ₹249 more for free delivery" with a bar that fills as the cart grows. The remaining
  amount rolls; crossing the line sweeps a shine and swaps to a tick.

  The cart drawer is re-rendered by Shopify on every change, so the meter remembers the last
  subtotal it showed and animates from there each time it is drawn again.
  Markup: <div data-ik-ship data-subtotal="498" data-threshold="747"></div>
*/
(() => {
  const IK = (window.IK = window.IK || {});
  let lastSubtotal = null;

  IK.freeShippingMeter = (el, { unlockedLabel = 'Free delivery unlocked' } = {}) => {
    if (el._ik) return el._ik;
    const subtotal = Number(el.dataset.subtotal) || 0;
    const threshold = Number(el.dataset.threshold) || 0;
    const from = lastSubtotal === null ? subtotal : lastSubtotal;

    el.classList.add('ik-ship');
    el.innerHTML = `
      <p class="ik-ship-msg" aria-live="polite"></p>
      <div class="ik-ship-track" role="progressbar" aria-label="Progress to free delivery" aria-valuemin="0" aria-valuemax="${threshold}">
        <span class="ik-ship-fill"></span>
      </div>`;
    const msg = el.querySelector('.ik-ship-msg');
    const track = el.querySelector('.ik-ship-track');
    const fill = el.querySelector('.ik-ship-fill');
    let roll = null;

    const draw = (value, wasDone) => {
      const ratio = threshold > 0 ? Math.max(0, Math.min(1, value / threshold)) : 1;
      const left = Math.max(0, threshold - value);
      const done = left <= 0;
      el.classList.toggle('is-done', done);
      fill.style.width = `${ratio * 100}%`;
      track.setAttribute('aria-valuenow', Math.min(value, threshold));
      track.setAttribute('aria-valuetext', done ? unlockedLabel : `${IK.formatMoney(left)} to go`);
      if (done) {
        roll = null;
        msg.innerHTML = `<span class="ik-ship-tick" aria-hidden="true">${IK.icons.check()}</span><span>${IK.escape(unlockedLabel)}</span>`;
        if (!wasDone) {
          const shine = document.createElement('span');
          shine.className = 'ik-ship-shine';
          shine.setAttribute('aria-hidden', 'true');
          track.append(shine);
          if (IK.sound) IK.sound.play('paid');
        }
      } else if (roll) {
        roll.set(left);
      } else {
        msg.innerHTML = '<span>Add</span><span class="ik-ship-left"></span><span>more for free delivery</span>';
        roll = IK.rollingNumber(msg.querySelector('.ik-ship-left'), {
          value: left,
          format: { style: 'currency', currency: 'INR', maximumFractionDigits: 0 },
          animateOnMount: false,
        });
      }
      return done;
    };

    // Paint where the shopper last saw it, then move to the new subtotal.
    const startedDone = draw(from, true);
    if (from !== subtotal) requestAnimationFrame(() => requestAnimationFrame(() => draw(subtotal, startedDone)));
    lastSubtotal = subtotal;
    el._ik = true;
    return el._ik;
  };

  /** Tell the meter what the shopper last saw (e.g. 0 for an empty bag) so its first draw animates from there. */
  IK.freeShippingMeter.seed = (subtotal) => {
    if (lastSubtotal === null) lastSubtotal = subtotal;
  };
})();
