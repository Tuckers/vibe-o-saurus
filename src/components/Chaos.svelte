<script lang="ts">
  import { CANVAS_H, CANVAS_W } from '../../shared/protocol';
  import type { Game } from '../lib/game.svelte';
  import { POWERS } from '../../shared/powerups';

  // Everything loud: cursors, splattered wrong guesses, emoji bursts, confetti, banners, hint slams,
  // and the end-of-turn countdown.
  let {
    game,
    stage,
    secondsLeft,
    urgent,
    redacted = false,
    tiny = false,
  }: {
    game: Game;
    stage: DOMRect | null;
    secondsLeft: number | null;
    urgent: boolean;
    /** Redacted power-up: other people's guesses become black bars */
    redacted?: boolean;
    /** Small Text power-up: other people's guesses shrink to ant size */
    tiny?: boolean;
  } = $props();

  const cursors = $derived(
    Object.values(game.cursors)
      .map((c) => ({ c, p: game.player(c.id) }))
      .filter((x) => x.p && x.p.connected),
  );

  function pos(x: number, y: number) {
    if (!stage) return { left: 0, top: 0 };
    return { left: stage.left + (x / CANVAS_W) * stage.width, top: stage.top + (y / CANVAS_H) * stage.height };
  }

  const COUNT_COLORS = ['#ff4fa3', '#ffc21a', '#1fbf5f', '#2f5bff', '#ff6b1a'];
</script>

