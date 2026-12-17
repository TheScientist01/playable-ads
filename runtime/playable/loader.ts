/**
 * Drives the page's loading screen (see runtime/page-loader.ts): shows the game's own art in it,
 * fills its bar as the game's art decodes, and fades it away once the game has drawn.
 */

export type LoaderArt = {
  /** The game's logo: it stands in for the title text. */
  logo?: string;
  /** A character or key art shown above the title. */
  mascot?: string;
};

export const pageLoader = ({ logo, mascot }: LoaderArt = {}) => {
  const root = document.getElementById('loader');
  const fill = root?.querySelector<HTMLElement>('.mg-loader-fill');
  const percent = root?.querySelector<HTMLElement>('.mg-loader-pct');
  const art = root?.querySelector<HTMLElement>('.mg-loader-art');
  const source = logo ?? mascot;
  if (root && art && source) {
    const image = new Image();
    image.alt = '';
    image.onload = () => {
      art.replaceChildren(image);
      root.classList.add('has-art');
      if (logo) root.classList.add('has-logo');
    };
    image.src = source;
  }
  let shown = 0;
  /** Moves the bar to `fraction` (0–1); it never goes back. */
  const progress = (fraction: number) => {
    shown = Math.max(shown, Math.min(1, fraction));
    const value = Math.round(shown * 100);
    if (fill) fill.style.width = `${6 + shown * 94}%`;
    if (percent) percent.textContent = `${value}%`;
    root?.setAttribute('aria-valuenow', String(value));
  };
  return {
    progress,
    /** For `loadImages`: reports `loaded` of `total` decoded. */
    onImage: (loaded: number, total: number) => progress(total ? loaded / total : 1),
    /** Call once the game is mounted: the bar fills, and the screen fades after the game's first frames. */
    done: () => {
      progress(1);
      if (!root) return;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          root.classList.add('done');
          window.setTimeout(() => root.remove(), 600);
        }),
      );
    },
  };
};
