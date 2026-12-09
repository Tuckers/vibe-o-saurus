<script lang="ts">
  import { flip } from 'svelte/animate';
  import type { Game } from '../lib/game.svelte';

  let { game }: { game: Game } = $props();

  const ranked = $derived(
    [...(game.state?.players ?? [])].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)),
  );
  const inGame = $derived(game.state?.phase !== 'lobby');
</script>

<ul class="players">
  {#each ranked as p, i (p.id)}
    <li
      animate:flip={{ duration: 300 }}
      class="card"
      class:guessed={p.guessed}
      class:drawer={p.id === game.state?.drawerId}
      class:away={!p.connected}
    >
      {#if inGame}<span class="rank pixel">#{i + 1}</span>{/if}
      <span class="dot" style:background={p.color}></span>
      <span class="name">
        {p.name}{#if p.id === game.you}<em> (you)</em>{/if}
        {#if p.isHost}<span class="badge pixel">host</span>{/if}
      </span>
      {#if p.id === game.state?.drawerId && inGame}<span class="icon" title="Drawing">✏️</span>{/if}
      {#if p.guessed}<span class="icon" title="Got it">✅</span>{/if}
      {#if inGame}<span class="score display">{p.score}</span>{/if}
    </li>
  {/each}
</ul>

<style>
  .players {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.55rem;
    align-content: start;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.7rem;
    box-shadow: var(--shadow-sm);
    font-weight: 700;
    border-radius: 11px;
  }
  li.guessed {
    background: #c9f5d9;
  }
  li.drawer {
    background: #fff3b8;
  }
  li.away {
    opacity: 0.45;
  }
  .rank {
    font-size: 0.7rem;
    width: 1.8em;
  }
  .dot {
    width: 16px;
    height: 16px;
    flex: none;
    border-radius: 50%;
    border: 2.5px solid var(--ink);
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  em {
    font-style: normal;
    opacity: 0.5;
    font-weight: 500;
  }
  .badge {
    font-size: 0.6rem;
    background: var(--ink);
    color: var(--yellow);
    padding: 0.1em 0.4em;
    border-radius: 4px;
    margin-left: 0.25rem;
    vertical-align: middle;
  }
  .score {
    font-size: 1.05rem;
  }
</style>
