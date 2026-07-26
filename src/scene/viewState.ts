/*
 * Per-frame values shared between the camera rig and the label projector.
 *
 * Deliberately a plain mutable object rather than store state: these change every
 * frame, and putting them in zustand would re-render the entire overlay sixty
 * times a second to move some text by a few pixels.
 */

export const viewState = {
  /** 0 hides the projected labels, 1 shows them. Dips while the camera moves. */
  labels: 0,
}
