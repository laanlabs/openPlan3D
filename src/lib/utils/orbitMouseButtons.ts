import { MOUSE } from 'three';

/** OrbitControls' button mapping: drag with the left button to orbit and the right to pan, or the
 * other way round with Settings > "Swap the mouse buttons in 3D" (issue #161). */
export function orbitMouseButtons(swapped: boolean | undefined) {
  return swapped
    ? { LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE }
    : { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };
}
