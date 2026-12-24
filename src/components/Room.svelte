<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { CANVAS_H, CANVAS_W, CHOOSE_MS, IDLE_MS } from '../../shared/protocol';
  import type { Tool } from '../lib/draw';
  import { Game } from '../lib/game.svelte';
  import { sfx } from '../lib/sfx.svelte';
  import { Viewport } from '../lib/viewport.svelte';
  import Canvas from './Canvas.svelte';
  import Bumper from './Bumper.svelte';
  import Winner from './Winner.svelte';
  import Chaos from './Chaos.svelte';
  import EmojiPicker from './EmojiPicker.svelte';
  import GuessBar from './GuessBar.svelte';
  import PowerBar from './PowerBar.svelte';
  import Players from './Players.svelte';
  import StageOverlay from './StageOverlay.svelte';
  import Toolbar from './Toolbar.svelte';

  let { code, name, kid, onleave }: { code: string; name: string; kid: boolean; onleave: () => void } = $props();

  // Room is re-created via {#key code} when the code changes.
  const game = untrack(() => new Game(code, name, kid));
  // Dev-only debug handle (stripped from production builds).
  if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;

  let tool = $state<Tool>('brush');
  let color = $state('#111111');
  let size = $state(10);
  let stageEl: HTMLDivElement;
  let roomEl: HTMLDivElement;
  let stageRect = $state<DOMRect | null>(null);
  let now = $state(Date.now());

  // Our own idle clock, so we can nag before the server gives up on us.
  let lastInput = $state(Date.now());
  const dozing = $derived(now - lastInput > IDLE_MS - 15_000);

  const s = $derived(game.state);
  const drawing = $derived(s?.phase === 'drawing');
  // Power-up effects currently hitting us.
  const fx = $derived(game.activeEffects(now + game.clockOffset));
  const frozen = $derived(fx.has('freeze'));
  const showTools = $derived(drawing && game.isDrawer);
  const canDraw = $derived(showTools && !frozen);
  const mirrorFx = $derived(fx.has('mirror') ? game.effectOn('mirror', now + game.clockOffset) : null);
  const mirrorTransform = $derived(
    mirrorFx ? ['scaleX(-1)', 'scaleY(-1)', 'rotate(180deg)'][mirrorFx.id % 3] : 'none',
  );
  let fogX = $state(50);
  let fogY = $state(50);

  $effect(() => {
    document.body.classList.toggle('fx-disco', fx.has('disco'));
    return () => document.body.classList.remove('fx-disco');
  });
  const secondsLeft = $derived(s?.endsAt ? Math.max(0, Math.ceil((s.endsAt - (now + game.clockOffset)) / 1000)) : null);
  const iGuessed = $derived(!!game.me?.guessed);

  // Clock escalation: 0 = plenty of time, 1 = out of time.
  const totalSecs = $derived(s?.phase === 'drawing' ? s.settings.drawTime : CHOOSE_MS / 1000);
  const urgency = $derived(secondsLeft === null ? 0 : Math.min(1, Math.max(0, 1 - secondsLeft / totalSecs)));
  const urgent = $derived(drawing && secondsLeft !== null && secondsLeft <= 10);
  const clockColor = $derived(
    urgent ? 'var(--pink)' : urgency > 0.75 ? 'var(--orange)' : urgency > 0.5 ? 'var(--yellow)' : 'var(--green)',
  );

  // Tick down the last seconds (the drawer also hears it while picking a word).
  $effect(() => {
    if (secondsLeft === null || secondsLeft < 1) return;
    const ticking = drawing ? secondsLeft <= 10 : s?.phase === 'choosing' && game.isDrawer && secondsLeft <= 5;
    if (ticking) sfx.play(secondsLeft <= 3 ? 'tock' : 'tick');
  });

  // Short, wide screens (a phone on its side, or a tablet on its side with the keyboard open)
  // put the picture next to everything else instead of above it.
  const view = new Viewport();
  const sideways = $derived(view.height < 500 && view.width > view.height * 1.3);

  // Screen shake on correct guesses and hint reveals.
  $effect(() => {
    if (!game.shakeKey || !roomEl) return;
    roomEl.animate(
      [
        { transform: 'translate(0,0) rotate(0)' },
        { transform: 'translate(-9px, 5px) rotate(-0.6deg)' },
        { transform: 'translate(8px, -6px) rotate(0.5deg)' },
        { transform: 'translate(-6px, -3px) rotate(-0.3deg)' },
        { transform: 'translate(4px, 4px) rotate(0.2deg)' },
        { transform: 'translate(0,0) rotate(0)' },
      ],
      { duration: 380, easing: 'ease-out' },
    );
  });

  // What to show in the word slot.
  const shownWord = $derived.by(() => {
    if (game.word && (game.isDrawer || iGuessed)) return game.word;
    const mask = s?.mask;
    if (!mask) return null;
    // Merge in letters only we can see (Hint power-up).
    return [...mask].map((ch, i) => (ch === '_' && game.privateHints[i] ? game.privateHints[i] : ch)).join('');
  });
  const wordLengths = $derived(
    shownWord
      ? shownWord
          .split(' ')
          .map((w) => w.length)
          .join(' · ')
      : '',
  );

  onMount(() => {
    const measure = () => {
      if (stageEl) stageRect = stageEl.getBoundingClientRect(); // gone if we left mid-frame
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stageEl);
    window.addEventListener('resize', measure);
    const untrackView = view.track(() => requestAnimationFrame(measure));

    // Broadcast our cursor ~20x/sec, relative to the stage so it lines up on every screen size.
    let last = 0;
    let queued: [number, number] | null = null;
    const onMove = (e: PointerEvent) => {
      if (!stageRect) return;
      fogX = ((e.clientX - stageRect.left) / stageRect.width) * 100;
      fogY = ((e.clientY - stageRect.top) / stageRect.height) * 100;
      queued = [
        ((e.clientX - stageRect.left) / stageRect.width) * CANVAS_W,
        ((e.clientY - stageRect.top) / stageRect.height) * CANVAS_H,
      ];
    };
    const tick = setInterval(() => {
      now = Date.now();
      // Every cursor goes to every player, so send half as often in big rooms.
      const gap = (game.state?.players.length ?? 0) > 16 ? 100 : 50;
      if (queued && now - last >= gap) {
        game.send({ t: 'cur', x: queued[0], y: queued[1] });
        queued = null;
        last = now;
      }
    }, 50);
    window.addEventListener('pointermove', onMove);

    // Typing and tapping don't move the cursor, so tell the server we're still here.
    let lastPing = 0;
    const onInput = () => {
      lastInput = Date.now();
      if (lastInput - lastPing < 5000 && !game.me?.idle) return;
      lastPing = lastInput;
      game.send({ t: 'here' });
    };
    const inputs = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const;
    for (const ev of inputs) window.addEventListener(ev, onInput, { passive: true });

    return () => {
      ro.disconnect();
      untrackView();
      window.removeEventListener('resize', measure);
      window.removeEventListener('pointermove', onMove);
      for (const ev of inputs) window.removeEventListener(ev, onInput);
      clearInterval(tick);
      game.destroy();
    };
  });
