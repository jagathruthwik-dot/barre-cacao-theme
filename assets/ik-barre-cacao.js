/*
  Interaction Kit wiring for Barre Cacao. Connects the kit components to the theme:
  - QuantityStepper and AddToCartButton inside kit buy forms (snippets/bc-buy-form.liquid)
  - "Added · Hazelnut 50 g" toast (bottom centre) with View bag after every add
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

  const start = () => {
    // An empty bag at page load: the first add rolls the count and total up from zero.
    if (!document.querySelector('[data-ik-count]')) {
      last.count = 0;
      last.total = 0;
      IK.freeShippingMeter.seed(0);
    }
    enhance(document);
    // The cart drawer and bag count are swapped out by Shopify after each change.
    new MutationObserver((records) => {
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (node.nodeType === 1) enhance(node.parentElement || node);
        });
      });
    }).observe(document.body, { childList: true, subtree: true });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  document.addEventListener('shopify:section:load', (event) => enhance(event.target));
})();
