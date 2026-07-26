/*
 * The bridge between 3D positions and real DOM.
 *
 * Labels in this atlas are not rendered into the WebGL canvas. They are actual
 * <button> elements in the document, positioned every frame over the body they
 * belong to. That buys three things a canvas-drawn label cannot have: crisp text
 * at any DPI, a working tab order and accessible name, and text the browser can
 * find, select and translate.
 *
 * It also means the scene needs no raycasting at all — the DOM is the hit
 * surface — so there is no per-frame pointer intersection cost.
 */

export interface Anchor {
  el: HTMLElement
  /**
   * Who wins when two labels overlap. Higher survives. Without this, whichever
   * body happened to be earlier in the array would silently hide the one the
   * reader is actually looking at.
   */
  priority: number
}

const anchors = new Map<string, Anchor>()

export const registerAnchor = (id: string, el: HTMLElement | null, priority = 30) => {
  if (el) anchors.set(id, { el, priority })
  else anchors.delete(id)
}

export const eachAnchor = (fn: (id: string, anchor: Anchor) => void) => {
  anchors.forEach((anchor, id) => fn(id, anchor))
}
