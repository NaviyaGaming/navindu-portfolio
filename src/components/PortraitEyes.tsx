import { useEffect, useRef } from 'react';

// Local coordinates follow the 1024px portrait, independent of its display scale.
export default function PortraitEyes() {
  const root = useRef<SVGGElement>(null);

  useEffect(() => {
    const group = root.current!;
    const irises = group.querySelectorAll('[data-iris]');
    const highlights = group.querySelectorAll('[data-glint]');
    const apertures = group.querySelectorAll('[data-aperture]');
    const lashes = group.querySelectorAll('[data-lash]');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let x = 0, y = 0, tx = 0, ty = 0;
    let vx = 0, vy = 0, lid = 0, blinkDuration = 240;
    let frame = 0, timer = 0, last = 0, blinkStart = -1;
    let pointer: {x:number, y:number} | null = null;

    function wake() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function aim() {
      const matrix = group.getScreenCTM();
      if (!matrix || !pointer || reduced.matches) {
        tx = ty = 0;
      } else {
        const at = new DOMPoint(pointer.x, pointer.y).matrixTransform(matrix.inverse());
        const dx = at.x - 512, dy = at.y - 360;
        // Keep a steady fixation despite tiny movements of a resting mouse.
        const distance = Math.hypot(dx, dy, 390);
        const nextX = 10.8 * dx / distance, nextY = 5.75 * dy / distance;
        if (Math.hypot(nextX - tx, nextY - ty) < .18) return;
        tx = nextX;
        ty = nextY;
      }
      wake();
    }

    function move(e: PointerEvent) {
      if (e.pointerType === 'touch') return;
      pointer = {x:e.clientX, y:e.clientY};
      aim();
    }

    function reset() {
      pointer = null;
      aim();
    }

    function schedule() {
      clearTimeout(timer);
      if (document.hidden || reduced.matches) return;
      timer = window.setTimeout(() => {
        blinkDuration = 205 + Math.random() * 65;
        blinkStart = performance.now();
        wake();
      }, 2600 + Math.random() * 3900);
    }

    function refresh() {
      blinkStart = -1;
      schedule();
      aim();
    }

    function draw(now: number) {
      frame = 0;
      const dt = Math.min(32, Math.max(1, now - last)) / 1000;
      last = now;
      // A critically damped response accelerates into a glance and settles
      // without overshooting. Small corrections track at a gentler pace.
      const rate = 32 + 22 * Math.min(1, Math.hypot(tx-x, ty-y) / 7);
      const decay = Math.exp(-rate * dt);
      const ax = vx + rate * (x - tx), ay = vy + rate * (y - ty);
      x = tx + (x - tx + ax * dt) * decay;
      y = ty + (y - ty + ay * dt) * decay;
      vx = (vx - rate * ax * dt) * decay;
      vy = (vy - rate * ay * dt) * decay;
      lid += (y - lid) * (1 - Math.exp(-dt * 19));
      if (reduced.matches) x = y = vx = vy = lid = 0;

      irises.forEach((iris, i) => {
        const side = i ? -1 : 1;
        const width = 1 - .00085 * x * x;
        iris.setAttribute('transform', 'translate(' + (452 + side*x) + ' ' + (361 + y) + ') scale(' + width + ' 1)');
        // The reflected light moves less than the pupil as the eye rotates.
        highlights[i].setAttribute('cx', String(side * (5 - .32 * x)));
        highlights[i].setAttribute('cy', String(-3 - .32 * y));
      });

      // The upper lid closes quickly, pauses briefly, then reopens more slowly.
      const elapsed = Math.max(0, now - blinkStart) * 240 / blinkDuration;
      const phase = blinkStart < 0 ? 0 : Math.max(0, Math.min(1, elapsed / 82, (240 - elapsed) / 132));
      const shut = phase * phase * (3 - 2 * phase);
      // Let the upper eyelid follow vertical gaze, keeping full blink closure.
      const follow = (1 - shut) * lid * (lid > 0 ? .68 : .35);
      const upper = 'M421 365 C438 ' + (351 + follow + 20 * shut) + ' 464 ' +
        (344 + follow + 28 * shut) + ' 483 367';
      const lower = ' C464 372 438 ' + (374 - 3 * shut) + ' 421 365Z';
      apertures.forEach(path => path.setAttribute('d', upper + lower));
      lashes.forEach(path => path.setAttribute('d', upper));
      if (blinkStart >= 0 && elapsed >= 240) {
        blinkStart = -1;
        schedule();
      }
      if (blinkStart >= 0 || Math.hypot(tx-x, ty-y, lid-y, vx/32, vy/32) > .01) wake();
    }

    window.addEventListener('pointermove', move, {passive:true});
    window.addEventListener('resize', aim);
    window.addEventListener('scroll', aim, {passive:true});
    window.addEventListener('blur', reset);
    document.documentElement.addEventListener('pointerleave', reset);
    document.addEventListener('visibilitychange', refresh);
    reduced.addEventListener('change', refresh);
    refresh();
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('resize', aim);
      window.removeEventListener('scroll', aim);
      window.removeEventListener('blur', reset);
      document.documentElement.removeEventListener('pointerleave', reset);
      document.removeEventListener('visibilitychange', refresh);
      reduced.removeEventListener('change', refresh);
    };
  }, []);

  return <g ref={root} pointerEvents="none" aria-hidden="true">
    <defs>
      <clipPath id="eye-opening"><path data-aperture=""/></clipPath>
      <linearGradient id="lid-tone" x2="0" y2="1">
        <stop stopColor="#9d5439"/><stop offset=".6" stopColor="#d48c65"/><stop offset="1" stopColor="#af6040"/>
      </linearGradient>
      <linearGradient id="eye-white" x2="0" y2="1">
        <stop stopColor="#97837b"/><stop offset=".67" stopColor="#fff5ec"/><stop offset="1" stopColor="#ddc2b4"/>
      </linearGradient>
      <linearGradient id="brown-iris" x2="0" y2="1">
        <stop stopColor="#160f0e"/><stop offset="1" stopColor="#663923"/>
      </linearGradient>
    </defs>
    {[0,1].map(i => <g key={i} transform={i ? 'translate(1025 -1) scale(-1 1)' : undefined}>
      <path d="M412 366 C437 346 465 332 486 366 L482 370 Q434 379 412 366" fill="url(#lid-tone)"/>
      <g clipPath="url(#eye-opening)">
        <rect x="420" y="350" width="65" height="24" fill="url(#eye-white)"/>
        <g data-iris="" transform="translate(452 361)">
          <circle r="13" fill="url(#brown-iris)" stroke="#241516" strokeWidth="2"/>
          <circle r="7.7" fill="#180f0c"/>
          <circle data-glint="" cx={i ? -5 : 5} cy="-3" r="2.45" fill="#fff8ed"/>
        </g>
      </g>
      <path data-lash="" stroke="#281718" strokeWidth="4.2" strokeLinecap="round" fill="none"/>
      <path d="M411 366L425 360L426 366Z" fill="#281718"/>
    </g>)}
  </g>;
}

