/** Draws what the phones and cards show. Everything is an example, and says so. */
export const SCREEN = { width: 360, height: 786 };
export const CARD = { width: 300, height: 372 };
export const NOTE = { width: 300, height: 400 };

const INK = "#14101f", MUTED = "#5f5870", PLUM = "#560d70", LILAC = "#ece4f6", GOOD = "#14693a";
type Pen = CanvasRenderingContext2D;

function sheet({ width, height }: { width: number; height: number }, scale: number, family: string, draw: (pen: Pen, font: (size: number, weight?: number) => void) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const pen = canvas.getContext("2d")!;
  pen.scale(canvas.width / width, canvas.height / height);
  draw(pen, (size, weight = 400) => { pen.font = `${weight} ${size}px ${family}`; });
  return canvas;
}

function box(pen: Pen, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  pen.beginPath();
  pen.roundRect(x, y, w, h, r);
  pen.fillStyle = fill;
  pen.fill();
}

function words(pen: Pen, text: string, x: number, y: number, fill: string, align: CanvasTextAlign = "left") {
  pen.fillStyle = fill;
  pen.textAlign = align;
  pen.fillText(text, x, y);
}

function tick(pen: Pen, x: number, y: number, r: number, disc: string, mark = "#fff") {
  pen.beginPath();
  pen.arc(x, y, r, 0, Math.PI * 2);
  pen.fillStyle = disc;
  pen.fill();
  pen.beginPath();
  pen.moveTo(x - r * 0.42, y + r * 0.02);
  pen.lineTo(x - r * 0.1, y + r * 0.34);
  pen.lineTo(x + r * 0.45, y - r * 0.32);
  pen.strokeStyle = mark;
  pen.lineWidth = r * 0.22;
  pen.lineCap = pen.lineJoin = "round";
  pen.stroke();
}

/** Fills a box with a picture, cropped around `focus` (0 left, 1 right). */
function photo(pen: Pen, image: HTMLImageElement, x: number, y: number, w: number, h: number, r: number, focus = 0.5) {
  const width = Math.min(image.width, image.height * (w / h));
  const height = width * (h / w);
  pen.save();
  pen.beginPath();
  pen.roundRect(x, y, w, h, r);
  pen.clip();
  pen.drawImage(image, (image.width - width) * focus, (image.height - height) / 2, width, height, x, y, w, h);
  pen.restore();
}

const logo = new Path2D("M3.5 40A3.5 3.5 0 0 1 0 36.5V16C0 7 7 0 16 0s16 6.800 16 15.500S25 31 16 31h-4v5a4 4 0 0 1-4 4zM11 22v-6.500a5.750 5.750 0 1 1 5.750 6.500z");
function brand(pen: Pen, font: (size: number, weight?: number) => void, y: number) {
  pen.save();
  pen.translate(24, y);
  pen.scale(0.95, 0.95);
  pen.fillStyle = PLUM;
  pen.fill(logo, "evenodd");
  pen.restore();
  font(16, 600);
  words(pen, "Private", 66, y + 15, INK);
  words(pen, "Network", 66, y + 34, INK);
}

function plum(pen: Pen, x: number, y: number, w: number, h: number) {
  const fill = pen.createLinearGradient(x, y, x + w, y + h);
  fill.addColorStop(0, "#430c62");
  fill.addColorStop(0.45, "#7d1a80");
  fill.addColorStop(1, "#4b1f92");
  return fill;
}

function lilacPage(pen: Pen) {
  const fill = pen.createLinearGradient(0, 0, 0, SCREEN.height);
  fill.addColorStop(0, "#f0e6f7");
  fill.addColorStop(0.5, "#faf8fb");
  box(pen, 0, 0, SCREEN.width, SCREEN.height, 0, fill);
}

/** A wax-print cloth, for the example fabric campaign. */
function cloth(pen: Pen, x: number, y: number, w: number, h: number, r: number) {
  pen.save();
  pen.beginPath();
  pen.roundRect(x, y, w, h, r);
  pen.clip();
  pen.fillStyle = "#123a6b";
  pen.fillRect(x, y, w, h);
  const step = 68;
  for (let row = -1; row * step < h + step; row++) {
    for (let col = -1; col * step < w + step; col++) {
      const cx = x + col * step + (row % 2 ? step / 2 : 0), cy = y + row * step;
      for (const [radius, fill] of [[36, "#f2b632"], [29, "#123a6b"], [23, "#d8442b"], [12, "#f7ead0"], [6, "#123a6b"]] as const) {
        pen.beginPath();
        pen.arc(cx, cy, radius, 0, Math.PI * 2);
        pen.fillStyle = fill;
        pen.fill();
      }
      pen.fillStyle = "#f7ead0";
      for (let i = 0; i < 12; i++) {
        pen.beginPath();
        pen.arc(cx + Math.cos((i * Math.PI) / 6) * 32.5, cy + Math.sin((i * Math.PI) / 6) * 32.5, 1.900, 0, Math.PI * 2);
        pen.fill();
      }
    }
  }
  // Two soft folds, so it reads as cloth and not as wallpaper.
  for (const [at, width] of [[0.3, 46], [0.72, 60]]) {
    const cx = x + w * at, fold = pen.createLinearGradient(cx - width, 0, cx + width, 0);
    fold.addColorStop(0, "rgb(0 0 0 / 0)");
    fold.addColorStop(0.48, "rgb(0 0 0 / 0.42)");
    fold.addColorStop(0.54, "rgb(255 255 255 / 0.22)");
    fold.addColorStop(1, "rgb(255 255 255 / 0)");
    pen.fillStyle = fold;
    pen.fillRect(cx - width, y, width * 2, h);
  }
  pen.restore();
}

