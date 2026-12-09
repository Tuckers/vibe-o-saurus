<script lang="ts">
  import { onMount } from 'svelte';
  import { CANVAS_H, CANVAS_W } from '../../shared/protocol';
  import { drawDot, drawSegments, floodFill, replay, type Tool } from '../lib/draw';
  import type { Game } from '../lib/game.svelte';

  let {
    game,
    canDraw,
    tool,
    color,
    size,
  }: { game: Game; canDraw: boolean; tool: Tool; color: string; size: number } = $props();

  let canvas: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D;

  // Remote stroke in progress
  let remote: { c: string; s: number; e: boolean; x: number; y: number } | null = null;

  // Local stroke in progress
  let drawing = false;
  let lastX = 0;
  let lastY = 0;
  let pending: number[] = [];
  let flushTimer: ReturnType<typeof setInterval> | null = null;

  onMount(() => {
    ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    replay(ctx, game.ops);
    const off = game.onDraw((msg) => {
      switch (msg.t) {
        case 'ops':
          remote = null;
          replay(ctx, msg.ops);
          break;
        case 'sb':
          remote = { c: msg.c, s: msg.s, e: msg.e, x: msg.p[0], y: msg.p[1] };
          drawDot(ctx, msg.p[0], msg.p[1], msg.c, msg.s, msg.e);
          break;
        case 'sp':
          if (!remote || msg.p.length < 2) break;
          drawSegments(ctx, remote.x, remote.y, msg.p, remote.c, remote.s, remote.e);
          remote.x = msg.p[msg.p.length - 2];
          remote.y = msg.p[msg.p.length - 1];
          break;
        case 'fill':
          remote = null;
          floodFill(ctx, msg.x, msg.y, msg.c);
          break;
        case 'clear':
          remote = null;
          replay(ctx, []);
          break;
      }
    });
    return () => {
      off();
      if (flushTimer) clearInterval(flushTimer);
    };
  });

  function toLogical(e: PointerEvent): [number, number] {
    const r = canvas.getBoundingClientRect();
    return [
      Math.round(((e.clientX - r.left) / r.width) * CANVAS_W),
      Math.round(((e.clientY - r.top) / r.height) * CANVAS_H),
    ];
  }

  function flush() {
    if (!pending.length) return;
    game.localStrokePoints(pending);
    pending = [];
  }

  function down(e: PointerEvent) {
    if (!canDraw || e.button !== 0) return;
    const [x, y] = toLogical(e);
    if (tool === 'fill') {
      floodFill(ctx, x, y, color);
      game.localFill(color, x, y);
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    drawing = true;
    lastX = x;
    lastY = y;
    const eraser = tool === 'eraser';
    drawDot(ctx, x, y, color, size, eraser);
    game.localStrokeBegin(color, size, eraser, x, y);
    flushTimer = setInterval(flush, 40);
  }

  function move(e: PointerEvent) {
    if (!drawing) return;
    // Never keep a stroke alive without a held button or after our turn ended (lost pointerup,
    // alt-tab, overlay popping over the canvas...). Otherwise hover would draw locally only.
    if (!canDraw || !(e.buttons & 1)) return up();
    const events = e.getCoalescedEvents?.() ?? [e];
    const pts: number[] = [];
    for (const ev of events.length ? events : [e]) {
      const [x, y] = toLogical(ev);
      if (Math.hypot(x - lastX, y - lastY) < 1.5) continue;
      pts.push(x, y);
      drawSegments(ctx, lastX, lastY, [x, y], color, size, tool === 'eraser');
      lastX = x;
      lastY = y;
    }
    pending.push(...pts);
  }

  function up() {
    if (!drawing) return;
    drawing = false;
    flush();
    if (flushTimer) clearInterval(flushTimer);
    flushTimer = null;
  }

  // Turn ended / phase changed mid-stroke: stop drawing immediately.
  $effect(() => {
    if (!canDraw) up();
  });

  const cursor = $derived.by(() => {
    if (!canDraw) return 'default';
    if (tool === 'fill') return 'cell';
    const d = Math.max(6, size);
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${d + 4}' height='${d + 4}'><circle cx='${d / 2 + 2}' cy='${d / 2 + 2}' r='${d / 2}' fill='none' stroke='black' stroke-width='1.5'/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${d / 2 + 2} ${d / 2 + 2}, crosshair`;
  });
</script>

<canvas
  bind:this={canvas}
  width={CANVAS_W}
  height={CANVAS_H}
  style:cursor
  class:live={canDraw}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  onlostpointercapture={up}
></canvas>

<style>
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: none;
    border-radius: 10px;
  }
</style>
