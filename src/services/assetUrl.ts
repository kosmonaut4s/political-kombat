/** Resolves an asset path relative to the deployed page, so the game also runs in a sub-folder. Models and textures carry their content hash. */
export const assetUrl = (path: string): string => {
  const revision = __ASSET_REVISIONS__[path];
  return new URL(revision ? `${path}?v=${revision}` : path, document.baseURI).href;
};