/** Cut oranges, for the example juice campaign. */
function oranges(pen: Pen, x: number, y: number, w: number, h: number, r: number) {
  pen.save();
  pen.beginPath();
  pen.roundRect(x, y, w, h, r);
  pen.clip();
  pen.fillStyle = "#1f5f4a";
  pen.fillRect(x, y, w, h);
  for (const [px, py, radius, turn] of [[0.3, 0.36, 78, 0.2], [0.85, 0.2, 60, 0.9], [0.78, 0.82, 84, 0.5], [0.12, 0.98, 62, 1.3]]) {
    const cx = x + w * px, cy = y + h * py;
    pen.fillStyle = "rgb(8 32 24 / 0.45)";
    pen.beginPath(); pen.arc(cx + 5, cy + 9, radius, 0, Math.PI * 2); pen.fill();
    for (const [size, fill] of [[1, "#ee7a12"], [0.92, "#fff0cf"]] as const) {
      pen.beginPath(); pen.arc(cx, cy, radius * size, 0, Math.PI * 2); pen.fillStyle = fill; pen.fill();
    }
    for (let i = 0; i < 9; i++) {
      const from = turn + (i * Math.PI * 2) / 9 + 0.06, to = from + (Math.PI * 2) / 9 - 0.12, mid = (from + to) / 2;
      pen.beginPath();
      pen.moveTo(cx + Math.cos(mid) * radius * 0.12, cy + Math.sin(mid) * radius * 0.12);
      pen.arc(cx, cy, radius * 0.84, from, to);
      pen.closePath();
      const flesh = pen.createRadialGradient(cx, cy, 0, cx, cy, radius * 0.85);
      flesh.addColorStop(0, "#ffc34d");
      flesh.addColorStop(1, "#f7941d");
      pen.fillStyle = flesh;
      pen.fill();
    }
  }
  pen.restore();
}

