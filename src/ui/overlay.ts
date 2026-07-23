/** Tiny DOM overlay helper for menus and end-of-run screens. */

export interface OverlayButton {
  label: string;
  onClick: () => void;
  secondary?: boolean;
}

export class Overlay {
  private el: HTMLDivElement;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'overlay hidden';
    document.body.appendChild(this.el);
  }

  show(opts: { title?: string; subtitle?: string; hint?: string; buttons: OverlayButton[] }): void {
    this.el.innerHTML = '';
    if (opts.title) {
      const h = document.createElement('h1');
      h.textContent = opts.title;
      this.el.appendChild(h);
    }
    if (opts.subtitle) {
      const p = document.createElement('p');
      p.style.fontSize = '1.1rem';
      p.style.margin = '0';
      p.textContent = opts.subtitle;
      this.el.appendChild(p);
    }
    const col = document.createElement('div');
    col.className = 'menu-col';
    for (const b of opts.buttons) {
      const btn = document.createElement('button');
      btn.textContent = b.label;
      if (b.secondary) btn.className = 'secondary';
      btn.addEventListener('click', b.onClick);
      col.appendChild(btn);
    }
    this.el.appendChild(col);
    if (opts.hint) {
      const hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent = opts.hint;
      this.el.appendChild(hint);
    }
    this.el.classList.remove('hidden');
  }

  hide(): void {
    this.el.classList.add('hidden');
  }

  get visible(): boolean {
    return !this.el.classList.contains('hidden');
  }
}
