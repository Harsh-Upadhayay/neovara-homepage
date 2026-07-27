/*
 * Per-frame values shared between the overlay and the scene.
 *
 * Deliberately a plain mutable object rather than store state: these change every
 * frame, and putting them in zustand would re-render the entire overlay sixty
 * times a second to move some text by a few pixels.
 */

export const viewState = {
  /** 0 hides the projected labels, 1 shows them. Dips while the camera moves. */
  labels: 0,
  /**
   * Fraction of the viewport height currently covered by the detail sheet. The
   * camera reads this and shifts its lens up by half of it, so the system stays
   * centred in the space you can actually see rather than in the raw viewport.
   */
  sheet: 0,
}
