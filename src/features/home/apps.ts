/**
 * The status screens of WhatsApp, Instagram and Facebook, redrawn for the home page. Every name, picture and
 * message is made up. The page's footer says these apps belong to Meta.
 */
export type Pen = CanvasRenderingContext2D;
export type Font = (size: number, weight?: number) => void;
type Picture = (pen: Pen, x: number, y: number, w: number, h: number, r: number) => void;
export type Pictures = { food: Picture; cloth: Picture; oranges: Picture };

const WIDTH = 360, HEIGHT = 786;

// Outline icons on a 24 by 24 grid. Most are from Lucide (ISC licence).
const icons = {
  search: "m21 21-4.34-4.34M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  lock: "M8 11V7a4 4 0 0 1 8 0v4",
  camera: "M13 5H8.500L7 7.5H4a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6M14 13.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0M19 2v7M15.500 5.5h7",
  pencil: "M4 20l1-4L16 5l3 3L8 19z",
  chat: "M21 5H3v16l4-4h14zM7 9h10M7 13h6",
  people: "M15.500 9a3.500 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M5.500 19c0-3 3-4.5 6.5-4.5s6.500 1.5 6.5 4.5zM3 16c-1 .3-2 1-2 2.5M21 16c1 .3 2 1 2 2.5M4.500 12.5a2 2 0 1 1 0-4M19.500 12.5a2 2 0 1 0 0-4",
  phone: "M13.830 16.57a1 1 0 0 0 1.21-.3l.360-.47A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.47.350a1 1 0 0 0-.29 1.23 14 14 0 0 0 6.39 6.39",
  photo: "M3 5h18v14H3zM21 15l-4-4L7 19M10 9.5a1.500 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0",
  back: "m12 19-7-7 7-7M19 12H5",
  eye: "M2 12s3.500-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  plus: "M5 12h14M12 5v14",
  heart: "M12 20.5C5 15.5 2.5 12.5 2.5 8.8A5 5 0 0 1 12 6.7a5 5 0 0 1 9.5 2.1c0 3.7-2.5 6.7-9.5 11.7z",
  comment: "M20.700 17A10 10 0 1 0 17 20.7L22 22z",
  share: "M22 3 9.2 10.1M22 3l-7 18.5-5.8-11.4L2 3z",
  save: "M19 21l-7-6-7 6V3h14z",
  house: "M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z",
  reel: "M3 7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM10 8.5l6 3.5-6 3.5z",
  person: "M12 12a4.500 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9M3.500 21c0-4 4-6 8.5-6s8.500 2 8.5 6",
  shop: "M4 10v11h16V10M2.500 9 5 3h14l2.500 6a3 3 0 0 1-6.3 0 3.2 3.2 0 0 1-6.4 0 3 3 0 0 1-6.3 0M10 21v-6h4v6",
  bell: "M10.300 21a2 2 0 0 0 3.4 0M3.300 15.3A1 1 0 0 0 4 17h16a1 1 0 0 0 .7-1.7C19.400 14 18 12.5 18 8A6 6 0 0 0 6 8c0 4.5-1.4 6-2.7 7.3",
  thumb: "M7 10v11M7 10l4-8a3 3 0 0 1 3 3v4h5a2 2 0 0 1 2 2.4l-1.5 8a2 2 0 0 1-2 1.6H3V10z",
};
const instagram = "M27.127.902C16.68 5.278 5.197 17.625 1.57 33.135C-3.024 52.78 16.09 61.09 17.659 58.369c1.845-3.201-3.425-4.283-4.51-14.477c-1.402-13.166 4.719-27.877 12.423-34.332c1.43-1.2 1.363.47 1.363 3.557c0 5.521-.305 55.085-.305 65.429c0 13.996-.578 18.416-1.617 22.784c-1.051 4.425-2.743 7.416-1.462 8.568c1.432 1.288 7.546-1.777 11.085-6.716c4.244-5.924 5.73-13.04 5.997-20.765c.322-9.314.308-24.094.322-32.524c.012-7.731.13-30.37-.136-43.98c-.065-3.34-9.323-6.842-13.692-5.011M398.07 66.405c-.337 7.277-1.948 12.964-3.947 16.976c-3.87 7.767-11.9 10.178-15.31-.986c-1.858-6.086-1.945-16.25-.61-24.743c1.36-8.651 5.158-15.185 11.445-14.596c6.202.583 9.105 8.574 8.422 23.35m-104.55 45.146c-.084 12.09-1.987 22.69-6.067 25.77c-5.788 4.366-13.567 1.09-11.956-7.732c1.425-7.807 8.166-15.78 18.04-25.522c0 0 .02 2.222-.017 7.484m-1.58-45.217c-.354 6.628-2.072 13.285-3.947 17.047c-3.87 7.767-11.958 10.195-15.31-.986c-2.292-7.64-1.743-17.526-.61-23.756c1.472-8.083 5.04-15.582 11.445-15.582c6.228 0 9.3 6.833 8.422 23.277m-60.565-.1c-.38 7.018-1.749 12.885-3.946 17.147c-3.976 7.714-11.842 10.16-15.31-.986c-2.501-8.037-1.65-18.995-.61-24.915c1.544-8.785 5.41-15.013 11.445-14.423c6.199.606 9.212 8.573 8.421 23.177m277.553 8.198c-1.515 0-2.207 1.562-2.78 4.19c-1.983 9.144-4.07 11.207-6.759 11.207c-3.005 0-5.705-4.526-6.4-13.588c-.545-7.126-.457-20.244.24-33.293c.143-2.681-.597-5.334-7.788-7.946c-3.094-1.124-7.592-2.779-9.832 2.627c-6.327 15.274-8.803 27.4-9.386 32.324c-.03.255-.343.308-.397-.288c-.372-3.945-1.201-11.115-1.305-26.177c-.02-2.939-.642-5.44-3.886-7.488c-2.105-1.33-8.496-3.68-10.797-.883c-1.994 2.286-4.304 8.44-6.703 15.736c-1.95 5.93-3.308 9.94-3.308 9.94s.026-15.998.049-22.067c.01-2.289-1.56-3.052-2.034-3.19c-2.13-.618-6.33-1.651-8.112-1.651c-2.2 0-2.738 1.228-2.738 3.02c0 .235-.347 21.063-.347 35.627c0 .633 0 1.323.003 2.057c-1.216 6.694-5.161 15.78-9.451 15.78c-4.296 0-6.322-3.798-6.322-21.161c0-10.129.304-14.534.453-21.86c.087-4.22.255-7.46.245-8.195c-.032-2.255-3.93-3.392-5.745-3.812c-1.823-.423-3.407-.588-4.644-.517c-1.751.1-2.99 1.247-2.99 2.827c0 .848.01 2.458.01 2.458c-2.255-3.544-5.882-6.01-8.295-6.725c-6.5-1.93-13.282-.22-18.398 6.939c-4.066 5.687-6.517 12.13-7.482 21.385c-.705 6.767-.475 13.628.779 19.431c-1.515 6.548-4.326 9.23-7.405 9.23c-4.47 0-7.71-7.294-7.334-19.912c.248-8.299 1.909-14.123 3.724-22.549c.774-3.592.145-5.472-1.432-7.274c-1.447-1.653-4.53-2.498-8.96-1.46c-3.156.741-7.669 1.538-11.798 2.15c0 0 .25-.995.454-2.747c1.074-9.19-8.913-8.445-12.1-5.51c-1.901 1.753-3.196 3.82-3.687 7.536c-.78 5.898 4.03 8.68 4.03 8.68c-1.577 7.224-5.446 16.66-9.44 23.483c-2.139 3.655-3.775 6.364-5.888 9.243a1388 1388 0 0 1 .226-34.66c.087-4.22.256-7.374.247-8.11c-.024-1.648-.987-2.272-2.99-3.06c-1.772-.698-3.866-1.18-6.039-1.35c-2.742-.212-4.394 1.241-4.35 2.961c.008.325.008 2.319.008 2.319c-2.255-3.544-5.882-6.01-8.295-6.725c-6.5-1.93-13.282-.22-18.398 6.939c-4.065 5.687-6.727 13.669-7.482 21.315c-.702 7.125-.573 13.18.385 18.282c-1.033 5.108-4.005 10.45-7.364 10.45c-4.296 0-6.74-3.799-6.74-21.162c0-10.129.304-14.534.454-21.86c.087-4.219.254-7.46.245-8.195c-.032-2.255-3.931-3.391-5.746-3.812c-1.898-.44-3.537-.6-4.796-.507c-1.66.123-2.828 1.61-2.828 2.719v2.556c-2.255-3.544-5.882-6.01-8.295-6.725c-6.5-1.93-13.244-.192-18.398 6.939c-3.36 4.649-6.081 9.803-7.481 21.213c-.405 3.297-.584 6.386-.56 9.271c-1.34 8.196-7.26 17.642-12.101 17.642c-2.833 0-5.532-5.496-5.532-17.207c0-15.6.966-37.812 1.13-39.952c0 0 6.117-.104 7.301-.118c3.052-.034 5.815.039 9.88-.17c2.038-.103 4.002-7.42 1.898-8.325c-.954-.41-7.693-.768-10.365-.825c-2.246-.05-8.5-.514-8.5-.514s.561-14.743.692-16.3c.11-1.299-1.57-1.967-2.532-2.372c-2.342-.99-4.437-1.465-6.92-1.977c-3.432-.708-4.988-.015-5.292 2.88c-.458 4.395-.695 17.268-.695 17.268c-2.518 0-11.12-.492-13.638-.492c-2.34 0-4.866 10.064-1.63 10.188c3.722.144 10.209.27 14.509.398c0 0-.192 22.578-.192 29.55q.001 1.11.008 2.148c-2.367 12.335-10.703 18.999-10.703 18.999c1.79-8.161-1.867-14.29-8.454-19.478c-2.427-1.911-7.218-5.53-12.578-9.496c0 0 3.104-3.06 5.858-9.216c1.95-4.362 2.035-9.351-2.754-10.452c-7.912-1.82-14.435 3.991-16.381 10.195c-1.508 4.806-.704 8.371 2.25 12.075c.215.271.45.548.69.826c-1.785 3.442-4.239 8.077-6.317 11.671c-5.768 9.98-10.125 17.872-13.418 17.872c-2.632 0-2.597-8.014-2.597-15.517c0-6.468.478-16.193.86-26.26c.126-3.33-1.54-5.227-4.33-6.945c-1.696-1.044-5.315-3.096-7.411-3.096c-3.138 0-12.19.427-20.742 25.167c-1.078 3.118-3.196 8.8-3.196 8.8l.183-29.751c0-.698-.372-1.372-1.223-1.833c-1.441-.783-5.29-2.383-8.713-2.383q-2.445.001-2.445 2.27l-.298 46.546c0 3.537.092 7.663.442 9.467c.348 1.806.913 3.276 1.611 4.15c.699.873 1.506 1.54 2.837 1.814c1.239.255 8.023 1.126 8.376-1.466c.422-3.108.439-6.468 4.001-19.002C75.89 58.072 83.12 48.552 86.52 45.17c.595-.59 1.273-.626 1.24.341c-.144 4.278-.655 14.97-.998 24.05c-.921 24.305 3.5 28.81 9.819 28.81c4.834 0 11.648-4.803 18.952-16.961a4281 4281 0 0 0 12.153-20.36c2.213 2.049 4.698 4.254 7.18 6.61c5.77 5.476 7.664 10.68 6.407 15.616c-.96 3.773-4.581 7.662-11.024 3.883c-1.878-1.103-2.68-1.956-4.568-3.199c-1.014-.667-2.563-.867-3.492-.167c-2.412 1.818-3.792 4.132-4.58 6.996c-.766 2.787 2.025 4.26 4.919 5.549c2.491 1.109 7.846 2.114 11.26 2.228c13.305.445 23.964-6.424 31.384-24.143c1.328 15.303 6.98 23.962 16.801 23.962c6.566 0 13.149-8.487 16.028-16.836c.826 3.403 2.05 6.363 3.63 8.866c7.567 11.99 22.247 9.41 29.621-.772c2.28-3.146 2.627-4.276 2.627-4.276c1.076 9.613 8.818 12.972 13.25 12.972c4.965 0 10.09-2.347 13.683-10.435q.63 1.319 1.383 2.511c7.567 11.99 22.248 9.41 29.622-.772q.52-.716.913-1.3l.216 6.315l-6.789 6.227c-11.38 10.43-20.024 18.34-20.66 27.553c-.81 11.747 8.712 16.113 15.926 16.685c7.647.607 14.208-3.621 18.234-9.538c3.544-5.209 5.864-16.419 5.693-27.49c-.067-4.434-.18-10.071-.267-16.114c3.995-4.639 8.496-10.503 12.64-17.365c4.516-7.479 9.356-17.523 11.834-25.34c0 0 4.205.037 8.693-.257c1.435-.094 1.848.2 1.582 1.251c-.32 1.272-5.67 21.905-.787 35.65c3.341 9.41 10.874 12.436 15.34 12.436c5.229 0 10.23-3.948 12.91-9.81c.324.653.661 1.285 1.03 1.87c7.567 11.99 22.196 9.393 29.622-.773c1.676-2.294 2.627-4.276 2.627-4.276c1.593 9.95 9.331 13.023 13.763 13.023c4.616 0 8.998-1.893 12.552-10.304c.15 3.704.383 6.732.752 7.686c.225.585 1.537 1.317 2.491 1.671c4.224 1.566 8.53.826 10.124.504c1.104-.224 1.965-1.11 2.083-3.396c.31-6.005.12-16.094 1.94-23.593c3.055-12.583 5.906-17.464 7.258-19.88c.757-1.355 1.61-1.578 1.641-.145c.064 2.9.208 11.413 1.392 22.853c.87 8.412 2.03 13.385 2.923 14.96c2.548 4.5 5.693 4.713 8.255 4.713c1.63 0 5.038-.45 4.733-3.314c-.149-1.396.111-10.024 3.124-22.421c1.967-8.096 5.247-15.41 6.43-18.085c.437-.986.64-.209.632-.057c-.249 5.575-.808 23.811 1.463 33.785c3.08 13.511 11.986 15.023 15.09 15.023c6.626 0 12.045-5.04 13.87-18.302c.44-3.192-.211-5.656-2.162-5.656";
const messenger = "M12 2.5c5.500 0 9.7 4 9.7 9.2s-4.2 9.2-9.7 9.2c-1 0-2-.1-2.9-.4l-3.4 1.3v-3A9 9 0 0 1 2.3 11.7C2.300 6.5 6.5 2.5 12 2.5M7 13.8l3.300-3.6 3 2.2L17 9.8";

