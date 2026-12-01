// All recordings share the same axes so a larger jump stays visibly larger.
function bindDunkTrajectory(video, recordings) {
  const canvas = document.getElementById('flight-plot');
  const caption = document.getElementById('flight-position');
  const disclosure = canvas.closest('details');
  const ctx = canvas.getContext('2d');
  const maxRise = 2 * Math.ceil(Math.max(...recordings.clips.map(c => c.flight.peakRiseM)) / 2);
  const maxRange = Math.max(1, Math.ceil(Math.max(...recordings.clips.map(c => c.flight.distanceM))));
  const standard = recordings.clips.find(c => c.group === 'base').flight.peakRiseM;
  let clip, animation = 0, lastFrame = -1;

  function draw() {
    if (!clip || !disclosure.open || !canvas.clientWidth) return;
    const frame = Math.floor(video.currentTime * recordings.fps + .0001);
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pixelWidth = Math.round(width * dpr), pixelHeight = Math.round(height * dpr);
    if (frame === lastFrame && canvas.width === pixelWidth && canvas.height === pixelHeight) return;
    lastFrame = frame;
    const {takeoff, apex, landing} = clip.checkpoints;
    const half = frame <= apex ? (frame - takeoff) / (apex - takeoff)
      : 1 + (frame - apex) / (landing - apex);
    const u = Math.max(0, Math.min(1, half / 2));
    const {peakRiseM, airtimeSec, distanceM} = clip.flight;
    const rise = 4 * peakRiseM * u * (1 - u);
    const distance = distanceM * u;
    caption.textContent = (airtimeSec * u).toFixed(2) + ' s in flight · '
      + rise.toFixed(2) + ' m rise · ' + distance.toFixed(2) + ' m travelled horizontally';
    if (!ctx) return;
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const x0 = 32, x1 = width - 18, y0 = height - 37, y1 = 23;
    const x = metres => x0 + (x1 - x0) * metres / maxRange;
    const y = metres => y0 + (y1 - y0) * metres / maxRise;
    function line(ax, ay, bx, by, colour) {
      ctx.strokeStyle = colour;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    }
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#c5d6d6';
    ctx.textAlign = 'left';
    ctx.fillText('Rise (m)', x0, 13);
    ctx.textAlign = 'right';
    ctx.fillText('Horizontal distance (m)', x1, height - 3);
    ctx.lineWidth = 1;
    for (let v = 0; v <= maxRise; v += 2) {
      line(x0, y(v), x1, y(v), '#30474d');
      ctx.fillText(String(v), x0 - 7, y(v) + 4);
    }
    ctx.textAlign = 'center';
    for (let v = 0; v <= maxRange; v++) {
      line(x(v), y0, x(v), y0 + 4, '#76908e');
      ctx.fillText(String(v), x(v), y0 + 16);
    }
    if (peakRiseM > standard) {
      ctx.setLineDash([4, 4]);
      line(x0, y(standard), x1, y(standard), '#94b2b0');
      ctx.setLineDash([]);
      ctx.textAlign = 'right';
      ctx.fillText('Standard peak', x1, y(standard) - 5);
    }
    ctx.strokeStyle = '#ffcf77'; ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    // A quadratic Bézier has the same parabola when the control point is at twice peak height.
    ctx.quadraticCurveTo(x(distanceM / 2), y(2 * peakRiseM), x(distanceM), y0);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(x(distance), y(rise), 5, 0, 2 * Math.PI);
    ctx.fillStyle = '#fff4dd'; ctx.fill();
    ctx.strokeStyle = '#14272e'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  function sync() {
    cancelAnimationFrame(animation);
    draw();
    if (disclosure.open && !video.paused && !video.ended) animation = requestAnimationFrame(sync);
  }
  for (const name of ['play', 'pause', 'seeked', 'timeupdate', 'loadeddata', 'ended']) video.addEventListener(name, sync);
  disclosure.addEventListener('toggle', sync);
  window.addEventListener('resize', sync);
  return function selectFlight(next) { clip = next; lastFrame = -1; sync(); };
}
