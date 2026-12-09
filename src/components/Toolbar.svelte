<script lang="ts">
  import type { Tool } from '../lib/draw';

  let {
    tool = $bindable(),
    color = $bindable(),
    size = $bindable(),
    onundo,
    onclear,
  }: { tool: Tool; color: string; size: number; onundo: () => void; onclear: () => void } = $props();

  const COLORS = [
    '#111111', '#7a7a7a', '#ffffff', '#e8253a', '#ff6b1a', '#ffc21a', '#fff27a', '#1fbf5f',
    '#0d7a3e', '#00b8d9', '#2f5bff', '#1a2a80', '#8a4dff', '#ff4fa3', '#ffb3d9', '#8b5a2b',
  ];
  const SIZES = [4, 10, 20, 40];

  function onkey(e: KeyboardEvent) {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
      e.preventDefault();
      onundo();
    } else if (e.key === 'b') tool = 'brush';
    else if (e.key === 'e') tool = 'eraser';
    else if (e.key === 'f' || e.key === 'g') tool = 'fill';
    else if (e.key >= '1' && e.key <= '4') size = SIZES[+e.key - 1];
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="bar card">
  <div class="palette">
    {#each COLORS as c (c)}
      <button
        class="swatch"
        class:on={color === c}
        style:background={c}
        aria-label={c}
        onclick={() => {
          color = c;
          if (tool === 'eraser') tool = 'brush';
        }}
      ></button>
    {/each}
  </div>

  <div class="grid sizes">
    {#each SIZES as s, i (s)}
      <button class="key sz" class:on={size === s} onclick={() => (size = s)} title="Size {i + 1}">
        <span style:width="{Math.min(s * 0.6, 24)}px" style:height="{Math.min(s * 0.6, 24)}px" style:background={tool === 'eraser' ? '#fff' : color}></span>
      </button>
    {/each}
  </div>

  <div class="grid tools">
    <button class="key tool" class:on={tool === 'brush'} onclick={() => (tool = 'brush')} title="Brush (B)">🖌️</button>
    <button class="key tool" class:on={tool === 'eraser'} onclick={() => (tool = 'eraser')} title="Eraser (E)">🧽</button>
    <button class="key tool" class:on={tool === 'fill'} onclick={() => (tool = 'fill')} title="Fill (F)">🪣</button>
    <button class="key yellow tool" onclick={onundo} title="Undo (⌘Z)">↶</button>
    <button class="key pink tool wide" onclick={onclear} title="Clear canvas">✕ clear</button>
  </div>
</div>

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.8rem 1.4rem;
    padding: 0.6rem 0.9rem;
  }
  .palette {
    display: grid;
    grid-template-columns: repeat(8, 26px);
    gap: 5px;
  }
  .swatch {
    width: 26px;
    height: 26px;
    border: 2.5px solid var(--ink);
    border-radius: 7px;
    padding: 0;
    box-shadow: 0 3px 0 var(--ink);
    transition: transform 60ms;
  }
  .swatch.on {
    transform: translateY(2px) scale(1.12);
    box-shadow: 0 1px 0 var(--ink), 0 0 0 3px var(--paper), 0 0 0 5px var(--ink);
  }
  .grid {
    display: grid;
    gap: 6px;
  }
  .sizes {
    grid-template-columns: repeat(2, 36px);
  }
  .tools {
    grid-template-columns: repeat(3, 36px);
  }
  .key.sz,
  .key.tool {
    width: 36px;
    height: 36px;
    padding: 0;
    display: grid;
    place-items: center;
    font-size: 1rem;
    border-width: 2.5px;
    border-radius: 9px;
    box-shadow: 0 3px 0 var(--ink);
  }
  .key.tool.wide {
    width: auto;
    grid-column: span 2;
    font-size: 0.75rem;
  }
  .key.sz.on,
  .key.tool.on {
    box-shadow: 0 0 0 var(--ink);
    transform: translateY(3px);
  }
  .key.on {
    background: var(--mint);
  }
  .sz span {
    display: block;
    border-radius: 50%;
    border: 2px solid var(--ink);
  }
</style>