</script>

<div
  class="room"
  class:fx-chaos={fx.has('chaos')}
  class:keyboard={view.keyboard}
  class:sideways
  style:--view-top="{view.top}px"
  style:--view-h="{view.height}px"
  bind:this={roomEl}
>
  <header>
    <button class="logo display" onclick={onleave} title="Leave room">
      <span>VIBE-O</span><span class="riot">SAURUS</span>
    </button>

    {#if s && s.phase !== 'lobby'}
      <div class="round card pixel">
        <small>round</small>
        <b>{Math.min(s.round, s.settings.rounds)}/{s.settings.rounds}</b>
      </div>
    {/if}

    <div class="word">
      {#if drawing && shownWord}
        <div class="letters" class:solved={!game.isDrawer && iGuessed} class:mine={game.isDrawer}>
          {#each [...shownWord] as ch, i (i)}
            {#if ch === ' '}
              <span class="gap"></span>
            {:else}
              <span
                class="cap"
                class:blank={ch === '_'}
                class:hinted={ch !== '_' && !game.isDrawer && !iGuessed}
                class:fresh={game.freshHints.includes(i)}
                class:secret={!!game.privateHints[i] && !game.isDrawer && !iGuessed}
                title={game.privateHints[i] ? 'Only you can see this one' : undefined}>{ch === '_' ? '' : ch}</span
              >
            {/if}
          {/each}
        </div>
        <div class="len pixel">
          {game.isDrawer ? 'draw this!' : iGuessed ? 'you got it — enjoy the chaos' : `${wordLengths} letters`}
        </div>
      {:else if s?.phase === 'lobby'}
        <div class="hint pixel">gather your crew · share the code</div>
      {/if}
    </div>

    {#if secondsLeft !== null && (s?.phase === 'drawing' || s?.phase === 'choosing')}
      <div
        class="timer pixel"
        class:urgent
        style:--u={urgency}
        style:--clock={clockColor}
        style:--beat="{Math.max(0.28, 1.3 - urgency * 1.1)}s"
      >
        <span class="icon">⏱</span>
        {#key secondsLeft}<span class="digits">{secondsLeft}</span>{/key}
      </div>
    {/if}

    <button class="key sound" onclick={() => sfx.toggle()} aria-pressed={sfx.muted} aria-label={sfx.muted ? 'Turn sound on' : 'Mute sound'}>
      {sfx.muted ? '🔇' : '🔊'}
    </button>
  </header>

  <aside>
    <div class="list"><Players {game} {now} /></div>
    {#if s && s.phase !== 'lobby' && s.phase !== 'gameover'}
      <PowerBar {game} />
    {/if}
    {#if game.status !== 'open'}
      <p class="conn pixel">{game.status === 'connecting' ? 'connecting…' : 'reconnecting…'}</p>
    {/if}
  </aside>

  <section class="center">
    <div class="stage card" class:frozen bind:this={stageEl}>
      <div class="canvas-wrap" style:transform={mirrorTransform}>
        <Canvas {game} {canDraw} {tool} {color} {size} />
      </div>
      {#if fx.has('fog') && drawing}
        <div class="fog" style:--fx="{fogX}%" style:--fy="{fogY}%"><span class="pixel">🌫️ fogged</span></div>
      {/if}
      {#if fx.has('tiny') || fx.has('redacted')}
        <div class="fx-tags pixel">
          {#if fx.has('tiny')}<span>🔬 small text: guesses shrunk</span>{/if}
          {#if fx.has('redacted')}<span>⬛ redacted: guesses classified</span>{/if}
        </div>
      {/if}
      {#if drawing && secondsLeft !== null}
        <div class="timebar" style:width="{(1 - urgency) * 100}%" style:background={clockColor} class:urgent></div>
      {/if}
      {#if s}<StageOverlay {game} />{/if}
    </div>

    <div class="controls" class:frozen>
      {#if frozen}<div class="ice display">🧊 FROZEN 🧊</div>{/if}
      {#if showTools}
        <Toolbar bind:tool bind:color bind:size onundo={() => game.send({ t: 'undo' })} onclear={() => game.localClear()} />
      {:else}
        <GuessBar {game} {frozen} scrambled={fx.has('autocorrect')} onactive={() => (lastInput = Date.now())} />
      {/if}
      <EmojiPicker {game} />
    </div>
  </section>
</div>

{#if game.error}
  <div class="err card display">{game.error}</div>
{/if}

{#if game.booted}
  <div class="booted">
    <div class="card">
      <div class="zzz">💤</div>
      <h2 class="display">You got booted</h2>
      <p>You were inactive for a while. You can jump back in, but your score starts over.</p>
      <button class="key green" onclick={() => game.rejoin()}>Rejoin</button>
      <button class="key" onclick={onleave}>Leave</button>
    </div>
  </div>
{:else if dozing && s && s.phase !== 'gameover'}
  <div class="still card display">💤 Still there? Move or tap to stay in</div>
{/if}

{#if s?.phase === 'interlude' && s.interlude}
  {#key `${s.interlude}-${s.round}`}
    <Bumper kind={s.interlude} round={s.round} rounds={s.settings.rounds} players={s.players} recap={s.recap} />
  {/key}
{/if}

{#if s?.phase === 'gameover'}
  <Winner
    players={s.players}
    awards={s.awards ?? []}
    isHost={game.isHost}
    canRestart={s.players.filter((p) => p.connected).length >= 2}
    onrestart={() => game.send({ t: 'start' })}
    onemoji={(e) => game.sendEmoji(e)}
    onconfetti={(c) => game.confetti(c, 60)}
    onsay={(text) => game.send({ t: 'guess', text })}
  />
{/if}

<Chaos {game} stage={stageRect} {secondsLeft} {urgent} redacted={fx.has('redacted')} tiny={fx.has('tiny')} />

<style>
  .room {
    height: 100%;
    display: grid;
    grid-template-columns: 250px 1fr;
    grid-template-rows: auto 1fr;
    gap: 1rem 1.25rem;
    padding: 1rem 1.25rem;
    overflow-y: auto;
  }
  header {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 1rem;
    min-height: 72px;
  }
  .logo {
    border: none;
    background: none;
    padding: 0;
    display: grid;
    line-height: 0.9;
    text-align: left;
    font-size: 1.5rem;
    width: 250px;
    flex: none;
  }
  .logo .riot {
    color: var(--pink);
    -webkit-text-stroke: 2px var(--ink);
    paint-order: stroke fill;
    font-size: 2rem;
    text-shadow: 3px 3px 0 var(--ink);
  }
  .round {
    display: grid;
    text-align: center;
    padding: 0.35rem 0.8rem;
    box-shadow: var(--shadow-sm);
    background: var(--sky);
  }
  .round small {
    font-size: 0.65rem;
  }
  .round b {
    font-size: 1.2rem;
  }
  .word {
    /* Sit above the chaos layer (z 50) so flying guesses never hide the blanks or hints. */
    position: relative;
    z-index: 60;
    flex: 1;
    display: grid;
    justify-items: center;
    gap: 0.3rem;
  }
  .letters {
    display: flex;
    gap: 5px;
    flex-wrap: wrap;
    justify-content: center;
  }
  .cap {
    width: 34px;
    height: 40px;
    display: grid;
    place-items: center;
    font-family: var(--display);
    font-size: 1.3rem;
    text-transform: uppercase;
    background: var(--paper);
    border: var(--line);
    border-radius: 8px;
    box-shadow: 0 4px 0 var(--ink);
    animation: pop 250ms both;
  }
  .cap.blank {
    background: white;
  }
  .letters.mine .cap {
    background: var(--yellow);
  }
  .letters.solved .cap {
    background: #9be8b8;
  }
  .gap {
    width: 18px;
  }
  .len,
  .hint {
    font-size: 0.75rem;
    opacity: 0.75;
  }
  .timer {
    position: relative;
    font-size: calc(2.6rem + 1.4rem * var(--u));
    display: flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 7rem;
    justify-content: center;
    background: var(--ink);
    color: var(--clock);
    border-radius: 16px;
    padding: 0.1em 0.45em;
    box-shadow: 5px 5px 0 var(--clock);
    animation: heartbeat var(--beat) ease-in-out infinite;
    transition: font-size 400ms, color 300ms, box-shadow 300ms;
    z-index: 60;
  }
  .sound {
    flex: none;
    font-size: 1.3rem;
    padding: 0.4em 0.55em;
  }
  .timer .icon {
    font-size: 0.55em;
  }
  .digits {
    display: inline-block;
    animation: tick 500ms cubic-bezier(0.2, 1.8, 0.4, 1) both;
  }
  @keyframes tick {
    0% { scale: calc(1.3 + var(--u) * 0.6); }
    100% { scale: 1; }
  }
  @keyframes heartbeat {
    0%, 100% { transform: scale(1) rotate(0); }
    15% { transform: scale(calc(1 + 0.04 + var(--u) * 0.16)) rotate(calc(var(--u) * -4deg)); }
    30% { transform: scale(1) rotate(0); }
    45% { transform: scale(calc(1 + 0.02 + var(--u) * 0.1)) rotate(calc(var(--u) * 4deg)); }
  }
  .timer.urgent {
    background: #2a0008;
    animation:
      heartbeat var(--beat) ease-in-out infinite,
      alarm 0.5s steps(1) infinite;
  }
  @keyframes alarm {
    0% { box-shadow: 6px 6px 0 var(--pink), 0 0 0 0 rgba(255, 30, 70, 0.6); }
    50% { box-shadow: 6px 6px 0 var(--yellow), 0 0 0 14px rgba(255, 30, 70, 0); }
  }
  .timebar {
    position: absolute;
    left: 0;
    top: 0;
    height: 12px;
    border-right: 3px solid var(--ink);
    border-bottom: 3px solid var(--ink);
    border-radius: 8px 0 8px 0;
    transition: width 1s linear, background 300ms;
    z-index: 3;
    pointer-events: none;
  }
  .timebar.urgent {
    height: 18px;
    animation: flash 0.5s steps(1) infinite;
  }
  @keyframes flash {
    50% { filter: brightness(1.6); }
  }
  .cap.secret {
    background: var(--green);
    border-style: dashed;
    rotate: 6deg;
  }
  .canvas-wrap {
    width: 100%;
    height: 100%;
    transition: transform 700ms cubic-bezier(0.2, 1.5, 0.4, 1);
  }
  .fog {
    position: absolute;
    inset: 0;
    z-index: 2;
    border-radius: 10px;
    pointer-events: none;
    background: radial-gradient(circle at var(--fx) var(--fy), transparent 0 55px, rgba(24, 20, 38, 0.97) 105px);
    animation: fog-in 600ms ease-out both;
  }
  .fog span {
    position: absolute;
    left: 12px;
    bottom: 10px;
    color: #cfc8e8;
    font-size: 0.8rem;
  }
  .fx-tags {
    position: absolute;
    right: 10px;
    bottom: 12px;
    z-index: 3;
    display: grid;
    justify-items: end;
    gap: 4px;
    pointer-events: none;
  }
  .fx-tags span {
    background: var(--ink);
    color: white;
    font-size: 0.75rem;
    padding: 0.2em 0.6em;
    border-radius: 6px;
    animation: fog-in 300ms ease-out both;
  }
  @keyframes fog-in {
    from { opacity: 0; }
  }
  .stage.frozen {
    box-shadow: 8px 8px 0 #5bc0ff, 0 0 0 6px #bfe9ff;
  }
  .controls {
    position: relative;
  }
  .ice {
    position: absolute;
    inset: -6px;
    z-index: 5;
    display: grid;
    place-items: center;
    font-size: 1.8rem;
    color: #0b4f7a;
    background:
      repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.55) 0 12px, rgba(191, 233, 255, 0.55) 12px 24px),
      rgba(160, 220, 255, 0.6);
    border: 4px solid #5bc0ff;
    border-radius: 14px;
    backdrop-filter: blur(3px);
    animation: ice-in 300ms cubic-bezier(0.2, 1.6, 0.4, 1) both;
  }
  @keyframes ice-in {
    from { transform: scale(1.4); opacity: 0; }
  }
  /* Chaos power-up: the UI wanders off and distorts. */
  .room.fx-chaos aside {
    animation: drift-a 2.9s ease-in-out infinite alternate;
  }
  .room.fx-chaos .controls {
    animation: drift-b 2.1s ease-in-out infinite alternate;
  }
  .room.fx-chaos .word {
    animation: drift-c 2.5s ease-in-out infinite alternate;
  }
  .room.fx-chaos .timer {
    animation: drift-b 1.7s ease-in-out infinite alternate-reverse;
  }
  .room.fx-chaos .controls :global(button) {
    animation: jiggle 0.45s ease-in-out infinite alternate;
  }
  .room.fx-chaos .stage {
    animation: warp 3.4s ease-in-out infinite alternate;
  }
  @keyframes drift-a {
    0% { transform: none; }
    40% { transform: translate(40px, 60px) rotate(9deg) skewX(12deg); }
    100% { transform: translate(-10px, 140px) rotate(-7deg) scale(0.8, 1.15); }
  }
  @keyframes drift-b {
    0% { transform: none; }
    50% { transform: translate(-70px, -30px) rotate(-6deg) skewY(7deg) scale(1.1, 0.75); }
    100% { transform: translate(60px, -60px) rotate(5deg) skewX(-14deg); }
  }
  @keyframes drift-c {
    0% { transform: none; }
    50% { transform: translate(90px, 30px) rotate(12deg) scale(0.7); }
    100% { transform: translate(-120px, 50px) rotate(-10deg) skewX(20deg); }
  }
  @keyframes jiggle {
    from { rotate: -14deg; scale: 0.9; }
    to { rotate: 16deg; scale: 1.15; }
  }
  @keyframes warp {
    0% { transform: none; }
    50% { transform: skew(4deg, -2deg) rotate(-1.5deg); }
    100% { transform: skew(-3deg, 2deg) scale(0.97, 1.03); }
  }
  .cap.hinted {
    background: var(--pink);
    color: var(--ink);
    rotate: -6deg;
  }
  .cap.fresh {
    animation:
      flip 700ms cubic-bezier(0.2, 1.4, 0.4, 1) 2.6s both,
      glow 0.35s steps(1) 2.6s 6;
    z-index: 1;
  }
  @keyframes flip {
    0% { transform: rotateY(0) scale(1); }
    40% { transform: rotateY(180deg) scale(1.6); }
    100% { transform: rotateY(360deg) scale(1.15); }
  }
  @keyframes glow {
    0% { background: var(--yellow); box-shadow: 0 4px 0 var(--ink), 0 0 0 6px var(--pink); }
    50% { background: var(--green); box-shadow: 0 4px 0 var(--ink), 0 0 0 6px var(--blue); }
  }
  aside {
    min-width: 0;
    overflow-y: auto;
    overflow-x: hidden;
    display: flex;
    flex-direction: column;
  }
  aside > :global(*) {
    flex: none;
  }
  /* Long player lists scroll on their own, so the power-ups stay in reach. */
  aside > .list {
    flex: 0 1 auto;
    min-height: 160px;
    overflow: hidden auto;
    padding: 4px 8px 8px 2px;
  }
  .conn {
    font-size: 0.8rem;
    color: var(--orange);
  }
  .center {
    display: grid;
    grid-template-rows: auto auto;
    align-content: start;
    justify-items: center;
    gap: 1rem;
    min-width: 0;
  }
  .stage {
    position: relative;
    width: min(100%, calc((100dvh - 260px) * 4 / 3));
    aspect-ratio: 4 / 3;
    padding: 0;
    border-width: 4px;
    box-shadow: 8px 8px 0 var(--ink);
    background: var(--paper);
  }
  .controls {
    width: min(100%, calc((100dvh - 260px) * 4 / 3));
    min-width: min(100%, 620px);
  }
  .controls {
    display: flex;
    gap: 0.7rem;
    align-items: stretch;
  }
  .controls > :global(:first-child) {
    flex: 1;
    min-width: 0;
  }
  .err {
    position: fixed;
    top: 1rem;
    left: 50%;
    translate: -50% 0;
    padding: 0.6em 1.2em;
    background: var(--orange);
    z-index: 60;
  }
  .still {
    position: fixed;
    bottom: 1.2rem;
    left: 50%;
    translate: -50% 0;
    padding: 0.6em 1.2em;
    background: var(--yellow);
    z-index: 80;
    pointer-events: none;
  }
  .booted {
    position: fixed;
    inset: 0;
    z-index: 90;
    display: grid;
    place-items: center;
    background: rgba(17, 17, 17, 0.75);
  }
  .booted .card {
    width: min(420px, 90vw);
    padding: 1.5rem;
    text-align: center;
  }
  .booted .zzz {
    font-size: 4rem;
  }
  .booted h2 {
    margin: 0;
  }
  @media (max-width: 800px) {
    aside > .list {
      flex: none;
      overflow: visible;
    }
    .room {
      grid-template-columns: 1fr;
      grid-template-rows: auto auto 1fr;
      overflow-y: auto;
    }
    header {
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0.5rem 0.75rem;
    }
    .word {
      order: 1;
      flex-basis: 100%;
    }
    .logo {
      width: auto;
    }
    aside {
      order: 3;
    }
    .stage,
    .controls {
      width: 100%;
      min-width: 0;
    }
  }
  @media (max-width: 500px) {
    .room {
      padding: 0.6rem;
      gap: 0.7rem;
    }
    .logo {
      font-size: 1rem;
    }
    .logo .riot {
      font-size: 1.3rem;
    }
    .timer {
      font-size: calc(1.6rem + 0.6rem * var(--u));
      min-width: 0;
    }
    .round {
      padding: 0.2rem 0.5rem;
    }
    .round b {
      font-size: 0.95rem;
    }
    .sound {
      font-size: 1rem;
    }
    .cap {
      width: 26px;
      height: 32px;
      font-size: 1rem;
    }
  }

  /* Keyboard open: only the picture, the word, the clock and the guess box, all above the keys. */
  .room.keyboard {
    position: fixed;
    top: var(--view-top);
    left: 0;
    right: 0;
    height: var(--view-h);
    padding: 0.5rem;
    gap: 0.5rem;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    overflow: hidden;
  }
  .room.keyboard aside,
  .room.keyboard .logo,
  .room.keyboard .round,
  .room.keyboard .sound {
    display: none;
  }
  .room.keyboard header {
    min-height: auto;
    flex-wrap: nowrap;
  }
  .room.keyboard .word {
    order: 0;
    flex-basis: 0;
  }
  .room.keyboard .timer {
    font-size: 1.6rem;
    min-width: 0;
  }
  .room.keyboard .center {
    gap: 0.9rem;
  }
  .room.keyboard .stage {
    width: min(100%, calc((var(--view-h) - 172px) * 4 / 3));
  }
  .room.keyboard .controls {
    width: 100%;
    min-width: 0;
  }

  /* Picture on the left at full height, everything else on the right. */
  .room.sideways {
    padding: 0.5rem;
    gap: 0.5rem 1rem;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: auto auto minmax(0, 1fr);
  }
  .room.sideways .center {
    display: contents;
  }
  .room.sideways .stage {
    grid-column: 1;
    grid-row: 1 / -1;
    width: min(56vw, calc((var(--view-h) - 24px) * 4 / 3));
    align-self: start;
  }
  .room.sideways header {
    grid-column: 2;
    grid-row: 1;
    min-height: auto;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.4rem;
  }
  .room.sideways .word {
    order: 1;
    flex-basis: 100%;
  }
  .room.sideways .cap {
    width: 24px;
    height: 29px;
    font-size: 0.95rem;
    border-width: 2px;
    border-radius: 6px;
    box-shadow: 0 3px 0 var(--ink);
  }
  .room.sideways .logo,
  .room.sideways .round {
    display: none;
  }
  .room.sideways .timer {
    font-size: 1.5rem;
    min-width: 0;
  }
  .room.sideways .controls {
    grid-column: 2;
    grid-row: 2;
    width: 100%;
    min-width: 0;
  }
  .room.sideways aside {
    grid-column: 2;
    grid-row: 3;
    order: 0;
  }
</style>
