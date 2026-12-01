/** Original screen-printed surf mural. Coordinates are court metres and use the same origin as the lines. */
export function drawBlacktopPaint(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.save();
  ctx.scale(size / 18.4, size / 16.8);
  ctx.translate(9.2, 8);
  ctx.fillStyle = '#243238';
  ctx.fillRect(-9.2, -8, 18.4, 16.8);
  ctx.fillStyle = '#192c31';
  ctx.fillRect(-7.5, -6.5, 15, 14);

  // A pair of tidal bands run through the wings, framing the key in negative space.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(2.1, -6.5);
    ctx.bezierCurveTo(7, -3.7, 2, .25, 6.0, 3.3);
    ctx.bezierCurveTo(7.2, 4.2, 7.7, 5.1, 7.5, 6.4);
    ctx.lineTo(7.5, -6.5);
    ctx.closePath();
    ctx.fillStyle = '#164449';
    ctx.fill();
    for (let index = 0; index < 14; index++) {
      const d = index * .19;
      ctx.beginPath();
      ctx.moveTo(2.3 + d, -6.45);
      ctx.bezierCurveTo(7.3 + d, -3.5, 2.2 + d, .12, 6.2 + d, 3.15);
      ctx.bezierCurveTo(7.6 + d, 4.25, 7.5 + d, 5.1, 7.5 + d, 5.7);
      ctx.strokeStyle = index % 5 === 0 ? '#387074' : '#28565a';
      ctx.lineWidth = index % 5 === 0 ? .035 : .018;
      ctx.stroke();
    }
    ctx.restore();
  }

  // The centre graphic is deliberately lower contrast than the playable boundaries.
  ctx.save();
  ctx.translate(0, 3.45);
  ctx.scale(1, .97);
  const disc = new Path2D();
  disc.arc(0, 0, 1.53, 0, 2 * Math.PI);
  ctx.save();
  ctx.clip(disc);
  ctx.fillStyle = '#c89354';
  ctx.fillRect(-1.54,-1.54,3.08,3.08);
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = '#885d3d';
    ctx.fillRect(-1.55, -.74 + i * .17, 3.1, .02 + .007 * i);
  }
  const wave = new Path2D();
  wave.moveTo(-1.7, .41);
  wave.bezierCurveTo(-.95, .26, -.67, -.52, .02, -.61);
  wave.bezierCurveTo(.53, -.7, .89, -.44, .77, -.16);
  wave.bezierCurveTo(.58, -.41, .2, -.33, .13, -.12);
  wave.bezierCurveTo(-.1, .51, 1.2, .84, 1.72, .3);
  wave.lineTo(1.72, 1.75);
  wave.lineTo(-1.72, 1.75);
  wave.closePath();
  ctx.fillStyle = '#14565a';
  ctx.fill(wave);
  ctx.lineWidth = .06;
  ctx.strokeStyle = '#c5d3ae';
  ctx.stroke(wave);
  ctx.restore();
  ctx.lineWidth = .042;
  ctx.strokeStyle = '#849e88';
  ctx.stroke(disc);
  ctx.save();
  ctx.transform(1, 0, -.18, 1, 0, 0);
  ctx.textAlign = 'center';
  ctx.font = '900 .53px sans-serif';
  ctx.fillStyle = '#d5d4b6';
  ctx.fillText('BLACKTOP', 0, 1.05, 2.38);
  ctx.restore();
  ctx.restore();

  // Pigment loss and aggregate share a repeatable seed. Rendered once per venue.
  let seed = 4180;
  function sample() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  }
  for (let index = 0; index < 42000; index++) {
    ctx.fillStyle = index % 3 === 0 ? '#b1ada436' : '#0a172635';
    ctx.fillRect(sample() * 18.4 - 9.2, sample() * 16.8 - 8, .008 + sample() * .025, .012 + sample() * .014);
  }
  ctx.restore();
}
