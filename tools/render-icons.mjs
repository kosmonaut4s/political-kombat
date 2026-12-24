/** Draws the app icons from one vector source: node tools/render-icons.mjs */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const out = fileURLToPath(new URL('../public/icons/', import.meta.url));
/** @param scale size of the emblem; maskable icons need a free border */
const svg = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
<radialGradient id="g" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#3a1216"/><stop offset=".55" stop-color="#16100f"/><stop offset="1" stop-color="#08090c"/></radialGradient>
<linearGradient id="m" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset=".42" stop-color="#d3d2cd"/><stop offset=".52" stop-color="#82858d"/><stop offset=".62" stop-color="#e6e3d9"/><stop offset="1" stop-color="#9b9ea6"/></linearGradient>
<linearGradient id="r" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ff4a50"/><stop offset="1" stop-color="#9a111c"/></linearGradient>
</defs>
<rect width="512" height="512" fill="url(#g)"/>
<g transform="translate(256 256) scale(${scale}) skewX(-8)">
<circle r="150" fill="none" stroke="#5d0a11" stroke-width="42" transform="translate(9 11)"/>
<circle r="150" fill="none" stroke="#d3222f" stroke-width="46"/>
<circle r="150" fill="none" stroke="url(#m)" stroke-width="35"/>
<path d="M-112 -158 Q-14 -14 126 142 L98 168 Q-44 24 -144 -130 Z" fill="url(#r)" stroke="#fff" stroke-opacity=".3" stroke-width="3"/>
<path d="M146 -178 Q10 -24 -134 150 L-168 120 Q-24 -58 112 -202 Z" fill="url(#r)" stroke="#fff" stroke-opacity=".3" stroke-width="3"/>
</g></svg>`;

writeFileSync(`${out}icon.svg`, svg(1));
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, scale] of [['icon-192', 192, 1], ['icon-512', 512, 1], ['maskable-512', 512, 0.76], ['apple-touch-icon', 180, 0.92]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg(scale)}`);
  await page.screenshot({ path: `${out}${name}.png` });
  console.log(`${name}.png ${size}×${size}`);
}
await browser.close();
