<script lang="ts">
  import type { Game } from '../lib/game.svelte';

  let { game }: { game: Game } = $props();

  const s = $derived(game.state!);
  const drawer = $derived(game.player(s.drawerId));
  const connected = $derived(s.players.filter((p) => p.connected).length);
  const turnScores = $derived(
    s.players
      .filter((p) => s.turnPoints[p.id])
      .sort((a, b) => (s.turnPoints[b.id] ?? 0) - (s.turnPoints[a.id] ?? 0)),
  );

  let copied = $state(false);
  function copyLink() {
    navigator.clipboard.writeText(location.href);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

{#if s.phase === 'lobby'}
  <div class="overlay lobby">
    <div class="pixel label">room code</div>
    <button class="code display" onclick={copyLink} title="Copy invite link">{s.code}</button>
    <button class="key yellow small" onclick={copyLink}>{copied ? 'Copied!' : 'Copy invite link'}</button>

    {#if game.isHost}
      <div class="settings">
        <label>
          <span class="pixel">rounds</span>
          <select value={s.settings.rounds} onchange={(e) => game.send({ t: 'settings', settings: { rounds: +e.currentTarget.value } })}>
            {#each [1, 2, 3, 4, 5, 6, 8, 10] as n}<option value={n}>{n}</option>{/each}
          </select>
        </label>
        <label>
          <span class="pixel">draw time</span>
          <select value={s.settings.drawTime} onchange={(e) => game.send({ t: 'settings', settings: { drawTime: +e.currentTarget.value } })}>
            {#each [30, 45, 60, 80, 100, 120, 150, 180] as n}<option value={n}>{n}s</option>{/each}
          </select>
        </label>
      </div>
      <button class="key green start" disabled={connected < 2} onclick={() => game.send({ t: 'start' })}>
        {connected < 2 ? 'Waiting for players…' : `Start · ${connected} players`}
      </button>
    {:else}
      <p class="wait">{s.settings.rounds} rounds · {s.settings.drawTime}s each<br />Waiting for the host to start…</p>
    {/if}
  </div>
{:else if s.phase === 'choosing'}
  <div class="overlay dim">
    {#if game.isDrawer && game.choices.length}
      <h2 class="display">Pick a word!</h2>
      <div class="choices">
        {#each game.choices as w, i}
          <button class="key {['pink', 'yellow', 'green'][i]} choice" onclick={() => game.send({ t: 'pick', index: i })}>
            {w}
          </button>
        {/each}
      </div>
    {:else}
      <h2 class="display">
        <span class="name" style:background={drawer?.color}>{drawer?.name ?? '???'}</span> is choosing a word…
      </h2>
    {/if}
  </div>
{:else if s.phase === 'reveal'}
  <div class="overlay dim">
    <div class="pixel label light">the word was</div>
    <div class="answer display">{s.lastWord}</div>
    <ul class="turn" class:many={turnScores.length > 8}>
      {#each turnScores as p (p.id)}
        <li><span class="dot" style:background={p.color}></span>{p.name}<b>+{s.turnPoints[p.id]}</b></li>
      {:else}
        <li class="none">Nobody got it 💀</li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  .overlay {
    position: absolute;
    inset: 0;
    overflow: auto;
    display: grid;
    place-content: safe center;
    justify-items: center;
    gap: 0.9rem;
    padding: 1.5rem;
    text-align: center;
    border-radius: 10px;
  }
  .dim {
    background: rgba(17, 17, 17, 0.82);
    color: white;
  }
  .lobby {
    background:
      radial-gradient(circle at 20% 20%, #ffe1f0 0 18%, transparent 19%),
      radial-gradient(circle at 85% 80%, #d8f7e5 0 22%, transparent 23%),
      var(--paper);
  }
  .label {
    font-size: 0.85rem;
  }
  .light {
    color: var(--yellow);
  }
  .code {
    font-size: clamp(2.5rem, 7vw, 5rem);
    letter-spacing: 0.12em;
    background: var(--ink);
    color: var(--yellow);
    border: none;
    padding: 0.15em 0.5em;
    border-radius: 14px;
    box-shadow: 6px 6px 0 var(--pink);
  }
  .small {
    font-size: 0.85rem;
  }
  .settings {
    display: flex;
    gap: 1rem;
    margin-top: 0.5rem;
  }
  .settings label {
    display: grid;
    gap: 0.25rem;
  }
  select {
    -webkit-appearance: none;
    appearance: none;
    font: inherit;
    font-weight: 700;
    color: var(--ink);
    border: var(--line);
    border-radius: 10px;
    padding: 0.4em 2.1em 0.4em 0.75em;
    background: white
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8' fill='none'%3E%3Cpath d='M1.5 1.5L6 6L10.5 1.5' stroke='%23111111' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")
      no-repeat right 0.65em center;
    box-shadow: var(--shadow-sm);
    cursor: pointer;
  }
  .start {
    font-size: 1.4rem;
    margin-top: 0.4rem;
  }
  .wait {
    font-weight: 700;
    line-height: 1.5;
  }
  h2 {
    margin: 0;
    font-size: clamp(1.4rem, 3vw, 2.3rem);
    line-height: 1.3;
  }
  .name {
    color: var(--ink);
    border: var(--line);
    border-radius: 10px;
    padding: 0 0.3em;
  }
  .choices {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
    justify-content: center;
  }
  .choice {
    font-size: clamp(1.1rem, 2.4vw, 1.7rem);
    color: var(--ink);
  }
  .answer {
    font-size: clamp(2.5rem, 7vw, 5rem);
    color: var(--yellow);
    -webkit-text-stroke: 3px var(--ink);
    paint-order: stroke fill;
    text-transform: uppercase;
    text-shadow: 6px 6px 0 var(--pink);
    animation: pop 400ms cubic-bezier(0.2, 1.6, 0.4, 1) both;
  }
  .turn {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.35rem;
    font-weight: 700;
    font-size: 1.1rem;
  }
  .turn.many {
    grid-template-columns: repeat(3, auto);
    gap: 0.2rem 1.2rem;
    font-size: 0.85rem;
  }
  .turn li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .turn b {
    color: var(--green);
    margin-left: 0.5rem;
  }
  .dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid white;
  }
</style>
