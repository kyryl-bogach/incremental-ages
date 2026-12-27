// Pixel frames for the interface, as nine-slice images. Three screen pixels make one art pixel.

const SCALE = 3;
const FRAMES: Record<string, [fill: string, light: string, dark: string, edge?: string]> = {
  panel: ['#17363c', '#33686a', '#0f262c'],
  button: ['#25575f', '#4b9093', '#17383f'],
  hover: ['#2f6b72', '#6fb5b2', '#1c454c'],
  sunken: ['#122a30', '#0d2026', '#1e4148'],
  ready: ['#f2b935', '#ffeb9c', '#b06f1b', '#3d2412'],
  hot: ['#ffcf55', '#fff6c9', '#c98524', '#3d2412'],
  danger: ['#a32a30', '#ea6a4e', '#5e1728'],
  blue: ['#2b4f9e', '#7fb0ee', '#1d2f6b'],
  // The Wonder and what lasts: gilt on dark. The crowns: night blue with a gold line.
  gilt: ['#4a3a17', '#f2b935', '#8a6420'],
  royal: ['#1d2b57', '#5570b8', '#121b3a'],
  crown: ['#1b2650', '#f2b935', '#8a6420'],
  paper: ['#f3e6c6', '#fffaf0', '#cbb283', '#3d2a26'],
};

function draw([fill, light, dark, edge = '#0b161c']: (typeof FRAMES)[string]): string {
  const n = 12, c = document.createElement('canvas');
  c.width = c.height = n * SCALE;
  const ctx = c.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  const box = (x: number, y: number, w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  box(2, 0, n - 4, n, edge); box(0, 2, n, n - 4, edge); box(1, 1, n - 2, n - 2, edge);
  box(2, 1, n - 4, n - 2, fill); box(1, 2, n - 2, n - 4, fill);
  box(2, 1, n - 4, 1, light); box(1, 2, 1, n - 5, light);
  box(2, n - 2, n - 4, 1, dark); box(n - 2, 2, 1, n - 4, dark);
  return `url(${c.toDataURL()})`;
}

export function installFrames(): void {
  for (const [name, colors] of Object.entries(FRAMES)) document.documentElement.style.setProperty(`--f-${name}`, draw(colors));
}
