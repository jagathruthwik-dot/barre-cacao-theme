/*
  Interaction Kit: AddToCartButton (plain-JS port of components/src/AddToCartButton.jsx).
  Plus becomes a spinner while the add is in flight, then draws a tick and says "Added";
  a failed add shakes and offers "Try again". Width never jumps: every label shares one grid cell.

  The markup is rendered by snippets/bc-buy-form.liquid (class "ik-atc"). The form drives it:
  IK.addToCartButton(button) returns { busy(), done(), error() }.
*/
(() => {
  const IK = (window.IK = window.IK || {});

  IK.addToCartButton = (button) => {
    if (button._ik) return button._ik;
    const live = button.parentElement.querySelector('.ik-atc-live');
    let timer;

    const show = (state) => {
      button.classList.remove('is-idle', 'is-busy', 'is-done', 'is-error');
      button.classList.add(`is-${state}`);
      if (state === 'busy') button.setAttribute('aria-busy', 'true');
      else button.removeAttribute('aria-busy');
    };

    const settle = (state) => {
      show(state);
      clearTimeout(timer);
      timer = setTimeout(() => show('idle'), state === 'done' ? 1800 : 2400);
      if (live) {
        const label = button.querySelector(`.ik-atc-l[data-k="${state}"]`);
        live.textContent = label ? label.textContent : '';
      }
      if (state === 'done' && IK.sound) IK.sound.play('add');
      if (state === 'error') {
        if (IK.sound) IK.sound.play('error');
        IK.shake(button);
      }
    };

    button._ik = {
      busy: () => {
        clearTimeout(timer);
        if (live) live.textContent = '';
        show('busy');
      },
      done: () => settle('done'),
      error: () => settle('error'),
    };
    return button._ik;
  };
})();
