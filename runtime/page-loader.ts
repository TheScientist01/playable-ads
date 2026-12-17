/**
 * The loading screen every game page shows from its first paint, before any game script runs.
 * A page asks for it with a placeholder in its body:
 *
 *   <div id="loader" data-theme="dominations" data-title="DomiNations" data-tagline="Rise of an Empire"></div>
 *
 * `withLoader` fills the placeholder and adds the loader's styles to the head. Vite applies it to
 * every page it serves and builds (vite.config.ts), and scripts/export-playable.mjs to the
 * single-file export. Once the game's script runs, `pageLoader` (runtime/playable/loader.ts)
 * shows the game's own art, fills the bar as the art decodes and fades the screen away.
 *
 * This file is imported by Node directly, so it uses only erasable TypeScript and no imports.
 */

export type LoaderTheme = {
  /** The radial background: its lit middle, its body and its edges. */
  glow: string;
  body: string;
  edge: string;
  /** An extra background layer over the gradient, such as a dot pattern. */
  pattern?: string;
  /** Tagline and percentage, and the title. */
  ink: string;
  title: string;
  /** The bar's fill (bottom and top of its gradient) and its track. */
  accent: string;
  accentHigh: string;
  track: string;
  font: string;
};

const SERIF = "Georgia, 'Times New Roman', serif";
const ROUNDED = "'Arial Rounded MT Bold', 'Nunito', 'Trebuchet MS', system-ui, sans-serif";

export const LOADER_THEMES: Record<string, LoaderTheme> = {
  /** Neutral, for a new game until it has a theme of its own. */
  default: {
    glow: '#3c4a6b',
    body: '#1f2740',
    edge: '#0b0f1c',
    ink: '#eef1fa',
    title: '#ffffff',
    accent: '#f0a81c',
    accentHigh: '#ffe08a',
    track: 'rgba(0, 0, 0, 0.45)',
    font: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  },
  dominations: {
    glow: '#79a83c',
    body: '#3f6a1e',
    edge: '#16290a',
    ink: '#fff6dc',
    title: '#ffe7a3',
    accent: '#d9971c',
    accentHigh: '#ffe98f',
    track: 'rgba(10, 20, 4, 0.55)',
    font: SERIF,
  },
  ludus: {
    glow: '#5fae5a',
    body: '#2c6b37',
    edge: '#0f2a17',
    ink: '#fffbea',
    title: '#ffe27a',
    accent: '#f0a81c',
    accentHigh: '#fff09a',
    track: 'rgba(6, 22, 10, 0.55)',
    font: ROUNDED,
  },
  cooking: {
    glow: '#fff7e6',
    body: '#f4d9b0',
    edge: '#c98a55',
    ink: '#6a3520',
    title: '#c7362a',
    accent: '#d8402f',
    accentHigh: '#ff9c7c',
    track: 'rgba(106, 53, 32, 0.2)',
    font: SERIF,
  },
  toca: {
    glow: '#ffffff',
    body: '#e1effc',
    edge: '#aacdf0',
    pattern: 'radial-gradient(rgba(120, 160, 220, 0.28) 2px, transparent 2.5px) 0 0 / 22px 22px',
    ink: '#3a3f6b',
    title: '#ff5fa2',
    accent: '#ff5fa2',
    accentHigh: '#ffb8d6',
    track: 'rgba(58, 63, 107, 0.16)',
    font: ROUNDED,
  },
};

