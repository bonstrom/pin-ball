/** The `?perf=1` text overlay in the top-left corner. Refreshed twice a second, not every frame. */
import type { PerfRecorder, Stats } from './perf';

const ms = (s: Stats) => `${s.avg.toFixed(1)} / ${s.p95.toFixed(1)} / ${s.max.toFixed(1)}`;

export function startPerfOverlay(perf: PerfRecorder, canvas: HTMLCanvasElement, audioLatencyMs: () => number | null): void {
  const box = document.createElement('pre');
  box.style.cssText =
    'position:fixed;left:4px;top:4px;margin:0;padding:4px 6px;z-index:10;pointer-events:none;' +
    'font:11px/1.3 ui-monospace,Menlo,Consolas,monospace;color:#fff;background:rgba(40,20,60,0.72);border-radius:4px'; // mode-independent: a dev overlay
  document.body.appendChild(box);
  const refresh = () => {
    const s = perf.snapshot();
    const fps = s.frameMs.avg > 0 ? 1000 / s.frameMs.avg : 0;
    // The fastest tenth of the frames is about the display's own frame time.
    const hz = s.frameMs.p10 > 0 ? 1000 / s.frameMs.p10 : 0;
    const audio = audioLatencyMs();
    box.textContent = [
      `fps ${fps.toFixed(0)}   display ~${hz.toFixed(0)} Hz`,
      `            avg / p95 / max (ms)`,
      `frame       ${ms(s.frameMs)}`,
      `update      ${ms(s.updateMs)}`,
      `draw        ${ms(s.drawMs)}`,
      `input delay ${ms(s.inputDelayMs)}  (${s.inputDelayMs.count})`,
      `steps/frame ${s.steps.avg.toFixed(2)}  max ${s.steps.max}`,
      `canvas ${canvas.width}x${canvas.height}  dpr ${window.devicePixelRatio}`,
      `audio latency ${audio === null ? '- (tap to start)' : `${audio.toFixed(0)} ms`}`,
    ].join('\n');
  };
  refresh();
  setInterval(refresh, 500);
}