function icon(pen: Pen, d: string, x: number, y: number, size: number, colour: string, { solid = false, weight = 2 } = {}) {
  const path = new Path2D(d);
  pen.save();
  pen.translate(x - size / 2, y - size / 2);
  pen.scale(size / 24, size / 24);
  pen.strokeStyle = pen.fillStyle = colour;
  pen.lineWidth = weight;
  pen.lineCap = pen.lineJoin = "round";
  if (solid) pen.fill(path);
  pen.stroke(path);
  pen.restore();
}

function box(pen: Pen, x: number, y: number, w: number, h: number, r: number | number[], fill: string | CanvasGradient) {
  pen.beginPath();
  pen.roundRect(x, y, w, h, r);
  pen.fillStyle = fill;
  pen.fill();
}

function text(pen: Pen, line: string, x: number, y: number, fill: string, align: CanvasTextAlign = "left") {
  pen.fillStyle = fill;
  pen.textAlign = align;
  pen.fillText(line, x, y);
}

function ring(pen: Pen, x: number, y: number, r: number, stroke: string | CanvasGradient, width: number) {
  pen.beginPath();
  pen.arc(x, y, r, 0, Math.PI * 2);
  pen.strokeStyle = stroke;
  pen.lineWidth = width;
  pen.stroke();
}

