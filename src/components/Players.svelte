<script lang="ts">
  import { flip } from 'svelte/animate';
  import type { PlayerInfo } from '../../shared/protocol';
  import type { Game } from '../lib/game.svelte';
  import { hits, POWERS, type PowerKind } from '../../shared/powerups';

  let { game, now }: { game: Game; now: number } = $props();

  // Which power-ups are hitting each player right now (shown as badges).
  const hitBy = $derived.by(() => {
    const t = now + game.clockOffset;
    const effects = game.state?.effects ?? [];
    const out: Record<string, PowerKind[]> = {};
    for (const p of game.state?.players ?? []) {
      out[p.id] = effects.filter((e) => hits(e, p.id, t)).map((e) => e.kind);
    }
    return out;
  });

  const ranked = $derived(
    [...(game.state?.players ?? [])].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)),
  );
  // Hosts can boot anyone idle or gone; an idle host can be booted by anyone.
  const canBoot = (p: PlayerInfo) => p.id !== game.you && (p.idle || !p.connected) && (game.isHost || p.isHost);
  const inGame = $derived(game.state?.phase !== 'lobby');
</script>

<ul class="players" class:compact={ranked.length > 10}>
  {#each ranked as p, i (p.id)}
    <li
      animate:flip={{ duration: 300 }}
      class="card"
      class:guessed={p.guessed}
      class:drawer={p.id === game.state?.drawerId}
      class:away={!p.connected}
      class:idle={p.idle}
      class:hit={hitBy[p.id]?.some((k) => POWERS[k].scope !== 'self')}
    >
      {#if inGame}<span class="rank pixel">#{i + 1}</span>{/if}
      <span class="dot" style:background={p.color}></span>
      <span class="name">
        {p.name}{#if p.id === game.you}<em> (you)</em>{/if}
        {#if p.isHost}<span class="badge pixel">host</span>{/if}
        {#if p.kid}<span title="Kid mode">🧸</span>{/if}
      </span>
      {#if p.id === game.state?.drawerId && inGame}<span class="icon" title="Drawing">✏️</span>{/if}
      {#if p.guessed}<span class="icon" title="Got it">✅</span>{/if}
      {#if p.idle}<span class="icon" title="Inactive">💤</span>{/if}
      {#if canBoot(p)}
        <button class="boot pixel" title="Remove {p.name} from the room" onclick={() => game.send({ t: 'boot', id: p.id })}>boot</button>
      {/if}
      {#if inGame}<span class="score display">{p.score}</span>{/if}
      {#if hitBy[p.id]?.length || (inGame && p.inv.length)}
        <div class="fx">
          {#each hitBy[p.id] ?? [] as k (k)}
            <span class="badge-fx" style:--c={POWERS[k].color} title={POWERS[k].name}>{POWERS[k].icon}</span>
          {/each}
          {#if inGame && p.inv.length}<span class="inv pixel" title="Power-ups held">🎁×{p.inv.length}</span>{/if}
        </div>
      {/if}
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
  li {
    flex-wrap: wrap;
  }
  li.hit {
    border-color: #e8253a;
    box-shadow: 3px 3px 0 #e8253a;
    animation: hit-wobble 0.5s ease-in-out infinite alternate;
  }
  @keyframes hit-wobble {
    from { rotate: -1.5deg; }
    to { rotate: 1.5deg; }
  }
  .fx {
    flex-basis: 100%;
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    padding-left: 1.6rem;
  }
  .badge-fx {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    font-size: 0.95rem;
    background: var(--c);
    border: 2px solid var(--ink);
    border-radius: 7px;
    box-shadow: 0 2px 0 var(--ink);
    animation: badge-pulse 0.7s ease-in-out infinite alternate;
  }
  @keyframes badge-pulse {
    from { scale: 1; }
    to { scale: 1.15; }
  }
  .inv {
    align-self: center;
    font-size: 0.65rem;
    opacity: 0.7;
    margin-left: auto;
  }
  li.away > :not(.boot),
  li.idle > :not(.boot) {
    opacity: 0.45;
  }
  li.away,
  li.idle {
    background: #ece9e0;
  }
  .boot {
    font-size: 0.65rem;
    padding: 0.2em 0.5em;
    background: var(--orange);
    border: 2px solid var(--ink);
    border-radius: 6px;
    box-shadow: 0 2px 0 var(--ink);
  }
  .boot:active {
    transform: translateY(2px);
    box-shadow: none;
  }
  .players.compact {
    gap: 0.35rem;
  }
  .compact li {
    padding: 0.2rem 0.55rem;
    font-size: 0.85rem;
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
