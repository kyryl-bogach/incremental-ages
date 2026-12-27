export const $ = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document): T => {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
};

/** These setters write only when the value changes, because the interface updates on every frame. */
export function setText(el: HTMLElement, value: string): void { if (el.textContent !== value) el.textContent = value; }
const htmlOf = new WeakMap<HTMLElement, string>();
export function setHtml(el: HTMLElement, value: string): void {
  if (htmlOf.get(el) === value) return;
  htmlOf.set(el, value);
  el.innerHTML = value;
}
export function setClass(el: HTMLElement, name: string, on: boolean): void { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); }
export function setVar(el: HTMLElement, name: string, value: string): void { if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value); }

export function format(n: number): string {
  const v = Math.floor(n);
  if (v < 10_000) return String(v);
  return v < 1_000_000 ? `${decimal(v / 1000)}k` : `${decimal(v / 1_000_000)}M`;
}
export const decimal = (n: number): string => (n >= 100 ? String(Math.round(n)) : n.toFixed(1).replace('.', ','));

/** One tooltip for the whole interface. The text can change while the pointer stays. */
const tips = new WeakMap<Element, () => string>();
let tipOf: Element | null = null;
export function setTip(el: HTMLElement, html: () => string): void {
  tips.set(el, html);
  el.addEventListener('pointerenter', () => { tipOf = el; });
  el.addEventListener('pointerleave', () => { if (tipOf === el) tipOf = null; });
}
export function updateTip(): void {
  const box = $('#tip');
  if (tipOf && !tipOf.isConnected) tipOf = null;
  box.hidden = tipOf === null;
  if (!tipOf) return;
  setHtml(box, tips.get(tipOf)!());
  const w = box.offsetWidth, h = box.offsetHeight;
  // On the map, the tooltip stands beside the sign and leaves the site in view.
  const sign = tipOf.closest('.sign')?.getBoundingClientRect();
  if (sign) {
    const x = sign.right + 8 + w < innerWidth ? sign.right + 8 : sign.left - 8 - w;
    box.style.transform = `translate(${Math.round(x)}px, ${Math.round(Math.min(sign.top, innerHeight - h - 8))}px)`;
    return;
  }
  const at = tipOf.getBoundingClientRect();
  const top = tipOf.closest('.orders')?.getBoundingClientRect().top ?? at.top;
  const x = Math.min(innerWidth - w - 8, Math.max(8, at.left + at.width / 2 - w / 2));
  const y = top - h - 8 > 0 ? top - h - 8 : at.bottom + 8;
  box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}