<div class="layer" aria-hidden="true">
  {#if urgent && secondsLeft !== null}
    {#key secondsLeft}
      <div class="vignette" style:--v={Math.min(1, (11 - secondsLeft) / 10)}></div>
    {/key}
  {/if}

  {#each game.floaters as f (f.key)}
    {@const theirs = f.by !== game.you}
    {@const hide = redacted && theirs}
    <div
      class="floater a-{f.anim}"
      class:redact={hide}
      style:left="{f.x * 100}%"
      style:top="{f.y * 100}%"
      style:--r="{f.r}deg"
      style:--c={f.color}
      style:--fx="{f.fx}vw"
      style:--fy="{f.fy}vh"
      class:ant={tiny && theirs}
      style:font-size="{f.size}rem"
      style:scale={f.k * (tiny && theirs ? 0.09 : 1)}
    >
      <div class="txt look-{hide ? 'redacted' : f.look}">
        {#each [...f.text] as ch, i}
          <span class="ch" style:--i={i}>{ch === ' ' ? ' ' : hide ? '█' : ch}</span>
        {/each}
      </div>
      <span class="who pixel">{hide ? 'CLASSIFIED' : f.name}</span>
    </div>
  {/each}

  {#each game.bursts as b (b.key)}
    {#if b.e}
      {@const style = b.style ?? 'pop'}
      {@const at =
        style === 'rain'
          ? pos(0, 0)
          : style === 'bounce'
            ? pos(b.x, 0)
            : style === 'rise' || style === 'stream'
              ? pos(b.x, CANVAS_H)
              : pos(b.x, b.y)}
      <div
        class="burst s-{style}"
        style:left="{at.left}px"
        style:top="{at.top}px"
        style:--h="{stage?.height ?? 600}px"
        style:--w="{stage?.width ?? 800}px"
      >
        {#each b.parts as p, i (i)}
          <span
            class="emo"
            style:--dx="{p.dx}px"
            style:--dy="{p.dy}px"
            style:--rot="{p.r}deg"
            style:--s={p.s}
            style:--sw="{p.sw ?? 0}px"
            style:--fx={p.fx ?? 0}
            style:animation-delay="{p.d}ms"
            >{b.e}{#if i === 0 && b.name && style !== 'pop' && style !== 'rain' && style !== 'zoom'}<small
                class="emo-who pixel"
                style:background={b.color}>{b.name}</small
              >{/if}</span
          >
        {/each}
      </div>
    {:else}
      <div class="burst" style:left="{b.x * 100}%" style:top="{b.y * 100}%">
        {#each b.parts as p, i (i)}
          <span
            class="conf"
            style:--dx="{p.dx}vw"
            style:--dy="{p.dy}vh"
            style:--rot="{p.r}deg"
            style:--s={p.s}
            style:background={p.c}
            style:animation-delay="{p.d}ms"
          ></span>
        {/each}
      </div>
    {/if}
  {/each}

  {#each cursors as { c, p } (c.id)}
    {@const at = pos(c.x, c.y)}
    <div class="cursor" style:transform="translate({at.left}px, {at.top}px)">
      <svg width="28" height="32" viewBox="0 0 28 32">
        <path d="M3 2 L3 26 L9.5 20 L14 30 L18.5 28 L14 18.5 L23 18.5 Z" fill={p!.color} stroke="#111" stroke-width="2.5" stroke-linejoin="round" />
      </svg>
      <span class="tag" style:background={p!.color}>{p!.name}</span>
    </div>
  {/each}

  {#if game.hintFlash}
    {#key game.hintFlash.key}
      <div class="hint">
        <div class="hint-label display">{game.hintFlash.secret ? 'SECRET HINT 🤫' : 'HINT!'}</div>
        <div class="hint-cap display">{game.hintFlash.letter}</div>
      </div>
    {/key}
  {/if}

  {#if urgent && secondsLeft !== null && secondsLeft <= 5 && secondsLeft > 0}
    {#key secondsLeft}
      <div class="count display" style:--c={COUNT_COLORS[secondsLeft % COUNT_COLORS.length]}>{secondsLeft}</div>
    {/key}
  {/if}

  {#each game.announcements.filter((a) => a.big) as a (a.key)}
    {@const def = POWERS[a.kind]}
    <div class="announce" style:--c={def.color}>
      <div class="a-icon">{def.icon}</div>
      <div class="a-title display">{a.title}</div>
      {#if a.line}<div class="a-line display">{a.line}</div>{/if}
    </div>
  {/each}

  <div class="feed">
    {#each game.announcements.filter((a) => !a.big) as a (a.key)}
      {@const def = POWERS[a.kind]}
      <div class="feed-item" style:--c={def.color}>
        <span class="f-icon">{def.icon}</span>
        <span class="f-text"><b>{a.title}</b>{#if a.line}<br />{a.line}{/if}</span>
      </div>
    {/each}
  </div>

  {#each game.banners as b (b.key)}
    <div class="banner" style:--c={b.color}>
      <div class="big display">{b.text}</div>
      <div class="sub display">{b.sub}</div>
    </div>
  {/each}

  {#if game.toast}
    {#key game.toast.key}
      <div class="toast display">{game.toast.text}</div>
    {/key}
  {/if}
</div>

<style>
  .layer {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 50;
    overflow: hidden;
  }

  /* ---------------------------------------------------------------- wrong-guess floaters */
  .floater {
    position: absolute;
    translate: -50% -50%;
    rotate: var(--r);
    display: grid;
    justify-items: center;
    animation-duration: 650ms, 450ms;
    animation-delay: 0ms, 4.5s;
    animation-fill-mode: both, forwards;
    animation-timing-function: cubic-bezier(0.2, 1.5, 0.4, 1), ease-in;
  }
  /* Small Text: other people's guesses become unreadable specks (with a little ant for flavor). */
  .floater.ant::after {
    content: '🐜';
    position: absolute;
    right: -0.6em;
    top: -0.6em;
    font-size: 4em;
  }
  .a-slam { animation-name: in-slam, out-pop; }
  .a-spin { animation-name: in-spin, out-pop; }
  .a-drop { animation-name: in-drop, out-pop; animation-timing-function: linear, ease-in; animation-duration: 800ms, 450ms; }
  .a-fly { animation-name: in-fly, out-pop; }
  .a-jelly { animation-name: in-jelly, out-pop; animation-timing-function: ease-out, ease-in; animation-duration: 800ms, 450ms; }
  .a-zoom { animation-name: in-zoom, out-pop; }

  @keyframes in-slam {
    0% { transform: scale(4); opacity: 0; filter: blur(8px); }
    55% { transform: scale(0.88); opacity: 1; filter: none; }
    100% { transform: scale(1); }
  }
  @keyframes in-spin {
    0% { transform: scale(0) rotate(-540deg); opacity: 0; }
    100% { transform: scale(1) rotate(0); opacity: 1; }
  }
  @keyframes in-drop {
    0% { transform: translateY(-80vh); opacity: 1; }
    45% { transform: translateY(0) scale(1.25, 0.7); }
    60% { transform: translateY(-9vh) scale(0.95, 1.08); }
    75% { transform: translateY(0) scale(1.1, 0.9); }
    87% { transform: translateY(-2vh); }
    100% { transform: translateY(0) scale(1); }
  }
  @keyframes in-fly {
    0% { transform: translate(var(--fx), var(--fy)) rotate(40deg) scale(0.6); opacity: 0; }
    100% { transform: none; opacity: 1; }
  }
  @keyframes in-jelly {
    0% { transform: scale(0); }
    30% { transform: scale(1.35, 0.65); }
    45% { transform: scale(0.75, 1.3); }
    60% { transform: scale(1.15, 0.88); }
    75% { transform: scale(0.95, 1.05); }
    100% { transform: scale(1); }
  }
  @keyframes in-zoom {
    0% { transform: scale(0.05); opacity: 0; letter-spacing: 1em; }
    50% { transform: scale(1.4); opacity: 1; }
    100% { transform: scale(1); letter-spacing: normal; }
  }
  @keyframes out-pop {
    0% { transform: scale(1); opacity: 1; }
    30% { transform: scale(1.15); opacity: 1; }
    100% { transform: scale(0.2) rotate(25deg); opacity: 0; filter: blur(4px); }
  }

  .txt {
    font-family: var(--display);
    line-height: 1;
    white-space: nowrap;
    text-transform: uppercase;
  }
  .ch {
    display: inline-block;
    animation:
      letter-pop 420ms cubic-bezier(0.2, 1.8, 0.4, 1) calc(var(--i) * 45ms) both,
      bob 1.1s ease-in-out calc(var(--i) * -0.12s) infinite;
  }
  @keyframes letter-pop {
    0% { scale: 0; }
    100% { scale: 1; }
  }
  @keyframes bob {
    0%, 100% { translate: 0 -0.06em; rotate: -4deg; }
    50% { translate: 0 0.06em; rotate: 4deg; }
  }
  .look-solid {
    color: var(--c);
    -webkit-text-stroke: 0.06em var(--ink);
    paint-order: stroke fill;
    text-shadow: 0.07em 0.07em 0 var(--ink);
  }
  .look-hollow {
    color: var(--paper);
    -webkit-text-stroke: 0.05em var(--ink);
    paint-order: stroke fill;
    text-shadow: 0.08em 0.08em 0 var(--c);
  }
  .look-shadow {
    color: var(--ink);
    text-shadow:
      0.03em 0.03em 0 var(--c),
      0.06em 0.06em 0 var(--c),
      0.09em 0.09em 0 var(--c),
      0.12em 0.12em 0 var(--c);
  }
  .look-sticker {
    background: var(--c);
    color: var(--ink);
    border: 0.06em solid var(--ink);
    border-radius: 0.18em;
    padding: 0.05em 0.25em 0.1em;
    box-shadow: 0.08em 0.08em 0 var(--ink);
    font-size: 0.8em;
  }
  .who {
    font-size: 0.75rem;
    background: var(--ink);
    color: white;
    padding: 0.1em 0.45em;
    border-radius: 4px;
    margin-top: 0.3em;
  }

  /* ---------------------------------------------------------------- emoji + confetti */
  .burst {
    position: absolute;
    width: 0;
    height: 0;
  }
  .emo {
    position: absolute;
    left: 0;
    top: 0;
    translate: -50% -50%;
    font-size: calc(2.2rem * var(--s));
    line-height: 1;
    animation: emo-fly 1.6s cubic-bezier(0.15, 0.9, 0.3, 1) both;
    filter: drop-shadow(3px 3px 0 rgba(0, 0, 0, 0.25));
  }
  @keyframes emo-fly {
    0% { transform: translate(0, 0) scale(0) rotate(0); opacity: 1; }
    18% { transform: translate(calc(var(--dx) * 0.4), calc(var(--dy) * 0.5)) scale(1.3) rotate(calc(var(--rot) * 0.3)); }
    70% { transform: translate(var(--dx), var(--dy)) scale(1) rotate(var(--rot)); opacity: 1; }
    100% { transform: translate(var(--dx), calc(var(--dy) + 120px)) scale(0.7) rotate(var(--rot)); opacity: 0; }
  }
  .emo-who {
    position: absolute;
    left: 50%;
    top: 100%;
    translate: -50% 0;
    font-size: 0.65rem;
    color: white;
    white-space: nowrap;
    padding: 0.15em 0.5em;
    border: 2px solid var(--ink);
    border-radius: 6px;
    filter: none;
  }

  /* rise / stream: float up the canvas, swaying side to side (Teams-style reactions) */
  .s-rise .emo,
  .s-stream .emo {
    translate: calc(-50% + var(--dx)) -100%;
    animation: emo-rise 3s cubic-bezier(0.3, 0.6, 0.5, 1) both;
  }
  .s-stream .emo {
    animation-duration: 2.6s;
  }
  @keyframes emo-rise {
    0% { transform: translate(0, 0) scale(0.2) rotate(0); opacity: 0; }
    7% { transform: translate(0, calc(var(--h) * -0.05)) scale(1.3) rotate(var(--rot)); opacity: 1; }
    13% { transform: translate(0, calc(var(--h) * -0.1)) scale(1) rotate(0); }
    30% { transform: translate(var(--sw), calc(var(--h) * -0.28)) rotate(10deg); }
    50% { transform: translate(calc(var(--sw) * -1), calc(var(--h) * -0.48)) rotate(-10deg); }
    70% { transform: translate(var(--sw), calc(var(--h) * -0.68)) rotate(8deg); opacity: 1; }
    100% { transform: translate(0, calc(var(--h) * -0.92)) scale(0.85) rotate(0); opacity: 0; }
  }

  /* bounce: drop from the top, bounce on the floor with a squash */
  .s-bounce .emo {
    translate: -50% -100%;
    animation: emo-bounce 2.5s linear both;
  }
  @keyframes emo-bounce {
    0% { transform: translate(0, 0) rotate(0); opacity: 1; animation-timing-function: cubic-bezier(0.5, 0, 1, 1); }
    28% { transform: translate(calc(var(--dx) * 0.3), var(--h)) scale(1.35, 0.65) rotate(calc(var(--rot) * 0.3)); animation-timing-function: cubic-bezier(0, 0, 0.5, 1); }
    46% { transform: translate(calc(var(--dx) * 0.55), calc(var(--h) * 0.5)) scale(0.9, 1.1) rotate(calc(var(--rot) * 0.55)); animation-timing-function: cubic-bezier(0.5, 0, 1, 1); }
    62% { transform: translate(calc(var(--dx) * 0.75), var(--h)) scale(1.25, 0.75) rotate(calc(var(--rot) * 0.75)); animation-timing-function: cubic-bezier(0, 0, 0.5, 1); }
    72% { transform: translate(calc(var(--dx) * 0.85), calc(var(--h) * 0.8)) scale(1) rotate(calc(var(--rot) * 0.85)); animation-timing-function: cubic-bezier(0.5, 0, 1, 1); }
    82% { transform: translate(calc(var(--dx) * 0.95), var(--h)) scale(1.15, 0.85) rotate(var(--rot)); opacity: 1; }
    90% { transform: translate(var(--dx), var(--h)) scale(1) rotate(var(--rot)); opacity: 1; }
    100% { transform: translate(var(--dx), var(--h)) scale(0) rotate(var(--rot)); opacity: 0; }
  }

  /* zoom: rush toward the viewer */
  .s-zoom .emo {
    animation: emo-zoom 1.5s cubic-bezier(0.3, 0.1, 0.6, 1) both;
  }
  @keyframes emo-zoom {
    0% { transform: scale(0) rotate(-180deg); opacity: 1; }
    25% { transform: scale(2.2) rotate(var(--rot)); opacity: 1; }
    45% { transform: scale(1.9) rotate(calc(var(--rot) * -1)); }
    100% { transform: scale(9) rotate(0); opacity: 0; filter: blur(6px); }
  }

  /* rain: a shower across the canvas */
  .s-rain .emo {
    translate: -50% -100%;
    animation: emo-rain 1.8s cubic-bezier(0.45, 0, 0.9, 0.6) both;
  }
  @keyframes emo-rain {
    0% { transform: translate(calc(var(--fx) * var(--w)), 0) rotate(0); opacity: 0; }
    10% { opacity: 1; }
    85% { opacity: 1; }
    100% { transform: translate(calc(var(--fx) * var(--w)), calc(var(--h) * 1.05)) rotate(var(--rot)); opacity: 0; }
  }
  .conf {
    position: absolute;
    left: 0;
    top: 0;
    width: calc(12px * var(--s));
    height: calc(18px * var(--s));
    border: 2px solid var(--ink);
    border-radius: 3px;
    animation: conf-fly 2s cubic-bezier(0.1, 0.8, 0.3, 1) both;
  }
  @keyframes conf-fly {
    0% { transform: translate(0, 0) rotate(0) scale(0.3); opacity: 1; }
    40% { transform: translate(var(--dx), var(--dy)) rotate(calc(var(--rot) * 0.5)) scale(1); opacity: 1; }
    100% { transform: translate(calc(var(--dx) * 1.15), calc(var(--dy) + 70vh)) rotate(var(--rot)); opacity: 0.6; }
  }

  /* ---------------------------------------------------------------- cursors */
  .cursor {
    position: absolute;
    left: 0;
    top: 0;
    transition: transform 90ms linear;
    will-change: transform;
  }
  .cursor svg {
    display: block;
    filter: drop-shadow(2px 2px 0 rgba(0, 0, 0, 0.35));
  }
  .tag {
    position: absolute;
    left: 20px;
    top: 26px;
    font-weight: 700;
    font-size: 0.8rem;
    white-space: nowrap;
    border: 2px solid var(--ink);
    border-radius: 6px;
    padding: 0.05em 0.4em;
    box-shadow: 2px 2px 0 var(--ink);
  }

  /* ---------------------------------------------------------------- time pressure */
  .vignette {
    position: absolute;
    inset: 0;
    box-shadow: inset 0 0 calc(80px + 120px * var(--v)) calc(10px + 50px * var(--v)) rgba(255, 30, 70, calc(0.25 + 0.5 * var(--v)));
    animation: throb 1s ease-out both;
  }
  @keyframes throb {
    0% { opacity: 1; }
    100% { opacity: 0.25; }
  }
  .count {
    position: absolute;
    left: 50%;
    top: 50%;
    translate: -50% -50%;
    font-size: min(42vw, 26rem);
    line-height: 1;
    color: var(--c);
    -webkit-text-stroke: 0.04em var(--ink);
    paint-order: stroke fill;
    text-shadow: 0.05em 0.05em 0 var(--ink);
    animation: count 1s cubic-bezier(0.2, 1.4, 0.4, 1) both;
  }
  @keyframes count {
    0% { transform: scale(2.6) rotate(-12deg); opacity: 0; }
    20% { transform: scale(1) rotate(-4deg); opacity: 0.9; }
    70% { transform: scale(0.95) rotate(-4deg); opacity: 0.75; }
    100% { transform: scale(0.6) rotate(8deg); opacity: 0; }
  }

  /* ---------------------------------------------------------------- hint slam */
  .hint {
    position: absolute;
    left: 50%;
    top: 45%;
    display: grid;
    justify-items: center;
    gap: 0.6rem;
    translate: -50% -50%;
    z-index: 5;
    animation: hint 3.3s cubic-bezier(0.2, 1.3, 0.4, 1) both;
  }
  .hint-label {
    font-size: 2.4rem;
    background: var(--ink);
    color: var(--yellow);
    padding: 0.05em 0.5em;
    border-radius: 10px;
    rotate: -6deg;
    box-shadow: 5px 5px 0 var(--pink);
  }
  .hint-cap {
    width: 1.35em;
    height: 1.35em;
    display: grid;
    place-items: center;
    font-size: clamp(6rem, 18vw, 12rem);
    text-transform: uppercase;
    background: var(--pink);
    border: 8px solid var(--ink);
    border-radius: 0.2em;
    box-shadow: 0 0.1em 0 var(--ink);
    animation: rainbow 0.5s steps(1) infinite;
  }
  @keyframes rainbow {
    0% { background: var(--pink); }
    25% { background: var(--yellow); }
    50% { background: var(--green); }
    75% { background: var(--sky); }
  }
  @keyframes hint {
    0% { transform: scale(0) rotate(-220deg); opacity: 0; }
    18% { transform: scale(1.25) rotate(8deg); opacity: 1; }
    28% { transform: scale(1) rotate(0); }
    32%, 44%, 56% { transform: scale(1.05) rotate(-4deg); }
    38%, 50%, 62% { transform: scale(1.05) rotate(4deg); }
    80% { transform: scale(1) rotate(0); opacity: 1; }
    100% { transform: translateY(-42vh) scale(0.12); opacity: 0; }
  }

  /* ---------------------------------------------------------------- power-ups */
  .look-redacted {
    background: var(--ink);
    color: var(--ink);
    padding: 0 0.15em;
    border-radius: 0.08em;
    box-shadow: 0.06em 0.06em 0 #e8253a;
    letter-spacing: -0.08em;
  }
  .announce {
    position: absolute;
    left: 50%;
    top: 30%;
    translate: -50% -50%;
    z-index: 7;
    display: grid;
    justify-items: center;
    gap: 0.3rem;
    padding: 1rem 2.2rem 1.2rem;
    background: var(--c);
    border: 6px solid var(--ink);
    border-radius: 22px;
    box-shadow: 10px 10px 0 var(--ink);
    text-align: center;
    animation: announce 2.6s cubic-bezier(0.2, 1.4, 0.4, 1) both;
  }
  .a-icon {
    font-size: 5rem;
    line-height: 1;
    animation: spin-icon 0.8s cubic-bezier(0.2, 1.6, 0.4, 1) both;
  }
  .a-title {
    font-size: clamp(2.2rem, 6vw, 4.5rem);
    line-height: 1;
    color: var(--paper);
    -webkit-text-stroke: 3px var(--ink);
    paint-order: stroke fill;
    text-shadow: 5px 5px 0 var(--ink);
    white-space: nowrap;
  }
  .a-line {
    font-size: 1.3rem;
    background: var(--ink);
    color: var(--yellow);
    border-radius: 8px;
    padding: 0.1em 0.5em;
    white-space: nowrap;
  }
  @keyframes announce {
    0% { transform: translateY(-60vh) rotate(-14deg); }
    18% { transform: translateY(0) rotate(4deg); }
    26% { transform: rotate(-2deg); }
    34%, 82% { transform: rotate(0); opacity: 1; }
    100% { transform: scale(0.3) rotate(20deg); opacity: 0; }
  }
  @keyframes spin-icon {
    0% { transform: scale(0) rotate(-360deg); }
    100% { transform: none; }
  }
  .feed {
    position: absolute;
    right: 1rem;
    top: 6.5rem;
    display: grid;
    gap: 0.5rem;
    justify-items: end;
    z-index: 7;
  }
  .feed-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    background: var(--paper);
    border: 3px solid var(--ink);
    border-left: 12px solid var(--c);
    border-radius: 10px;
    box-shadow: 4px 4px 0 var(--ink);
    padding: 0.35rem 0.8rem 0.35rem 0.5rem;
    font-size: 0.9rem;
    max-width: 320px;
    animation: feed 3.2s cubic-bezier(0.2, 1.4, 0.4, 1) both;
  }
  .f-icon {
    font-size: 1.6rem;
  }
  @keyframes feed {
    0% { transform: translateX(120%); }
    12%, 85% { transform: none; opacity: 1; }
    100% { transform: translateX(30%); opacity: 0; }
  }

  /* ---------------------------------------------------------------- banners & toast */
  .banner {
    position: absolute;
    z-index: 6;
    left: 50%;
    top: 40%;
    translate: -50% -50%;
    text-align: center;
    animation: slam 2.2s cubic-bezier(0.2, 1.4, 0.4, 1) forwards;
  }
  .big {
    font-size: clamp(3rem, 9vw, 7.5rem);
    color: var(--c);
    -webkit-text-stroke: 4px var(--ink);
    paint-order: stroke fill;
    text-shadow: 8px 8px 0 var(--ink);
    white-space: nowrap;
  }
  .sub {
    display: inline-block;
    margin-top: 0.4rem;
    font-size: 2rem;
    background: var(--yellow);
    border: var(--line);
    border-radius: 10px;
    padding: 0.1em 0.5em;
    box-shadow: var(--shadow);
    rotate: -4deg;
  }
  @keyframes slam {
    0% { transform: scale(3) rotate(-8deg); opacity: 0; }
    15% { transform: scale(1) rotate(-3deg); opacity: 1; }
    80% { transform: scale(1.04) rotate(-3deg); opacity: 1; }
    100% { transform: scale(0.8) rotate(-3deg); opacity: 0; }
  }

  .toast {
    position: absolute;
    left: 50%;
    bottom: 110px;
    translate: -50% 0;
    background: var(--orange);
    border: var(--line);
    border-radius: 12px;
    box-shadow: var(--shadow);
    padding: 0.5em 1em;
    font-size: 1.3rem;
    animation: toast 2.4s ease forwards;
  }
  @keyframes toast {
    0% { transform: translateY(30px); opacity: 0; }
    12%, 80% { transform: translateY(0); opacity: 1; }
    100% { transform: translateY(-10px); opacity: 0; }
  }
</style>
