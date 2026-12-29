/**
 * Which font `.title` and `.label` get depends on the computer: Arial Narrow and Bahnschrift are about a quarter wider than the bundled one, which phones use.
 * Texts that have to fit are reckoned with the widths of Arial Narrow, and corrected by how wide the letters really are here: `--title-em` and `--label-em`.
 */
const WIDTHS = [['I.,·-– ’\'', 0.26], ['J', 0.48], ['FLTZ', 0.52], ['EPSVXY', 0.57], ['GOQÖ', 0.67], ['M', 0.71], ['W', 0.81]] as const;
/** How long a text in capitals is, in parts of its size. `gap`: between the letters. Every letter that is not listed is 0.62 wide. */
export const ems = (text: string, gap = 0): number => Math.round([...text.toUpperCase()].reduce((n, l) => n + gap + (WIDTHS.find(([letters]) => letters.includes(l))?.[1] ?? 0.62), 0) * 100) / 100;
/** The longest piece that cannot be broken, for texts on several lines. */
export const longestWord = (text: string, gap = 0): number => Math.max(...(text.match(/[^\s-]+-?/g) ?? ['']).map((w) => ems(w, gap)));
/** How large a heading may get so that a text of this length (see `ems` and `longestWord`) fits into `width`. */
export const roomFor = (long: number, width = '100cqw'): string => `calc((${width}) / (${long} * var(--title-em, 1)))`;

const SAMPLE = 'Küstenphilosoph Wagenknecht';
function measure() {
  const e = document.createElement('span'); e.textContent = SAMPLE; e.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-size:100px';
  for (const [name, gap] of [['title', 0.005], ['label', 0.09]] as const) {
    e.className = name; document.body.append(e);
    // 4 % more than measured: one text has more wide letters than another
    document.documentElement.style.setProperty(`--${name}-em`, (e.getBoundingClientRect().width * 0.0104 / ems(SAMPLE, gap)).toFixed(3));
  }
  e.remove();
}

/** At the start, and again once the bundled font has arrived. */
export function startLetters() {
  measure();
  document.fonts.addEventListener('loadingdone', measure);
}
