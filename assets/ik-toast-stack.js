/*
  Interaction Kit: ToastStack (plain-JS port of components/src/ToastStack.jsx).
  Toasts stacked into one card with the two behind peeking out above it. Point at the stack
  (or tab into it) and it springs apart into a list; timers pause while it is open. Newest first.

  const toasts = IK.toastStack({ placement: 'bottom-center' });
  toasts.push({ title, body, thumb, action: { label, onClick } });
*/
(() => {
  const IK = (window.IK = window.IK || {});
  let seq = 0;

  IK.toastStack = ({ placement = 'bottom-right', duration = 5000, peek = 12, gap = 10, visible = 3 } = {}) => {
    const root = document.createElement('section');
    root.className = `ik-toasts ik-toasts-${placement}`;
    root.setAttribute('aria-label', 'Notifications');
    const list = document.createElement('ol');
    list.className = 'ik-toasts-list';
    list.setAttribute('aria-live', 'polite');
    list.setAttribute('aria-relevant', 'additions');
    root.append(list);
    document.body.append(root);

    let toasts = []; // { id, node, inner, height, left, start, handle, action }
    let open = false;

    const layout = () => {
      toasts.forEach((t) => {
        t.height = t.inner.scrollHeight;
      });
      const front = toasts[0] ? toasts[0].height || 64 : 0;
      let offset = 0;
      toasts.forEach((t, i) => {
        const shown = i < visible;
        t.node.classList.toggle('is-hidden', !shown);
        t.node.classList.toggle('is-behind', i > 0 && !open);
        if (!shown) {
          t.node.style.transform = '';
          t.node.style.height = '';
          return;
        }
        const h = t.height || front;
        const y = open ? -offset : -peek * i;
        offset += h + gap;
        t.node.style.transform = `translateY(${y}px) scale(${open ? 1 : 1 - 0.05 * i})`;
        t.node.style.height = `${open ? h : front}px`;
        t.node.style.zIndex = 20 - i;
      });
      const shownCount = Math.min(toasts.length, visible);
      list.style.height = `${!toasts.length ? 0 : open ? offset - gap : front + peek * (shownCount - 1)}px`;
    };

    const stopTimer = (t) => {
      if (!t.handle) return;
      clearTimeout(t.handle);
      t.handle = null;
      t.left -= Date.now() - t.start;
    };
    const startTimer = (t) => {
      if (open || t.left === Infinity || t.handle) return;
      t.start = Date.now();
      t.handle = setTimeout(() => dismiss(t.id), Math.max(0, t.left));
    };

    const dismiss = (id) => {
      const t = toasts.find((item) => item.id === id);
      if (!t) return;
      stopTimer(t);
      toasts = toasts.filter((item) => item !== t);
      t.node.remove();
      layout();
    };

    const push = ({ title, body, thumb, tone, action, duration: own } = {}) => {
      seq += 1;
      const id = `t${seq}`;
      const node = document.createElement('li');
      node.className = IK.cx('ik-toast', `ik-toast-${tone || 'neutral'}`);
      node.innerHTML = `
        <div class="ik-toast-inner">
          ${thumb && !tone ? `<img class="ik-toast-thumb" src="${IK.escape(thumb)}" alt="">` : ''}
          <div class="ik-toast-text">
            <p class="ik-toast-title">${IK.escape(title || '')}</p>
            ${body ? `<p class="ik-toast-body">${IK.escape(body)}</p>` : ''}
          </div>
          ${action ? `<button type="button" class="ik-toast-action">${IK.escape(action.label)}</button>` : ''}
          <button type="button" class="ik-toast-close" aria-label="Dismiss">${IK.icons.close()}</button>
        </div>`;
      const t = { id, node, inner: node.firstElementChild, left: own !== undefined ? own : duration, handle: null };
      node.querySelector('.ik-toast-close').addEventListener('click', () => dismiss(id));
      if (action) {
        node.querySelector('.ik-toast-action').addEventListener('click', () => {
          if (action.onClick) action.onClick();
          dismiss(id);
        });
      }
      list.prepend(node);
      toasts.unshift(t);
      toasts.slice(6).forEach((old) => dismiss(old.id));
      layout();
      startTimer(t);
      return id;
    };

    const setOpen = (next) => {
      if (open === next) return;
      open = next;
      root.classList.toggle('is-open', open);
      toasts.forEach((t) => (open ? stopTimer(t) : startTimer(t)));
      layout();
    };
    root.addEventListener('pointerenter', () => setOpen(true));
    root.addEventListener('pointerleave', () => setOpen(false));
    root.addEventListener('focusin', () => setOpen(true));
    root.addEventListener('focusout', (event) => {
      if (!root.contains(event.relatedTarget)) setOpen(false);
    });

    return { push, dismiss, element: root };
  };
})();
