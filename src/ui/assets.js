const A = './assets/';
const imgs = new Map();
export function img(path) {
  if (!imgs.has(path)) {
    imgs.set(path, new Promise(res => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => res(null); // missing art must never block the game
      i.src = A + path;
    }));
  }
  return imgs.get(path);
}
// Sync accessor for already-resolved images (renderer hot path).
const done = new Map();
const hooks = new Set();
// Renderers subscribe so a late-loading image triggers a redraw (otherwise a static board stays blank).
export const onImageLoaded = fn => { hooks.add(fn); return () => hooks.delete(fn); };
export function imgSync(path) {
  if (done.has(path)) return done.get(path);
  img(path).then(i => { done.set(path, i); hooks.forEach(f => f()); });
  return null;
}
export const preload = paths => Promise.all(paths.map(p => img(p).then(i => { done.set(p, i); return i; })));
export const piecePath = (type, owner, variantAsset) => variantAsset
  ? `chess_tactical_assets/variants/${variantAsset}.svg`
  : `chess_tactical_assets/pieces/${owner === 'w' ? 'white' : 'black'}-${type}.svg`;
export const overlayPath = n => `chess_tactical_assets/overlays/${n}.svg`;
export const skinBoard = id => `chess_tactical_assets/skins/${id}/board.svg`;
export const url = p => A + p;