/** A drawn portrait, so that no real person is shown. */
function face(pen: Pen, x: number, y: number, r: number, [wall, skin, hair, shirt]: readonly string[], wrap = false) {
  const disc = (cx: number, cy: number, rx: number, ry: number, fill: string) => {
    pen.beginPath();
    pen.ellipse(x + cx * r, y + cy * r, rx * r, ry * r, 0, 0, Math.PI * 2);
    pen.fillStyle = fill;
    pen.fill();
  };
  pen.save();
  pen.beginPath();
  pen.arc(x, y, r, 0, Math.PI * 2);
  pen.clip();
  pen.fillStyle = wall;
  pen.fillRect(x - r, y - r, r * 2, r * 2);
  disc(0, 1.12, 0.78, 0.58, shirt);
  box(pen, x - 0.15 * r, y + 0.2 * r, 0.3 * r, 0.42 * r, 0.12 * r, skin);
  if (wrap) disc(0, -0.36, 0.5, 0.44, hair); else disc(0, -0.2, 0.41, 0.46, hair);
  disc(0, -0.02, 0.33, 0.41, skin);
  if (wrap) disc(0, -0.38, 0.4, 0.2, hair); else disc(0, -0.41, 0.33, 0.15, hair);
  pen.restore();
}
const YOU = ["#e6c9f2", "#7a4a2e", "#560d70", "#b0208f"], ADA = ["#f6d9a8", "#8a5636", "#1d1310", "#1f5f4a"], KUNLE = ["#bcd9ee", "#5f3822", "#14100e", "#d8442b"], ZAINAB = ["#cfe5d2", "#9a6442", "#123a6b", "#123a6b"];

