const GAME_KEYS = new Set(['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

// キーボード・マウス・タッチをまとめて扱う。
// pressed / released はフレームの間に溜まった入力で、endFrame() で空になる。
export class Input {
  constructor(target) {
    this.held = new Set();
    this.pressed = [];
    this.released = [];
    this.pointer = { nx: 0, ny: 0, down: false, type: 'mouse', startNx: 0, moved: false };
    this.pointerPressed = false;
    this.pointerReleased = false;
    this.onKey = null;

    addEventListener('keydown', (e) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (this.onKey && this.onKey(e)) return;
      if (e.repeat) return;
      this.held.add(e.code);
      this.pressed.push(e.code);
    });
    addEventListener('keyup', (e) => {
      this.held.delete(e.code);
      this.released.push(e.code);
    });
    addEventListener('blur', () => {
      for (const k of this.held) this.released.push(k);
      this.held.clear();
      if (this.pointer.down) {
        this.pointer.down = false;
        this.pointerReleased = true;
      }
    });

    target.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.setPointer(e);
      this.pointer.down = true;
      this.pointer.type = e.pointerType;
      this.pointer.startNx = this.pointer.nx;
      this.pointerPressed = true;
      try { target.setPointerCapture(e.pointerId); } catch { /* noop */ }
    });
    addEventListener('pointermove', (e) => {
      this.setPointer(e);
      if (e.pointerType === 'mouse') this.pointer.type = 'mouse';
      this.pointer.moved = true;
    });
    const up = () => {
      if (!this.pointer.down) return;
      this.pointer.down = false;
      this.pointerReleased = true;
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  }

  setPointer(e) {
    this.pointer.nx = (e.clientX / innerWidth) * 2 - 1;
    this.pointer.ny = -((e.clientY / innerHeight) * 2 - 1);
  }

  virtual(code, down) {
    if (down) {
      if (!this.held.has(code)) {
        this.held.add(code);
        this.pressed.push(code);
      }
    } else if (this.held.has(code)) {
      this.held.delete(code);
      this.released.push(code);
    }
  }

  bindButtons(container) {
    container.querySelectorAll('[data-key]').forEach((btn) => {
      const code = btn.dataset.key;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.virtual(code, true);
        btn.classList.add('on');
      });
      for (const t of ['pointerup', 'pointerleave', 'pointercancel']) {
        btn.addEventListener(t, () => {
          this.virtual(code, false);
          btn.classList.remove('on');
        });
      }
    });
  }

  endFrame() {
    this.pressed.length = 0;
    this.released.length = 0;
    this.pointerPressed = false;
    this.pointerReleased = false;
  }
}
