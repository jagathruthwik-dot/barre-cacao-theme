/*
  Interaction Kit: QuantityStepper (plain-JS port of components/src/QuantityStepper.jsx).
  The count rolls; pushing past min or max nudges instead of failing silently, and past max it says why.

  Markup comes from snippets/bc-buy-form.liquid ([data-ik-qty] with a hidden quantity input).
  Every change fires "ik:qty-change" on the stepper with { value }.
  setNote(html) keeps a line under the count; the "Up to 10 at a time" message (or data-max-hint,
  "Only 4 left", when stock is the limit) borrows that line for a moment, then the note comes back.
*/
(() => {
  const IK = (window.IK = window.IK || {});

  IK.quantityStepper = (root) => {
    if (root._ik) return root._ik;
    const input = root.querySelector('input[name="quantity"]');
    const valEl = root.querySelector('.ik-qty-val');
    const hint = root.querySelector('.ik-qty-hint');
    const [minus, plus] = root.querySelectorAll('.ik-qty-btn');
    const min = Number(root.dataset.min) || 1;
    const max = Number(root.dataset.max) || 10;
    let qty = Math.min(max, Math.max(min, parseInt(input.value, 10) || min));
    const roll = IK.rollingNumber(valEl, { value: qty, animateOnMount: false, live: true });
    const WARNING_MS = 2400;
    let note = '';
    let warning = 0;

    const showNote = () => {
      clearTimeout(warning);
      warning = 0;
      if (hint.innerHTML !== note) hint.innerHTML = note;
    };

    const sync = () => {
      input.value = qty;
      const mark = (button, off) => (off ? button.setAttribute('aria-disabled', 'true') : button.removeAttribute('aria-disabled'));
      mark(minus, qty <= min);
      mark(plus, qty >= max);
    };

    const step = (delta) => {
      const next = qty + delta;
      if (next < min || next > max) {
        IK.shake(valEl);
        showNote();
        if (next > max) {
          hint.textContent = root.dataset.maxHint || `Up to ${max} at a time`;
          if (note) warning = setTimeout(showNote, WARNING_MS);
        }
        if (IK.sound) IK.sound.play('error');
        return;
      }
      showNote();
      qty = next;
      roll.set(qty);
      sync();
      if (IK.sound) IK.sound.play('tick');
      root.dispatchEvent(new CustomEvent('ik:qty-change', { bubbles: true, detail: { value: qty } }));
    };

    minus.addEventListener('click', () => step(-1));
    plus.addEventListener('click', () => step(1));
    sync();
    root._ik = {
      get value() {
        return qty;
      },
      setNote(html) {
        // Read back what the browser makes of it, so the comparison in showNote() is like for like.
        const probe = document.createElement('span');
        probe.innerHTML = html;
        if (probe.innerHTML === note) return;
        note = probe.innerHTML;
        if (!warning) showNote();
      },
    };
    return root._ik;
  };
})();
