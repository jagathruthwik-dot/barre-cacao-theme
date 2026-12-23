/*
  BC · Notify me (snippets/bc-notify.liquid).
  The pill button glides open into an email field. Sending posts Shopify's customer form the normal way,
  so Shopify's own spam check (hCaptcha) keeps working, and the page comes back with ?customer_posted=true.
  This script then shows the tick on the bar they signed up for (the homepage ring turns to it) and
  remembers it on this device. A wrong email gets the browser's hint and a small shake.
  Without JS it is a plain form.
*/
(() => {
  if (window.bcNotify) return;
  window.bcNotify = true;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const PENDING = 'bc-notify-pending'; // which form was sent, in case the page comes back without its #id
  const OPEN_REM = 36; // widest the open field gets
  const STUCK_MS = 7000; // if the page hasn't moved on by then, let them press send again
  const store = (kind, key, value) => {
    try {
      const s = window[kind];
      if (value === undefined) return s.getItem(key);
      if (value === null) s.removeItem(key);
      else s.setItem(key, value);
    } catch (error) {
      /* storage blocked (private mode): the pill just forgets */
    }
    return null;
  };

  const query = new URLSearchParams(window.location.search);
  const pendingId = store('sessionStorage', PENDING);
  const isMine = (form) => pendingId === form.id || window.location.hash === `#${form.id}`;

  class Notify {
    constructor(form) {
      this.form = form;
      this.pill = form.querySelector('[data-bc-notify-pill]');
      this.opener = form.querySelector('[data-bc-notify-open]');
      this.input = form.querySelector('input[type="email"]');
      this.ok = form.querySelector('[data-bc-notify-ok]');
      this.live = form.querySelector('[data-bc-notify-live]');
      const tags = form.querySelector('[name="contact[tags]"]');
      this.key = `bc-notify:${tags ? tags.value : form.id}`;
      this.state = '';

      // Back from sending this form: signed up, or Shopify said what was wrong.
      this.returned = query.get('customer_posted') === 'true' && !!form.querySelector('[data-bc-notify-posted]') && isMine(form);
      const problem = form.querySelector('[data-bc-notify-error]');
      this.problem = problem && isMine(form) ? problem.textContent.trim() : '';
      if (this.returned) store('localStorage', this.key, '1');

      form.classList.add('is-ready', 'no-anim');
      this.set(store('localStorage', this.key) === '1' ? 'done' : this.problem ? 'open' : 'idle');
      requestAnimationFrame(() => requestAnimationFrame(() => form.classList.remove('no-anim')));

      this.opener.addEventListener('click', () => this.open());
      form.addEventListener('submit', () => this.onSubmit());
      // The browser blocks a wrong email itself (and shows its hint); we add a small shake.
      this.input.addEventListener('invalid', () => this.shake());
      this.input.addEventListener('input', () => this.input.setCustomValidity(''));
      this.input.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || this.state !== 'open') return;
        event.stopPropagation();
        this.set('idle');
        this.opener.focus();
      });
      // Tapping away from an empty field folds it back into the button.
      form.addEventListener('focusout', (event) => {
        if (this.state !== 'open' || this.input.value.trim() || form.contains(event.relatedTarget)) return;
        this.set('idle');
      });
      // Coming back to this page from the browser's history: no spinner left running.
      window.addEventListener('pageshow', (event) => {
        if (event.persisted && this.state === 'busy') this.set('open');
      });
      if (document.fonts) document.fonts.ready.then(() => this.fit());
      window.addEventListener('resize', () => {
        this.fit();
        // A phone's keyboard can shorten the page: keep the field and the line under it in view.
        if (document.activeElement === this.input) form.scrollIntoView({ block: 'nearest' });
      });
    }

    set(state) {
      this.state = state;
      const open = state === 'open' || state === 'busy';
      this.form.classList.toggle('is-open', open);
      this.form.classList.toggle('is-busy', state === 'busy');
      this.form.classList.toggle('is-done', state === 'done');
      this.opener.setAttribute('aria-expanded', String(open));
      this.input.readOnly = state === 'busy';
      this.fit();
    }

    // How wide the open field can get: the whole line, or what the button next to it leaves, so that button
    // isn't pushed onto a new line.
    room() {
      const line = this.form.parentElement;
      const next = this.form.nextElementSibling?.getBoundingClientRect();
      if (!next || !next.width || next.top >= this.form.getBoundingClientRect().bottom) return line.clientWidth;
      const gap = parseFloat(getComputedStyle(line).columnGap) || 0;
      return Math.floor(line.parentElement.getBoundingClientRect().width - next.width - gap);
    }

    // The pill's width for its state, so it glides from button to field to tick.
    fit() {
      let width;
      if (this.state === 'open' || this.state === 'busy') {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 10;
        width = Math.min(this.room() || Infinity, OPEN_REM * rem);
      } else {
        width = (this.state === 'done' ? this.ok : this.opener).offsetWidth;
      }
      if (width && Number.isFinite(width)) this.pill.style.width = `${Math.ceil(width)}px`;
    }

    open() {
      this.set('open');
      // Same tap, so phones bring the keyboard up.
      this.input.focus({ preventScroll: true });
    }

    // Only valid emails get here. Let the post go through untouched (Shopify's spam check hooks the
    // same event); just show the spinner and note which form it was.
    onSubmit() {
      if (this.state === 'busy') return;
      store('sessionStorage', PENDING, this.form.id);
      this.set('busy');
      clearTimeout(this.stuck);
      this.stuck = setTimeout(() => {
        if (this.state === 'busy') this.set('open');
      }, STUCK_MS);
    }

    shake() {
      if (reduceMotion.matches || !this.pill.animate) return;
      this.pill.animate(
        [
          { transform: 'translateX(0)' },
          { transform: 'translateX(-0.7rem)' },
          { transform: 'translateX(0.6rem)' },
          { transform: 'translateX(-0.35rem)' },
          { transform: 'translateX(0.15rem)' },
          { transform: 'translateX(0)' },
        ],
        { duration: 420, easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)' }
      );
    }

    announce() {
      if (!this.live) return;
      this.live.textContent = '';
      setTimeout(() => {
        this.live.textContent = this.live.dataset.done || '';
      }, 60);
    }

    // Back on the page after sending: bring this bar to the front and show the tick (or what went wrong).
    welcomeBack() {
      store('sessionStorage', PENDING, null);
      query.delete('customer_posted');
      const rest = query.toString();
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
      const info = this.form.closest('[data-bc-ring-info]');
      const ring = this.form.closest('[data-bc-ring]');
      if (info && ring) {
        ring.dispatchEvent(new CustomEvent('bc:ring:show', { detail: { index: Number(info.dataset.index) } }));
      } else {
        this.form.scrollIntoView({ block: 'center' });
      }
      if (this.problem) {
        this.input.setCustomValidity(this.problem);
        this.input.focus({ preventScroll: true });
        this.input.reportValidity();
        this.shake();
      } else {
        this.ok.focus({ preventScroll: true });
        this.announce();
      }
    }
  }

  const ready = new WeakSet();
  const init = (scope = document) => {
    scope.querySelectorAll('[data-bc-notify]').forEach((form) => {
      if (ready.has(form)) return;
      ready.add(form);
      const notify = new Notify(form);
      if (notify.returned || notify.problem) notify.welcomeBack();
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => init());
  } else {
    init();
  }
  document.addEventListener('shopify:section:load', (event) => init(event.target));
})();
