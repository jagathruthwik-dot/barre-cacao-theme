/*
  BC · Motion (site-wide; styles in assets/bc-motion.css). One soft, springy feel for the whole site:
   1. Page transitions: the next page opens in a circle from where you tapped, and a bar tapped on the
      homepage ring or in "Meet the rest" glides into place on its page (the browser's View Transitions;
      the arriving half is a small script in layout/theme.liquid).
   2. Add to cart: the pack pours into the bag like a genie, and the bag bounces.
   3. Big headings rise into view word by word.
   4. Sections and cards ease in as you scroll ("Meet the rest" from the middle out).
   5. Buttons give a little squash when pressed.
   6. Header menu: a pill glides between the links and marks the page you're on.
   7. FAQ answers glide open and shut.
   9. Phone menu: a full-screen chocolate panel that opens out of the menu button.
  10. Product photos: tap to open full screen; pinch, double-tap, scroll or click to zoom.
  11. The "No added sugar" stamp thumps down, turns slowly, and spins up when you point at the bar or scroll.
  12. The melted chocolate along the top of the footer only moves while it's on screen.
  13. The storage FAQ has a slider: drag the room temperature up and the bar softens, sags and drips.
  Visitors who turn off animations get the still site.
*/
(() => {
  if (window.bcMotion) return;
  window.bcMotion = true;

  const html = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const editor = !!(window.Shopify && window.Shopify.designMode);
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const session = (key, value) => {
    try {
      if (value === undefined) return sessionStorage.getItem(key);
      if (value === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, value);
    } catch (error) {
      /* storage blocked: the effect just falls back to its default */
    }
    return null;
  };
  const watch = (el, callback, rootMargin = '0px') => {
    if (!('IntersectionObserver' in window)) {
      callback(true);
      return;
    }
    new IntersectionObserver((entries) => entries.forEach((entry) => callback(entry.isIntersecting)), { rootMargin }).observe(el);
  };

  /* ── 1. Page transitions (the leaving page) ─────────────────────── */
  // Remember where the visitor tapped, and which pack (if any) should glide to the next page.
  let tap = null;
  const packFor = (target) => {
    const ring = target.closest('[data-bc-ring]');
    if (ring && !ring.classList.contains('bc-ring--solo') && (target.closest('.bc-ring__item.is-front') || target.closest('.bc-ring__more'))) {
      return ring.querySelector('.bc-ring__item.is-front .bc-ring__img');
    }
    const card = target.closest('.bc-flavour__other');
    return card ? card.querySelector('img') : null;
  };
  document.addEventListener(
    'click',
    (event) => {
      const hit = event.target.closest('a[href], [data-bc-ring-bar]');
      if (!hit) return;
      const box = hit.getBoundingClientRect();
      const byKeyboard = event.detail === 0;
      tap = {
        x: byKeyboard ? box.left + box.width / 2 : event.clientX,
        y: byKeyboard ? box.top + box.height / 2 : event.clientY,
        pack: packFor(event.target),
        at: performance.now(),
      };
    },
    true
  );
  window.addEventListener('pageswap', (event) => {
    if (!event.viewTransition) return;
    const recent = tap && performance.now() - tap.at < 5000 ? tap : null;
    let pack = false;
    if (recent && recent.pack && recent.pack.isConnected && recent.pack.getBoundingClientRect().width) {
      recent.pack.style.viewTransitionName = 'bc-pack';
      pack = true;
    }
    session(
      'bc-vt',
      JSON.stringify({
        x: recent ? recent.x / window.innerWidth : 0.5,
        y: recent ? recent.y / window.innerHeight : 0.5,
        pack,
      })
    );
  });

  /* ── 2. Add to cart: the pack flies into the bag ────────────────── */
  const curve = (a, c, b, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * c + t * t * b;
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const bump = (el) => {
    if (!el || !el.animate) return;
    el.animate(
      [
        { scale: '1', rotate: '0deg' },
        { scale: '1.28', rotate: '-10deg', offset: 0.3 },
        { scale: '0.9', rotate: '5deg', offset: 0.6 },
        { scale: '1.04', rotate: '0deg', offset: 0.8 },
        { scale: '1', rotate: '0deg' },
      ],
      { duration: 560, easing: 'ease-out' }
    );
  };
  // The pack pours into the bag like a genie: cut into thin strips that narrow early and slide in late,
  // the strips nearest the bag first, so together they form a funnel. Each strip is its own Web Animation,
  // worked out up front, so the browser runs it without per-frame script.
  const genie = (img, bag) => {
    const a = img.getBoundingClientRect();
    const b = bag.getBoundingClientRect();
    const src = img.currentSrc || img.src;
    const STRIPS = 24;
    const TOTAL = 760; // ms from the first strip leaving to the last one landing
    const box = document.createElement('div');
    box.className = 'bc-genie';
    box.setAttribute('aria-hidden', 'true');
    Object.assign(box.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
    const tx = b.left + b.width / 2 - (a.left + a.width / 2);
    const bagAbove = b.top + b.height / 2 < a.top + a.height / 2;
    const stripH = a.height / STRIPS;
    const anims = [];
    for (let k = 0; k < STRIPS; k += 1) {
      const strip = document.createElement('i');
      Object.assign(strip.style, {
        top: `${k * stripH}px`,
        height: `${stripH + 1}px`,
        backgroundImage: `url("${src}")`,
        backgroundSize: `${a.width}px ${a.height}px`,
        backgroundPosition: `0 ${-k * stripH}px`,
      });
      box.appendChild(strip);
      const ty = b.top + b.height / 2 - (a.top + (k + 0.5) * stripH);
      const order = bagAbove ? k / (STRIPS - 1) : 1 - k / (STRIPS - 1); // 0 = nearest the bag, leaves first
      const frames = [];
      for (let i = 0; i <= 12; i += 1) {
        const p = i / 12;
        const e = p * p * (3 - 2 * p);
        const pinch = Math.min(1, e * 1.35);
        frames.push({
          transform: `translate(${(tx * e * e).toFixed(1)}px, ${(ty * e).toFixed(1)}px) scale(${(1 - pinch * 0.95).toFixed(3)}, ${(1 - e * 0.5).toFixed(3)})`,
          opacity: p > 0.9 ? Number((1 - (p - 0.9) / 0.1).toFixed(2)) : 1,
        });
      }
      anims.push(strip.animate(frames, { duration: TOTAL * 0.62, delay: order * TOTAL * 0.38, easing: 'linear', fill: 'both' }));
    }
    document.body.appendChild(box);
    return Promise.all(anims.map((anim) => anim.finished)).then(
      () => box.remove(),
      () => box.remove()
    );
  };

  // Returns a promise that resolves when the pack lands (or null if nothing flies).
  const flyToBag = (detail) => {
    const bag = document.getElementById('cart-icon-bubble');
    if (reduce || !bag || !document.body.animate) return null;
    const form = detail.source;
    let img = null;
    if (form) {
      const ring = form.closest('[data-bc-ring]:not(.bc-ring--solo)');
      const flavour = form.closest('.bc-flavour');
      const pdp = form.closest('.bc-pdp');
      if (ring) img = ring.querySelector('.bc-ring__item.is-front .bc-ring__img');
      else if (flavour) img = flavour.querySelector('.bc-ring--solo .bc-ring__img');
      else if (pdp) img = pdp.querySelector('.bc-gallery__slide img');
    }
    let from = img ? img.getBoundingClientRect() : null;
    let src = img ? img.currentSrc || img.src : '';
    // The pack is on screen: it pours into the bag.
    if (from && from.width && from.bottom > 0 && from.top < window.innerHeight) return genie(img, bag);
    {
      // No pack on screen (the header Buy button, the sticky bar): fly the product photo from the button.
      const button = form && (form.querySelector('button[name="add"]') || form);
      if (!button || !detail.thumb) return null;
      const b = button.getBoundingClientRect();
      from = { left: b.left + b.width / 2 - 28, top: b.top + b.height / 2 - 28, width: 56, height: 56 };
      src = detail.thumb;
    }
    const to = bag.getBoundingClientRect();
    const w = Math.min(from.width, 220);
    const h = from.height * (w / from.width);
    const ghost = new Image();
    ghost.className = 'bc-fly';
    ghost.alt = '';
    ghost.src = src;
    ghost.style.width = `${w}px`;
    ghost.style.height = `${h}px`;
    ghost.style.left = `${from.left + from.width / 2 - w / 2}px`;
    ghost.style.top = `${from.top + from.height / 2 - h / 2}px`;
    document.body.appendChild(ghost);

    // Along a curve that rises first, shrinking and tipping as it goes.
    const endX = to.left + to.width / 2 - (from.left + from.width / 2);
    const endY = to.top + to.height / 2 - (from.top + from.height / 2);
    const ctrlX = endX * 0.3;
    const ctrlY = Math.min(0, endY) - Math.max(140, Math.abs(endX) * 0.3);
    const endScale = Math.max(0.08, 26 / w);
    const frames = [];
    const steps = 30;
    for (let i = 0; i <= steps; i += 1) {
      const p = i / steps;
      const t = easeInOut(p);
      const lift = 0.07 * Math.sin(Math.PI * Math.min(1, p / 0.3));
      const scale = Math.max(endScale, 1 + lift - (1 - endScale) * t);
      frames.push({
        transform: `translate(${curve(0, ctrlX, endX, t).toFixed(1)}px, ${curve(0, ctrlY, endY, t).toFixed(1)}px) rotate(${(-16 * t).toFixed(1)}deg) scale(${scale.toFixed(3)})`,
        opacity: p > 0.88 ? 1 - (p - 0.88) / 0.12 : 1,
      });
    }
    const flight = ghost.animate(frames, { duration: 650, easing: 'linear' });
    return flight.finished.then(
      () => ghost.remove(),
      () => ghost.remove()
    );
  };
  // The pack leaves the moment Add to cart is tapped (Shopify takes most of a second to add it);
  // the bag bounces once the add has gone through and the pack has landed.
  let flight = null;
  document.addEventListener('bc:cart-adding', (event) => {
    const detail = event.detail || {};
    flight = { source: detail.source, landing: flyToBag(detail) };
  });
  document.addEventListener('bc:cart-added', (event) => {
    const detail = event.detail || {};
    const mine = flight && flight.source === detail.source ? flight : null;
    flight = null;
    const landing = mine ? mine.landing : flyToBag(detail);
    if (landing) landing.then(() => bump(document.getElementById('cart-icon-bubble')));
  });

  /* ── 3. Headings rise word by word ──────────────────────────────── */
  const splitWords = (el) => {
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(part));
              return;
            }
            const outer = document.createElement('span');
            outer.className = 'bc-word';
            const inner = document.createElement('span');
            inner.className = 'bc-word__in';
            inner.textContent = part;
            outer.appendChild(inner);
            frag.appendChild(outer);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === Node.ELEMENT_NODE && !child.matches('br, svg, img, .bc-word')) {
          walk(child);
        }
      });
    };
    walk(el);
    el.querySelectorAll('.bc-word__in').forEach((word, i) => word.style.setProperty('--bc-wi', i));
  };
  const words = () => {
    if (reduce || editor || !('IntersectionObserver' in window)) return;
    const targets = document.querySelectorAll(
      '.bc-flavour__name, .bc-story__heading, .bc-flavour__h2, .bc-faq .bc-display, .bc-switch .bc-display, .main-page-title'
    );
    if (!targets.length) return;
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }),
      { threshold: 0.25 }
    );
    targets.forEach((el) => {
      if (el.dataset.bcWords) return;
      el.dataset.bcWords = 'true';
      el.classList.remove('scroll-trigger', 'animate--fade-in');
      splitWords(el);
      el.classList.add('bc-words');
      io.observe(el);
    });
  };

  /* ── 4. Sections and cards ease in as you scroll ────────────────── */
  const reveals = () => {
    if (!html.classList.contains('bc-reveal-ready') || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }),
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 }
    );
    const tag = (el, order) => {
      if (!el || el.hasAttribute('data-bc-reveal')) return;
      el.setAttribute('data-bc-reveal', '');
      el.style.setProperty('--bc-reveal-i', order);
      io.observe(el);
    };
    // "Meet the rest": the middle card first, then outwards.
    document.querySelectorAll('.bc-flavour__other-list').forEach((list) => {
      const items = [...list.children];
      const middle = (items.length - 1) / 2;
      items.forEach((item, i) => tag(item, Math.round(Math.abs(i - middle) * 1.5)));
    });
    document.querySelectorAll('.bc-faq__list').forEach((list) => list.querySelectorAll('.bc-faq__item').forEach((item, i) => tag(item, Math.min(i, 6))));
    document.querySelectorAll('.bc-switch').forEach((section) =>
      section.querySelectorAll('.bc-switch__head, .bc-switch__tabs, .bc-switch__card').forEach((el, i) => tag(el, i))
    );
    // Plain pages (Our Story, Socials, Contact): paragraph by paragraph.
    document.querySelectorAll('.main-page-title ~ .rte').forEach((rte) => {
      rte.classList.remove('scroll-trigger', 'animate--slide-in');
      [...rte.children].forEach((el, i) => tag(el, Math.min(i, 6)));
    });
    document.querySelectorAll('.bc-pdp').forEach((pdp) => pdp.querySelectorAll('.bc-gallery, .bc-pdp__info').forEach((el, i) => tag(el, i)));
    // Keyboard users: a part that hasn't eased in yet shows at once when focus lands in it.
    document.addEventListener('focusin', (event) => {
      const el = event.target.closest && event.target.closest('[data-bc-reveal]:not(.is-in)');
      if (!el) return;
      el.style.transition = 'none';
      el.classList.add('is-in');
      io.unobserve(el);
      requestAnimationFrame(() => requestAnimationFrame(() => el.style.removeProperty('transition')));
    });
  };

  /* ── 5. Buttons squash a little when pressed ────────────────────── */
  const press = () => {
    if (reduce || !document.body.animate) return;
    const selector = '.bc-btn, .bc-ring__arrow, .bc-header__icon, .bc-flavour__other, .bc-icon-btn';
    let held = null;
    let downAnim = null;
    const release = () => {
      if (!held) return;
      const el = held;
      held = null;
      downAnim?.cancel();
      const up = el.animate([{ scale: '0.95' }, { scale: '1.03', offset: 0.55 }, { scale: '1' }], { duration: 380, easing: 'ease-out' });
      up.onfinish = () => up.cancel();
    };
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button > 0) return;
        const el = event.target.closest(selector);
        if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
        held = el;
        downAnim = el.animate([{ scale: '1' }, { scale: '0.95' }], { duration: 140, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' });
      },
      { passive: true }
    );
    ['pointerup', 'pointercancel', 'dragstart'].forEach((type) => document.addEventListener(type, release, { passive: true }));
    document.addEventListener(
      'pointerout',
      (event) => {
        if (held && !held.contains(event.relatedTarget)) release();
      },
      { passive: true }
    );
  };

  /* ── 6. Header menu: the gliding pill ───────────────────────────── */
  const navPill = () => {
    const list = document.querySelector('.bc-nav--desktop .bc-nav__list');
    if (!list) return;
    const links = [...list.querySelectorAll('.bc-nav__link')];
    if (!links.length) return;
    const pill = document.createElement('span');
    pill.className = 'bc-nav__pill';
    pill.setAttribute('aria-hidden', 'true');
    list.prepend(pill);
    const here = links.find((link) => {
      try {
        const url = new URL(link.href, window.location.href);
        return url.origin === window.location.origin && url.pathname !== '/' && url.pathname === window.location.pathname;
      } catch (error) {
        return false;
      }
    });
    if (here) here.setAttribute('aria-current', 'page');
    const moveTo = (link, instant) => {
      if (!link) {
        pill.classList.remove('is-on');
        return;
      }
      const box = link.getBoundingClientRect();
      const base = list.getBoundingClientRect();
      if (instant) pill.classList.add('is-instant');
      pill.style.setProperty('--bc-pill-x', `${box.left - base.left}px`);
      pill.style.setProperty('--bc-pill-w', `${box.width}px`);
      pill.classList.add('is-on');
      if (instant) requestAnimationFrame(() => requestAnimationFrame(() => pill.classList.remove('is-instant')));
    };
    links.forEach((link) => {
      link.addEventListener('pointerenter', () => moveTo(link));
      link.addEventListener('focus', () => moveTo(link));
    });
    list.addEventListener('pointerleave', () => moveTo(here));
    list.addEventListener('focusout', (event) => {
      if (!list.contains(event.relatedTarget)) moveTo(here);
    });
    const settle = () => moveTo(here, true);
    settle();
    window.addEventListener('resize', settle);
    if (document.fonts) document.fonts.ready.then(settle);
  };

  /* ── 7. FAQ answers glide open and shut ─────────────────────────── */
  const accordions = () => {
    document.querySelectorAll('details.bc-details').forEach((details) => {
      const summary = details.querySelector(':scope > summary');
      const body = details.querySelector(':scope > .bc-details__body');
      if (!summary || !body || details.dataset.bcGlide) return;
      details.dataset.bcGlide = 'true';
      let anim = null;
      summary.addEventListener('click', (event) => {
        if (reduce || !details.animate) return;
        event.preventDefault();
        const opening = !details.open || details.classList.contains('is-closing');
        const from = details.getBoundingClientRect().height;
        anim?.cancel();
        details.style.overflow = 'hidden';
        let to;
        if (opening) {
          details.classList.remove('is-closing');
          details.open = true;
          to = details.getBoundingClientRect().height;
        } else {
          // Closed = just the question row and its borders (right even when tapped again mid-glide).
          const style = getComputedStyle(details);
          details.classList.add('is-closing');
          to = summary.getBoundingClientRect().height + (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
        }
        anim = details.animate({ height: [`${from}px`, `${to}px`] }, { duration: opening ? 460 : 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        anim.onfinish = () => {
          if (!opening) details.open = false;
          details.classList.remove('is-closing');
          details.style.overflow = '';
          anim = null;
        };
      });
    });
  };

  /* ── 9. Phone menu: full-screen chocolate panel ─────────────────── */
  const phoneMenu = () => {
    const menu = document.querySelector('[data-bc-menu]');
    const summary = menu && menu.querySelector(':scope > summary');
    const panel = menu && menu.querySelector('.bc-menu__panel');
    if (!summary || !panel) return;
    const header = menu.closest('.bc-header') || document.querySelector('.bc-header');
    menu.classList.add('is-ready');
    let shutTimer = 0;
    const place = () => {
      const bottom = header ? header.getBoundingClientRect().bottom : 0;
      panel.style.setProperty('--bc-menu-top', `${Math.max(0, Math.round(bottom))}px`);
    };
    const open = () => {
      clearTimeout(shutTimer);
      place();
      menu.open = true;
      html.classList.add('bc-menu-open');
      requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.toggle('is-open', menu.open)));
    };
    const close = (instant) => {
      menu.classList.remove('is-open');
      html.classList.remove('bc-menu-open');
      clearTimeout(shutTimer);
      if (instant === true || reduce) menu.open = false;
      else shutTimer = setTimeout(() => (menu.open = false), 560);
    };
    summary.addEventListener('click', (event) => {
      event.preventDefault();
      if (menu.classList.contains('is-open')) close();
      else open();
    });
    menu.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !menu.open) return;
      close();
      summary.focus();
    });
    panel.addEventListener('click', (event) => {
      if (event.target.closest('a')) close();
    });
    window.addEventListener('resize', () => {
      if (!menu.open) return;
      if (window.innerWidth >= 990) close(true);
      else place();
    });
    // A tap on the bag, Buy or the blue strip shuts the menu from bc-theme.js. However it shuts, let the page scroll again.
    menu.addEventListener('toggle', () => {
      if (!menu.open) close(true);
    });
    // Coming back with the browser's Back button: never land on an open menu.
    window.addEventListener('pageshow', () => close(true));
  };

  /* ── 10. Product photos: full screen and zoom ───────────────────── */
  const lightbox = () => {
    const slides = [...document.querySelectorAll('.bc-gallery__slide:not(.bc-gallery__slide--video)')].filter((slide) => slide.querySelector('img'));
    if (!slides.length) return;
    let box = null;
    let img = null;
    let thumb = null;
    let returnFocus = null;
    let scale = 1;
    let tx = 0;
    let ty = 0;
    const pointers = new Map();
    let gesture = null;
    let lastTap = { t: 0, x: 0, y: 0 };

    const largest = (el) => {
      const set = el.getAttribute('srcset');
      if (set) {
        const best = set
          .split(',')
          .map((entry) => entry.trim().split(/\s+/))
          .map(([url, size]) => ({ url, w: parseInt(size, 10) || 0 }))
          .sort((a, b) => b.w - a.w)[0];
        if (best && best.url) return best.url;
      }
      return el.currentSrc || el.src;
    };
    const apply = (animate) => {
      img.style.transition = animate ? 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
      img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
      box.classList.toggle('is-zoomed', scale > 1.01);
    };
    const fitPan = () => {
      const maxX = Math.max(0, (img.offsetWidth * scale - window.innerWidth) / 2);
      const maxY = Math.max(0, (img.offsetHeight * scale - window.innerHeight) / 2);
      tx = clamp(tx, -maxX, maxX);
      ty = clamp(ty, -maxY, maxY);
    };
    // Zoom so the point under the finger or cursor stays put.
    const zoomAt = (x, y, next) => {
      next = clamp(next, 1, 4);
      const cx = window.innerWidth / 2 + tx;
      const cy = window.innerHeight / 2 + ty;
      const k = next / scale;
      tx = x - (x - cx) * k - window.innerWidth / 2;
      ty = y - (y - cy) * k - window.innerHeight / 2;
      scale = next;
      if (scale <= 1.01) {
        scale = 1;
        tx = 0;
        ty = 0;
      }
      fitPan();
    };
    const fromThumb = () => {
      const a = thumb.getBoundingClientRect();
      const b = img.getBoundingClientRect();
      if (!a.width || !b.width) return null;
      return `translate(${a.left + a.width / 2 - (b.left + b.width / 2)}px, ${a.top + a.height / 2 - (b.top + b.height / 2)}px) scale(${a.width / b.width})`;
    };
    const close = () => {
      if (!box || !box.classList.contains('is-open')) return;
      const back = scale === 1 && !reduce ? fromThumb() : null;
      box.classList.remove('is-open');
      html.classList.remove('bc-lightbox-open');
      if (back) img.animate([{ transform: img.style.transform || 'none' }, { transform: back }], { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      returnFocus?.focus({ preventScroll: true });
    };
    const open = (slide) => {
      if (!box) build();
      thumb = slide.querySelector('img');
      returnFocus = document.activeElement;
      img.alt = thumb.alt || '';
      img.src = thumb.currentSrc || thumb.src;
      const big = largest(thumb);
      if (big && big !== img.src) {
        const pre = new Image();
        pre.onload = () => {
          if (thumb && thumb === slide.querySelector('img')) img.src = big;
        };
        pre.src = big;
      }
      scale = 1;
      tx = 0;
      ty = 0;
      apply(false);
      box.classList.add('is-open');
      html.classList.add('bc-lightbox-open');
      box.querySelector('.bc-lightbox__close').focus({ preventScroll: true });
      if (!reduce) {
        requestAnimationFrame(() => {
          const start = fromThumb();
          if (start) img.animate([{ transform: start }, { transform: 'none' }], { duration: 440, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        });
      }
    };
    const onDown = (event) => {
      event.preventDefault();
      box.querySelector('.bc-lightbox__stage').setPointerCapture?.(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const pts = [...pointers.values()];
      if (pts.length === 2) {
        gesture = {
          type: 'pinch',
          dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
          scale,
          moved: true,
        };
      } else if (pts.length === 1) {
        gesture = { type: 'pan', x: event.clientX, y: event.clientY, tx, ty, t: performance.now(), moved: false, kind: event.pointerType };
      }
    };
    const onMove = (event) => {
      if (!pointers.has(event.pointerId) || !gesture) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const pts = [...pointers.values()];
      if (gesture.type === 'pinch' && pts.length >= 2) {
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        zoomAt((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2, gesture.scale * (dist / gesture.dist));
        apply(false);
      } else if (gesture.type === 'pan') {
        const dx = event.clientX - gesture.x;
        const dy = event.clientY - gesture.y;
        if (Math.hypot(dx, dy) > 6) gesture.moved = true;
        if (scale > 1) {
          tx = gesture.tx + dx;
          ty = gesture.ty + dy;
          fitPan();
        } else if (gesture.kind !== 'mouse') {
          // Not zoomed: drag down to put it away.
          ty = Math.max(0, dy);
          box.style.setProperty('--bc-lightbox-fade', String(1 - Math.min(0.6, ty / 400)));
        }
        apply(false);
      }
    };
    const onUp = (event) => {
      pointers.delete(event.pointerId);
      if (!gesture) return;
      const done = gesture;
      if (pointers.size > 0) {
        // One finger lifted from a pinch: carry on panning with the other.
        const [rest] = [...pointers.values()];
        gesture = { type: 'pan', x: rest.x, y: rest.y, tx, ty, t: performance.now(), moved: true, kind: 'touch' };
        return;
      }
      gesture = null;
      box.style.removeProperty('--bc-lightbox-fade');
      if (done.type === 'pan' && scale === 1 && done.kind !== 'mouse' && ty > 120) {
        close();
        return;
      }
      if (done.type === 'pan' && !done.moved && performance.now() - done.t < 300) {
        const now = performance.now();
        const near = Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 40;
        if (done.kind === 'mouse' || (now - lastTap.t < 320 && near)) {
          zoomAt(event.clientX, event.clientY, scale > 1 ? 1 : 2.5);
          lastTap = { t: 0, x: 0, y: 0 };
        } else {
          lastTap = { t: now, x: event.clientX, y: event.clientY };
        }
      }
      if (scale === 1) {
        tx = 0;
        ty = 0;
      }
      apply(true);
    };
    const build = () => {
      box = document.createElement('div');
      box.className = 'bc-lightbox';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-label', 'Product photo');
      box.innerHTML =
        '<button type="button" class="bc-lightbox__close" aria-label="Close photo">' +
        '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
        '</button><div class="bc-lightbox__stage"><img class="bc-lightbox__img" alt="" draggable="false"></div>' +
        '<p class="bc-lightbox__hint">Pinch, double-tap or scroll to zoom</p>';
      document.body.appendChild(box);
      img = box.querySelector('.bc-lightbox__img');
      const stage = box.querySelector('.bc-lightbox__stage');
      box.querySelector('.bc-lightbox__close').addEventListener('click', close);
      box.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') close();
        if (event.key === 'Tab') {
          event.preventDefault();
          box.querySelector('.bc-lightbox__close').focus();
        }
      });
      stage.addEventListener('pointerdown', onDown);
      stage.addEventListener('pointermove', onMove);
      stage.addEventListener('pointerup', onUp);
      stage.addEventListener('pointercancel', onUp);
      stage.addEventListener(
        'wheel',
        (event) => {
          event.preventDefault();
          zoomAt(event.clientX, event.clientY, scale * Math.exp(-event.deltaY * 0.0022));
          apply(false);
        },
        { passive: false }
      );
      window.addEventListener('resize', () => {
        if (!box.classList.contains('is-open')) return;
        fitPan();
        apply(false);
      });
    };
    slides.forEach((slide) => {
      slide.classList.add('bc-zoomable');
      slide.addEventListener('click', (event) => {
        if (event.target.closest('a, button, video')) return;
        open(slide);
      });
    });
  };

  /* ── 11. The stamp: thumps down, turns, spins up when you point or scroll ── */
  const stamps = () => {
    document.querySelectorAll('[data-bc-stamp]').forEach((stamp) => {
      const ring = stamp.querySelector('.bc-stamp__ring');
      if (!ring || reduce || !ring.animate || stamp.dataset.bcStampReady) return;
      stamp.dataset.bcStampReady = 'true';
      const spin = ring.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 26000, iterations: Infinity });
      // Speed: a little faster while you point at the bar, a lot faster while you scroll, then it coasts back.
      let rate = 1;
      let hover = 1;
      let scrollBoost = 1;
      let frame = 0;
      let last = 0;
      const glide = (now) => {
        const dt = Math.min(100, now - (last || now - 16));
        last = now;
        const goal = Math.max(hover, scrollBoost);
        rate += (goal - rate) * (1 - Math.exp(-dt / 180));
        if (Math.abs(goal - rate) < 0.02) rate = goal;
        spin.playbackRate = rate;
        frame = rate === goal ? 0 : requestAnimationFrame(glide);
        if (!frame) last = 0;
      };
      const wake = () => {
        if (!frame) frame = requestAnimationFrame(glide);
      };
      const zone = stamp.closest('.bc-ring--solo') || stamp;
      zone.addEventListener('pointerenter', (event) => {
        if (event.pointerType !== 'mouse') return;
        hover = 6;
        wake();
      });
      zone.addEventListener('pointerleave', () => {
        hover = 1;
        wake();
      });
      let visible = false;
      let lastY = window.scrollY;
      let lastT = performance.now();
      let coast = 0;
      window.addEventListener(
        'scroll',
        () => {
          const now = performance.now();
          const speed = (Math.abs(window.scrollY - lastY) / Math.max(16, now - lastT)) * 1000; // px a second
          lastY = window.scrollY;
          lastT = now;
          if (!visible) return;
          scrollBoost = Math.min(12, 1 + speed / 120);
          wake();
          clearTimeout(coast);
          coast = setTimeout(() => {
            scrollBoost = 1;
            wake();
          }, 160);
        },
        { passive: true }
      );
      // The first time it comes into view it thumps down onto the page, like a rubber stamp.
      let stamped = false;
      watch(stamp, (isVisible) => {
        visible = isVisible;
        if (isVisible) spin.play();
        else spin.pause();
        if (!isVisible || stamped) return;
        stamped = true;
        stamp.animate(
          [
            { scale: '1.8', opacity: 0 },
            { scale: '0.9', opacity: 1, offset: 0.55 },
            { scale: '1.05', offset: 0.75 },
            { scale: '1' },
          ],
          { duration: 620, delay: 380, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)', fill: 'backwards' }
        );
      });
    });
  };

  /* ── 12. Melted chocolate: room to rise into, and only moving on screen ── */
  const melts = () => {
    document.querySelectorAll('[data-bc-melt]').forEach((melt) => {
      if (melt.dataset.bcMeltReady) return;
      melt.dataset.bcMeltReady = 'true';
      // The melt rises above the footer, so the page's last section must end with at least that much of
      // its own space (its own colour shows behind the chocolate). Short pages get a little padding added.
      const main = document.getElementById('MainContent');
      const lastSection = main && main.lastElementChild;
      const visual = lastSection && [...lastSection.children].reverse().find((el) => !/^(LINK|STYLE|SCRIPT|TEMPLATE)$/.test(el.tagName));
      const makeRoom = () => {
        if (!visual) return;
        visual.style.paddingBottom = '';
        const need = melt.offsetHeight + 16;
        if (!melt.offsetHeight) return;
        const has = parseFloat(getComputedStyle(visual).paddingBottom) || 0;
        if (has < need) visual.style.paddingBottom = `${Math.ceil(need)}px`;
      };
      makeRoom();
      window.addEventListener('resize', makeRoom);
      if (!reduce) watch(melt, (visible) => melt.classList.toggle('is-live', visible), '120px 0px');
    });
  };

  /* ── 13. "How warm is your room?" melt slider (FAQ storage answer) ── */
  const meltDemos = () => {
    document.querySelectorAll('[data-bc-melt-demo]').forEach((demo) => {
      if (demo.dataset.bcMeltReady) return;
      demo.dataset.bcMeltReady = 'true';
      const input = demo.querySelector('[data-bc-melt-input]');
      const temp = demo.querySelector('[data-bc-melt-temp]');
      const note = demo.querySelector('[data-bc-melt-note]');
      const bar = demo.querySelector('[data-bc-melt-bar]');
      const wobble = demo.querySelector('feDisplacementMap');
      if (!input || !temp || !note || !bar) return;
      const NOTES = {
        ok: 'Crisp. A cool shelf is fine.',
        soft: 'Going soft. Fridge it, then give it ten minutes out before eating.',
        melted: "That's a drink now. Fridge it, always.",
      };
      const update = () => {
        const t = Number(input.value);
        const heat = clamp((t - 25) / 12, 0, 1); // 0 at 25°C and below, 1 at 37°C and up
        const state = t >= 32 ? 'melted' : t >= 25 ? 'soft' : 'ok';
        temp.textContent = `${t}°C`;
        demo.style.setProperty('--heat', heat.toFixed(3));
        input.style.setProperty('--fill', `${(((t - 15) / 25) * 100).toFixed(1)}%`);
        // The wobble filter only runs once the bar is actually warm.
        bar.style.filter = heat > 0 ? bar.dataset.filter : '';
        if (wobble) wobble.setAttribute('scale', (heat * 14).toFixed(1));
        if (demo.dataset.state !== state) {
          demo.dataset.state = state;
          note.textContent = NOTES[state];
        }
      };
      input.addEventListener('input', update);
      update();
    });
  };

  const init = () => {
    words();
    reveals();
    press();
    navPill();
    accordions();
    phoneMenu();
    lightbox();
    stamps();
    melts();
    meltDemos();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  document.addEventListener('shopify:section:load', () => {
    words();
    reveals();
    accordions();
    stamps();
    melts();
    meltDemos();
  });
})();
