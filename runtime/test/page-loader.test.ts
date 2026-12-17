import { describe, expect, it } from 'vitest';

import { withLoader } from '../page-loader';

const page = (body: string) => `<html><head><title>t</title></head><body>${body}<div id="game"></div></body></html>`;

describe('withLoader', () => {
  it('fills the placeholder with the title, tagline, bar and the theme, and styles the page', () => {
    const html = withLoader(page('<div id="loader" data-theme="dominations" data-title="DomiNations" data-tagline="Rise of an Empire"></div>'));
    expect(html).toContain('<p class="mg-loader-title">DomiNations</p>');
    expect(html).toContain('<p class="mg-loader-tagline">Rise of an Empire</p>');
    expect(html).toContain('<div class="mg-loader-fill"></div>');
    expect(html).toContain('--loader-body:#3f6a1e');
    expect(html).toContain('html,body{margin:0;background:#16290a}');
    expect(html.indexOf('<style>')).toBeLessThan(html.indexOf('</head>'));
  });

  it('leaves out an empty tagline and escapes the title', () => {
    const html = withLoader(page('<div id="loader" data-theme="default" data-title="Raid &lt;time&gt;"></div>'));
    expect(html).not.toContain('<p class="mg-loader-tagline">');
    expect(html).toContain('<p class="mg-loader-title">Raid &lt;time&gt;</p>');
  });

  it('leaves a page without a placeholder alone, and refuses an unknown theme', () => {
    expect(withLoader(page(''))).toBe(page(''));
    expect(() => withLoader(page('<div id="loader" data-theme="nope" data-title="x"></div>'))).toThrow('Unknown loader theme');
  });
});