function statusBar(pen: Pen, font: Font, colour: string) {
  font(12.5, 600);
  text(pen, "11:18", 26, 25, colour);
  for (let i = 0; i < 4; i++) box(pen, 274 + i * 4.5, 23 - i * 2.3, 3, 2.5 + i * 2.3, 1, colour);
  text(pen, "4G", 296, 25, colour);
  pen.strokeStyle = colour;
  pen.lineWidth = 1.2;
  pen.beginPath();
  pen.roundRect(318, 14.5, 20, 10.5, 3);
  pen.stroke();
  box(pen, 320, 16.5, 12, 6.5, 1.5, colour);
}

/** WhatsApp's Updates tab, from the screenshot Mark sent. */
export function whatsApp(pen: Pen, font: Font, { food, cloth, oranges }: Pictures) {
  const [paper, white, grey, green, chip] = ["#0b1014", "#f1f3f4", "#8f989e", "#24c35f", "#20272b"];
  box(pen, 0, 0, WIDTH, HEIGHT, 0, paper);
  statusBar(pen, font, white);
  font(21, 500);
  text(pen, "Updates", 15, 64, white);
  icon(pen, icons.search, 299, 56, 20, white);
  for (const y of [49, 56, 63]) { pen.beginPath(); pen.arc(339, y, 1.9, 0, 7); pen.fillStyle = white; pen.fill(); }
  font(18.5, 600);
  text(pen, "Status", 15, 114, white);
  box(pen, 315, 93, 30, 30, 15, chip);
  icon(pen, icons.lock, 330, 107, 15, white);
  box(pen, 325, 107, 10, 8, 1.5, white);

  const cards: [string, string, Picture | null, readonly string[], boolean, string][] = [
    ["My status", "", food, YOU, true, green], ["Ada", "Bello", cloth, ADA, false, green],
    ["Kunle", "Fits", null, KUNLE, false, green], ["Zainab", "Juice Bar", oranges, ZAINAB, true, green],
  ];
  cards.forEach(([first, second, picture, looks, wrap, colour], i) => {
    const x = 15 + i * 86, y = 134, w = 80, h = 142;
    if (picture) picture(pen, x, y, w, h, 13);
    else {
      box(pen, x, y, w, h, 13, "#6a2bb0");
      font(12, 700);
      ["New stock", "lands", "Friday"].forEach((line, n) => text(pen, line, x + w / 2, y + 72 + n * 15, "#fff", "center"));
    }
    const shade = pen.createLinearGradient(0, y + 78, 0, y + h);
    shade.addColorStop(0, "rgb(5 9 12 / 0)");
    shade.addColorStop(1, "rgb(5 9 12 / 0.88)");
    box(pen, x, y, w, h, 13, shade);
    pen.beginPath(); pen.arc(x + 29, y + 30, 25, 0, 7); pen.fillStyle = paper; pen.fill();
    face(pen, x + 29, y + 30, 20.5, looks, wrap);
    ring(pen, x + 29, y + 30, 23.5, colour, 2.3);
    font(12, 600);
    text(pen, first, x + 8, y + (second ? 118 : 132), white);
    text(pen, second, x + 8, y + 132, white);
  });

  font(18.5, 600);
  text(pen, "Channels", 15, 317, white);
  box(pen, 269, 296, 76, 30, 15, chip);
  font(12.5, 600);
  text(pen, "Explore", 307, 315.5, white, "center");
  const rows: [string, string, string, string, string, boolean][] = [
    ["Weekend Recipes", "Five soups for a rainy Sunday", "7:10 pm", "59", "#24a35a", false],
    ["Market Day Deals", "1 photo", "11:52 am", "113", "#d8742b", true],
    ["Campus Notices", "The library opens at 8 tomorrow", "Yesterday", "7", "#2d6cdf", false],
    ["Match Day Chat", "1 photo", "Yesterday", "24", "#8f2f6d", true],
    ["Tailors Corner", "How to cut a clean neckline", "20/12/2026", "3", "#5b3bd1", false],
  ];
  rows.forEach(([name, note, when, count, colour, image], i) => {
    const y = 370 + i * 71.5;
    pen.beginPath(); pen.arc(37, y, 22, 0, 7); pen.fillStyle = colour; pen.fill();
    font(19, 700);
    text(pen, name[0], 37, y + 7, "#fff", "center");
    font(14.5, 600);
    text(pen, name, 75, y - 6, white);
    font(13, 400);
    if (image) icon(pen, icons.photo, 82, y + 11, 13, grey);
    text(pen, note, image ? 95 : 75, y + 16, grey);
    font(11.5, 500);
    text(pen, when, 345, y - 7, green, "right");
    const wide = 13 + count.length * 5.5;
    box(pen, 345 - wide, y + 2, wide, 18, 9, green);
    font(10.5, 700);
    text(pen, count, 345 - wide / 2, y + 15, paper, "center");
  });

  box(pen, 298, 584, 39, 38, 11, chip);
  icon(pen, icons.pencil, 317.5, 603, 18, white);
  box(pen, 292, 642, 53, 53, 14, green);
  icon(pen, icons.camera, 318.5, 668, 25, paper);
  box(pen, 0, 710, WIDTH, 76, 0, paper);
  box(pen, 0, 710, WIDTH, 1, 0, "#1d2529");
  box(pen, 105, 721, 60, 30, 15, "#123c2b");
  const tabs: [string, string][] = [["Chats", icons.chat], ["Updates", ""], ["Communities", icons.people], ["Calls", icons.phone]];
  tabs.forEach(([label, d], i) => {
    const x = [45, 135, 225, 315][i];
    if (d) icon(pen, d, x, 736, 20, white);
    else {
      pen.setLineDash([12, 3]);
      ring(pen, x, 736, 9, "#d6fbe0", 2);
      pen.setLineDash([]);
      pen.beginPath(); pen.arc(x, 736, 5.5, 0, 7); pen.fillStyle = "#d6fbe0"; pen.fill();
    }
    font(12, d ? 500 : 700);
    text(pen, label, x, 767, white, "center");
  });
  box(pen, 51, 721, 25, 13, 6.5, green);
  font(9, 700);
  text(pen, "99+", 63.5, 731, paper, "center");
}

