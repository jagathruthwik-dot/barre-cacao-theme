class CartRemoveButton extends HTMLElement {
  constructor() {
    super();

    this.addEventListener('click', (event) => {
      event.preventDefault();
      const cartItems = this.closest('cart-items') || this.closest('cart-drawer-items');
      cartItems.updateQuantity(this.dataset.index, 0, event);
    });
  }
}

customElements.define('cart-remove-button', CartRemoveButton);

// Quantities the shopper has changed and Shopify has not saved yet, by line key. The cart page and the bag drawer share
// them, so a change made in one list also counts when Check out is pressed in the other.
const unsavedQuantities = new Map();

// Each line waits on its own before a change is sent, or a quick change to a second line would cancel the one to the
// first. Shared as well, so that a list that has been redrawn since cannot bring back an older number.
const changeTimers = {};

// Changes that never reached Shopify because the connection dropped. They count until the bag is next drawn from Shopify,
// or an old number would come back over a bag that has been changed since.
const failedChanges = new Set();
const dropFailedChanges = () => {
  failedChanges.forEach((lineKey) => unsavedQuantities.delete(lineKey));
  failedChanges.clear();
};

// Reads the number as validateQuantity does. An empty box or a number below 0 is no change, so it is never sent.
const noteQuantity = (input) => {
  const quantity = parseInt(input.value);
  const isValid = quantity >= 0;
  failedChanges.delete(input.dataset.quantityLineKey);
  if (isValid) unsavedQuantities.set(input.dataset.quantityLineKey, quantity);
  else unsavedQuantities.delete(input.dataset.quantityLineKey);
  return isValid;
};

// Every quantity box shows what Check out charges for: the shopper's number while it is unsaved, otherwise Shopify's.
const showQuantities = () => {
  document.querySelectorAll('[data-quantity-line-key]').forEach((input) => {
    if (input === document.activeElement) return; // may be typing in it
    input.value = unsavedQuantities.get(input.dataset.quantityLineKey) ?? input.getAttribute('value');
  });
};

// Changes and redraws of the lists wait for each other. Shopify can lose one of two changes sent at the same moment, and
// an answer that arrives late would draw old numbers over newer ones.
let lastCartRequest = Promise.resolve();

// Check out posts every box of its own list, and Shopify saves those numbers first. A list can be out of date (the bag
// was changed in another tab, or the browser put old numbers back), so send only the changes that are not saved yet.
document.addEventListener('formdata', ({ formData }) => {
  if (!formData.has('updates[]')) return;
  formData.delete('updates[]');

  const typing = document.activeElement?.closest('[data-quantity-line-key]');
  if (typing && typing.value !== typing.getAttribute('value')) noteQuantity(typing);

  unsavedQuantities.forEach((quantity, lineKey) => formData.append(`updates[${lineKey}]`, quantity));
});

window.addEventListener('pageshow', (event) => {
  if (event.persisted) unsavedQuantities.clear();
  // On Back and on reload the browser can put the numbers of an earlier visit in the boxes
  showQuantities();

  // A page shown again with Back can be as old as the moment it was left
  if (event.persisted || performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
    document.querySelector('cart-drawer-items, cart-items')?.refresh();
  }
});

class CartItems extends window.StandardEvents.createViewEventElement(HTMLElement) {
  constructor() {
    super();
    this.lineItemStatusElement = this.querySelector('#shopping-cart-line-item-status, #CartDrawer-LineItemStatus');

    this.addEventListener('change', (event) => {
      const lineKey = event.target.dataset.quantityLineKey;
      if (!lineKey) return;

      // What cannot be a quantity stays in its box, for validateQuantity to explain
      if (noteQuantity(event.target)) showQuantities();

      clearTimeout(changeTimers[lineKey]);
      changeTimers[lineKey] = setTimeout(() => this.onChange(event), ON_CHANGE_DEBOUNCE_TIMER);
    });
  }

  cartUpdateUnsubscriber = undefined;

  static pendingCartDataPromise = null;

