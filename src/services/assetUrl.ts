/** Resolves an asset path relative to the deployed page, so the game also runs in a sub-folder. */
export const assetUrl = (path: string): string => new URL(path, document.baseURI).href;