/** One status, opened full screen: by its owner, or by one of their contacts. */
export function openStatus(pen: Pen, font: Font, { food }: Pictures, mine: boolean) {
  const paper = "#1d0d05";
  box(pen, 0, 0, WIDTH, HEIGHT, 0, paper);
  food(pen, 0, 100, WIDTH, 520, 0);
  for (const [from, to, edge, end] of [[100, 190, 0, 1], [480, 621, 1, 0]]) {
    const shade = pen.createLinearGradient(0, from, 0, to);
    shade.addColorStop(edge, "rgb(29 13 5 / 1)");
    shade.addColorStop(end, "rgb(29 13 5 / 0)");
    pen.fillStyle = shade;
    pen.fillRect(0, from - 1, WIDTH, to - from + 2);
  }
  for (let i = 0; i < 2; i++) box(pen, 12 + i * 169, 34, 165, 3, 1.5, i ? "rgb(255 255 255 / 0.4)" : "#fff");
  icon(pen, icons.back, 26, 72, 22, "#fff");
  face(pen, 66, 72, 20, YOU, true);
  font(17, 600);
  text(pen, mine ? "My status" : "Amara", 97, 69, "#fff");
  font(13.5, 400);
  text(pen, "Just now", 97, 87, "rgb(255 255 255 / 0.75)");
  for (const y of [65, 72, 79]) { pen.beginPath(); pen.arc(338, y, 2, 0, 7); pen.fillStyle = "#fff"; pen.fill(); }
  font(24, 700);
  text(pen, "Jollof, ready today", WIDTH / 2, 648, "#fff", "center");
  font(16, 500);
  text(pen, "Example post  #ad", WIDTH / 2, 676, "rgb(255 255 255 / 0.8)", "center");
  if (mine) icon(pen, icons.eye, WIDTH / 2, 738, 26, "#fff");
  else {
    box(pen, 18, 716, 324, 46, 23, "rgb(255 255 255 / 0.16)");
    font(16, 400);
    text(pen, "Reply", 42, 745, "rgb(255 255 255 / 0.85)");
  }
}

