/** Where everything is at each of the five stages. No 3D library here, so the page can use it before the scene loads. */
export type Triple = readonly [number, number, number];
type Pose = { camera: Triple; look: Triple; phone: Triple; turn: Triple };

export const FOV = 30;
/** The phone, in scene units. One unit is the width of a phone. */
export const PHONE = { width: 1, height: 2.1, screenWidth: 0.93, screenHeight: 2.03, front: 0.055 };
/** The button's place on the sign-up screen, as shares of the screen's width and height. */
export const BUTTON = { left: 0.07, top: 0.4, width: 0.86, height: 0.08 };

const FLAT = -Math.PI / 2;

const wide: Pose[] = [
  { camera: [0, 1.75, 6.5], look: [0, 1.2, 0], phone: [-0.1, 1.15, 0], turn: [-0.1, -0.42, 0.05] },
  { camera: [0, 1.7, 6.9], look: [0, 1.25, 0], phone: [0, 0.62, -0.2], turn: [-0.85, 0, 0] },
  { camera: [0, 10.6, 3.6], look: [0, 0, 0.1], phone: [0, 0.06, 0], turn: [FLAT, 0, 0] },
  { camera: [0, 1.9, 6.6], look: [0, 1.15, 0], phone: [-0.72, 1.1, -0.3], turn: [-0.12, 0.38, 0.03] },
  { camera: [0, 1.15, 4.9], look: [0, 1.15, 0], phone: [0, 1.15, 0], turn: [0, 0, 0] },
];

// On a phone the scene sits above the words, and the last stage brings the phone close enough to press its button.
const tall: Pose[] = [
  { camera: [0, 1.7, 5.9], look: [0, 1.15, 0], phone: [-0.08, 1.12, 0], turn: [-0.1, -0.42, 0.05] },
  { camera: [0, 1.75, 6.9], look: [0, 1.25, 0], phone: [0, 0.62, -0.2], turn: [-0.85, 0, 0] },
  { camera: [0, 11.3, 2.6], look: [0, 0, 0.05], phone: [0, 0.06, 0], turn: [FLAT, 0, 0] },
  { camera: [0, 1.9, 6.4], look: [0, 1.15, 0], phone: [-0.62, 1.1, -0.3], turn: [-0.12, 0.38, 0.03] },
  { camera: [0, 2.09, 2.45], look: [0, 2.09, 0], phone: [0, 1.15, 0], turn: [0, 0, 0] },
];

export const posesFor = (isTall: boolean) => (isTall ? tall : wide);

export const clamp = (n: number) => Math.min(1, Math.max(0, n));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 before `from`, 1 after `to`, eased in between. */
export function ease(n: number, from: number, to: number) {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** Scroll progress (0 to 1) to a stage (0 to 4). Slows down on each stage so there is time to read. */
export function stageAt(progress: number) {
  const linear = clamp(progress) * 4;
  const whole = Math.min(3, Math.floor(linear));
  return mix(linear, whole + ease(linear - whole, 0.12, 0.88), 0.85);
}

export function poseAt(stage: number, isTall: boolean): Pose {
  const poses = posesFor(isTall);
  const i = Math.min(3, Math.floor(stage));
  const t = stage - i;
  const blend = (a: Triple, b: Triple): Triple => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const [a, b] = [poses[i], poses[i + 1]];
  return { camera: blend(a.camera, b.camera), look: blend(a.look, b.look), phone: blend(a.phone, b.phone), turn: blend(a.turn, b.turn) };
}

/** Where the button ends up at the last stage, as shares of the square frame. The phone then faces the camera, so this is exact. */
export function landing(isTall: boolean) {
  const { camera, phone } = posesFor(isTall)[4];
  const visible = 2 * (camera[2] - phone[2] - PHONE.front) * Math.tan((FOV * Math.PI) / 360);
  const left = phone[0] - camera[0] + (BUTTON.left - 0.5) * PHONE.screenWidth;
  const top = phone[1] - camera[1] + (0.5 - BUTTON.top) * PHONE.screenHeight;
  return {
    left: 0.5 + left / visible,
    top: 0.5 - top / visible,
    width: (BUTTON.width * PHONE.screenWidth) / visible,
    height: (BUTTON.height * PHONE.screenHeight) / visible,
  };
}
