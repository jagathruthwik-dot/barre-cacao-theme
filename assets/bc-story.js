/*
  BC · Scroll story (sections/bc-flavour.liquid). As the visitor scrolls through the pinned stage:
  the ingredient pieces ease out from behind the bar, the wrapper slides off, the bar snaps in two,
  crumbs burst and fall, and the notes appear one by one.

  The animation follows the scroll through a soft two-stage smoother, so a mouse wheel's steps
  turn into one continuous glide, and the script rests once the scroll has settled. The pieces'
  gentle idle float is a CSS animation (bc-ring.css), so it costs the page nothing.
  Without JS, or with reduced motion, it is a still picture with every note listed.
*/
(() => {
  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));
  const span = (p, from, to) => clamp((p - from) / (to - from));
  const smooth = (t) => t * t * (3 - 2 * t);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  // Even glide with a small settle at the end: passes its mark by 3.5% and comes back.
  // (Scroll-driven, so the speed is spread evenly; a spring here would make pieces dart.)
  const glide = (t) => smooth(t) + 0.035 * Math.sin(Math.PI * span(t, 0.55, 1));
  // The same soft spring as the homepage bars: starts from rest, passes its mark by about 3%, settles.
  const ZETA = 0.75;
  const OMEGA = 8;
  const OMEGA_D = OMEGA * Math.sqrt(1 - ZETA * ZETA);
  const spring = (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const decay = Math.exp(-ZETA * OMEGA * t);
    return 1 - decay * (Math.cos(OMEGA_D * t) + ((ZETA * OMEGA) / OMEGA_D) * Math.sin(OMEGA_D * t));
  };

  // Where each beat sits in the pinned scroll (0 = stage sticks, 1 = stage lets go).
  const PEEL = [0.04, 0.34];
  const SNAP = [0.36, 0.58];
  const NOTES = [0.6, 0.94];
  // How quickly the animation catches up with the scroll (ms, per smoothing stage).
  const FOLLOW_MS = 85;

  const num = (el, prop) => parseFloat(getComputedStyle(el).getPropertyValue(prop)) || 0;

  class Story {
    constructor(root) {
      this.root = root;
      this.pin = root.querySelector('.bc-story__pin');
      this.wrap = root.querySelector('.bc-story__wrap');
      this.top = root.querySelector('.bc-story__half--top');
      this.bottom = root.querySelector('.bc-story__half--bottom');
      this.notes = [...root.querySelectorAll('[data-bc-story-note]')];
      this.bits = [...root.querySelectorAll('.bc-story__bit')].map((el, i) => ({
        el,
        x: num(el, '--x') / 100,
        y: num(el, '--y') / 100,
        spin: num(el, '--spin'),
        depth: num(el, '--depth') || 1,
        seed: i * 1.7 + 0.4,
        // Staggered: each piece leaves the bar a beat after the one before.
        start: 0.04 + i * 0.026,
      }));
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 10;
      this.crumbs = [...root.querySelectorAll('.bc-story__crumbs i')].map((el, i) => ({
        el,
        cx: num(el, '--cx') * rem,
        cy: num(el, '--cy') * rem,
        turn: i % 2 ? 1 : -1,
      }));
      // The idle float: sizes and timings per piece, run by CSS (no work for this script).
      this.bits.forEach((b) => {
        b.el.style.setProperty('--float-x', `${(4 * b.depth).toFixed(1)}px`);
        b.el.style.setProperty('--float-y', `${(-6 * b.depth).toFixed(1)}px`);
        b.el.style.setProperty('--float-d', `${(4.2 + (b.seed % 2.4)).toFixed(2)}s`);
        b.el.style.setProperty('--float-delay', `-${(b.seed % 5).toFixed(2)}s`);
      });
      root.classList.add('is-live');
      this.measure();
      const now = this.read();
      // Start where the page already is (e.g. after a reload part-way down), not from zero.
      this.mid = { ...now };
      this.cur = { ...now };
      this.render(performance.now());
    }

    measure() {
      this.stickTop = parseFloat(getComputedStyle(this.pin).top) || 0;
      this.w = this.pin.clientWidth;
      this.h = this.pin.clientHeight;
    }

    // Where the scroll says we should be. p: through the pinned stage; arrive: stage scrolling into view.
    read() {
      const rect = this.root.getBoundingClientRect();
      const travel = this.root.offsetHeight - this.pin.offsetHeight;
      const viewport = window.innerHeight;
      return {
        p: travel > 0 ? clamp((this.stickTop - rect.top) / travel) : 0,
        arrive: clamp((viewport - rect.top) / Math.max(1, viewport - this.stickTop)),
      };
    }

    // Two smoothing stages in a row: no jumps, and no sudden starts or stops either.
    follow(dt) {
      const target = this.read();
      const k = 1 - Math.exp(-dt / FOLLOW_MS);
      let moving = false;
      ['p', 'arrive'].forEach((key) => {
        this.mid[key] += (target[key] - this.mid[key]) * k;
        this.cur[key] += (this.mid[key] - this.cur[key]) * k;
        if (Math.abs(target[key] - this.cur[key]) < 0.0004) {
          this.mid[key] = this.cur[key] = target[key];
        } else {
          moving = true;
        }
      });
      return moving;
    }

    render(now) {
      const { p, arrive } = this.cur;
      const { w, h } = this;

      // Wrapper: slides off up and to the right (clear of the heading) with a slight lift, fading as it goes.
      const peel = smooth(span(p, PEEL[0], PEEL[1]));
      if (this.wrap) {
        this.wrap.style.transform = `translate3d(${(peel * 70).toFixed(2)}%, ${(-peel * 70).toFixed(2)}%, 0) rotate(${(peel * 14).toFixed(2)}deg) scale(${(1 + Math.sin(Math.PI * peel) * 0.035).toFixed(4)})`;
        this.wrap.style.opacity = (1 - smooth(span(peel, 0.5, 0.95))).toFixed(3);
      }

      // Snap: the halves crack apart on the spring and settle; the broken edge shows.
      const snap = span(p, SNAP[0], SNAP[1]);
      const sep = spring(snap);
      if (this.top) {
        this.top.style.transform = `translate(${(-6 * sep).toFixed(2)}%, ${(-8 * sep).toFixed(2)}%) rotate(${(-9 * sep).toFixed(2)}deg)`;
      }
      if (this.bottom) {
        this.bottom.style.transform = `translate(${(6 * sep).toFixed(2)}%, ${(8 * sep).toFixed(2)}%) rotate(${(8 * sep).toFixed(2)}deg)`;
      }
      this.root.style.setProperty('--bc-p2', smooth(clamp(snap * 4)).toFixed(3));

      // Crumbs: burst out at the snap, fall a little and fade.
      const burst = span(p, SNAP[0] + 0.005, SNAP[0] + 0.22);
      const out = easeOut(burst);
      this.crumbs.forEach((c) => {
        const fall = burst * burst * 90;
        c.el.style.transform = `translate(${(c.cx * out).toFixed(1)}px, ${(c.cy * out + fall).toFixed(1)}px) rotate(${(burst * 240 * c.turn).toFixed(1)}deg) scale(${(0.6 + 0.4 * smooth(clamp(burst * 5))).toFixed(3)})`;
        c.el.style.opacity = (smooth(clamp(burst * 8)) * (1 - smooth(span(burst, 0.55, 1)))).toFixed(3);
      });

      // The snap sends a small push through the pieces nearby.
      const push = 1 + 0.07 * Math.sin(Math.PI * span(p, SNAP[0], SNAP[0] + 0.12));

      // Pieces: ease out from behind the bar in turn, on a slight arc, then drift with the scroll (CSS adds the float).
      this.bits.forEach((b) => {
        const e = span(arrive, b.start, b.start + 0.6);
        const f = glide(e);
        let tx = (b.x * 0.08 + (b.x - b.x * 0.08) * f) * w * push;
        let ty = (b.y * 0.08 + (b.y - b.y * 0.08) * f) * h * push;
        ty -= Math.sin(Math.PI * clamp(e)) * 0.06 * h * b.depth;
        ty -= p * b.depth * 0.1 * h;
        const rot = b.spin * f + p * b.depth * 70;
        const scale = b.depth * (0.35 + 0.65 * f);
        b.el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
        b.el.style.opacity = smooth(clamp(e * 3)).toFixed(3);
      });

      // Notes, one at a time.
      const shown = Math.ceil(span(p, NOTES[0], NOTES[1]) * this.notes.length);
      this.notes.forEach((note, i) => {
        note.classList.toggle('is-on', i < shown);
        note.classList.toggle('is-current', i === shown - 1);
      });
    }
  }

  const stories = new Map(); // root → Story
  const onScreen = new Set();
  let frame = 0;
  let last = 0;

  const loop = (now) => {
    // Capped so a long pause (tab in the background) doesn't fling things, but a slow device still keeps up.
    const dt = Math.min(250, now - (last || now));
    last = now;
    let moving = false;
    onScreen.forEach((story) => {
      if (story.follow(dt)) moving = true;
      story.render(now);
    });
    frame = onScreen.size && moving ? requestAnimationFrame(loop) : 0;
    if (!frame) last = 0;
  };

  const watch = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const story = stories.get(entry.target);
        if (!story) return;
        if (entry.isIntersecting) onScreen.add(story);
        else onScreen.delete(story);
      });
      if (onScreen.size && !frame) frame = requestAnimationFrame(loop);
    },
    { rootMargin: '50% 0px' }
  );

  const init = (scope = document) => {
    if (reduceMotionQuery.matches) return;
    scope.querySelectorAll('[data-bc-story]').forEach((root) => {
      if (stories.has(root)) return;
      stories.set(root, new Story(root));
      watch.observe(root);
    });
  };

  const wake = () => {
    if (onScreen.size && !frame) frame = requestAnimationFrame(loop);
  };
  window.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', () => {
    stories.forEach((story) => story.measure());
    wake();
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => init());
  } else {
    init();
  }
  document.addEventListener('shopify:section:load', (event) => init(event.target));
})();
