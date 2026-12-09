<script lang="ts">
  import type { Award, PlayerInfo } from '../../shared/protocol';
  import { EMOJIS } from '../../shared/emoji';

  // Full-screen "congrats to the winner" takeover at game over. Lands straight out of the
  // "and the winner is…" bumper, so it keeps the same purple stage and spotlights.
  let {
    players,
    awards,
    isHost = false,
    canRestart = false,
    onrestart,
    onemoji,
    onconfetti,
    onsay,
  }: {
    players: PlayerInfo[];
    awards: Award[];
    isHost?: boolean;
    canRestart?: boolean;
    onrestart?: () => void;
    onemoji?: (e: string) => void;
    onconfetti?: (color: string) => void;
    /** trash talk / congrats: sent like a wrong guess, so it splatters across everyone's screen */
    onsay?: (text: string) => void;
  } = $props();

  let say = $state('');
  function submitSay(e: Event) {
    e.preventDefault();
    const text = say.trim();
    if (!text) return;
    onsay?.(text);
    say = '';
  }

  const ranked = $derived([...players].filter((p) => p.connected || p.score).sort((a, b) => b.score - a.score));
  const winner = $derived(ranked[0]);
  const tied = $derived(ranked.filter((p) => winner && p.score === winner.score && p.score > 0));
  const podium = $derived(ranked.slice(0, 3));
  const rest = $derived(ranked.slice(3));
  const byId = (id: string) => players.find((p) => p.id === id);

  const KEY_COLORS = ['#ff4fa3', '#ffc21a', '#1fbf5f', '#2f5bff', '#ff6b1a', '#8a4dff'];
  const CHEERS = ['ABSOLUTE LEGEND', 'UNSTOPPABLE', 'BIG BRAIN ENERGY', 'THE VIBES CHOSE YOU', 'CERTIFIED DINO', 'NO NOTES'];
  const cheer = CHEERS[Math.floor(Math.random() * CHEERS.length)];
  const REACTS = ['👏', '🔥', '😂', '🦖', '👑', '💀'].filter((e) => EMOJIS.includes(e));

  // Name size shrinks for long names so it stays on one line.
  const nameSize = $derived(winner ? Math.min(11, 70 / Math.max(5, [...(tied.length > 1 ? tied.map((p) => p.name).join(' & ') : winner.name)].length)) : 8);

  // Count the winning score up from zero.
  let shown = $state(0);
  $effect(() => {
    const target = winner?.score ?? 0;
    const t0 = performance.now() + 900;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 1400));
      shown = Math.round(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  // A few waves of confetti in the winner's colour.
  $effect(() => {
    const color = winner?.color ?? '#ffc21a';
    const ts = [700, 2200, 4200, 7000].map((ms) => setTimeout(() => onconfetti?.(color), ms));
    return () => ts.forEach(clearTimeout);
  });
</script>

<div class="winner">
  <div class="rays"></div>
  <div class="spot a"></div>
  <div class="spot b"></div>

  {#if winner}
    <section class="hero">
      <div class="congrats display">
        {#each [...(tied.length > 1 ? "IT'S A TIE!" : 'CONGRATS')] as ch, i}
          <span style:--d="{i * 60}ms">{ch === ' ' ? ' ' : ch}</span>
        {/each}
      </div>
      <div class="crown" aria-hidden="true">👑</div>
      <div class="name" style:font-size="min({nameSize}vw, {nameSize * 0.9}vh, 8rem)">
        {#each [...(tied.length > 1 ? tied.map((p) => p.name).join(' & ') : winner.name)] as ch, i}
          <span class="cap display" style:--d="{500 + i * 70}ms" style:background={KEY_COLORS[i % 6]}>{ch === ' ' ? ' ' : ch}</span>
        {/each}
      </div>
      <div class="cheer display" style:--c={winner.color}>{cheer}</div>
      <div class="score display"><b>{shown}</b> pts</div>
    </section>

    <section class="mid">
      <div class="podium">
        {#each podium as p, i (p.id)}
          <div class="step s{i + 1}" style:--c={p.color} style:--i={i}>
            <div class="who display">{p.name}</div>
            <div class="block display">
              <span class="medal">{['🥇', '🥈', '🥉'][i]}</span>
              <span class="pts">{p.score}</span>
            </div>
          </div>
        {/each}
      </div>

      {#if awards.length}
        <ul class="awards">
          {#each awards as a, i (a.title)}
            {@const p = byId(a.playerId)}
            {#if p}
              <li style:--c={p.color} style:--i={i}>
                <span class="a-icon">{a.icon}</span>
                <span class="a-body">
                  <span class="a-title display">{a.title}</span>
                  <span class="a-who"><b>{p.name}</b> · {a.detail}</span>
                </span>
              </li>
            {/if}
          {/each}
        </ul>
      {/if}
    </section>

    {#if rest.length}
      <ol class="rest" start="4">
        {#each rest as p, i (p.id)}
          <li style:--c={p.color}>#{i + 4} {p.name} <b>{p.score}</b></li>
        {/each}
      </ol>
    {/if}
  {/if}

  <footer>
    <form class="say" onsubmit={submitSay}>
      <input class="field" bind:value={say} maxlength="40" autocomplete="off" placeholder="Congrats, roast, cope…" />
      <button class="key pink">Send</button>
    </form>
    <div class="reacts">
      {#each REACTS as e}
        <button type="button" class="react" onclick={() => onemoji?.(e)}>{e}</button>
      {/each}
    </div>
    {#if isHost}
      <button class="key green again" disabled={!canRestart} onclick={() => onrestart?.()}>
        {canRestart ? 'Run it back 🦖' : 'Need 2 players'}
      </button>
    {:else}
      <p class="wait pixel">waiting for the host to run it back…</p>
    {/if}
  </footer>
</div>

<style>
  .winner {
    position: fixed;
    inset: 0;
    z-index: 45;
    overflow: hidden auto;
    background: #1a0f2e;
    color: white;
    display: grid;
    grid-template-rows: auto 1fr auto auto;
    justify-items: center;
    align-items: start;
    gap: min(1.2rem, 2vh);
    padding: 3vh 2rem 2vh;
    animation: wipe 600ms cubic-bezier(0.5, 0, 0.3, 1) both;
  }
  @keyframes wipe {
    from { clip-path: circle(0% at 50% 50%); }
    to { clip-path: circle(150% at 50% 50%); }
  }
  .rays {
    position: fixed;
    left: 50%;
    top: 22vh;
    width: 220vmax;
    height: 220vmax;
    margin: -110vmax 0 0 -110vmax;
    background: repeating-conic-gradient(rgba(255, 194, 26, 0.16) 0 8deg, transparent 8deg 16deg);
    animation: spin 30s linear infinite;
    pointer-events: none;
  }
  @keyframes spin {
    to { rotate: 360deg; }
  }
  .spot {
    position: fixed;
    left: 20vw;
    top: 10vh;
    width: 60vmax;
    height: 60vmax;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 214, 90, 0.35) 0 25%, rgba(255, 79, 163, 0) 60%);
    mix-blend-mode: screen;
    pointer-events: none;
  }
  .spot.a { animation: sweep-a 5s ease-in-out infinite alternate; }
  .spot.b { animation: sweep-b 4.3s ease-in-out infinite alternate; }
  @keyframes sweep-a {
    from { translate: -60vw -20vh; }
    to { translate: 20vw 0; }
  }
  @keyframes sweep-b {
    from { translate: 50vw 10vh; }
    to { translate: -20vw -25vh; }
  }
  section, footer, .rest {
    position: relative;
    z-index: 1;
  }

  /* ---------------------------------------------------------------- hero */
  .hero {
    display: grid;
    justify-items: center;
    gap: 0.2rem;
  }
  .congrats {
    font-size: min(5vw, 2.6rem);
    color: var(--yellow);
    letter-spacing: 0.15em;
  }
  .congrats span {
    display: inline-block;
    animation: hop 500ms cubic-bezier(0.2, 1.6, 0.4, 1) var(--d) both;
  }
  @keyframes hop {
    from { transform: translateY(-1em) scale(0); }
  }
  .crown {
    font-size: min(12vw, 5.5rem, 9vh);
    line-height: 1;
    margin-bottom: -0.25em;
    z-index: 2;
    animation:
      crown-drop 900ms cubic-bezier(0.2, 1.5, 0.4, 1) 1.3s both,
      bob 1.6s ease-in-out 2.2s infinite alternate;
  }
  @keyframes crown-drop {
    0% { transform: translateY(-80vh) rotate(-40deg); }
    100% { transform: rotate(-8deg); }
  }
  @keyframes bob {
    from { transform: rotate(-8deg) translateY(0); }
    to { transform: rotate(6deg) translateY(-0.08em); }
  }
  .name {
    display: flex;
    flex-wrap: nowrap;
    gap: 0.08em;
    max-width: 96vw;
  }
  .cap {
    display: grid;
    place-items: center;
    min-width: 0.75em;
    height: 1.15em;
    padding: 0 0.08em;
    line-height: 1;
    color: var(--ink);
    border: 0.06em solid var(--ink);
    border-radius: 0.16em;
    box-shadow: 0 0.09em 0 var(--ink), 0 0.18em 0 rgba(0, 0, 0, 0.35);
    animation:
      cap-drop 650ms cubic-bezier(0.2, 1.6, 0.4, 1) var(--d) both,
      cap-bounce 1.2s ease-in-out calc(var(--d) + 1.5s) infinite;
  }
  .cap:nth-child(2n) { rotate: 4deg; }
  .cap:nth-child(2n + 1) { rotate: -3deg; }
  @keyframes cap-drop {
    0% { transform: translateY(-110vh) rotate(-30deg); }
    100% { transform: none; }
  }
  @keyframes cap-bounce {
    0%, 70%, 100% { transform: none; }
    80% { transform: translateY(-0.12em); }
  }
  .cheer {
    margin-top: 0.6rem;
    font-size: min(4.5vw, 1.8rem);
    background: var(--c);
    color: var(--ink);
    border: 4px solid var(--ink);
    border-radius: 12px;
    box-shadow: 6px 6px 0 var(--yellow);
    padding: 0.1em 0.7em;
    rotate: -3deg;
    animation: stamp 500ms cubic-bezier(0.2, 1.8, 0.4, 1) 1.9s both;
  }
  @keyframes stamp {
    0% { scale: 3; opacity: 0; }
    100% { scale: 1; opacity: 1; }
  }
  .score {
    font-size: min(5vw, 2rem);
    color: var(--yellow);
    animation: stamp 400ms ease-out 900ms both;
  }
  .score b {
    font-size: 1.6em;
    color: white;
    -webkit-text-stroke: 0.04em var(--ink);
    paint-order: stroke fill;
    text-shadow: 0.06em 0.06em 0 var(--pink);
    font-variant-numeric: tabular-nums;
  }

  /* ---------------------------------------------------------------- podium + awards */
  .mid {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: center;
    gap: 1.5rem 3rem;
    width: 100%;
  }
  .podium {
    display: flex;
    align-items: flex-end;
    gap: 0.6rem;
  }
  .step {
    display: grid;
    gap: 0.4rem;
    width: 8.5rem;
    text-align: center;
    animation: rise-up 700ms cubic-bezier(0.2, 1.3, 0.4, 1) calc(2.3s + (2 - var(--i)) * 250ms) both;
  }
  @keyframes rise-up {
    from { transform: translateY(60vh); }
  }
  .s1 { order: 2; }
  .s2 { order: 1; }
  .s3 { order: 3; }
  .who {
    font-size: 1.05rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .block {
    background: var(--c);
    color: var(--ink);
    border: 4px solid var(--ink);
    border-bottom: none;
    border-radius: 12px 12px 0 0;
    box-shadow: inset 0 -0.6rem 0 rgba(0, 0, 0, 0.15), 6px 0 0 var(--ink);
    display: grid;
    place-content: center;
    gap: 0.1rem;
  }
  .medal { font-size: 2rem; }
  .pts {
    font-size: 1.3rem;
    background: var(--ink);
    color: white;
    border-radius: 6px;
    padding: 0 0.4em;
  }
  .s1 .block { height: min(9.5rem, 17vh); }
  .s1 .medal { font-size: 2.8rem; }
  .s2 .block { height: min(6.5rem, 12vh); }
  .s3 .block { height: min(4.8rem, 9vh); }

  .awards {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 0.6rem;
    max-width: 34rem;
    flex: 1 1 22rem;
  }
  .awards li {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    background: var(--paper);
    color: var(--ink);
    border: 3px solid var(--ink);
    border-left: 12px solid var(--c);
    border-radius: 10px;
    box-shadow: 4px 4px 0 var(--yellow);
    padding: 0.4rem 0.7rem 0.4rem 0.5rem;
    rotate: calc((var(--i) - 2) * 0.8deg);
    animation: card-in 480ms cubic-bezier(0.2, 1.6, 0.4, 1) calc(3.2s + var(--i) * 180ms) both;
  }
  @keyframes card-in {
    from { transform: scale(0) rotate(-25deg); }
  }
  .a-icon { font-size: 1.8rem; }
  .a-body {
    display: grid;
    line-height: 1.15;
    min-width: 0;
  }
  .a-title { font-size: 1rem; }
  .a-who {
    font-size: 0.8rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rest {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.4rem;
    animation: card-in 400ms ease-out 3s both;
  }
  .rest li {
    background: rgba(255, 255, 255, 0.1);
    border: 2px solid var(--c);
    border-radius: 999px;
    padding: 0.15rem 0.7rem;
    font-weight: 700;
    font-size: 0.9rem;
  }
  .rest b { color: var(--yellow); }

  /* ---------------------------------------------------------------- footer */
  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 1rem;
    animation: card-in 400ms ease-out 2.8s both;
  }
  .reacts {
    display: flex;
    gap: 0.3rem;
    background: rgba(255, 255, 255, 0.1);
    border: 2px solid rgba(255, 255, 255, 0.3);
    border-radius: 999px;
    padding: 0.25rem 0.5rem;
  }
  .react {
    font-size: 1.6rem;
    background: none;
    border: none;
    cursor: pointer;
    transition: transform 120ms;
  }
  .react:hover { transform: scale(1.3) rotate(-8deg); }
  .react:active { transform: scale(0.9); }
  .say {
    display: flex;
    gap: 0.4rem;
  }
  .say input {
    width: min(18rem, 60vw);
  }
  .again { font-size: 1.3rem; }
  .wait {
    color: var(--yellow);
    font-size: 0.85rem;
  }
</style>
