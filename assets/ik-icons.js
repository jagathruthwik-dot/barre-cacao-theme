/* Interaction Kit: 24px stroke icons, 1.75 stroke, drawn in currentColor (port of components/src/icons.jsx). */
(() => {
  const IK = (window.IK = window.IK || {});
  const svg = (paths, cls = '') =>
    `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"${
      cls ? ` class="${cls}"` : ''
    }>${paths}</svg>`;
  IK.icons = {
    check: (cls) => svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', cls),
    close: (cls) => svg('<path d="M6 6l12 12M18 6L6 18"/>', cls),
    minus: (cls) => svg('<path d="M6 12h12"/>', cls),
    plus: (cls) => svg('<path d="M12 6v12M6 12h12"/>', cls),
  };
})();
