/* The roaming bull (snippets/bc-mascot.liquid). Pops up from the bottom edge, hops along, blinks, snorts, jumps when tapped. */
(() => {
  const root = document.querySelector('[data-bc-mascot]');
  if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const hop = root.querySelector('[data-bc-mascot-hop]');
  const body = root.querySelector('[data-bc-mascot-body]');
  const say = root.querySelector('[data-bc-mascot-say]');

  const PEEK = 'translateY(22%)'; // head and horns showing
  const DOWN = 'translateY(105%)';
  const LINES = ['Hmph.', 'Still dark.', 'No drama.', 'Snort.', 'Mine.', 'Oi.'];
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  let x = rand(12, 88); // vw
  let busy = false;

  const place = (next) => {
    root.classList.toggle('is-flipped', next < x);
    x = Math.min(92, Math.max(8, next));
    root.style.setProperty('--bc-mascot-x', `${x}vw`);
  };

  const move = (keyframes, duration, easing = 'ease-out') =>
    hop.animate(keyframes, { duration, easing, fill: 'forwards' }).finished.catch(() => {});

  const flash = (name, ms) => {
    root.classList.remove(name);
    void root.offsetWidth; // restart the CSS animation
    root.classList.add(name);
    setTimeout(() => root.classList.remove(name), ms);
  };

  // He leans toward your pointer while he's up, more the closer you are, on a soft spring.
  const look = { target: 0, angle: 0, speed: 0, frame: 0, last: 0 };
  const lookStep = (now) => {
    const dt = Math.min(0.05, (now - (look.last || now - 16)) / 1000);
    look.last = now;
    const goal = root.classList.contains('is-up') ? look.target : 0;
    look.speed += ((goal - look.angle) * 110 - look.speed * 13) * dt;
    look.angle += look.speed * dt;
    if (Math.abs(goal - look.angle) < 0.05 && Math.abs(look.speed) < 0.05) {
      look.angle = goal;
      look.frame = 0;
      look.last = 0;
    } else {
      look.frame = requestAnimationFrame(lookStep);
    }
    body.style.rotate = `${look.angle.toFixed(2)}deg`;
  };
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.addEventListener(
      'pointermove',
      (event) => {
        if (!root.classList.contains('is-up')) return;
        const box = body.getBoundingClientRect();
        const dx = event.clientX - (box.left + box.width / 2);
        const near = Math.max(0, 1 - Math.hypot(dx, event.clientY - box.top) / 900);
        look.target = Math.max(-14, Math.min(14, dx / 36)) * (0.35 + 0.65 * near);
        if (!look.frame) look.frame = requestAnimationFrame(lookStep);
      },
      { passive: true }
    );
  }

  const popUp = async () => {
    look.target = 0;
    look.angle = 0;
    look.speed = 0;
    body.style.rotate = '0deg';
    root.style.transition = 'none';
    place(rand(10, 90));
    void root.offsetWidth;
    root.style.transition = '';
    await move([{ transform: DOWN }, { transform: 'translateY(8%)', offset: 0.7 }, { transform: PEEK }], 520);
    root.classList.add('is-up');
  };

  const duck = async () => {
    root.classList.remove('is-up');
    await move([{ transform: PEEK }, { transform: 'translateY(12%)', offset: 0.25 }, { transform: DOWN }], 420, 'ease-in');
  };

  // A few hops along the bottom edge.
  const hopAlong = async () => {
    const dir = x > 70 ? -1 : x < 30 ? 1 : pick([-1, 1]);
    const hops = Math.round(rand(2, 4));
    for (let i = 0; i < hops; i += 1) {
      place(x + dir * rand(6, 10));
      await move(
        [
          { transform: `${PEEK} scale(1.06, 0.9)` },
          { transform: 'translateY(-12%) scale(0.96, 1.06)', offset: 0.5 },
          { transform: `${PEEK} scale(1.08, 0.88)`, offset: 0.9 },
          { transform: PEEK },
        ],
        440,
        'ease-in-out'
      );
    }
  };

  // Right out of the ground, a full spin, and back.
  const bigJump = async () => {
    await move(
      [
        { transform: `${PEEK} scale(1.1, 0.84)` },
        { transform: 'translateY(-70%) rotate(180deg) scale(0.95, 1.08)', offset: 0.5 },
        { transform: `${PEEK} rotate(360deg) scale(1.1, 0.86)`, offset: 0.9 },
        { transform: PEEK },
      ],
      820,
      'ease-in-out'
    );
  };

  const speak = async () => {
    say.textContent = pick(LINES);
    root.classList.add('is-saying');
    await wait(1500);
    root.classList.remove('is-saying');
  };

  const loop = async () => {
    for (;;) {
      await wait(rand(3500, 8000));
      if (document.hidden) continue;
      busy = true;
      await popUp();
      const acts = Math.round(rand(2, 4));
      for (let i = 0; i < acts; i += 1) {
        await wait(rand(700, 1800));
        flash('is-blinking', 240);
        const roll = Math.random();
        if (roll < 0.5) await hopAlong();
        else if (roll < 0.7) flash('is-snorting', 720);
        else if (roll < 0.85) await bigJump();
        else await speak();
      }
      await wait(rand(600, 1500));
      await duck();
      busy = false;
    }
  };

  // Tap him: he jumps and says something. He never blocks a click: buttons and links under him still work.
  document.addEventListener('click', async (event) => {
    if (!root.classList.contains('is-up') || event.target.closest('a, button, input, select, textarea, label, summary')) return;
    const box = body.getBoundingClientRect();
    const hit =
      event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!hit) return;
    flash('is-snorting', 720);
    speak();
    await bigJump();
  });

  setInterval(() => {
    if (busy && Math.random() < 0.6) flash('is-blinking', 240);
  }, 2400);

  // Let the entry screen finish first.
  if (document.documentElement.classList.contains('bc-intro-playing')) {
    document.addEventListener('bc:intro:done', () => setTimeout(loop, 4500), { once: true });
  } else {
    loop();
  }
})();