  connectedCallback() {
    // The factory base class auto-dispatches cart:view from the
    // `view-event-payload` attribute (Liquid filter output). The drawer
    // sets `view-event-trigger="manual"` to skip auto-dispatch.
    super.connectedCallback();

    this.cartUpdateUnsubscriber = subscribe(PUB_SUB_EVENTS.cartUpdate, (event) => {
      if (event.source === 'cart-items') return;
      return this.onCartUpdate();
    });
  }

  // Fetches the full cart shape (used to resolve the cart:lines-update event
  // promise after /cart/add.js, which only returns the added line — not the
  // post-mutation cart aggregates). De-duplicated across concurrent callers.
  static fetchCartData() {
    if (!CartItems.pendingCartDataPromise) {
      const pendingCartDataPromise = fetch(`${routes.cart_url}.json`)
        .then((response) => response.json())
        .catch(() => null)
        .finally(() => {
          if (CartItems.pendingCartDataPromise === pendingCartDataPromise) CartItems.pendingCartDataPromise = null;
        });

      CartItems.pendingCartDataPromise = pendingCartDataPromise;
    }
    return CartItems.pendingCartDataPromise;
  }

  disconnectedCallback() {
    if (this.cartUpdateUnsubscriber) {
      this.cartUpdateUnsubscriber();
    }
  }

  // On the cart page the same lines are listed twice, on the page and in the drawer: look in the list the shopper used.
  // The drawer's list is itself replaced when it is redrawn, so find the one that is there now.
  find(selector) {
    return document.querySelector(this.localName).querySelector(selector);
  }

  resetQuantityInput(id) {
    const input = this.find(`#Quantity-${id}, #Drawer-quantity-${id}`);
    unsavedQuantities.delete(input.dataset.quantityLineKey);
    input.value = input.getAttribute('value');
    showQuantities(); // the other list shows the same line
    this.isEnterPressed = false;
  }

  setValidity(event, index, message) {
    event.target.setCustomValidity(message);
    event.target.reportValidity();
    this.resetQuantityInput(index);
    event.target.select();
  }

  validateQuantity(event) {
    const inputValue = parseInt(event.target.value);
    const index = event.target.dataset.index;
    let message = '';

    if (inputValue < event.target.dataset.min) {
      message = window.quickOrderListStrings.min_error.replace('[min]', event.target.dataset.min);
    } else if (inputValue > parseInt(event.target.max)) {
      message = window.quickOrderListStrings.max_error.replace('[max]', event.target.max);
    } else if (inputValue % parseInt(event.target.step) !== 0) {
      message = window.quickOrderListStrings.step_error.replace('[step]', event.target.step);
    }

    if (message) {
      this.setValidity(event, index, message);
    } else {
      event.target.setCustomValidity('');
      event.target.reportValidity();
      this.updateQuantity(
        index,
        inputValue,
        event,
        document.activeElement.getAttribute('name'),
        event.target.dataset.quantityVariantId
      );
    }
  }

  onChange(event) {
    this.validateQuantity(event);
  }

  onCartUpdate() {
    dropFailedChanges();
    if (this.tagName === 'CART-DRAWER-ITEMS') {
      lastCartRequest = lastCartRequest
        .then(() => fetch(`${routes.cart_url}?section_id=cart-drawer`))
        .then((response) => response.text())
        .then((responseText) => {
          const html = new DOMParser().parseFromString(responseText, 'text/html');
          const selectors = ['cart-drawer-items', '.cart-drawer__footer'];
          for (const selector of selectors) {
            const targetElement = document.querySelector(selector);
            const sourceElement = html.querySelector(selector);
            if (targetElement && sourceElement) {
              targetElement.replaceWith(sourceElement);
            }
          }
          showQuantities();
        })
        .catch((e) => {
          console.error(e);
        });
      return lastCartRequest;
    } else {
      // Whatever changed the bag has drawn it in the drawer. The page still needs its lines, subtotal and is-empty.
      return this.refresh(this.getSectionsToRender().filter((section) => section.id.startsWith('main-cart-')));
    }
  }

  // Draws the bag as Shopify has it now
  refresh(sectionsToRender = this.getSectionsToRender()) {
    lastCartRequest = lastCartRequest
      .then(() => this.fetchSections(sectionsToRender))
      .then((sections) => this.renderSections(sectionsToRender, sections))
      .catch((e) => {
        console.error(e);
      });
    return lastCartRequest;
  }

