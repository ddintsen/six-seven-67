// On a phone the system Back button closes the open sheet before it leaves the
// screen. Every sheet adds one history entry; Back removes the top one.
interface Layer { id: number; element: Element; close: () => boolean }

const layers: Layer[] = [];
let next = 1;
let own = 0; // history.back() calls made here, whose popstate is not the person's

/** Registers an open sheet. `close` answers false to stay open. Returns the release for a sheet the page closed itself. */
export function openLayer(element: Element, close: () => boolean): () => void {
  const layer = { id: next++, element, close };
  layers.push(layer);
  window.history.pushState({ layer: layer.id }, '');
  return () => {
    const index = layers.indexOf(layer);
    if (index < 0) return;
    layers.splice(index, 1);
    if (window.history.state?.layer === layer.id) { own += 1; window.history.back(); }
  };
}

function onPop() {
  if (own > 0) { own -= 1; return; }
  while (layers.length && !layers[layers.length - 1].element.isConnected) layers.pop();
  const top = layers[layers.length - 1];
  if (!top) return;
  if (top.close()) layers.splice(layers.indexOf(top), 1);
  else window.history.pushState({ layer: top.id }, '');
}

/** Makes every dialog (wallet, trade review) a sheet that Back closes, without changing the dialogs. */
export function watchSheets(active: () => boolean): () => void {
  const open = new Map<HTMLDialogElement, () => void>();
  const observer = new MutationObserver(records => {
    for (const { target } of records) {
      if (!(target instanceof HTMLDialogElement)) continue;
      if (target.open && !open.has(target) && active()) {
        open.set(target, openLayer(target, () => {
          // The same path as Escape: a dialog that is signing refuses.
          const cancel = new Event('cancel', { cancelable: true });
          target.dispatchEvent(cancel);
          if (!cancel.defaultPrevented) target.close();
          return !target.open;
        }));
      } else if (!target.open && open.has(target)) {
        open.get(target)!();
        open.delete(target);
      }
    }
  });
  observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  // A link out of a sheet first unwinds every sheet's history entry, then navigates, so
  // Back from there returns to the screen and not to a closed sheet. Captured before the
  // link's own handlers close the sheet, whose release would otherwise race the move.
  const onClick = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest('a[href^="#/"]') : null;
    if (!link || !layers.length || !link.closest('dialog[open], .ticket-slot.is-sheet')) return;
    event.preventDefault();
    const href = link.getAttribute('href')!;
    const depth = layers.length;
    layers.length = 0;
    own += 1;
    window.addEventListener('popstate', () => { window.location.hash = href.slice(1); }, { once: true });
    window.history.go(-depth);
  };
  document.addEventListener('click', onClick, true);
  window.addEventListener('popstate', onPop);
  return () => {
    observer.disconnect();
    document.removeEventListener('click', onClick, true);
    window.removeEventListener('popstate', onPop);
  };
}

/** While a sheet is open, nothing around it can be reached. Returns the undo. */
export function isolate(node: Element): () => void {
  const changed: HTMLElement[] = [];
  for (let current: Element = node; current.parentElement && current !== document.body; current = current.parentElement) {
    for (const sibling of current.parentElement.children) {
      if (sibling === current || !(sibling instanceof HTMLElement) || sibling instanceof HTMLDialogElement || sibling.inert) continue;
      sibling.inert = true;
      changed.push(sibling);
    }
  }
  return () => changed.forEach(element => { element.inert = false; });
}
