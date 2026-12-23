/* BC · Bar ring (sections/bc-ring.liquid). Turns the ring of bars on scroll, drag, swipe, arrows and keys. */
(() => {
  const STEP_DEG = 34; // angle between neighbouring bars
  const FACE_TURN = 0.5; // how much a bar turns away as it goes round (1 = faces straight out of the ring)
  const HIDE_DEG = 95; // bars further round than this are hidden
  const MIN_SLOTS = 7; // enough bars to fill the visible arc, so the loop never shows a gap
  const DRAG_CLICK_PX = 6;
  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const mod = (n, m) => ((n % m) + m) % m;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  // Shortest signed distance from the front, in slots.
  const wrapHalf = (n, m) => mod(n + m / 2, m) - m / 2;
  // Colours in OKLab (perceptual), for clean blends between the bars' glow colours.
  const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  const hexToOklab = (hex) => {
    const raw = String(hex).trim().replace('#', '');
    const full = raw.length === 3 ? raw.replace(/./g, (c) => c + c) : raw;
    if (!/^[0-9a-f]{6}$/i.test(full)) return null;
    const n = parseInt(full, 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => toLinear(c / 255));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const oklabToCss = ([L, A, B]) => {
    const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3);
    const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3);
    const s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ].map((c) => Math.round(toGamma(Math.min(1, Math.max(0, c))) * 255));
    return `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;
  };
  // Lingers on whole numbers so each bar rests in front while scrolling.
  const easeSteps = (n) => {
    const whole = Math.floor(n);
    const f = n - whole;
    return whole + (f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2);
  };

  class BarRing {
    constructor(root) {
      this.root = root;
      this.pin = root.querySelector('.bc-ring__pin');
      this.viewport = root.querySelector('[data-bc-ring-viewport]');
      this.list = root.querySelector('[data-bc-ring-bars]');
      this.glow = root.querySelector('.bc-ring__glow');
      this.infos = [...root.querySelectorAll('[data-bc-ring-info]')];
      this.names = root.querySelector('[data-bc-ring-names]');
      this.items = [...root.querySelectorAll('[data-bc-ring-item]')];
      this.count = this.items.length;
      if (!this.count) return;

      this.pinned = root.classList.contains('bc-ring--pin');
      this.scrollBase = 0;
      this.offset = 0;
      this.pos = 0;
      this.active = -1;
      this.frame = 0;
      this.drag = null;
      this.wheelTimer = 0;
      this.scrollTimer = 0;

      this.fillSlots();
      root.classList.add('is-ready');
      this.measure();
      this.bind();
      this.readScroll(true);
      // Entrance state. reveal: 0 = the stack is hidden just below its spot, 1 = in place.
      // spreadAt(distance): 0 = the bar sits in the stack, 1 = on its spot in the ring.
      this.reveal = 1;
      this.spreadAt = () => 1;
      if (this.count > 1 && document.documentElement.classList.contains('bc-intro-playing')) {
        // After the entry screen: the bars rise as one neat stack, then deal out into the ring.
        this.reveal = 0;
        this.spreadAt = () => 0;
        this.pos = this.target;
        this.root.classList.add('is-entering');
        this.render();
        document.addEventListener('bc:intro:done', () => this.enter(), { once: true });
      } else {
        this.pos = reduceMotionQuery.matches ? this.target : this.target - 2.5;
        this.render();
        this.tick();
      }
    }

    // The stack rises into place, then the bars deal out to their spots one after another,
    // nearest first, each on a soft spring. No spinning, nothing flying in from off-screen.
    enter() {
      const RISE = 560;
      const DEAL_START = 420;
      const DEAL_GAP = 120;
      const DEAL = 1300;
      const easeOut = (t) => 1 - Math.pow(1 - t, 3);
      // A damped spring that starts from rest: eases out of the stack, glides, passes its
      // spot by about 3% and settles back. (Damping 0.75; at t = 1 it is within 0.3%.)
      const ZETA = 0.75;
      const OMEGA = 8;
      const OMEGA_D = OMEGA * Math.sqrt(1 - ZETA * ZETA);
      const settle = (t) => {
        if (t >= 1) return 1;
        const decay = Math.exp(-ZETA * OMEGA * t);
        return 1 - decay * (Math.cos(OMEGA_D * t) + ((ZETA * OMEGA) / OMEGA_D) * Math.sin(OMEGA_D * t));
      };
      const far = Math.ceil(this.count / 2);
      const end = DEAL_START + far * DEAL_GAP + DEAL;
      const start = performance.now();
      let textShown = false;
      const run = (now) => {
        const t = now - start;
        this.reveal = easeOut(clamp(t / RISE, 0, 1));
        this.spreadAt = (distance) => settle(clamp((t - DEAL_START - Math.round(distance) * DEAL_GAP) / DEAL, 0, 1));
        // Bring the words in while the last bars are still settling.
        if (!textShown && t > end - 450) {
          textShown = true;
          this.root.classList.remove('is-entering');
        }
        this.render();
        if (t < end) {
          requestAnimationFrame(run);
        } else {
          this.reveal = 1;
          this.spreadAt = () => 1;
          this.root.classList.remove('is-entering');
          this.render();
        }
      };
      requestAnimationFrame(run);
    }

    get target() {
      return this.scrollBase + this.offset;
    }

    // Repeat the bars (and their names) until the visible arc is full.
    fillSlots() {
      this.slots = [...this.items];
      this.labels = this.names ? [...this.names.querySelectorAll('[data-bc-ring-label]')] : [];
      if (this.count < 2) return;
      const copies = Math.ceil(MIN_SLOTS / this.count);
      for (let c = 1; c < copies; c += 1) {
        this.items.forEach((item, i) => {
          const clone = item.cloneNode(true);
          clone.setAttribute('aria-hidden', 'true');
          [...clone.attributes].forEach((attr) => {
            if (attr.name.startsWith('data-shopify')) clone.removeAttribute(attr.name);
          });
          clone.querySelector('[data-bc-ring-bar]').tabIndex = -1;
          // Copies must paint with the wrapper art straight away, not a blank bar.
          clone.querySelectorAll('img').forEach((img) => {
            img.decoding = 'sync';
            img.alt = '';
          });
          this.list.appendChild(clone);
          this.slots.push(clone);
          if (this.names) {
            const label = this.labels[i].cloneNode(true);
            this.names.appendChild(label);
            this.labels.push(label);
          }
        });
      }
    }

    measure() {
      window.bcRingFit?.(this.root); // sections/bc-ring.liquid
      const width = this.viewport.clientWidth;
      const barWidth = this.slots[0].offsetWidth || 200;
      this.radius = clamp(width * 0.42, barWidth * 1.5, barWidth * 3.1);
      this.dragUnit = Math.sin((STEP_DEG * Math.PI) / 180) * this.radius * 1.15;
      this.labelGap = this.labels.reduce((max, label) => Math.max(max, label.offsetWidth), 0) + 48;
    }

    bind() {
      this.root.querySelector('[data-bc-ring-prev]')?.addEventListener('click', () => this.step(-1));
      this.root.querySelector('[data-bc-ring-next]')?.addEventListener('click', () => this.step(1));

      this.list.addEventListener('click', (event) => this.onBarClick(event));
      this.viewport.addEventListener('pointerdown', (event) => this.onPointerDown(event));
      window.addEventListener('pointermove', (event) => this.onPointerMove(event));
      window.addEventListener('pointerup', () => this.onPointerUp());
      window.addEventListener('pointercancel', () => this.onPointerUp());
      this.viewport.addEventListener('pointerleave', () => this.setTilt(0, 0));
      this.viewport.addEventListener('wheel', (event) => this.onWheel(event), { passive: false });

      this.root.addEventListener('keydown', (event) => {
        // Arrow keys in a text field move the cursor, not the ring (the "Notify me" email field).
        if (event.target.closest('input, textarea, select')) return;
        if (event.key === 'ArrowLeft') this.step(-1);
        if (event.key === 'ArrowRight') this.step(1);
      });
      // Bring a bar to the front from elsewhere (bc-notify.js, after Shopify's sign-up check).
      this.root.addEventListener('bc:ring:show', (event) => this.show(Number(event.detail.index)));

      window.addEventListener('scroll', () => this.onScroll(), { passive: true });
      window.addEventListener('resize', () => {
        this.measure();
        this.onScroll();
        this.render();
      });
      // The brand fonts can arrive after the first measure, and lines may break differently.
      if (document.fonts) {
        document.fonts.ready.then(() => {
          this.measure();
          this.render();
        });
      }
      // A phone's keyboard can shorten the screen: hold the height while someone types, so the email field stays put.
      this.root.addEventListener('focusin', (event) => {
        clearTimeout(this.typingTimer);
        if (event.target.matches('input')) this.root.style.setProperty('--bc-ring-h', getComputedStyle(this.pin).minHeight);
      });
      // Let go only once the tap that ended it is over, or the button under the finger moves away before it is pressed.
      this.root.addEventListener('focusout', () => {
        clearTimeout(this.typingTimer);
        this.typingTimer = setTimeout(() => {
          this.root.style.removeProperty('--bc-ring-h');
          this.measure();
          this.render();
        }, 400);
      });
    }

    step(by) {
      if (this.count < 2) return;
      this.offset = Math.round(this.offset) + by;
      this.tick();
    }

    // How far through the bars the page scroll is (0 → count - 1), or null when not pinned.
    scrollProgress() {
      if (!this.pinned || this.count < 2) return null;
      const travel = this.root.offsetHeight - this.pin.offsetHeight;
      if (travel <= 0) return null;
      const stickTop = parseFloat(getComputedStyle(this.pin).top) || 0;
      const progress = clamp((stickTop - this.root.getBoundingClientRect().top) / travel, 0, 1);
      return progress * (this.count - 1);
    }

    readScroll(settle) {
      const progress = this.scrollProgress();
      if (progress === null) return;
      this.scrollBase = settle ? Math.round(progress) : easeSteps(progress);
    }

    // The ring follows the scroll, then settles on the nearest bar once scrolling stops.
    onScroll() {
      const before = this.scrollBase;
      this.readScroll(false);
      clearTimeout(this.scrollTimer);
      this.scrollTimer = setTimeout(() => {
        this.readScroll(true);
        this.tick();
      }, 140);
      if (before !== this.scrollBase) this.tick();
    }

    onBarClick(event) {
      const item = event.target.closest('[data-bc-ring-item]');
      if (!item) return;
      if (this.dragMoved) {
        event.preventDefault();
        return;
      }
      const distance = Math.round(wrapHalf(this.slots.indexOf(item) - this.target, this.slots.length));
      if (distance !== 0) {
        this.step(distance);
      } else if (item.dataset.url) {
        window.location.href = item.dataset.url;
      }
    }

    onPointerDown(event) {
      this.dragMoved = false;
      if (this.count < 2 || event.button > 0 || event.target.closest('.bc-ring__arrow')) return;
      this.drag = { x: event.clientX, offset: this.offset, lastX: event.clientX, lastT: event.timeStamp, speed: 0 };
    }

    onPointerMove(event) {
      if (!this.drag) {
        if (event.pointerType === 'mouse') this.tiltFromPointer(event);
        return;
      }
      const dx = event.clientX - this.drag.x;
      if (Math.abs(dx) > DRAG_CLICK_PX) {
        this.dragMoved = true;
        this.root.classList.add('is-dragging');
      }
      const dt = event.timeStamp - this.drag.lastT;
      if (dt > 0) this.drag.speed = (event.clientX - this.drag.lastX) / dt;
      this.drag.lastX = event.clientX;
      this.drag.lastT = event.timeStamp;
      this.offset = this.drag.offset - dx / this.dragUnit;
      this.setTilt(0, 0);
      this.tick();
    }

    onPointerUp() {
      if (!this.drag) return;
      // A quick flick carries on to the next bar.
      const flick = Math.abs(this.drag.speed) > 0.5 ? -Math.sign(this.drag.speed) * 0.4 : 0;
      this.offset = Math.round(this.target + flick) - this.scrollBase;
      this.drag = null;
      this.root.classList.remove('is-dragging');
      this.tick();
    }

    // Sideways trackpad swipes turn the ring; up/down scrolling is left alone.
    onWheel(event) {
      if (this.count < 2) return;
      // Sideways swipes always turn the ring. Up/down does too when the page itself has nowhere to scroll.
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const pageScrolls = document.documentElement.scrollHeight > window.innerHeight + 8;
      if (!sideways && pageScrolls) return;
      event.preventDefault();
      this.offset += (sideways ? event.deltaX : event.deltaY) / (this.dragUnit * 1.6);
      clearTimeout(this.wheelTimer);
      this.wheelTimer = setTimeout(() => {
        this.offset = Math.round(this.target) - this.scrollBase;
        this.tick();
      }, 160);
      this.tick();
    }

    tiltFromPointer(event) {
      if (reduceMotionQuery.matches) return;
      const rect = this.viewport.getBoundingClientRect();
      if (event.clientY < rect.top || event.clientY > rect.bottom) return;
      const nx = clamp((event.clientX - rect.left) / rect.width - 0.5, -0.5, 0.5);
      const ny = clamp((event.clientY - rect.top) / rect.height - 0.5, -0.5, 0.5);
      this.setTilt(nx, ny);
    }

    setTilt(nx, ny) {
      this.root.style.setProperty('--bc-tilt-y', `${(nx * 32).toFixed(2)}deg`);
      this.root.style.setProperty('--bc-tilt-x', `${(ny * -18).toFixed(2)}deg`);
      this.root.style.setProperty('--bc-shine', `${(60 - nx * 120).toFixed(1)}%`);
    }

    tick() {
      if (this.frame) return;
      const run = () => {
        const gap = this.target - this.pos;
        if (reduceMotionQuery.matches || Math.abs(gap) < 0.001) {
          this.pos = this.target;
          this.frame = 0;
        } else {
          this.pos += gap * (this.drag ? 0.35 : 0.11);
          this.frame = requestAnimationFrame(run);
        }
        this.render();
      };
      this.frame = requestAnimationFrame(run);
    }

    render() {
      const total = this.slots.length;
      let frontSlot = 0;
      let frontDistance = Infinity;

      this.slots.forEach((slot, i) => {
        const d = total > 1 ? wrapHalf(i - this.pos, total) : 0;
        const spread = this.spreadAt(Math.abs(d));
        const deg = d * STEP_DEG * spread;
        const rad = (deg * Math.PI) / 180;
        const near = Math.max(0, 1 - Math.abs(d)) * spread;
        // In the stack the bars sit just behind each other, slightly offset, like a squared-up deck.
        const stack = 1 - clamp(spread, 0, 1);
        const x = Math.sin(rad) * this.radius * 1.15 + stack * d * 16;
        const z = (Math.cos(rad) - 1) * this.radius - stack * Math.abs(d) * 34;
        const y = (1 - this.reveal) * 56 - stack * Math.abs(d) * 6;
        const hidden = (stack > 0.02 && Math.abs(d) > this.count / 2) || Math.abs(deg) > HIDE_DEG;
        slot.style.visibility = hidden ? 'hidden' : '';
        slot.style.opacity = this.reveal < 1 ? this.reveal.toFixed(3) : '';
        slot.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${(deg * FACE_TURN).toFixed(2)}deg) rotateZ(${(stack * d * 1.5).toFixed(2)}deg) scale(${(1 + near * 0.14).toFixed(3)})`;
        slot.style.setProperty('--bc-dim', (Math.min(0.66, Math.abs(d) * 0.3) * clamp(spread, 0, 1)).toFixed(3));
        if (Math.abs(d) < frontDistance) {
          frontDistance = Math.abs(d);
          frontSlot = i;
        }
      });

      this.slots.forEach((slot, i) => {
        const isFront = i === frontSlot && frontDistance < 0.35;
        slot.classList.toggle('is-front', isFront);
        // Only the bar in front follows the pointer.
        slot.style.setProperty('--bc-tilt-x', isFront ? '' : '0deg');
        slot.style.setProperty('--bc-tilt-y', isFront ? '' : '0deg');
      });

      this.labels.forEach((label, i) => {
        const d = wrapHalf(i - this.pos, total);
        label.style.transform = `translateX(calc(-50% + ${(d * this.labelGap).toFixed(1)}px))`;
        label.style.opacity = clamp(1.15 - Math.abs(d) * 0.35, 0, 1).toFixed(2);
        label.classList.toggle('is-active', Math.abs(d) < 0.5);
      });

      this.setActive(mod(Math.round(this.pos), this.count));
    }

    setActive(index) {
      if (index === this.active) return;
      this.active = index;
      this.infos.forEach((info) => {
        const on = Number(info.dataset.index) === index;
        info.classList.toggle('is-active', on);
        info.inert = !on;
      });
      const glow = this.items[index].dataset.glow;
      if (glow) this.glowTo(glow);
    }

    // The glow behind the bars fades to the new bar's colour, blending in OKLab so it never goes grey midway.
    glowTo(hex) {
      const to = hexToOklab(hex);
      if (!to || !this.glowLab || reduceMotionQuery.matches) {
        this.glowLab = to;
        this.root.style.setProperty('--bc-ring-glow', hex);
        return;
      }
      const from = this.glowLab;
      const start = performance.now();
      const GLOW_MS = 700;
      cancelAnimationFrame(this.glowFrame);
      const run = (now) => {
        const t = clamp((now - start) / GLOW_MS, 0, 1);
        const eased = t * t * (3 - 2 * t);
        this.glowLab = from.map((value, i) => value + (to[i] - value) * eased);
        this.root.style.setProperty('--bc-ring-glow', oklabToCss(this.glowLab));
        if (t < 1) this.glowFrame = requestAnimationFrame(run);
      };
      this.glowFrame = requestAnimationFrame(run);
    }

    // Theme editor: bring the selected block's bar to the front.
    show(index) {
      this.offset = Math.round(this.offset) + Math.round(wrapHalf(index - this.target, this.count));
      this.tick();
    }
  }

  // Entry screen: count to 100%, then the logo, then it fades as the ring's bars rise and deal out.
  // End of the entry screen: it snaps open like a bar. Two copies of the screen, each cut along the same
  // rough break, bend for an instant (as a bar does before it snaps) and then swing apart, uncovering the ring.
  const BREAK_LEFT = 'polygon(0 0, 50.6% 0, 49.2% 13%, 51% 26%, 48.9% 40%, 50.8% 55%, 49% 69%, 51.1% 83%, 49.5% 100%, 0 100%)';
  const BREAK_RIGHT = 'polygon(50.6% 0, 100% 0, 100% 100%, 49.5% 100%, 51.1% 83%, 49% 69%, 50.8% 55%, 48.9% 40%, 51% 26%, 49.2% 13%)';
  const snapOpen = (intro) => {
    if (reduceMotionQuery.matches || !intro.animate) return false;
    const halves = [BREAK_LEFT, BREAK_RIGHT].map((clip) => {
      const half = intro.cloneNode(true);
      half.removeAttribute('data-bc-intro');
      half.querySelectorAll('[data-bc-intro-skip]').forEach((button) => button.remove());
      half.classList.add('bc-intro--half');
      half.style.clipPath = clip;
      intro.after(half);
      return half;
    });
    // Hide the whole screen at once (its usual fade-out would keep it showing between the halves).
    intro.style.transition = 'none';
    intro.style.visibility = 'hidden';
    window.IK?.sound?.play('tick');
    const swing = (half, dir) =>
      half.animate(
        [
          { transform: 'none' },
          { transform: `rotate(${dir * 1.4}deg)`, offset: 0.16 },
          { transform: `translate(${dir * 64}%, 6%) rotate(${dir * 8}deg)` },
        ],
        { duration: 950, easing: 'cubic-bezier(0.6, 0, 0.25, 1)', fill: 'forwards' }
      ).finished;
    Promise.all([swing(halves[0], -1), swing(halves[1], 1)])
      .catch(() => {})
      .then(() => {
        halves.forEach((half) => half.remove());
        intro.remove();
      });
    return true;
  };

  const playIntro = () => {
    const intro = document.querySelector('[data-bc-intro]');
    const root = document.documentElement;
    if (!intro || !root.classList.contains('bc-intro-playing')) return;
    const count = intro.querySelector('[data-bc-intro-count]');
    const pour = intro.querySelector('[data-bc-intro-pour]');
    const timers = [];
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      root.classList.remove('bc-intro-playing');
      try {
        sessionStorage.setItem('bc-intro-seen', '1');
      } catch (error) {
        /* private mode: the intro just plays again next time */
      }
      document.dispatchEvent(new CustomEvent('bc:intro:done'));
      // The screen breaks open like a bar; if it can't, it fades as before.
      if (!snapOpen(intro)) {
        intro.classList.add('is-done');
        setTimeout(() => intro.remove(), 800);
      }
    };

    const COUNT_MS = 1300;
    const start = performance.now();
    const step = (now) => {
      if (finished) return;
      const t = clamp((now - start) / COUNT_MS, 0, 1);
      const percent = Math.round((1 - Math.pow(1 - t, 3)) * 100);
      count.textContent = `${percent}%`;
      // The logo fills up with the count.
      if (pour) pour.style.setProperty('--bc-fill', percent);
      if (t < 1) {
        requestAnimationFrame(step);
        return;
      }
      intro.classList.add('is-logo');
      timers.push(setTimeout(finish, 900));
    };
    requestAnimationFrame(step);
    // Never leave anyone stuck behind it.
    timers.push(setTimeout(finish, 9000));
    intro.querySelector('[data-bc-intro-skip]')?.addEventListener('click', finish);
    document.addEventListener('keydown', (event) => event.key === 'Escape' && finish(), { once: true });
  };

  const rings = new WeakMap();
  const init = (scope = document) => {
    scope.querySelectorAll('[data-bc-ring]').forEach((root) => {
      if (!rings.has(root)) rings.set(root, new BarRing(root));
    });
  };

  const boot = () => {
    init();
    playIntro();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  document.addEventListener('shopify:section:load', (event) => init(event.target));
  document.addEventListener('shopify:block:select', (event) => {
    const item = event.target.closest('[data-bc-ring-item]');
    const root = item?.closest('[data-bc-ring]');
    if (root && rings.has(root)) rings.get(root).show(Number(item.dataset.index));
  });
})();
