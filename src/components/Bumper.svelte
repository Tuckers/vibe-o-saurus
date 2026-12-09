<script lang="ts">
  import { INTERLUDE_MS, type InterludeKind, type PlayerInfo, type RoundRecap } from '../../shared/protocol';

  // Full-screen TV-style bumpers between rounds. Sits under the chaos layer so cursors and emoji
  // keep flying over it.
  let {
    kind,
    round,
    rounds,
    players,
    recap = null,
  }: { kind: InterludeKind; round: number; rounds: number; players: PlayerInfo[]; recap?: RoundRecap | null } = $props();

  const byId = (id: string | null) => (id ? players.find((p) => p.id === id) : undefined);
  // Callouts for the round that just ended: who's on top, who scored most, who climbed.
  const callouts = $derived.by(() => {
    if (!recap) return [];
    const out: { icon: string; label: string; p: PlayerInfo; detail: string }[] = [];
    const lead = byId(recap.leaderId);
    if (lead) out.push({ icon: '👑', label: 'In the lead', p: lead, detail: `${lead.score} pts` });
    const mvp = byId(recap.mvpId);
    if (mvp && recap.mvpPts > 0) out.push({ icon: '🔥', label: `Round ${recap.round} MVP`, p: mvp, detail: `+${recap.mvpPts} this round` });
    const climb = byId(recap.climberId);
    if (climb && recap.climbBy > 0)
      out.push({ icon: '📈', label: 'Biggest climber', p: climb, detail: `up ${recap.climbBy} spot${recap.climbBy === 1 ? '' : 's'}` });
    return out;
  });

  const dur = $derived(INTERLUDE_MS[kind]);
  const ranked = $derived([...players].filter((p) => p.connected || p.score).sort((a, b) => b.score - a.score));
  const leader = $derived(ranked[0]?.score ? ranked[0] : null);

  const BAND_COLORS = ['#ff4fa3', '#ffc21a', '#1fbf5f', '#2f5bff', '#ff6b1a', '#8a4dff', '#a9d4ff', '#ff4fa3'];
  const KEY_COLORS = ['#ff4fa3', '#ffc21a', '#1fbf5f', '#2f5bff', '#ff6b1a', '#8a4dff'];
  const tickerText = $derived(
    `★ ${rounds} ROUND${rounds === 1 ? '' : 'S'} ★ ${players.filter((p) => p.connected).length} PLAYERS ★ ZERO MERCY ★ DRAW BADLY ★ GUESS LOUDLY `,
  );
  const winnerLine = 'AND THE WINNER IS';
</script>

