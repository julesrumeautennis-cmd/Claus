// A small animated diorama in orthographic perspective. The back chairs are painted
// before the table and the front chairs after it, so the place settings keep their depth.
export function animateDinner(canvas, guests) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0,
    stopped = false,
    last = -100;
  const count = guests.length + 1;
  const portraits = ['claus', 'cousin', 'mamie'].map((name) => {
    const image = new Image();
    image.onload = () => {
      if (!stopped && motion.matches) paint(0);
    };
    image.src = '/assets/' + name + '.webp';
    return image;
  });
  const extra = ['😉', '😂', '🫶', '😊', '🥳', '😎', '🤭'];
  const palette = ['#bd5146', '#347c62', '#9670b2', '#bb8845', '#438b99'];
  const W = 540,
    H = 292,
    cx = 270,
    cy = 170;
  const ellipse = (x, y, rx, ry, color) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  const line = (x1, y1, x2, y2, color, width) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.stroke();
  };
  const round = (x, y, w, h, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };
  const fade = (y1, y2, a, b) => {
    const gr = ctx.createLinearGradient(0, y1, 0, y2);
    gr.addColorStop(0, a);
    gr.addColorStop(1, b);
    return gr;
  };
  const seats = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / count + (count === 2 ? -0.7 : 0.12);
    return {
      i,
      angle,
      x: cx + Math.cos(angle) * 179,
      y: cy + Math.sin(angle) * 61,
      depth: Math.sin(angle),
    };
  }).sort((a, b) => a.depth - b.depth);
  function character(seat, t, talker) {
    const { i, x, y } = seat;
    const scale = Math.min(1, Math.max(0.53, 5.7 / count));
    const active = talker === i;
    const sway = active ? Math.sin(t * 6) * 1.7 : Math.sin(t * 1.5 + i) * 0.65;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ellipse(2, 37, 25, 6, '#5a302c24');
    line(-16, 4, -20, 32, '#835843', 5);
    line(15, 5, 19, 35, '#704a3a', 5);
    round(-23, -36, 46, 52, 10, fade(-36, 16, '#aa7954', '#785039'));
    round(-19, -32, 38, 35, 8, '#c19a6e');
    round(-23, 6, 46, 11, 5, '#80503b');
    const sleeve = palette[i % palette.length];
    ellipse(0, 4, 20, 10, sleeve);
    const neighbour = (talker + 1) % count === i;
    const hand = x < cx ? 1 : -1;
    const greeting = active || neighbour ? (1 + Math.sin(t * 3.2 + (active ? 0 : -1.1))) / 2 : 0;
    line(hand * 12, 3, hand * (20 + 6 * greeting), 5 - 10 * greeting, sleeve, 7);
    ellipse(hand * (21 + 6 * greeting), 5 - 10 * greeting, 3.7, 3.4, '#edbc92');
    ellipse(-10, 18, 7, 4, '#4e403d');
    ellipse(11, 18, 7, 4, '#4e403d');
    ctx.translate(sway, -4 - Math.abs(sway));
    ctx.rotate((active ? 0.035 : 0.012) * Math.sin(t * (active ? 5 : 2) + i));
    const radius = 25;
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, -18, radius, 0, Math.PI * 2);
    ctx.clip();
    const img = portraits[i];
    if (img?.complete && img.naturalWidth)
      ctx.drawImage(img, -radius, -18 - radius, radius * 2, radius * 2);
    else {
      ellipse(0, -18, radius, radius, fade(-43, 7, '#fff3c8', '#f1c17a'));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '40px system-ui';
      ctx.fillStyle = '#273d35';
      ctx.fillText(i < 3 ? ['🎅', '🙂', '👵'][i] : extra[(i - 3) % extra.length], 0, -16);
    }
    ctx.restore();
    if (active) {
      const bx = seat.x > cx ? -33 : 16;
      round(bx, -66, 29, 18, 8, '#fffcf2');
      for (let dot = 0; dot < 3; dot++)
        ellipse(bx + 8 + dot * 6, -57 + Math.sin(t * 7 - dot) * 1.3, 1.7, 1.7, '#426b60');
    }
    ctx.restore();
  }
  function table(t) {
    for (const [x, y] of [
      [cx - 93, cy + 8],
      [cx + 93, cy + 8],
      [cx - 64, cy + 30],
      [cx + 64, cy + 30],
    ]) {
      line(x, y, x + (x < cx ? -5 : 5), y + 40, '#76513f', 10);
      line(x - 2, y + 5, x + (x < cx ? -7 : 3), y + 36, '#bd9271', 2);
    }
    ellipse(cx, cy + 8, 153, 49, fade(cy - 40, cy + 57, '#bd8d61', '#79533d'));
    ellipse(cx, cy, 153, 49, fade(cy - 49, cy + 49, '#ffe7b9', '#dcad78'));
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 152, 48, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-0.14);
    ctx.fillStyle = '#517567';
    ctx.fillRect(-170, -10, 340, 22);
    for (const off of [-7, 9]) line(-170, off, 170, off, '#c2c19a', 1.1);
    ctx.restore();
    for (const { angle } of seats) {
      const x = cx + 120 * Math.cos(angle),
        y = cy + 34 * Math.sin(angle),
        scale = Math.min(1, 8 / count);
      ellipse(x, y + 1.7, 13 * scale, 4.6 * scale, '#b48865');
      ellipse(x, y, 13 * scale, 4.6 * scale, '#fffcdf');
      ellipse(x, y, 9 * scale, 2.9 * scale, '#d1dfcf');
      line(x + 14 * scale, y - 4, x + 13 * scale, y + 3, '#887d68', 1.8);
    }
    for (const [x, y, height] of [
      [cx - 16, cy - 3, 21],
      [cx + 1, cy - 4, 36],
      [cx + 15, cy - 1, 17],
    ]) {
      ellipse(x, y, 6, 2.5, '#a88044');
      round(x - 2.2, y - height, 4.4, height, 2, '#fff3ca');
      ellipse(x, y - height - 3, 2.4, 4 + Math.sin(t * 4 + x) * 0.5, '#ffae4c');
    }
    const turn = t / 2.4,
      step = Math.floor(turn);
    const phase = (1 - Math.cos(Math.PI * (turn - step))) / 2;
    const angle =
      -Math.PI / 2 + ((step + phase) * 2 * Math.PI) / count + (count === 2 ? -0.7 : 0.12);
    const x = cx + 94 * Math.cos(angle),
      y = cy + 26 * Math.sin(angle);
    ellipse(x, y + 3, 9, 3, '#97735055');
    round(x - 7, y - 9, 14, 11, 2, '#c75248');
    round(x - 8, y - 11, 16, 4, 1.4, '#df6f59');
    ctx.fillStyle = '#ffe2a4';
    ctx.fillRect(x - 1.5, y - 11, 3, 13);
  }
  function paint(t) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixels = Math.max(1, Math.round(canvas.clientWidth * ratio));
    if (canvas.width !== pixels) {
      canvas.width = pixels;
      canvas.height = Math.round((pixels * H) / W);
    }
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // A garland casts warm pools of light across the back of the room.
    ctx.beginPath();
    ctx.moveTo(-8, 12);
    ctx.quadraticCurveTo(cx, 71, W + 8, 13);
    ctx.strokeStyle = '#9cae9d';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    for (let i = 0; i < 13; i++) {
      const x = (i + 0.27) * 44,
        u = x / W,
        y = 12 + 119 * u * (1 - u);
      line(x, y, x, y + 4, '#899789', 1);
      const glow = ctx.createRadialGradient(x, y + 6, 1, x, y + 6, 11);
      glow.addColorStop(0, '#fff1b9bc');
      glow.addColorStop(1, '#fff3bf00');
      ellipse(x, y + 6, 11, 11, glow);
      ellipse(x, y + 6, 2.3, 3.2, '#ffe4a0');
    }
    ellipse(cx, cy + 63, 202, 38, '#a0b6a549');
    ellipse(cx, cy + 60, 190, 32, '#b9ccc0');
    ellipse(cx, cy + 60, 182, 28, '#cedbd0');
    const talker = Math.floor(t / 2.4) % count;
    for (const s of seats) if (s.depth <= 0.15) character(s, t, talker);
    table(t);
    for (const s of seats) if (s.depth > 0.15) character(s, t, talker);
  }
  function tick(ms) {
    if (stopped) return;
    if (ms - last > 40) {
      paint(motion.matches ? 0 : ms / 1000);
      last = ms;
    }
    if (!motion.matches) frame = requestAnimationFrame(tick);
  }
  function restart() {
    cancelAnimationFrame(frame);
    paint(0);
    if (!motion.matches) frame = requestAnimationFrame(tick);
  }
  const resize = new ResizeObserver(() => paint(motion.matches ? 0 : performance.now() / 1000));
  resize.observe(canvas);
  motion.addEventListener('change', restart);
  restart();
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    resize.disconnect();
    motion.removeEventListener('change', restart);
  };
}