  fetchSections(sectionsToRender) {
    const sections = sectionsToRender.map((section) => section.section).join(',');
    return fetch(`${routes.cart_url}?sections=${sections}`, { cache: 'no-store' }).then((response) => response.json());
  }

  getSectionsToRender() {
    return [
      {
        id: 'main-cart-items',
        section: document.getElementById('main-cart-items').dataset.id,
        selector: '.js-contents',
      },
      {
        id: 'cart-icon-bubble',
        section: 'cart-icon-bubble',
        selector: '.shopify-section',
      },
      {
        id: 'cart-live-region-text',
        section: 'cart-live-region-text',
        selector: '.shopify-section',
      },
      {
        id: 'main-cart-footer',
        section: document.getElementById('main-cart-footer').dataset.id,
        selector: '.js-contents',
      },
      // The drawer lists the same lines. Drawn from the same answer, it cannot be left with old numbers.
      ...(document.getElementById('CartDrawer')
        ? [{ id: 'CartDrawer', section: 'cart-drawer', selector: '.drawer__inner' }]
        : []),
    ];
  }

  updateQuantity(line, quantity, event, name, variantId) {
    const eventTarget = event.currentTarget instanceof CartRemoveButton ? 'clear' : 'change';
    const cartPerformanceUpdateMarker = CartPerformance.createStartingMarker(`${eventTarget}:user-action`);

    this.enableLoading(line);

    const action = quantity === 0 ? 'remove' : 'update';
    const quantityInput =
      event.target.closest('[data-quantity-line-key]') ||
      this.querySelector(`#Quantity-${line}, #Drawer-quantity-${line}`);
    const lineVariantId = variantId || quantityInput?.dataset.quantityVariantId;
    const lineKey = quantityInput?.dataset.quantityLineKey;
    const linesUpdateDeferred = this.createCartLinesUpdateEvent(action, lineVariantId, quantity, lineKey);

    // Cache sections before the fetch so we read dataset.id while elements still exist in the DOM
    const sectionsToRender = this.getSectionsToRender();

    const body = JSON.stringify({
      id: lineKey,
      quantity,
      sections: sectionsToRender.map((section) => section.section),
      sections_url: window.location.pathname,
    });

    if (eventTarget === 'clear') {
      unsavedQuantities.set(lineKey, quantity);
      failedChanges.delete(lineKey);
      clearTimeout(changeTimers[lineKey]); // a change made just before must not follow the removal
    }
    const render = (sections) => {
      // Saved now, unless the shopper has changed it again in the meantime
      if (unsavedQuantities.get(lineKey) === quantity) unsavedQuantities.delete(lineKey);
      this.renderSections(sectionsToRender, sections, line, name);
    };

    lastCartRequest = lastCartRequest
      .then(() => fetch(`${routes.cart_change_url}`, { ...fetchConfig(), ...{ body } }))
      .then((response) => {
        return response.text();
      })
      .then((state) => {
        const parsedState = JSON.parse(state);

        if (parsedState.errors) {
          this.dispatchCartErrorEvent(parsedState.errors, 'INVALID');
          linesUpdateDeferred?.reject(new Error(parsedState.errors));
          // Shopify can refuse a number and still change the bag (60 with 50 in stock leaves 50 in it): draw what it has
          return this.fetchSections(sectionsToRender).then((sections) => ({ ...parsedState, sections }));
        }

        this.resolveCartLinesUpdate(linesUpdateDeferred, parsedState);
        return parsedState;
      })
      .then((parsedState) => {
        CartPerformance.measure(`${eventTarget}:paint-updated-sections`, () => {
          const items = document.querySelectorAll(`${this.localName} .cart-item`);
          render(parsedState.sections);

          if (parsedState.errors) {
            this.updateLiveRegions(line, parsedState.errors);
            return;
          }

          const updatedValue = parsedState.items.find((item) => item.key === lineKey)?.quantity;
          let message = '';
          if (items.length === parsedState.items.length && updatedValue !== quantity) {
            if (typeof updatedValue === 'undefined') {
              message = window.cartStrings.error;
            } else {
              message = window.cartStrings.quantityError.replace('[quantity]', updatedValue);
            }
          }
          this.updateLiveRegions(line, message);
        });

        publish(PUB_SUB_EVENTS.cartUpdate, { source: 'cart-items', cartData: parsedState, variantId: variantId });
      })
      .catch(async (e) => {
        // The change may or may not have reached Shopify, so draw what the bag holds. If Shopify cannot be reached at all,
        // the shopper's number stays in both lists, and Check out sends it.
        await this.fetchSections(sectionsToRender)
          .then(render)
          .catch(() => {
            if (unsavedQuantities.get(lineKey) === quantity) failedChanges.add(lineKey);
            showQuantities();
          });

        this.querySelectorAll('.loading__spinner').forEach((overlay) => overlay.classList.add('hidden'));
        const errors = this.find('#CartDrawer-CartErrors') || document.getElementById('cart-errors');
        if (errors) errors.textContent = window.cartStrings.error;
        this.dispatchCartErrorEvent(window.cartStrings.error, 'SERVICE_UNAVAILABLE');
        linesUpdateDeferred?.reject(e);
      })
      .finally(() => {
        this.disableLoading(line);
        CartPerformance.measureFromMarker(`${eventTarget}:user-action`, cartPerformanceUpdateMarker);
      });
  }

