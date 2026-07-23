// Unified keyboard + mouse + touch input.
// The camera reads look deltas; the player reads the movement vector & actions.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.pointerLocked = false;
    this.enabled = false;

    // touch move vector (-1..1) & look delta
    this.touchMove = { x: 0, y: 0 };
    this.touchLook = { x: 0, y: 0 };
    this.touchActive = false;

    // edge-triggered action flags consumed once per frame
    this._pressed = new Set();
    this.actions = { jump: false, action: false, ability: false, paint: false };

    this._bind();
  }

  _bind() {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const k = e.key.toLowerCase();
      if (!this.keys.has(k)) this._pressed.add(k);
      this.keys.add(k);
      if (['w','a','s','d',' ','shift'].includes(k)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));

    this.canvas.addEventListener('click', () => {
      if (this.enabled && !this.pointerLocked && !this._isTouch()) {
        try { this.canvas.requestPointerLock?.(); } catch {}
      }
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      // With pointer lock: free-look. Without it (e.g. inside a sandboxed
      // iframe where lock is denied): look while dragging a mouse button.
      if (this.pointerLocked || this._dragging) {
        this.mouseDX += e.movementX;
        this.mouseDY += e.movementY;
      }
    });
    // mouse buttons -> paint (left), ability (right); left/right also drag-look
    window.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      this._dragging = true;
      if (e.button === 0) this.actions.paint = true;
      if (e.button === 2) this.actions.action = true;
    });
    window.addEventListener('mouseup', (e) => {
      this._dragging = false;
      if (e.button === 0) this.actions.paint = false;
    });
    window.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });

    this._bindTouch();
  }

  _isTouch() { return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent); }

  _bindTouch() {
    const joy = document.getElementById('joystick');
    const stick = joy?.querySelector('.stick');
    if (joy) {
      let id = null, cx = 0, cy = 0;
      const start = (t) => { id = t.identifier; const r = joy.getBoundingClientRect(); cx = r.left + r.width/2; cy = r.top + r.height/2; };
      const move = (t) => {
        const dx = t.clientX - cx, dy = t.clientY - cy;
        const max = 55; const len = Math.hypot(dx, dy) || 1;
        const cl = Math.min(len, max);
        const nx = (dx/len)*cl, ny = (dy/len)*cl;
        stick.style.transform = `translate(${nx}px, ${ny}px)`;
        this.touchMove.x = nx/max; this.touchMove.y = ny/max;
      };
      const end = () => { id = null; this.touchMove.x = 0; this.touchMove.y = 0; stick.style.transform = ''; };
      joy.addEventListener('touchstart', (e) => { start(e.changedTouches[0]); move(e.changedTouches[0]); e.preventDefault(); }, {passive:false});
      joy.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier===id) move(t); e.preventDefault(); }, {passive:false});
      joy.addEventListener('touchend', (e) => { for (const t of e.changedTouches) if (t.identifier===id) end(); }, {passive:false});
    }

    // Right side of screen = look
    window.addEventListener('touchstart', (e) => {
      if (!this.enabled) return;
      for (const t of e.changedTouches) {
        if (t.clientX > window.innerWidth * 0.4 && !t.target.closest('#touch-controls .tbtn') && !t.target.closest('.ability') && !t.target.closest('.joystick')) {
          this._lookId = t.identifier; this._lx = t.clientX; this._ly = t.clientY;
        }
      }
    }, {passive:true});
    window.addEventListener('touchmove', (e) => {
      if (!this.enabled) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this._lookId) {
          this.touchLook.x += t.clientX - this._lx;
          this.touchLook.y += t.clientY - this._ly;
          this._lx = t.clientX; this._ly = t.clientY;
        }
      }
    }, {passive:true});
    window.addEventListener('touchend', (e) => {
      for (const t of e.changedTouches) if (t.identifier === this._lookId) this._lookId = null;
    }, {passive:true});

    // Touch action buttons
    document.querySelectorAll('#touch-controls .tbtn').forEach((b) => {
      b.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const a = b.dataset.touch;
        if (a === 'jump') this.actions.jump = true;
        if (a === 'action') this.actions.action = true;
        if (a === 'ability') this.actions.ability = true;
      }, {passive:false});
    });
  }

  // consume look deltas (mouse or touch)
  consumeLook() {
    const dx = this.mouseDX + this.touchLook.x;
    const dy = this.mouseDY + this.touchLook.y;
    this.mouseDX = 0; this.mouseDY = 0;
    this.touchLook.x = 0; this.touchLook.y = 0;
    return { dx, dy, touch: this._lookId != null };
  }

  // movement input as vector in local space {x: strafe, y: forward}
  moveVector() {
    let x = 0, y = 0;
    if (this.keys.has('w')) y += 1;
    if (this.keys.has('s')) y -= 1;
    if (this.keys.has('a')) x -= 1;
    if (this.keys.has('d')) x += 1;
    x += this.touchMove.x;
    y -= this.touchMove.y; // screen y is inverted
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }

  isDown(k) { return this.keys.has(k); }
  sprinting() { return this.keys.has('shift'); }

  // edge-triggered: true only on the frame a key was first pressed
  wasPressed(k) {
    if (this._pressed.has(k)) return true;
    return false;
  }

  // Consume per-frame flags. Call once at end of frame.
  endFrame() {
    this._pressed.clear();
    this.actions.jump = false;
    this.actions.action = false;
    this.actions.ability = false;
  }

  setEnabled(v) {
    this.enabled = v;
    if (!v) { this.keys.clear(); this.mouseDX = this.mouseDY = 0; }
  }
}
