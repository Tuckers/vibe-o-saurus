<script lang="ts">
  import { EMOJIS } from '../../shared/emoji';
  import type { Game } from '../lib/game.svelte';

  let { game }: { game: Game } = $props();
  let open = $state(false);
  let root: HTMLDivElement;

  function outside(e: PointerEvent) {
    if (open && !root.contains(e.target as Node)) open = false;
  }
</script>

<svelte:window onpointerdown={outside} onkeydown={(e) => e.key === 'Escape' && (open = false)} />

<div class="picker" bind:this={root}>
  {#if open}
    <div class="pop card">
      {#each EMOJIS as e (e)}
        <button type="button" class="emo" onclick={() => game.sendEmoji(e)}>{e}</button>
      {/each}
    </div>
  {/if}
  <button type="button" class="key yellow toggle" class:on={open} onclick={() => (open = !open)} title="Fling emoji">
    {open ? '✕' : '😜'}
  </button>
</div>

<style>
  .picker {
    position: relative;
  }
  .toggle {
    height: 100%;
    min-height: 52px;
    font-size: 1.6rem;
    padding: 0 0.6em;
  }
  .pop {
    position: absolute;
    right: 0;
    bottom: calc(100% + 14px);
    display: grid;
    grid-template-columns: repeat(6, 46px);
    gap: 6px;
    padding: 10px;
    z-index: 70;
    animation: pop-in 220ms cubic-bezier(0.2, 1.6, 0.4, 1) both;
    transform-origin: bottom right;
  }
  @keyframes pop-in {
    0% { transform: scale(0.3) rotate(8deg); opacity: 0; }
    100% { transform: none; opacity: 1; }
  }
  .emo {
    width: 46px;
    height: 46px;
    font-size: 1.6rem;
    border: 2.5px solid var(--ink);
    border-radius: 10px;
    background: white;
    box-shadow: 0 3px 0 var(--ink);
    padding: 0;
    transition: transform 80ms;
  }
  .emo:hover {
    transform: translateY(-2px) rotate(-8deg) scale(1.12);
    background: var(--mint);
  }
  .emo:active {
    transform: translateY(3px) scale(0.95);
    box-shadow: 0 0 0 var(--ink);
  }
</style>