<div class="bumper k-{kind}" style:--dur="{dur}ms" aria-live="polite">
  {#if kind === 'start'}
    <div class="bands">
      {#each BAND_COLORS as c, i}
        <div class="band" style:background={c} style:--i={i} class:rev={i % 2}></div>
      {/each}
    </div>
    <div class="rays"></div>
    <div class="center">
      {#each ['GAME', 'ON!'] as word, w}
        <div class="row">
          {#each [...word] as ch, i}
            <span class="cap display" style:--d="{600 + w * 380 + i * 90}ms" style:background={KEY_COLORS[(w * 4 + i) % 6]}>{ch}</span>
          {/each}
        </div>
      {/each}
    </div>
    <div class="ticker pixel">
      <div class="track">{tickerText.repeat(4)}</div>
    </div>
  {:else if kind === 'round'}
    <div class="iris"><div class="rays blue"></div></div>
    <div class="sign-wrap">
      <div class="chain l"></div>
      <div class="chain r"></div>
      <div class="sign">
        <div class="label display">ROUND</div>
        <div class="num display">{round}</div>
        <div class="of pixel">of {rounds}</div>
      </div>
    </div>
    {@render calloutList()}
    <ol class="standings">
      {#each ranked.slice(0, 3) as p, i (p.id)}
        <li style:--i={i} style:--c={p.color}>
          <span class="pos display">#{i + 1}</span>
          <span class="nm">{p.name}</span>
          <span class="pts display">{p.score}</span>
        </li>
      {/each}
    </ol>
  {:else if kind === 'final'}
    <div class="alarm"></div>
    <div class="tape top"><div class="tape-track display">{'FINAL ROUND ⚠ '.repeat(12)}</div></div>
    <div class="tape bottom"><div class="tape-track rev display">{'NO TAKEBACKS ⚠ '.repeat(12)}</div></div>
    <div class="center">
      <div class="glitch display" data-text="FINAL">FINAL</div>
      <div class="glitch display two" data-text="ROUND">ROUND</div>
      <div class="sticker display">last chance to catch up</div>
      {#if leader}
        <div class="target display" style:--c={leader.color}>🎯 everyone get <b>{leader.name}</b></div>
      {/if}
      {@render calloutList(true)}
    </div>
  {:else}
    <div class="spot a"></div>
    <div class="spot b"></div>
    <div class="center">
      <div class="drum display">
        {#each [...winnerLine] as ch, i}
          <span style:--d="{200 + i * 70}ms">{ch === ' ' ? ' ' : ch}</span>
        {/each}
      </div>
      <div class="dots display"><span>.</span><span>.</span><span>.</span></div>
    </div>
    <div class="flash"></div>
  {/if}
</div>

{#snippet calloutList(compact = false)}
  {#if callouts.length}
    <ul class="callouts" class:compact>
      {#each callouts as c, i (c.label)}
        <li style:--c={c.p.color} style:--i={i}>
          <span class="c-icon">{c.icon}</span>
          <span class="c-body">
            <span class="c-label pixel">{c.label}</span>
            <span class="c-name display">{c.p.name}</span>
            <span class="c-detail">{c.detail}</span>
          </span>
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

<style>
  /* ---------------------------------------------------------------- recap callouts */
  .callouts {
    position: absolute;
    right: 4vw;
    bottom: 6vh;
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.8rem;
    z-index: 4;
  }
  .callouts li {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    background: var(--c);
    color: var(--ink);
    border: 4px solid var(--ink);
    border-radius: 14px;
    box-shadow: 7px 7px 0 var(--ink);
    padding: 0.4rem 1.1rem 0.45rem 0.6rem;
    min-width: 15rem;
    rotate: calc(2deg - var(--i) * 2deg);
    animation: callout-in 560ms cubic-bezier(0.2, 1.6, 0.4, 1) calc(1.7s + var(--i) * 380ms) both;
  }
  .callouts li:first-child .c-icon {
    animation: crown-wiggle 0.6s ease-in-out 2.4s infinite alternate;
  }
  @keyframes callout-in {
    0% { transform: translateX(70vw) rotate(25deg) scale(0.6); }
    100% { transform: none; }
  }
  @keyframes crown-wiggle {
    from { rotate: -12deg; scale: 1; }
    to { rotate: 12deg; scale: 1.15; }
  }
  .c-icon {
    font-size: 2.6rem;
    line-height: 1;
    display: inline-block;
  }
  .c-body {
    display: grid;
    line-height: 1.05;
  }
  .c-label {
    font-size: 0.7rem;
    background: var(--ink);
    color: var(--yellow);
    border-radius: 4px;
    padding: 0.15em 0.4em;
    justify-self: start;
  }
  .c-name {
    font-size: 1.9rem;
    max-width: 14rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    -webkit-text-stroke: 1.5px var(--ink);
    color: var(--paper);
    paint-order: stroke fill;
    text-shadow: 3px 3px 0 var(--ink);
  }
  .c-detail {
    font-weight: 700;
    font-size: 0.95rem;
  }
  .callouts.compact {
    position: static;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.6rem;
    margin-top: 0.4rem;
  }
  .callouts.compact li {
    min-width: 12rem;
    padding: 0.25rem 0.8rem 0.3rem 0.5rem;
    animation-delay: calc(2.6s + var(--i) * 300ms);
  }
  .callouts.compact .c-name { font-size: 1.3rem; }
  .callouts.compact .c-icon { font-size: 1.8rem; }

  .bumper {
    position: fixed;
    inset: 0;
    z-index: 45;
    overflow: hidden;
    display: grid;
    place-items: center;
    pointer-events: none;
    animation: out 450ms ease-in calc(var(--dur) - 450ms) forwards;
  }
  @keyframes out {
    0% { clip-path: circle(150% at 50% 50%); }
    100% { clip-path: circle(0% at 50% 50%); }
  }
  .center {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 1rem;
    z-index: 2;
  }

  /* ---------------------------------------------------------------- shared: sunburst rays */
  .rays {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 220vmax;
    height: 220vmax;
    margin: -110vmax 0 0 -110vmax;
    background: repeating-conic-gradient(#ffc21a 0 9deg, #ff6b1a 9deg 18deg);
    animation:
      rays-in 600ms cubic-bezier(0.2, 1.3, 0.4, 1) 380ms both,
      spin 14s linear infinite;
  }
  .rays.blue {
    background: repeating-conic-gradient(#2f5bff 0 9deg, #a9d4ff 9deg 18deg);
    animation: spin 18s linear infinite reverse;
  }
  @keyframes rays-in {
    0% { scale: 0; }
    100% { scale: 1; }
  }
  @keyframes spin {
    to { rotate: 360deg; }
  }

  /* ---------------------------------------------------------------- START: band wipe + keycaps + ticker */
  .bands {
    position: absolute;
    inset: -40%;
    display: flex;
    flex-direction: column;
    rotate: -14deg;
    z-index: 1;
    animation: bands-away 400ms ease-in 900ms forwards;
  }
  .band {
    flex: 1;
    border-block: 4px solid var(--ink);
    animation: band-in 420ms cubic-bezier(0.3, 1.2, 0.5, 1) calc(var(--i) * 55ms) both;
  }
  .band.rev {
    animation-name: band-in-rev;
  }
  @keyframes band-in {
    from { translate: -110% 0; }
    to { translate: 0 0; }
  }
  @keyframes band-in-rev {
    from { translate: 110% 0; }
    to { translate: 0 0; }
  }
  @keyframes bands-away {
    to { scale: 1 0; opacity: 0.4; }
  }
  .k-start .row {
    display: flex;
    gap: 0.12em;
    font-size: min(15vw, 11rem);
  }
  .cap {
    display: grid;
    place-items: center;
    width: 1.05em;
    height: 1.15em;
    line-height: 1;
    border: 0.06em solid var(--ink);
    border-radius: 0.16em;
    box-shadow: 0 0.09em 0 var(--ink);
    color: var(--ink);
    animation: cap-drop 650ms cubic-bezier(0.2, 1.6, 0.4, 1) var(--d) both;
  }
  .cap:nth-child(2n) { rotate: 4deg; }
  .cap:nth-child(2n + 1) { rotate: -3deg; }
  @keyframes cap-drop {
    0% { transform: translateY(-120vh) rotate(-30deg); }
    100% { transform: none; }
  }
  .ticker {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 7vh;
    background: var(--ink);
    color: var(--yellow);
    border-block: 4px solid var(--yellow);
    font-size: 1.6rem;
    padding: 0.5rem 0;
    white-space: nowrap;
    z-index: 3;
    rotate: -2deg;
    animation: rise 500ms cubic-bezier(0.2, 1.4, 0.4, 1) 1.5s both;
  }
  .track {
    display: inline-block;
    animation: marquee 7s linear infinite;
  }
  @keyframes marquee {
    to { translate: -50% 0; }
  }
  @keyframes rise {
    from { transform: translateY(30vh); }
    to { transform: none; }
  }

  /* ---------------------------------------------------------------- ROUND: iris + hanging sign + standings */
  .iris {
    position: absolute;
    inset: 0;
    animation: iris 550ms cubic-bezier(0.5, 0, 0.3, 1) both;
  }
  @keyframes iris {
    from { clip-path: circle(0% at 50% 50%); }
    to { clip-path: circle(150% at 50% 50%); }
  }
  .sign-wrap {
    position: absolute;
    top: 0;
    left: 50%;
    width: min(70vw, 34rem);
    translate: -50% 0;
    padding-top: 7vh;
    transform-origin: 50% 0;
    z-index: 2;
    animation: drop-swing 1.9s cubic-bezier(0.25, 0.9, 0.4, 1) 250ms both;
  }
  @keyframes drop-swing {
    0% { transform: translateY(-110vh) rotate(0); }
    30% { transform: translateY(0) rotate(7deg); }
    45% { transform: translateY(-1.5vh) rotate(-5deg); }
    60% { transform: rotate(3.5deg); }
    75% { transform: rotate(-2deg); }
    88% { transform: rotate(1deg); }
    100% { transform: rotate(0); }
  }
  .chain {
    position: absolute;
    top: -2vh;
    height: 9.5vh;
    width: 12px;
    background: repeating-linear-gradient(var(--ink) 0 14px, transparent 14px 20px);
    border-inline: 3px solid var(--ink);
  }
  .chain.l { left: 18%; }
  .chain.r { right: 18%; }
  .sign {
    position: relative;
    background: var(--paper);
    border: 7px solid var(--ink);
    border-radius: 26px;
    box-shadow: 14px 14px 0 var(--ink);
    text-align: center;
    padding: 1.2rem 1rem 1.4rem;
    display: grid;
    justify-items: center;
  }
  .sign .label {
    font-size: min(10vw, 5.5rem, 9vh);
    line-height: 1;
    letter-spacing: 0.06em;
  }
  .sign .num {
    font-size: min(30vw, 15rem, 26vh);
    line-height: 0.95;
    color: var(--pink);
    -webkit-text-stroke: 0.035em var(--ink);
    paint-order: stroke fill;
    text-shadow: 0.05em 0.05em 0 var(--ink);
    animation: stamp 500ms cubic-bezier(0.2, 1.8, 0.4, 1) 1.05s both;
  }
  @keyframes stamp {
    0% { scale: 3; opacity: 0; rotate: -20deg; }
    100% { scale: 1; opacity: 1; rotate: -4deg; }
  }
  .sign .of {
    font-size: 1.3rem;
    background: var(--ink);
    color: var(--yellow);
    padding: 0.15em 0.6em;
    border-radius: 6px;
  }
  .standings {
    position: absolute;
    left: 4vw;
    bottom: 6vh;
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.6rem;
    z-index: 3;
  }
  .standings li {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    background: var(--paper);
    border: 4px solid var(--ink);
    border-left: 18px solid var(--c);
    border-radius: 10px;
    box-shadow: 6px 6px 0 var(--ink);
    padding: 0.35rem 1rem 0.35rem 0.6rem;
    font-weight: 700;
    font-size: 1.4rem;
    rotate: -2deg;
    animation: slide-in 480ms cubic-bezier(0.2, 1.4, 0.4, 1) calc(1.5s + var(--i) * 160ms) both;
  }
  @keyframes slide-in {
    from { transform: translateX(-80vw); }
    to { transform: none; }
  }
  .standings .pos { color: var(--pink); }
  .standings .nm { min-width: 7rem; }
  .standings .pts {
    background: var(--ink);
    color: var(--green);
    border-radius: 6px;
    padding: 0 0.4em;
  }

  /* ---------------------------------------------------------------- FINAL: alarm + caution tape + glitch */
  .alarm {
    position: absolute;
    inset: 0;
    background: #111;
    animation: alarm 1.2s steps(1) infinite;
  }
  @keyframes alarm {
    0% { background: #111; }
    15% { background: #e8253a; }
    30% { background: #111; }
    45% { background: #e8253a; }
    60% { background: #111; }
  }
  .tape {
    position: absolute;
    left: -10%;
    right: -10%;
    height: 4.2rem;
    background: repeating-linear-gradient(-45deg, var(--yellow) 0 28px, var(--ink) 28px 56px);
    border-block: 5px solid var(--ink);
    overflow: hidden;
    display: flex;
    align-items: center;
    z-index: 3;
  }
  .tape.top {
    top: 9vh;
    rotate: -4deg;
    animation: tape-l 500ms cubic-bezier(0.2, 1.2, 0.4, 1) 150ms both;
  }
  .tape.bottom {
    bottom: 9vh;
    rotate: 3deg;
    animation: tape-r 500ms cubic-bezier(0.2, 1.2, 0.4, 1) 300ms both;
  }
  @keyframes tape-l {
    from { translate: -120% 0; }
  }
  @keyframes tape-r {
    from { translate: 120% 0; }
  }
  .tape-track {
    white-space: nowrap;
    font-size: 1.9rem;
    color: var(--paper);
    -webkit-text-stroke: 2px var(--ink);
    paint-order: stroke fill;
    animation: marquee 9s linear infinite;
  }
  .tape-track.rev {
    animation-direction: reverse;
  }
  .glitch {
    position: relative;
    font-size: min(20vw, 13rem, 19vh);
    line-height: 0.9;
    color: var(--paper);
    -webkit-text-stroke: 0.03em var(--ink);
    paint-order: stroke fill;
    animation:
      slam-in 500ms cubic-bezier(0.2, 1.6, 0.4, 1) 500ms both,
      jitter 180ms steps(2) 1s infinite;
  }
  .glitch.two {
    color: var(--yellow);
    animation-delay: 800ms, 1.1s;
  }
  .glitch::before,
  .glitch::after {
    content: attr(data-text);
    position: absolute;
    inset: 0;
    -webkit-text-stroke: 0;
    mix-blend-mode: screen;
    opacity: 0.8;
  }
  .glitch::before {
    color: #00e5ff;
    animation: split-a 260ms steps(2) infinite;
  }
  .glitch::after {
    color: #ff2d6f;
    animation: split-b 220ms steps(2) infinite;
  }
  @keyframes split-a {
    0% { translate: -0.04em 0.01em; clip-path: inset(0 0 55% 0); }
    100% { translate: 0.03em -0.02em; clip-path: inset(40% 0 10% 0); }
  }
  @keyframes split-b {
    0% { translate: 0.04em -0.01em; clip-path: inset(55% 0 0 0); }
    100% { translate: -0.03em 0.02em; clip-path: inset(10% 0 45% 0); }
  }
  @keyframes jitter {
    0% { translate: 0 0; }
    50% { translate: 3px -2px; }
  }
  @keyframes slam-in {
    0% { transform: scale(4) rotate(-10deg); opacity: 0; }
    100% { transform: scale(1) rotate(-3deg); opacity: 1; }
  }
  .sticker {
    font-size: min(5vw, 2.2rem);
    background: var(--pink);
    border: 4px solid var(--ink);
    border-radius: 12px;
    box-shadow: 6px 6px 0 var(--ink);
    padding: 0.15em 0.6em;
    rotate: 5deg;
    text-transform: uppercase;
    animation: pop-sticker 450ms cubic-bezier(0.2, 1.8, 0.4, 1) 1.5s both;
  }
  .target {
    font-size: min(4vw, 1.7rem);
    color: white;
    rotate: -3deg;
    text-transform: uppercase;
    animation: pop-sticker 450ms cubic-bezier(0.2, 1.8, 0.4, 1) 2.2s both;
  }
  .target b {
    background: var(--c);
    color: var(--ink);
    border: 3px solid white;
    border-radius: 8px;
    padding: 0 0.3em;
  }
  @keyframes pop-sticker {
    0% { scale: 0; }
    100% { scale: 1; }
  }

  /* ---------------------------------------------------------------- END: spotlights + drumroll */
  .k-end {
    background: #1a0f2e;
  }
  .spot {
    position: absolute;
    width: 70vmax;
    height: 70vmax;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 214, 90, 0.7) 0 28%, rgba(255, 79, 163, 0.25) 45%, rgba(255, 79, 163, 0) 62%);
    mix-blend-mode: screen;
  }
  .spot.a {
    animation: sweep-a 2.4s ease-in-out infinite alternate;
  }
  .spot.b {
    animation: sweep-b 2.1s ease-in-out infinite alternate;
  }
  @keyframes sweep-a {
    from { translate: -70vw -30vh; }
    to { translate: 30vw 10vh; }
  }
  @keyframes sweep-b {
    from { translate: 60vw 20vh; }
    to { translate: -30vw -20vh; }
  }
  .drum {
    font-size: min(8.5vw, 6rem);
    color: var(--paper);
    -webkit-text-stroke: 0.04em var(--ink);
    paint-order: stroke fill;
    text-shadow: 0.06em 0.06em 0 var(--pink);
    white-space: nowrap;
    animation: rumble 90ms steps(2) 1.6s infinite;
  }
  .drum span {
    display: inline-block;
    animation: letter-drop 420ms cubic-bezier(0.2, 1.6, 0.4, 1) var(--d) both;
  }
  @keyframes letter-drop {
    0% { transform: translateY(-60vh) rotate(25deg); opacity: 0; }
    100% { transform: none; opacity: 1; }
  }
  @keyframes rumble {
    0% { translate: -3px 2px; }
    50% { translate: 3px -2px; }
  }
  .dots {
    font-size: min(14vw, 9rem);
    color: var(--yellow);
    line-height: 0.6;
  }
  .dots span {
    display: inline-block;
    animation: blink 0.6s ease-in-out infinite;
  }
  .dots span:nth-child(2) { animation-delay: 0.2s; }
  .dots span:nth-child(3) { animation-delay: 0.4s; }
  @keyframes blink {
    0%, 100% { translate: 0 0; opacity: 0.3; }
    50% { translate: 0 -0.15em; opacity: 1; }
  }
  .flash {
    position: absolute;
    inset: 0;
    background: white;
    opacity: 0;
    z-index: 5;
    animation: flash 450ms ease-out calc(var(--dur) - 650ms) both;
  }
  @keyframes flash {
    0% { opacity: 0; }
    30% { opacity: 1; }
    100% { opacity: 1; }
  }
  .k-end {
    animation: none;
  }
</style>
