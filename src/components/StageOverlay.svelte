<script lang="ts">
  import type { Game } from '../lib/game.svelte';

  let { game }: { game: Game } = $props();

  const s = $derived(game.state!);
  const drawer = $derived(game.player(s.drawerId));
  const connected = $derived(s.players.filter((p) => p.connected).length);
  const podium = $derived([...s.players].sort((a, b) => b.score - a.score).slice(0, 3));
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
    <ul class="turn">
      {#each turnScores as p (p.id)}
        <li><span class="dot" style:background={p.color}></span>{p.name}<b>+{s.turnPoints[p.id]}</b></li>
      {:else}
        <li class="none">Nobody got it 💀</li>
      {/each}
    </ul>
  </div>
{:else if s.phase === 'gameover'}
  <div class="overlay dim">
    <h2 class="display big">GAME OVER</h2>
    <div class="podium">
      {#each podium as p, i (p.id)}
        <div class="step s{i + 1}" style:--c={p.color}>
          <div class="who display">{p.name}</div>
          <div class="block display">
            <span>{['🥇', '🥈', '🥉'][i]}</span>
            {p.score}
          </div>
        </div>
      {/each}
    </div>
    {#if game.isHost}
      <button class="key green start" disabled={connected < 2} onclick={() => game.send({ t: 'start' })}>Play again</button>
    {:else}
      <p class="wait light">Waiting for the host to start another game…</p>
    {/if}
  </div>
{/if}

<style>
  .overlay {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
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
    font: inherit;
    font-weight: 700;
    border: var(--line);
    border-radius: 10px;
    padding: 0.4em 0.6em;
    background: white;
    box-shadow: var(--shadow-sm);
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
  .big {
    font-size: clamp(2.5rem, 7vw, 5rem);
    color: var(--pink);
    -webkit-text-stroke: 3px var(--ink);
    paint-order: stroke fill;
    text-shadow: 6px 6px 0 var(--yellow);
  }
  .podium {
    display: flex;
    align-items: flex-end;
    gap: 0.6rem;
  }
  .step {
    display: grid;
    gap: 0.4rem;
    width: 9rem;
  }
  .s1 { order: 2; }
  .s2 { order: 1; }
  .s3 { order: 3; }
  .who {
    font-size: 1.1rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .block {
    background: var(--c);
    color: var(--ink);
    border: var(--line);
    border-color: white;
    border-radius: 10px 10px 0 0;
    display: grid;
    place-content: center;
    font-size: 1.6rem;
  }
  .block span { font-size: 2rem; }
  .s1 .block { height: 10rem; }
  .s2 .block { height: 7rem; }
  .s3 .block { height: 5rem; }
</style>