/** Instagram's home, with the row of stories. */
export function instagramHome(pen: Pen, font: Font, { food, oranges }: Pictures) {
  const [ink, grey] = ["#0c1014", "#6a717a"];
  box(pen, 0, 0, WIDTH, HEIGHT, 0, "#fff");
  statusBar(pen, font, ink);
  icon(pen, icons.plus, 27, 64, 27, ink);
  pen.save();
  pen.translate(118, 47);
  pen.scale(124 / 512, 124 / 512);
  pen.fillStyle = ink;
  pen.fill(new Path2D(instagram));
  pen.restore();
  icon(pen, icons.heart, 332, 64, 25, ink);
  const people: [string, readonly string[], boolean][] = [["Your story", YOU, true], ["ada.sews", ADA, false], ["kunle.fits", KUNLE, false], ["zee.juice", ZAINAB, true]];
  people.forEach(([name, looks, wrap], i) => {
    const x = 52 + i * 95, y = 139;
    const glow = pen.createLinearGradient(x - 34, y + 38, x + 34, y - 38);
    for (const [at, colour] of [[0, "#ffc83d"], [0.35, "#fd5a34"], [0.65, "#e0208b"], [1, "#8b2be2"]] as const) glow.addColorStop(at, colour);
    ring(pen, x, y, 41, glow, 3.6);
    face(pen, x, y, 36, looks, wrap);
    font(12.5, 500);
    text(pen, name, x, y + 60, i ? ink : grey, "center");
  });
  face(pen, 31, 246, 16, YOU, true);
  font(14.5, 700);
  text(pen, "amara.shares", 56, 243, ink);
  font(12, 400);
  text(pen, "Lagos", 56, 258, grey);
  for (const x of [328, 335, 342]) { pen.beginPath(); pen.arc(x, 246, 1.9, 0, 7); pen.fillStyle = ink; pen.fill(); }
  food(pen, 0, 274, WIDTH, 370, 0);
  [icons.heart, icons.comment, icons.share].forEach((d, i) => icon(pen, d, 27 + i * 41, 668, 24, ink));
  icon(pen, icons.save, 333, 668, 24, ink);
  font(14, 700);
  text(pen, "amara.shares", 15, 703, ink);
  const from = 15 + pen.measureText("amara.shares ").width;
  font(14, 400);
  text(pen, "Jollof, ready today #ad", from + 3, 703, ink);
  oranges(pen, 0, 760, WIDTH, 26, 0);
  box(pen, 0, 722, WIDTH, 64, 0, "#fff");
  box(pen, 0, 722, WIDTH, 1, 0, "#e3e5e8");
  icon(pen, icons.house, 36, 749, 24, ink, { solid: true });
  [icons.reel, icons.share, icons.search].forEach((d, i) => icon(pen, d, 108 + i * 72, 749, 24, ink));
  face(pen, 324, 749, 13, YOU, true);
}

