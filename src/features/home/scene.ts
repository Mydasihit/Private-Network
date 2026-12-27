import {
  AdditiveBlending, CanvasTexture, Color, DirectionalLight, DoubleSide, ExtrudeGeometry, Group, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, RingGeometry, Scene, ShaderMaterial,
  Shape, ShapeGeometry, SRGBColorSpace, Vector3, WebGLRenderer, type Texture,
} from "three";
import { ease, FOV, mix, PHONE, poseAt, type Triple } from "./poses";
import { CARD, drawAll, NOTE } from "./screens";

/** One lit segment of the ring for each person who sees the post. */
const PEOPLE = 12;
const RING = 2.12;

function roundedShape(w: number, h: number, r: number) {
  const [x, y] = [-w / 2, -h / 2];
  return new Shape()
    .moveTo(x + r, y).lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false)
    .lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false)
    .lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false)
    .lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
}

/** A flat rounded sheet whose picture fills it edge to edge. */
function sheetGeometry(w: number, h: number, r: number) {
  const geometry = new ShapeGeometry(roundedShape(w, h, r), 8);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / h + 0.5);
  return geometry;
}

/** Shows a picture as it is, without lighting, and can cross to a second one. */
function pictureMaterial(from: Texture, to = from) {
  return new ShaderMaterial({
    uniforms: { from: { value: from }, to: { value: to }, blend: { value: 0 }, light: { value: 1 }, opacity: { value: 1 } },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform sampler2D from, to; uniform float blend, light, opacity; varying vec2 at;
      void main() {
        gl_FragColor = vec4(mix(texture2D(from, at).rgb, texture2D(to, at).rgb, blend) * light, opacity);
        #include <colorspace_fragment>
      }`,
    transparent: true,
  });
}

/** A soft dark or light patch, blurred by drawing it small. */
function softPatch(inner: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext("2d")!;
  const fill = pen.createRadialGradient(32, 32, 32 * inner, 32, 32, 32);
  for (let i = 0; i <= 8; i++) fill.addColorStop(i / 8, `rgb(255 255 255 / ${(1 - ease(i / 8, 0, 1)).toFixed(3)})`);
  pen.fillStyle = fill;
  pen.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

/** Three softboxes for the metal edges to reflect. */
function studio(renderer: WebGLRenderer) {
  const scene = new Scene();
  scene.background = new Color("#2b1140");
  for (const [w, h, x, y, z, colour, power] of [
    [5, 2, 0, 6, 1, "#ffffff", 9], [1.5, 6, -6, 1, 2, "#ffd9f7", 7], [1.5, 6, 6, 1, 0, "#c9b6ff", 6],
  ] as const) {
    const lamp = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(colour).multiplyScalar(power), side: DoubleSide }));
    lamp.position.set(x, y, z);
    lamp.lookAt(0, 0, 0);
    scene.add(lamp);
  }
  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(scene, 0.03);
  generator.dispose();
  return texture;
}

export type Frame = { left: number; top: number; size: number };
export type StoryScene = Awaited<ReturnType<typeof createScene>>;

export async function createScene(canvas: HTMLCanvasElement) {
  const family = getComputedStyle(document.body).fontFamily;
  const food = new Image();
  food.src = "/story/jollof.webp";
  // A device without the fallback font reports an error here, which must not cost it the scene.
  await Promise.all([food.decode(), document.fonts.load(`700 20px ${family}`, "A₦").catch(() => {})]);

  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  const small = Math.min(screen.width, screen.height) < 700;
  const art = drawAll(food, family, small ? 1.5 : 2);
  const texture = (source: HTMLCanvasElement) => {
    const made = new CanvasTexture(source);
    made.colorSpace = SRGBColorSpace;
    made.minFilter = LinearMipmapLinearFilter;
    made.magFilter = LinearFilter;
    made.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    renderer.initTexture(made); // Uploaded now, so no frame stutters later.
    return made;
  };
  const screens = { feed: texture(art.feed), status: texture(art.status), progress: texture(art.progress), signUp: texture(art.signUp), seen: texture(art.seen), whatsApp: texture(art.whatsApp), instagram: texture(art.instagram), facebook: texture(art.facebook) };

  const scene = new Scene();
  scene.environment = studio(renderer);
  const key = new DirectionalLight("#fff4fb", 1.6);
  key.position.set(-2, 5, 4);
  scene.add(key);
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40);

  const soft = softPatch(0.1);
  const shadowPatch = softPatch(0.45);
  const plane = new PlaneGeometry(1, 1);
  const shadow = (opacity: number) => new Mesh(plane, new MeshBasicMaterial({ map: shadowPatch, color: "#12031f", transparent: true, opacity, depthWrite: false }));

  // Phones. Everyone's has the same body.
  const depth = 0.05;
  const body = new ExtrudeGeometry(roundedShape(PHONE.width - 0.04, PHONE.height - 0.04, 0.14), { depth, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 4, curveSegments: 10 });
  body.translate(0, 0, -depth / 2);
  const glass = new MeshStandardMaterial({ color: "#0b0710", roughness: 0.25, metalness: 0.2 });
  const metal = (colour: string) => new MeshStandardMaterial({ color: colour, roughness: 0.28, metalness: 0.95 });
  const face = sheetGeometry(PHONE.screenWidth, PHONE.screenHeight, 0.115);

  const phone = new Group();
  const phoneScreen = pictureMaterial(screens.whatsApp);
  const phoneFace = new Mesh(face, phoneScreen);
  phoneFace.position.z = PHONE.front;
  phone.add(new Mesh(body, [glass, metal("#c9b2e6")]), phoneFace);
  scene.add(phone);
  const phoneShadow = shadow(0.5);
  phoneShadow.rotation.x = -Math.PI / 2;
  scene.add(phoneShadow);

  // Instagram and Facebook, on either side at the start.
  const sides = [screens.instagram, screens.facebook].map((shown, i) => {
    const group = new Group();
    const front = new Mesh(face, pictureMaterial(shown));
    front.position.z = PHONE.front;
    group.add(new Mesh(body, [glass, metal(["#e6b8d6", "#a9b8ea"][i])]), front);
    const under = shadow(0.5);
    under.rotation.x = -Math.PI / 2;
    scene.add(group, under);
    return { group, under, side: i ? 1 : -1 };
  });

  // The ring: twelve people's phones, each with its own segment of light.
  const cases = ["#d9c7ee", "#8f5bb5", "#e6b8d6", "#6d63c9"].map(metal);
  const segment = new RingGeometry(1.4, 1.475, 24, 1, Math.PI / 2 - Math.PI / PEOPLE + 0.055, (Math.PI * 2) / PEOPLE - 0.11);
  const people = Array.from({ length: PEOPLE }, (_, i) => {
    const holder = new Group();
    holder.rotation.y = -(i / PEOPLE) * Math.PI * 2;
    const device = new Group();
    device.rotation.set(-Math.PI / 2, 0, ((i * 7) % 5 - 2) * 0.035);
    const view = pictureMaterial(screens.seen);
    const front = new Mesh(face, view);
    front.position.z = PHONE.front;
    device.add(new Mesh(body, [glass, cases[i % cases.length]]), front);
    const spill = new Mesh(plane, new MeshBasicMaterial({ map: soft, color: "#c8541a", transparent: true, blending: AdditiveBlending, depthWrite: false }));
    spill.rotation.x = -Math.PI / 2;
    spill.position.y = 0.002;
    const arc = new Mesh(segment, new MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false }));
    arc.rotation.x = -Math.PI / 2;
    arc.position.y = 0.01;
    holder.add(device, spill, arc);
    scene.add(holder);
    return { holder, device, view, spill, arc };
  });

  // Offers to choose from.
  const cardHeight = CARD.height / CARD.width;
  const cardFace = sheetGeometry(1, cardHeight, 0.075);
  const cards = art.cards.map((source) => {
    const group = new Group();
    const front = pictureMaterial(texture(source));
    const under = shadow(0.4);
    under.scale.set(1.4, cardHeight * 1.32, 1);
    under.position.set(0.02, -0.07, -0.05);
    group.add(new Mesh(cardFace, front), under);
    scene.add(group);
    return { group, front, under };
  });

  // The screenshot, with the reward on its other side.
  const noteHeight = NOTE.height / NOTE.width;
  const noteFace = sheetGeometry(1, noteHeight, 0.06);
  const note = new Group();
  const [noteFront, noteBack] = [new Mesh(noteFace, pictureMaterial(texture(art.proof))), new Mesh(noteFace, pictureMaterial(texture(art.reward)))];
  noteFront.position.z = 0.006;
  noteBack.position.z = -0.006;
  noteBack.rotation.y = Math.PI;
  note.add(noteFront, noteBack);
  scene.add(note);

  // Reused on every frame.
  const at = new Vector3(), to = new Vector3(), turn = new Quaternion(), spin = new Quaternion(), up = new Vector3(0, 1, 0), forward = new Vector3();
  const holder = new Group();
  const turned = ([x, y, z]: Triple) => { holder.rotation.set(x, y, z); return turn.copy(holder.quaternion); };

  const offers: { from: [Triple, Triple, number]; row: [Triple, Triple, number] }[] = [
    { from: [[0, 2.5, -0.5], [-0.3, 0, 0], 0.7], row: [[0, 1.86, 0.5], [-0.04, 0, 0], 1.12] },
    { from: [[-1.7, 2.1, -1.1], [0, 0.7, 0.16], 0.7], row: [[-1.16, 1.76, -0.1], [0, 0.42, 0.03], 0.92] },
    { from: [[1.7, 2.1, -1.1], [0, -0.7, -0.16], 0.7], row: [[1.16, 1.76, -0.1], [0, -0.42, -0.03], 0.92] },
  ];

  function place(stage: number, tall: boolean) {
    const pose = poseAt(stage, tall);
    camera.position.set(...pose.camera);
    camera.lookAt(...pose.look);
    phone.position.set(...pose.phone);
    phone.rotation.set(...pose.turn);

    // What your own phone shows.
    const change = (from: Texture, next: Texture, t: number) => {
      phoneScreen.uniforms.from.value = from;
      phoneScreen.uniforms.to.value = next;
      phoneScreen.uniforms.blend.value = t;
    };
    if (stage < 1) change(screens.whatsApp, screens.feed, ease(stage, 0.38, 0.6));
    else if (stage < 2.2) change(screens.feed, screens.status, ease(stage, 1.5, 1.62));
    else if (stage < 3.2) change(screens.status, screens.progress, ease(stage, 2.6, 2.8));
    else change(screens.progress, screens.signUp, ease(stage, 3.35, 3.6));

    // The other two phones close up behind yours, and are gone once it hides them.
    const close = ease(stage, 0.06, 0.5);
    for (const { group, under, side } of sides) {
      group.visible = under.visible = close < 0.99;
      if (!group.visible) continue;
      const apart = tall ? 0.94 : 1.02;
      forward.set(0, 0, -0.12).applyQuaternion(phone.quaternion).add(phone.position);
      group.position.set(side * apart, 1.1, -0.42).lerp(forward, close);
      group.quaternion.copy(turned([-0.05, -side * 0.36, -side * 0.05])).slerp(phone.quaternion, close);
      group.scale.setScalar(mix(0.94, 0.9, close));
      under.position.set(group.position.x, 0.003, group.position.z);
      under.scale.set(1.5, 0.6, 1);
      (under.material as MeshBasicMaterial).opacity = 0.45 * (1 - close);
    }

    const lying = Math.abs(Math.sin(phone.rotation.x));
    phoneShadow.position.set(phone.position.x + 0.03, 0.004, phone.position.z + 0.05);
    phoneShadow.scale.set(1.75, mix(0.7, 2.9, lying), 1);
    (phoneShadow.material as MeshBasicMaterial).opacity = mix(0.55, 0.16, ease(stage, 3.2, 3.8));

    cards.forEach(({ group, front, under }, i) => {
      const { from, row } = offers[i];
      const t = ease(stage, 0.32, 0.95);
      at.set(mix(from[0][0], row[0][0], t), mix(from[0][1], row[0][1], t), mix(from[0][2], row[0][2], t));
      turned([mix(from[1][0], row[1][0], t), mix(from[1][1], row[1][1], t), mix(from[1][2], row[1][2], t)]);
      let size = mix(from[2], row[2], t);
      const arrive = ease(stage, 0.36, 0.66);
      let seen = arrive;
      if (i === 0) {
        // The chosen one goes into the phone.
        const drop = ease(stage, 1.12, 1.6);
        to.set(0, 0.18, PHONE.front + 0.02).applyQuaternion(phone.quaternion).add(phone.position);
        at.lerp(to, drop);
        at.y += Math.sin(drop * Math.PI) * 0.25;
        turn.slerp(phone.quaternion, drop);
        size = mix(size, PHONE.screenWidth, drop);
        seen = arrive * (1 - ease(stage, 1.54, 1.66));
      } else {
        const leave = ease(stage, 1.1, 1.55);
        at.x += (i === 1 ? -1 : 1) * leave * 0.9;
        at.z -= leave * 1.2;
        seen = arrive * (1 - leave);
      }
      group.visible = seen > 0.01;
      group.position.copy(at);
      group.quaternion.copy(turn);
      group.scale.setScalar(size);
      front.uniforms.opacity.value = seen;
      (under.material as MeshBasicMaterial).opacity = 0.42 * seen;
    });

    const away = ease(stage, 2.25, 2.62);
    people.forEach(({ holder: person, device, view, spill, arc }, i) => {
      const come = ease(stage, 1.3 + i * 0.012, 1.7 + i * 0.012) * (1 - away);
      person.visible = come > 0.12;
      if (!person.visible) return;
      const lit = ease(stage, 1.62 + i * 0.022, 1.7 + i * 0.022);
      const distance = RING + (1 - come) * 1.3;
      device.position.set(0, 0.04, -distance);
      device.scale.setScalar(0.5 * come);
      spill.position.z = -distance;
      spill.scale.set(1.7, 2.3, 1);
      (spill.material as MeshBasicMaterial).opacity = 0.55 * lit * come;
      view.uniforms.light.value = mix(0.03, 1, lit);
      const glow = arc.material as MeshBasicMaterial;
      glow.opacity = mix(0.16, 1, lit) * come;
      glow.color.set(lit > 0.5 ? "#ffb3f0" : "#ffffff");
    });

    // The screenshot lifts off the phone, turns over, and goes back in as a reward.
    const lift = ease(stage, 2.42, 2.85), back = ease(stage, 3.2, 3.55);
    note.visible = lift > 0.01 && back < 0.99;
    if (note.visible) {
      forward.set(0, 0, 0.09).applyQuaternion(phone.quaternion);
      to.set(0, 0.12, 0).applyQuaternion(phone.quaternion).add(phone.position).add(forward);
      const out = lift * (1 - back);
      at.copy(to).lerp(forward.set(0.68, 1.3, 0.55), out);
      at.z += Math.sin(out * Math.PI) * 0.45; // Clear of the phone's edge as it turns.
      note.position.copy(at);
      const flip = ease(stage, 2.66, 2.98);
      turn.copy(phone.quaternion).slerp(turned([-0.05, -0.24, -0.05]).clone(), out);
      note.quaternion.copy(turn).multiply(spin.setFromAxisAngle(up, flip * Math.PI));
      note.scale.setScalar(mix(0.7, 1.12, out) * (1 - ease(back, 0.55, 1)));
    }
  }

  let ratio = Math.min(devicePixelRatio, small ? 1.75 : 2);
  let last = { width: 1, height: 1 };
  return {
    resize(width: number, height: number, frame: Frame) {
      last = { width, height };
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      camera.setViewOffset(frame.size, frame.size, -frame.left, -frame.top, width, height);
    },
    render(stage: number, tall: boolean) {
      place(stage, tall);
      renderer.render(scene, camera);
    },
    /** Trades sharpness for smoothness on slower phones. False when there is nothing left to give. */
    lighten() {
      if (ratio <= 1) return false;
      ratio = Math.max(1, ratio * 0.8);
      renderer.setPixelRatio(ratio);
      renderer.setSize(last.width, last.height, false);
      return true;
    },
    dispose() {
      scene.traverse((item) => {
        if (!(item instanceof Mesh)) return;
        item.geometry.dispose();
        for (const material of [item.material].flat()) {
          material.map?.dispose();
          for (const { value } of Object.values<{ value: unknown }>(material.uniforms ?? {})) (value as Texture)?.dispose?.();
          material.dispose();
        }
      });
      for (const item of Object.values(screens)) item.dispose();
      scene.environment?.dispose();
      renderer.dispose();
    },
  };
}