  renderSections(sectionsToRender, sections, line, name) {
    const focused = document.activeElement;

    sectionsToRender.forEach((section) => {
      const source = this.getSectionDOM(sections[section.section], section.selector);
      const elementToReplace =
        document.getElementById(section.id).querySelector(section.selector) || document.getElementById(section.id);
      elementToReplace.innerHTML = source.innerHTML;

      // The element around it carries is-empty, and the spacing that a page loaded with an empty bag does not have yet
      const wrapper = 'cart-items, cart-drawer, #main-cart-footer';
      if (source.closest(wrapper)) {
        elementToReplace.closest(wrapper).classList.remove('is-empty');
        elementToReplace.closest(wrapper).classList.add(...source.closest(wrapper).classList);
      }
    });

    // The page's Check out button is not redrawn, and it is switched off on a page loaded with an empty bag
    const checkout = document.getElementById('checkout');
    if (checkout) checkout.disabled = document.getElementById('main-cart-footer').classList.contains('is-empty');

    dropFailedChanges();
    showQuantities();
    this.restoreFocus(
      focused,
      this.find(`#CartItem-${line} [name="${name}"], #CartDrawer-Item-${line} [name="${name}"]`)
    );
  }

  // Redrawing takes away the control the keyboard was on. Go back to where the shopper is now, or else to the control they
  // used, without leaving an open drawer and without going into a closed one.
  restoreFocus(focused, control) {
    const cartDrawer = document.querySelector('cart-drawer.active');
    let target = focused.isConnected ? focused : document.getElementById(focused.id);
    if (!target || target === document.body) target = control;

    if (cartDrawer) {
      trapFocus(
        cartDrawer.querySelector('.drawer__inner-empty') || cartDrawer,
        target || cartDrawer.querySelector('.drawer__inner-empty a, .cart-item__name')
      );
    } else if (target !== focused) {
      target?.focus();
    }
  }

  createCartLinesUpdateEvent(action, variantId, quantity, lineKey) {
    const { CartLinesUpdateEvent } = window.StandardEvents || {};
    if (!CartLinesUpdateEvent || !variantId) return null;
    // No AJAX line key on the row — likely cached HTML rendered before this
    // attribute landed. Skip dispatch rather than emit an event with id: ''.
    if (!lineKey) return null;

    const deferred = CartLinesUpdateEvent.createPromise();
    this.dispatchEvent(
      new CartLinesUpdateEvent({
        action,
        context: 'cart',
        lines: [{ id: lineKey, quantity }],
        promise: deferred.promise,
      })
    );
    return deferred;
  }

  resolveCartLinesUpdate(deferred, parsedState) {
    if (!deferred) return;
    const { CartLinesUpdateEvent } = window.StandardEvents || {};
    if (!CartLinesUpdateEvent) return;

    deferred.resolve({ cart: CartLinesUpdateEvent.createCartFromAjaxResponse(parsedState) });
  }