/** Facebook's home, with the story cards. */
export function facebookHome(pen: Pen, font: Font, { food, cloth, oranges }: Pictures) {
  const [ink, grey, blue, wash] = ["#080809", "#65686c", "#0866ff", "#e8eaee"];
  box(pen, 0, 0, WIDTH, HEIGHT, 0, "#fff");
  statusBar(pen, font, ink);
  pen.save();
  pen.letterSpacing = "-1.4px";
  font(31, 700);
  text(pen, "facebook", 14, 74, blue);
  pen.restore();
  [icons.plus, icons.search, messenger].forEach((d, i) => icon(pen, d, 246 + i * 44, 64, 25, ink, { weight: 2.2 }));
  face(pen, 35, 119, 20, YOU, true);
  font(15.5, 400);
  text(pen, "What's on your mind?", 67, 124, ink);
  icon(pen, icons.photo, 333, 119, 24, "#35b454");
  box(pen, 0, 150, WIDTH, 6, 0, "#c9ccd1");

  const cards: [string, Picture | null, readonly string[], boolean][] = [["Create story", null, YOU, true], ["Your story", food, YOU, true], ["Ada Bello", cloth, ADA, false], ["Zainab", oranges, ZAINAB, true]];
  cards.forEach(([name, picture, looks, wrap], i) => {
    const x = 12 + i * 109, y = 168, w = 103, h = 184;
    if (!picture) {
      box(pen, x, y, w, h, 12, "#e4e6ea");
      pen.save();
      pen.beginPath(); pen.roundRect(x, y, w, 116, [12, 12, 0, 0]); pen.clip();
      face(pen, x + w / 2, y + 60, 78, looks, wrap);
      pen.restore();
      box(pen, x + 1, y + 116, w - 2, h - 117, [0, 0, 11, 11], "#fff");
      pen.beginPath(); pen.arc(x + w / 2, y + 116, 18, 0, 7); pen.fillStyle = "#fff"; pen.fill();
      pen.beginPath(); pen.arc(x + w / 2, y + 116, 15, 0, 7); pen.fillStyle = blue; pen.fill();
      icon(pen, icons.plus, x + w / 2, y + 116, 18, "#fff", { weight: 2.6 });
      font(13, 600);
      text(pen, "Create", x + w / 2, y + 153, ink, "center");
      text(pen, "story", x + w / 2, y + 169, ink, "center");
      return;
    }
    picture(pen, x, y, w, h, 12);
    const shade = pen.createLinearGradient(0, y + 110, 0, y + h);
    shade.addColorStop(0, "rgb(0 0 0 / 0)");
    shade.addColorStop(1, "rgb(0 0 0 / 0.7)");
    box(pen, x, y, w, h, 12, shade);
    face(pen, x + 26, y + 26, 17, looks, wrap);
    ring(pen, x + 26, y + 26, 18.5, blue, 3);
    font(13, 600);
    text(pen, name, x + 10, y + h - 12, "#fff");
  });
  box(pen, 0, 364, WIDTH, 6, 0, "#c9ccd1");
  face(pen, 35, 402, 20, ADA);
  font(15, 700);
  text(pen, "Ada Bello", 65, 399, ink);
  font(12.5, 400);
  text(pen, "2h", 65, 416, grey);
  font(15, 400);
  text(pen, "Fresh cloth, just in", 15, 448, ink);
  cloth(pen, 0, 464, WIDTH, 204, 0);
  ([["Like", icons.thumb], ["Comment", icons.comment], ["Share", icons.share]] as const).forEach(([label, d], i) => {
    const x = 35 + i * 118;
    icon(pen, d, x, 692, 18, grey);
    font(13, 600);
    text(pen, label, x + 16, 697, grey);
  });
  box(pen, 0, 718, WIDTH, 68, 0, "#fff");
  box(pen, 0, 718, WIDTH, 1, 0, wash);
  const tabs: [string, string][] = [["Home", icons.house], ["Reels", icons.reel], ["Friends", icons.people], ["Market", icons.shop], ["Alerts", icons.bell]];
  tabs.forEach(([label, d], i) => {
    const x = 33 + i * 58.8;
    icon(pen, d, x, 740, 22, i ? grey : blue, { solid: !i });
    font(10, 600);
    text(pen, label, x, 766, i ? grey : blue, "center");
  });
  face(pen, 327, 740, 12, YOU, true);
  text(pen, "Profile", 327, 766, grey, "center");
}
