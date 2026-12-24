// The part of the page you can actually see. iOS doesn't resize the page when the on-screen
// keyboard opens, it just covers the bottom, so layouts have to follow the visual viewport.

/** Anything smaller is a browser toolbar, not a keyboard. */
const KEYBOARD_MIN = 120;

export class Viewport {
  top = $state(0);
  width = $state(window.innerWidth);
  height = $state(window.innerHeight);
  /** An on-screen keyboard is covering part of the page. */
  keyboard = $state(false);

  /** Start tracking; `onchange` runs after every update. Returns a cleanup function. */
  track(onchange: () => void) {
    const vv = window.visualViewport;
    if (!vv) return () => {};
    const update = () => {
      const page = document.documentElement.clientHeight;
      const typing = document.activeElement instanceof HTMLInputElement;
      this.top = vv.offsetTop;
      this.width = vv.width;
      this.height = vv.height;
      // Multiplying by scale keeps pinch-zoom from looking like a keyboard.
      this.keyboard = typing && page - vv.height * vv.scale > KEYBOARD_MIN;
      onchange();
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    document.addEventListener('focusin', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      document.removeEventListener('focusin', update);
    };
  }
}