  dispatchCartErrorEvent(message, code) {
    const { CartErrorEvent } = window.StandardEvents || {};
    if (!CartErrorEvent) return;
    this.dispatchEvent(new CartErrorEvent({ error: message, code }));
  }

  updateLiveRegions(line, message) {
    const lineItemError = this.find(`#Line-item-error-${line}, #CartDrawer-LineItemError-${line}`);
    if (lineItemError) lineItemError.querySelector('.cart-item__error-text').textContent = message;

    this.lineItemStatusElement.setAttribute('aria-hidden', true);

    const cartStatus = this.find('#cart-live-region-text, #CartDrawer-LiveRegionText');
    cartStatus.setAttribute('aria-hidden', false);

    setTimeout(() => {
      cartStatus.setAttribute('aria-hidden', true);
    }, 1000);
  }

  getSectionDOM(html, selector) {
    return new DOMParser().parseFromString(html, 'text/html').querySelector(selector);
  }

  enableLoading(line) {
    const mainCartItems = this.find('#main-cart-items, #CartDrawer-CartItems');
    mainCartItems.classList.add('cart__items--disabled');

    const cartItemElements = this.querySelectorAll(`#CartItem-${line} .loading__spinner`);
    const cartDrawerItemElements = this.querySelectorAll(`#CartDrawer-Item-${line} .loading__spinner`);

    [...cartItemElements, ...cartDrawerItemElements].forEach((overlay) => overlay.classList.remove('hidden'));

    // Not if the shopper has already moved on, for example to Check out
    if (this.contains(document.activeElement)) document.activeElement.blur();
    this.lineItemStatusElement.setAttribute('aria-hidden', false);
  }

  disableLoading(line) {
    const mainCartItems = this.find('#main-cart-items, #CartDrawer-CartItems');
    mainCartItems.classList.remove('cart__items--disabled');

    const cartItemElements = this.querySelectorAll(`#CartItem-${line} .loading__spinner`);
    const cartDrawerItemElements = this.querySelectorAll(`#CartDrawer-Item-${line} .loading__spinner`);

    cartItemElements.forEach((overlay) => overlay.classList.add('hidden'));
    cartDrawerItemElements.forEach((overlay) => overlay.classList.add('hidden'));
  }
}

customElements.define('cart-items', CartItems);

if (!customElements.get('cart-note')) {
  customElements.define(
    'cart-note',
    class CartNote extends HTMLElement {
      constructor() {
        super();

        this.addEventListener(
          'input',
          debounce((event) => {
            const newNote = event.target.value;
            const noteDeferred = this.dispatchNoteUpdateEvent(newNote);

            const body = JSON.stringify({ note: newNote });
            fetch(`${routes.cart_update_url}`, { ...fetchConfig(), ...{ body } })
              .then((r) => r.json())
              .then((cart) => {
                if (!cart || cart.errors) {
                  throw Object.assign(new Error(cart?.errors), { code: 'INVALID' });
                }

                if (noteDeferred) {
                  const { CartNoteUpdateEvent } = window.StandardEvents || {};
                  if (CartNoteUpdateEvent) {
                    noteDeferred.resolve({ cart: CartNoteUpdateEvent.createCartFromAjaxResponse(cart) });
                  }
                }
                CartPerformance.measureFromEvent('note-update:user-action', event);
              })
              .catch((e) => {
                noteDeferred?.reject(e);
                const { CartErrorEvent } = window.StandardEvents || {};
                if (CartErrorEvent) {
                  this.dispatchEvent(
                    new CartErrorEvent({
                      error: e.message || 'Note update failed',
                      code: e.code || 'SERVICE_UNAVAILABLE',
                    })
                  );
                }
              });
          }, ON_CHANGE_DEBOUNCE_TIMER)
        );
      }

      dispatchNoteUpdateEvent(newNote) {
        const { CartNoteUpdateEvent } = window.StandardEvents || {};
        if (!CartNoteUpdateEvent) return null;

        const context = this.closest('dialog') || this.closest('cart-drawer') ? 'dialog' : 'cart';
        const deferred = CartNoteUpdateEvent.createPromise();

        this.dispatchEvent(
          new CartNoteUpdateEvent({
            context,
            note: newNote,
            promise: deferred.promise,
          })
        );

        return deferred;
      }
    }
  );
}
