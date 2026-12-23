/*
  Interaction Kit wiring for Barre Cacao. Connects the kit components to the theme:
  - QuantityStepper and AddToCartButton inside kit buy forms (snippets/bc-buy-form.liquid)
  - "Added · Hazelnut 50 g" toast (bottom centre) with View bag after every add
  - The free-delivery line under the quantity (steppers with data-free-at)
  - FreeShippingMeter, rolling total and rolling bag count in the cart drawer and header,
    which Shopify re-renders on every change (so each remembers the last value it showed)
*/
(() => {
  const IK = window.IK;
  if (!IK) return;

  let toasts = null;
  const getToasts = () => (toasts = toasts || IK.toastStack({ placement: 'bottom-center' }));

  document.addEventListener('bc:cart-added', (event) => {
    const { title, thumb, openBag } = event.detail || {};
    getToasts().push({
      title: `Added · ${title}`,
      thumb,
      action: openBag ? { label: 'View bag', onClick: openBag } : undefined,
    });
  });

  // A number Shopify re-renders: roll from the value last shown to the new one.
  const last = {};
  const rollFromLast = (el, key, value, options) => {
    if (el.dataset.ikRolled) return;
    el.dataset.ikRolled = 'true';
    const from = key in last ? last[key] : value;
    const roll = IK.rollingNumber(el, { value: from, animateOnMount: false, ...options });
    last[key] = value;
    if (from !== value) requestAnimationFrame(() => requestAnimationFrame(() => roll.set(value)));
  };

  /*
    "2 more for free delivery" under the quantity. With an empty bag it counts the bars picked
    here. Once the bag has something in it, the line talks about the bag instead, so it never
    promises free delivery to someone who still has to press Add (or who uses Buy it now, which
    skips the bag). Prices are in paise, like Shopify's.
  */
  const bagTotal = () => Math.round((Number(document.querySelector('[data-ik-ship]')?.dataset.subtotal) || 0) * 100);
  const tick = `<span class="ik-ship-tick" aria-hidden="true">${IK.icons.check()}</span>`;

  const freeDeliveryNote = (el) => {
    const price = Number(el.dataset.price);
    const freeAt = Number(el.dataset.freeAt);
    if (!price || !freeAt) return;
    const stepper = IK.quantityStepper(el);
    const bag = bagTotal();
    const need = Math.max(0, Math.ceil((freeAt - bag) / price));
    const more = need - stepper.value;
    let note;
    if (need > (Number(el.dataset.max) || 10)) note = ''; // not enough stock to get there
    else if (!bag) note = more > 0 ? `<b>${more} more</b> for free delivery` : `${tick}<b>Free&nbsp;delivery</b>`;
    else if (!need) note = `${tick}<b>Your bag has free delivery</b>`;
    else note = more > 0 ? `<b>Add ${need}</b> to your bag for free delivery` : '<b>Add to cart</b> for free delivery';
    stepper.setNote(note);
  };
  const freeDeliveryNotes = () => document.querySelectorAll('[data-free-at]').forEach(freeDeliveryNote);
  document.addEventListener('ik:qty-change', (event) => freeDeliveryNote(event.target));

  const enhance = (scope) => {
    scope.querySelectorAll('[data-ik-qty]').forEach((el) => IK.quantityStepper(el));
    scope.querySelectorAll('.ik-atc').forEach((el) => IK.addToCartButton(el));
    scope.querySelectorAll('[data-ik-ship]').forEach((el) => IK.freeShippingMeter(el));
    scope.querySelectorAll('[data-ik-total]').forEach((el) =>
      rollFromLast(el, 'total', Number(el.dataset.ikTotal) / 100, {
        format: (n) => IK.formatMoney(n),
        suffix: el.dataset.ikSuffix || '',
      })
    );
    scope.querySelectorAll('[data-ik-count]').forEach((el) => rollFromLast(el, 'count', Number(el.dataset.ikCount)));
  };

  // An empty bag: the next add rolls the count and total, and pours the meter, up from zero.
  const startFromZero = () => {
    last.count = 0;
    last.total = 0;
    IK.freeShippingMeter.seed(0);
  };

  const start = () => {
    if (!document.querySelector('[data-ik-count]')) startFromZero();
    enhance(document);
    freeDeliveryNotes();
    let bag = bagTotal();
    // The cart drawer and bag count are swapped out by Shopify after each change.
    new MutationObserver((records) => {
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (node.nodeType === 1) enhance(node.parentElement || node);
        });
      });
      if (bagTotal() !== bag) {
        bag = bagTotal();
        if (!bag) startFromZero();
        freeDeliveryNotes();
      }
    }).observe(document.body, { childList: true, subtree: true });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  document.addEventListener('shopify:section:load', (event) => {
    enhance(event.target);
    freeDeliveryNotes();
  });
})();
