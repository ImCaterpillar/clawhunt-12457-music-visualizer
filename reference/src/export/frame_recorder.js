// WebM short-clip recorder using canvas.captureStream(30) + MediaRecorder. MIT.

/**
 * Record `durationSec` seconds from canvas and trigger a browser download.
 * Pure live recording driven by requestAnimationFrame (no randomness).
 * @param {HTMLCanvasElement} canvas
 * @param {object} opts { durationSec, onTick(t), filePrefix, mimeType }
 * @returns {Promise<Blob>}
 */
export function recordWebm(canvas, opts = {}) {
  const durationSec = opts.durationSec ?? 2.0;
  if (typeof MediaRecorder === 'undefined') {
    const msg = 'MediaRecorder is not available in this browser; cannot export WebM.';
    if (opts.onError) opts.onError(new Error(msg));
    return Promise.reject(new Error(msg));
  }
  if (!canvas || typeof canvas.captureStream !== 'function') {
    const msg = 'canvas.captureStream is not supported; cannot export WebM.';
    if (opts.onError) opts.onError(new Error(msg));
    return Promise.reject(new Error(msg));
  }
  const candidates = [opts.mimeType, 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].filter(Boolean);
  let mimeType = '';
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) { mimeType = c; break; }
  }
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };

  return new Promise((resolve, reject) => {
    rec.onerror = (e) => {
      const err = e.error || new Error('MediaRecorder error');
      if (opts.onError) opts.onError(err);
      reject(err);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const fname = `${opts.filePrefix || 'visual'}_${Date.now().toString(36)}.webm`;
      triggerDownload(blob, fname);
      stream.getTracks().forEach((tr) => tr.stop());
      resolve(blob);
    };
    rec.start(100);
    const start = performance.now();
    const step = (now) => {
      const elapsed = (now - start) / 1000;
      if (opts.onTick) opts.onTick(elapsed);
      if (elapsed >= durationSec) {
        if (rec.state !== 'inactive') rec.stop();
      } else {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  });
}

export function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
  return filename;
}

export default { recordWebm, triggerDownload };
