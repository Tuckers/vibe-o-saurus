<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { CANVAS_H, CANVAS_W } from '../../shared/protocol';
  import type { Tool } from '../lib/draw';
  import { Game } from '../lib/game.svelte';
  import Canvas from './Canvas.svelte';
  import Bumper from './Bumper.svelte';
  import Chaos from './Chaos.svelte';
  import EmojiPicker from './EmojiPicker.svelte';
  import Players from './Players.svelte';
  import StageOverlay from './StageOverlay.svelte';
  import Toolbar from './Toolbar.svelte';

  let { code, name, onleave }: { code: string; name: string; onleave: () => void } = $props();

  // Room is re-created via {#key code} when the code changes.
  const game = untrack(() => new Game(code, name));

  let tool = $state<Tool>('brush');
  let color = $state('#111111');
  let size = $state(10);
  let guess = $state('');
  let stageEl: HTMLDivElement;
  let roomEl: HTMLDivElement;
  let stageRect = $state<DOMRect | null>(null);
  let now = $state(Date.now());

  const s = $derived(game.state);
  const drawing = $derived(s?.phase === 'drawing');
  const canDraw = $derived(drawing && game.isDrawer);
  const secondsLeft = $derived(s?.endsAt ? Math.max(0, Math.ceil((s.endsAt - (now + game.clockOffset)) / 1000)) : null);
  const iGuessed = $derived(!!game.me?.guessed);

  // Clock escalation: 0 = plenty of time, 1 = out of time.
  const totalSecs = $derived(s?.phase === 'drawing' ? s.settings.drawTime : 15);
  const urgency = $derived(secondsLeft === null ? 0 : Math.min(1, Math.max(0, 1 - secondsLeft / totalSecs)));
  const urgent = $derived(drawing && secondsLeft !== null && secondsLeft <= 10);
  const clockColor = $derived(
    urgent ? 'var(--pink)' : urgency > 0.75 ? 'var(--orange)' : urgency > 0.5 ? 'var(--yellow)' : 'var(--green)',
  );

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
  const shownWord = $derived(game.word && (game.isDrawer || iGuessed) ? game.word : (s?.mask ?? null));
  const wordLengths = $derived(
    shownWord
      ? shownWord
          .split(' ')
          .map((w) => w.length)
          .join(' · ')
      : '',
  );

  onMount(() => {
    const measure = () => (stageRect = stageEl.getBoundingClientRect());
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stageEl);
    window.addEventListener('resize', measure);

    // Broadcast our cursor ~20x/sec, relative to the stage so it lines up on every screen size.
    let last = 0;
    let queued: [number, number] | null = null;
    const onMove = (e: PointerEvent) => {
      if (!stageRect) return;
      queued = [
        ((e.clientX - stageRect.left) / stageRect.width) * CANVAS_W,
        ((e.clientY - stageRect.top) / stageRect.height) * CANVAS_H,
      ];
    };
    const tick = setInterval(() => {
      now = Date.now();
      if (queued && now - last >= 50) {
        game.send({ t: 'cur', x: queued[0], y: queued[1] });
        queued = null;
        last = now;
      }
    }, 50);
    window.addEventListener('pointermove', onMove);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('pointermove', onMove);
      clearInterval(tick);
      game.destroy();
    };
  });

  function submit(e: Event) {
    e.preventDefault();
    const text = guess.trim();
    if (!text) return;
    game.send({ t: 'guess', text });
    guess = '';
  }
</script>

<div class="room" bind:this={roomEl}>
  <header>
    <button class="logo display" onclick={onleave} title="Leave room">
      <span>DOODLE</span><span class="riot">RIOT</span>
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
                class:fresh={game.freshHints.includes(i)}>{ch === '_' ? '' : ch}</span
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
  </header>

  <aside>
    <Players {game} />
    {#if game.status !== 'open'}
      <p class="conn pixel">{game.status === 'connecting' ? 'connecting…' : 'reconnecting…'}</p>
    {/if}
  </aside>

  <section class="center">
    <div class="stage card" bind:this={stageEl}>
      <Canvas {game} {canDraw} {tool} {color} {size} />
      {#if drawing && secondsLeft !== null}
        <div class="timebar" style:width="{(1 - urgency) * 100}%" style:background={clockColor} class:urgent></div>
      {/if}
      {#if s}<StageOverlay {game} />{/if}
    </div>

    <div class="controls">
      {#if canDraw}
        <Toolbar bind:tool bind:color bind:size onundo={() => game.send({ t: 'undo' })} onclear={() => game.localClear()} />
      {:else}
        <form class="guess" onsubmit={submit}>
          <input
            class="field"
            bind:value={guess}
            maxlength="40"
            autocomplete="off"
            placeholder={iGuessed ? 'Heckle the others…' : drawing ? 'Type your guess & smash enter' : 'Say something chaotic…'}
          />
          <button class="key pink">Send</button>
        </form>
      {/if}
      <EmojiPicker {game} />
    </div>
  </section>
</div>

{#if game.error}
  <div class="err card display">{game.error}</div>
{/if}

{#if s?.phase === 'interlude' && s.interlude}
  {#key `${s.interlude}-${s.round}`}
    <Bumper kind={s.interlude} round={s.round} rounds={s.settings.rounds} players={s.players} />
  {/key}
{/if}

<Chaos {game} stage={stageRect} {secondsLeft} {urgent} />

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
    width: min(100%, calc((100vh - 260px) * 4 / 3));
    aspect-ratio: 4 / 3;
    padding: 0;
    border-width: 4px;
    box-shadow: 8px 8px 0 var(--ink);
    background: var(--paper);
  }
  .controls {
    width: min(100%, calc((100vh - 260px) * 4 / 3));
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
  .guess {
    display: flex;
    gap: 0.7rem;
  }
  .guess .field {
    font-size: 1.3rem;
  }
  .guess .key {
    font-size: 1.1rem;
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
  @media (max-width: 800px) {
    .room {
      grid-template-columns: 1fr;
      grid-template-rows: auto auto 1fr;
      overflow-y: auto;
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
</style>
