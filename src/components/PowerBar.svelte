<script lang="ts">
  import { MAX_INVENTORY, POWER_KINDS, POWERS, type PowerKind } from '../../shared/powerups';
  import type { Game } from '../lib/game.svelte';

  let { game }: { game: Game } = $props();

  let shopOpen = $state(false);
  let aiming = $state<{ kind: PowerKind; slot: number } | null>(null);

  const me = $derived(game.me);
  const inv = $derived(me?.inv ?? []);
  const victims = $derived((game.state?.players ?? []).filter((p) => p.connected && p.id !== game.you));
  const full = $derived(inv.length >= MAX_INVENTORY);

  function useSlot(kind: PowerKind, slot: number) {
    if (POWERS[kind].scope === 'target') aiming = { kind, slot };
    else game.use(kind);
  }

  function fire(target: string) {
    if (!aiming) return;
    game.use(aiming.kind, target);
    aiming = null;
  }

  const scopeLabel = { target: 'one victim', all: 'everyone else', self: 'just you' } as const;
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && ((aiming = null), (shopOpen = false))} />

<div class="power card">
  <div class="head">
    <span class="pixel">power-ups</span>
    <button class="key yellow shop-btn" onclick={() => (shopOpen = true)}>🛒 Shop</button>
  </div>
  <div class="slots">
    {#each Array(MAX_INVENTORY) as _, i (i)}
      {@const kind = inv[i]}
      {#if kind}
        {@const def = POWERS[kind]}
        <button class="slot filled" style:--c={def.color} title="{def.name}: {def.desc}" onclick={() => useSlot(kind, i)}>
          <span class="icon">{def.icon}</span>
          <span class="nm pixel">{def.name}</span>
        </button>
      {:else}
        <div class="slot empty"><span class="pixel">empty</span></div>
      {/if}
    {/each}
  </div>
  <p class="tip pixel">last place gets free crates</p>
</div>

{#if aiming}
  {@const def = POWERS[aiming.kind]}
  <div class="modal-bg" onclick={() => (aiming = null)} role="presentation"></div>
  <div class="modal card aim" style:--c={def.color}>
    <div class="big-icon">{def.icon}</div>
    <h3 class="display">Who gets {def.name}?</h3>
    <p class="desc">{def.desc}</p>
    <div class="victims">
      {#each victims as v (v.id)}
        <button class="key victim" style:background={v.color} onclick={() => fire(v.id)}>
          {v.name}
          {#if v.id === game.state?.drawerId}<small>✏️ drawing</small>{/if}
        </button>
      {:else}
        <p>No one to hit 😢</p>
      {/each}
    </div>
    <button class="cancel pixel" onclick={() => (aiming = null)}>cancel</button>
  </div>
{/if}

{#if shopOpen}
  <div class="modal-bg" onclick={() => (shopOpen = false)} role="presentation"></div>
  <div class="modal card shop">
    <div class="shop-head">
      <h3 class="display">Power-up Shop</h3>
      <span class="wallet display">{me?.score ?? 0} pts</span>
      <button class="x key" onclick={() => (shopOpen = false)}>✕</button>
    </div>
    <p class="note pixel">{full ? 'pockets full — use something first' : 'spending points drops you on the leaderboard'}</p>
    <div class="grid">
      {#each POWER_KINDS as kind (kind)}
        {@const def = POWERS[kind]}
        {@const broke = (me?.score ?? 0) < def.price}
        <div class="item" style:--c={def.color}>
          <div class="item-icon">{def.icon}</div>
          <div class="item-body">
            <b class="display">{def.name}</b>
            <span>{def.desc}</span>
            <small class="pixel">hits {scopeLabel[def.scope]}{def.ms ? ` · ${def.ms / 1000}s` : ''}</small>
          </div>
          <button class="key buy" class:green={!broke && !full} disabled={broke || full} onclick={() => game.buy(kind)}>
            {def.price}
          </button>
        </div>
      {/each}
    </div>
  </div>
{/if}

<style>
  .power {
    margin-top: 1rem;
    padding: 0.7rem;
    box-shadow: var(--shadow-sm);
    display: grid;
    gap: 0.55rem;
    background: #fff6d6;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .head .pixel {
    font-size: 0.8rem;
  }
  .shop-btn {
    font-size: 0.75rem;
    padding: 0.35em 0.7em;
  }
  .slots {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.45rem;
  }
  .slot {
    aspect-ratio: 1;
    border-radius: 12px;
    display: grid;
    place-items: center;
    align-content: center;
    gap: 0.15rem;
    padding: 0.2rem;
    min-width: 0;
  }
  .slot.empty {
    border: 3px dashed #b9b2a0;
    color: #b9b2a0;
    font-size: 0.6rem;
  }
  .slot.filled {
    border: 3px solid var(--ink);
    background: var(--c);
    box-shadow: 0 4px 0 var(--ink);
    animation: wiggle 1.6s ease-in-out infinite;
    transition: transform 80ms;
  }
  .slot.filled:hover {
    transform: translateY(-2px) scale(1.06);
  }
  .slot.filled:active {
    transform: translateY(3px);
    box-shadow: 0 1px 0 var(--ink);
  }
  @keyframes wiggle {
    0%, 100% { rotate: -3deg; }
    50% { rotate: 3deg; }
  }
  .icon {
    font-size: 1.7rem;
    line-height: 1;
    filter: drop-shadow(1px 1px 0 rgba(0, 0, 0, 0.3));
  }
  .nm {
    font-size: 0.5rem;
    background: var(--paper);
    border: 1.5px solid var(--ink);
    border-radius: 4px;
    padding: 0 0.2em;
    max-width: 100%;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .tip {
    margin: 0;
    font-size: 0.55rem;
    opacity: 0.55;
    text-align: center;
  }

  .modal-bg {
    position: fixed;
    inset: 0;
    background: rgba(17, 17, 17, 0.45);
    z-index: 74;
  }
  .modal {
    position: fixed;
    left: 50%;
    top: 50%;
    translate: -50% -50%;
    z-index: 75;
    padding: 1.4rem;
    box-shadow: 10px 10px 0 var(--ink);
    animation: modal-in 260ms cubic-bezier(0.2, 1.6, 0.4, 1) both;
  }
  @keyframes modal-in {
    0% { transform: scale(0.4) rotate(-6deg); opacity: 0; }
    100% { transform: none; opacity: 1; }
  }
  .aim {
    width: min(460px, 92vw);
    text-align: center;
    display: grid;
    justify-items: center;
    gap: 0.6rem;
    border-top: 18px solid var(--c);
  }
  .big-icon {
    font-size: 4rem;
    line-height: 1;
    animation: wiggle 0.8s ease-in-out infinite;
  }
  h3 {
    margin: 0;
    font-size: 1.6rem;
  }
  .desc {
    margin: 0;
    font-weight: 700;
    opacity: 0.7;
  }
  .victims {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.6rem;
    margin-top: 0.4rem;
    max-height: 45vh;
    overflow-y: auto;
    padding: 4px 4px 8px;
  }
  .victim {
    display: grid;
    font-size: 1.1rem;
  }
  .victim small {
    font-family: var(--body);
    font-size: 0.65rem;
    text-transform: none;
  }
  .cancel {
    border: none;
    background: none;
    text-decoration: underline;
    font-size: 0.8rem;
  }

  .shop {
    width: min(720px, 94vw);
    max-height: 86vh;
    overflow-y: auto;
    display: grid;
    gap: 0.6rem;
  }
  .shop-head {
    display: flex;
    align-items: center;
    gap: 0.8rem;
  }
  .shop-head h3 {
    flex: 1;
  }
  .wallet {
    background: var(--ink);
    color: var(--green);
    border-radius: 10px;
    padding: 0.2em 0.6em;
  }
  .x {
    padding: 0.3em 0.6em;
  }
  .note {
    margin: 0;
    font-size: 0.7rem;
    opacity: 0.6;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 0.6rem;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    border: 3px solid var(--ink);
    border-left: 12px solid var(--c);
    border-radius: 12px;
    padding: 0.5rem 0.6rem;
    background: white;
  }
  .item-icon {
    font-size: 2rem;
  }
  .item-body {
    flex: 1;
    display: grid;
    gap: 0.1rem;
    font-size: 0.85rem;
  }
  .item-body b {
    font-size: 1rem;
  }
  .item-body small {
    font-size: 0.6rem;
    opacity: 0.6;
  }
  .buy {
    font-size: 0.9rem;
    padding: 0.45em 0.7em;
  }
</style>