const LOADER_CSS = `
#loader{position:fixed;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;overflow:hidden;
  background:var(--loader-pattern,linear-gradient(transparent,transparent)),radial-gradient(120% 95% at 50% 40%,var(--loader-glow) 0%,var(--loader-body) 55%,var(--loader-edge) 100%);
  color:var(--loader-ink);font-family:var(--loader-font);transition:opacity .45s ease,visibility .45s;-webkit-user-select:none;user-select:none}
#loader.done{opacity:0;visibility:hidden;pointer-events:none}
#loader::after{content:'';position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 18vmin rgba(0,0,0,.28)}
.mg-loader-card{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;gap:clamp(10px,2.4vmin,18px);
  width:min(80vw,420px);text-align:center;animation:mg-loader-rise .5s cubic-bezier(.2,1.2,.4,1) both}
.mg-loader-art{display:none;height:clamp(110px,30vmin,220px);align-items:center;justify-content:center;animation:mg-loader-float 2.8s ease-in-out infinite}
.mg-loader-art img{max-width:100%;max-height:100%;filter:drop-shadow(0 10px 16px rgba(0,0,0,.38));animation:mg-loader-pop .55s cubic-bezier(.2,1.5,.4,1) both}
#loader.has-art .mg-loader-art{display:flex}
#loader.has-logo .mg-loader-title{display:none}
.mg-loader-title{margin:0;font-size:clamp(34px,9vmin,64px);font-weight:700;line-height:1.05;letter-spacing:.02em;color:var(--loader-title);
  text-shadow:0 3px 0 rgba(0,0,0,.22),0 8px 20px rgba(0,0,0,.28)}
.mg-loader-tagline{margin:0;font-size:clamp(16px,3.8vmin,24px);font-style:italic;text-shadow:0 2px 8px rgba(0,0,0,.25)}
.mg-loader-bar{width:100%;height:clamp(16px,3vmin,20px);margin-top:clamp(4px,1.5vmin,10px);padding:3px;box-sizing:border-box;border-radius:999px;
  background:var(--loader-track);box-shadow:inset 0 2px 5px rgba(0,0,0,.4),0 1px 0 rgba(255,255,255,.25)}
.mg-loader-fill{position:relative;width:6%;height:100%;overflow:hidden;border-radius:999px;
  background:linear-gradient(var(--loader-accent-high),var(--loader-accent));box-shadow:0 0 14px var(--loader-accent);transition:width .35s ease}
.mg-loader-fill::after{content:'';position:absolute;inset:0;background:linear-gradient(100deg,transparent 25%,rgba(255,255,255,.6) 50%,transparent 75%);
  transform:translateX(-100%);animation:mg-loader-shine 1.4s ease-in-out infinite}
.mg-loader-pct{font:600 clamp(13px,2.8vmin,16px)/1 system-ui,-apple-system,'Segoe UI',sans-serif;letter-spacing:.1em;opacity:.85;font-variant-numeric:tabular-nums}
@keyframes mg-loader-float{50%{transform:translateY(-8px)}}
@keyframes mg-loader-pop{from{transform:scale(.6);opacity:0}}
@keyframes mg-loader-rise{from{transform:translateY(14px);opacity:0}}
@keyframes mg-loader-shine{to{transform:translateX(100%)}}
@media (prefers-reduced-motion:reduce){#loader *,#loader *::after{animation:none!important}}
`;

/** Attribute values are already HTML, entities and all: only what could break out of the element is escaped. */
const escape = (value: string) => value.replace(/[<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const attribute = (attributes: string, name: string) => new RegExp(`${name}="([^"]*)"`).exec(attributes)?.[1] ?? '';

/** The CSS variables of a theme, for the loader's style attribute. */
const themeStyle = (theme: LoaderTheme) =>
  [
    ['glow', theme.glow],
    ['body', theme.body],
    ['edge', theme.edge],
    ['ink', theme.ink],
    ['title', theme.title],
    ['accent', theme.accent],
    ['accent-high', theme.accentHigh],
    ['track', theme.track],
    ['font', theme.font],
    ...(theme.pattern ? [['pattern', theme.pattern]] : []),
  ]
    .map(([name, value]) => `--loader-${name}:${value}`)
    .join(';');

/**
 * Fills the page's loader placeholder and adds its styles; the page's own background is set to
 * the theme's edge colour so nothing flashes behind it. A page with no placeholder is returned as is.
 */
export const withLoader = (html: string) => {
  const placeholder = /<div id="loader"([^>]*)><\/div>/.exec(html);
  if (!placeholder) return html;
  const attributes = placeholder[1];
  const name = attribute(attributes, 'data-theme');
  const theme = LOADER_THEMES[name];
  if (!theme) throw new Error(`Unknown loader theme "${name}".`);
  const title = escape(attribute(attributes, 'data-title'));
  const tagline = escape(attribute(attributes, 'data-tagline'));
  const markup =
    `<div id="loader" role="progressbar" aria-label="Loading ${title}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" style="${themeStyle(theme).replace(/"/g, '&quot;')}">` +
    `<div class="mg-loader-card"><div class="mg-loader-art"></div><p class="mg-loader-title">${title}</p>` +
    (tagline ? `<p class="mg-loader-tagline">${tagline}</p>` : '') +
    `<div class="mg-loader-bar"><div class="mg-loader-fill"></div></div><div class="mg-loader-pct">0%</div></div></div>`;
  const styles = `<style>html,body{margin:0;background:${theme.edge}}${LOADER_CSS}</style>`;
  return html.replace(placeholder[0], () => markup).replace('</head>', () => `${styles}\n  </head>`);
};
