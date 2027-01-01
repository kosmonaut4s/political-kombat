/** Resolves an asset path relative to the deployed page, so the game also runs in a sub-folder. In a finished build every file has the hash of its content in its name. */
export const assetUrl = (path: string, /** a worker has no page */ base = document.baseURI): string => {
  const revision = __ASSET_REVISIONS__[path];
  return new URL(revision ? path.replace(/(\.\w+)$/, `.${revision}$1`) : path, base).href;
};
