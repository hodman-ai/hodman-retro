/** Inlined into the offline report. Both movies use the same capture and codec handling. */
export async function recordCanvas(
  seconds: number,
  draw: (ctx: CanvasRenderingContext2D, seconds: number) => void,
  progress?: (fraction: number) => void,
) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d')!;
  const mime = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
    .find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  if (!mime || !canvas.captureStream) throw new Error('Video recording is unavailable in this browser');
  const stream = canvas.captureStream(30);
  let frame = 0;
  try {
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 });
    const chunks: Blob[] = [];
    await new Promise<void>((resolve, reject) => {
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new Error('Recording failed'));
      recorder.start(250);
      const start = performance.now();
      function tick() {
        try {
          const time = (performance.now() - start) / 1000;
          if (time >= seconds) return recorder.stop();
          draw(ctx, time);
          progress?.(time / seconds);
          frame = requestAnimationFrame(tick);
        } catch (error) { reject(error); }
      }
      tick();
    });
    if (!chunks.length) throw new Error('Empty recording');
    return { blob: new Blob(chunks, { type: mime.split(';')[0] }), mime };
  } finally {
    cancelAnimationFrame(frame);
    stream.getTracks().forEach(track => track.stop());
  }
}