export function drawAll(food: HTMLImageElement, family: string, scale: number) {
  const card = (title: string, picture: (pen: Pen) => void) => sheet(CARD, scale, family, (pen, font) => {
    box(pen, 0, 0, CARD.width, CARD.height, 0, "#fff");
    picture(pen);
    font(23, 700);
    words(pen, title, 18, 284, INK);
    font(14, 500);
    words(pen, "Example", CARD.width - 18, 283, MUTED, "right");
    // What the person sees before saying yes.
    font(14.5, 600);
    let x = 14;
    for (const item of ["Content", "Rules", "Reward"]) {
      const width = pen.measureText(item).width + 38;
      box(pen, x, 312, width, 38, 19, LILAC);
      tick(pen, x + 18, 331, 8, PLUM);
      words(pen, item, x + 31, 336, PLUM);
      x += width + 5;
    }
  });

  const status = (pen: Pen, font: (size: number, weight?: number) => void) => {
    const { width, height } = SCREEN;
    box(pen, 0, 0, width, height, 0, "#1d0d05");
    photo(pen, food, 0, 92, width, 520, 0, 0.46);
    for (const [from, to, edge, end] of [[92, 190, 0, 1], [470, 613, 1, 0]]) {
      const shade = pen.createLinearGradient(0, from, 0, to);
      shade.addColorStop(edge, "rgb(29 13 5 / 1)");
      shade.addColorStop(end, "rgb(29 13 5 / 0)");
      pen.fillStyle = shade;
      pen.fillRect(0, from - 1, width, to - from + 1);
    }
    for (let i = 0; i < 3; i++) box(pen, 16 + i * 111, 34, 105, 4, 2, i ? "rgb(255 255 255 / 0.4)" : "#fff");
    pen.beginPath(); pen.arc(40, 74, 21, 0, Math.PI * 2); pen.fillStyle = PLUM; pen.fill();
    font(15, 700);
    words(pen, "You", 40, 79, "#fff", "center");
    font(18, 600);
    words(pen, "My status", 72, 80, "#fff");
    font(26, 700);
    words(pen, "Jollof, ready today", width / 2, 648, "#fff", "center");
    font(17, 500);
    words(pen, "Example post  #ad", width / 2, 680, "rgb(255 255 255 / 0.8)", "center");
  };

  const steps = ["You shared it", "Screenshot sent", "We checked it", "Reward added"];
  return {
    cards: [
      card("Food", (pen) => photo(pen, food, 10, 10, 280, 238, 14, 0.42)),
      card("Fabric", (pen) => cloth(pen, 10, 10, 280, 238, 14)),
      card("Juice", (pen) => oranges(pen, 10, 10, 280, 238, 14)),
    ],
    status: sheet(SCREEN, scale, family, status),
    /** The person's own feed. */
    feed: sheet(SCREEN, scale, family, (pen, font) => {
      lilacPage(pen);
      brand(pen, font, 42);
      font(29, 700);
      words(pen, "Discover", 24, 134, INK);
      font(15.5, 400);
      words(pen, "Best matches first", 24, 160, MUTED);
      for (const [y, title] of [[184, "Food"], [540, "Fabric"]] as const) {
        box(pen, 16, y, 328, 334, 20, "#fff");
        font(20, 700);
        words(pen, title, 34, y + 37, INK);
        box(pen, 222, y + 14, 106, 32, 16, "#def6dd");
        font(13, 600);
        words(pen, "Great match", 275, y + 35, GOOD, "center");
        if (title === "Food") photo(pen, food, 28, y + 60, 304, 190, 14, 0.42);
        else cloth(pen, 28, y + 60, 304, 190, 14);
        font(15, 500);
        words(pen, "WhatsApp Status", 34, y + 296, INK);
        box(pen, 218, y + 268, 112, 46, 15, plum(pen, 218, y + 268, 112, 46));
        font(15, 600);
        words(pen, "View", 274, y + 297, "#fff", "center");
      }
    }),
    /** One post, from sharing to reward. */
    progress: sheet(SCREEN, scale, family, (pen, font) => {
      lilacPage(pen);
      brand(pen, font, 42);
      font(29, 700);
      words(pen, "Your post", 24, 134, INK);
      photo(pen, food, 20, 158, 320, 168, 18, 0.42);
      box(pen, 20, 346, 320, 316, 20, "#fff");
      pen.fillStyle = LILAC;
      pen.fillRect(51, 390, 4, 222);
      steps.forEach((step, i) => {
        tick(pen, 53, 390 + i * 74, 17, i === 3 ? GOOD : PLUM);
        font(19, i === 3 ? 700 : 500);
        words(pen, step, 86, 397 + i * 74, INK);
      });
    }),
    /** Leaves room for the page's own button, which lands at BUTTON in poses.ts. */
    signUp: sheet(SCREEN, scale, family, (pen, font) => {
      lilacPage(pen);
      brand(pen, font, 44);
      font(31, 700);
      words(pen, "Create an account", 24, 158, INK);
      font(18, 400);
      ["One account works for", "sharing and for running", "a business."].forEach((line, i) => words(pen, line, 24, 194 + i * 26, MUTED));
      box(pen, 24, 410, 312, 222, 20, "#fff");
      font(17.5, 500);
      ["You choose what to share", "Nothing is posted for you", "We pay your bank on request"].forEach((line, i) => {
        tick(pen, 54, 457 + i * 64, 13, PLUM);
        words(pen, line, 80, 463 + i * 64, INK);
      });
    }),
    /** The screenshot sent as proof: a white-edged print of the Status. */
    proof: sheet(NOTE, scale, family, (pen, font) => {
      box(pen, 0, 0, NOTE.width, NOTE.height, 0, "#fff");
      pen.save();
      pen.beginPath();
      pen.roundRect(12, 12, 276, 330, 12);
      pen.clip();
      pen.translate(12, 12);
      pen.scale(276 / SCREEN.width, 276 / SCREEN.width);
      pen.translate(0, -20);
      status(pen, (size, weight = 400) => { pen.font = `${weight} ${size}px ${family}`; });
      pen.restore();
      font(18, 600);
      words(pen, "Your screenshot", 150, 377, INK, "center");
    }),
    /** The other side of the same print. */
    reward: sheet(NOTE, scale, family, (pen, font) => {
      box(pen, 0, 0, NOTE.width, NOTE.height, 0, "#fff");
      box(pen, 12, 12, NOTE.width - 24, NOTE.height - 24, 12, plum(pen, 0, 0, NOTE.width, NOTE.height));
      font(150, 700);
      words(pen, "₦", 150, 206, "#fff", "center");
      font(25, 700);
      words(pen, "Reward added", 150, 276, "#fff", "center");
      font(17, 400);
      words(pen, "to your earnings", 150, 304, "rgb(255 255 255 / 0.85)", "center");
      tick(pen, 150, 350, 17, "#def6dd", GOOD);
    }),
  };
}
