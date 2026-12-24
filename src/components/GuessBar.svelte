<script lang="ts">
  import { autocorrect } from '../lib/autocorrect';
  import type { Game } from '../lib/game.svelte';
  import { Voice } from '../lib/voice.svelte';

  let {
    game,
    frozen,
    scrambled,
    onactive,
  }: {
    game: Game;
    frozen: boolean;
    /** the Auto-correct power-up is messing with our typing */
    scrambled: boolean;
    /** talking counts as being here, just like typing */
    onactive: () => void;
  } = $props();

  let guess = $state('');
  let field: HTMLInputElement;
  const acState = { safe: false };

  const drawing = $derived(game.state?.phase === 'drawing');
  const iGuessed = $derived(!!game.me?.guessed);

  const voice = new Voice(
    (text) => {
      onactive();
      game.send({ t: 'guess', text });
    },
    (message) => game.showError(message),
  );

  // Never leave the mic open past the moment it's useful.
  $effect(() => {
    if (!drawing) return;
    return () => voice.stop(); // the turn ended
  });
  $effect(() => {
    if (iGuessed || frozen) voice.stop();
  });
  $effect(() => () => voice.stop());

  function toggleMic() {
    field.blur(); // puts the on-screen keyboard away
    voice.toggle();
  }

  function submit(e: Event) {
    e.preventDefault();
    const text = guess.trim();
    if (!text) return;
    game.send({ t: 'guess', text });
    guess = '';
  }

  const placeholder = $derived(
    voice.listening
      ? 'Listening… say it out loud!'
      : iGuessed
        ? 'Heckle the others…'
        : drawing
          ? 'Type your guess & smash enter'
          : 'Say something chaotic…',
  );
</script>

<svelte:document onvisibilitychange={() => document.hidden && voice.stop()} />

<div class="bar">
  <form class="guess" onsubmit={submit}>
    {#if voice.supported}
      <button
        type="button"
        class="key mic"
        class:live={voice.listening}
        disabled={frozen}
        aria-pressed={voice.listening}
        aria-label={voice.listening ? 'Stop listening' : 'Say your guess'}
        onclick={toggleMic}
      >
        <span class="icon">{voice.listening ? '👂' : '🎤'}</span>
        <span class="label">{voice.listening ? 'Stop' : 'Talk'}</span>
      </button>
    {/if}
    <input
      class="field"
      class:ac={scrambled}
      class:live={voice.listening}
      bind:this={field}
      value={voice.listening ? voice.heard : guess}
      onfocus={() => voice.stop()}
      oninput={(e) => {
        const el = e.currentTarget;
        const next = scrambled ? autocorrect(guess, el.value, acState) : el.value;
        guess = next;
        if (el.value !== next) el.value = next;
      }}
      disabled={frozen}
      maxlength="40"
      autocomplete="off"
      enterkeyhint="send"
      {placeholder}
    />
    <button class="key pink send">Send</button>
  </form>
</div>

<style>
  /* Sized by the space the bar gets, which is narrow on phones both upright and sideways. */
  .bar {
    container-type: inline-size;
  }
  .guess {
    display: flex;
    gap: 0.7rem;
  }
  .field {
    font-size: 1.3rem;
    min-width: 0;
    text-overflow: ellipsis;
  }
  .field.ac {
    background: #e6fbff;
    font-family: 'Comic Sans MS', 'Comic Neue', var(--body);
  }
  .field.live {
    background: #e4fbec;
  }
  .send {
    font-size: 1.1rem;
  }
  .mic {
    flex: none;
    display: flex;
    align-items: center;
    gap: 0.4em;
    min-height: 60px;
    font-size: 1.1rem;
    background: var(--green);
    touch-action: manipulation;
  }
  .mic .icon {
    font-size: 1.7rem;
    line-height: 1;
  }
  .mic.live {
    background: var(--orange);
    animation: listen 1s ease-in-out infinite;
  }
  @keyframes listen {
    0%, 100% { box-shadow: 0 5px 0 var(--ink), 0 0 0 0 rgba(255, 107, 26, 0.7); }
    60% { box-shadow: 0 5px 0 var(--ink), 0 0 0 12px rgba(255, 107, 26, 0); }
  }
  @container (max-width: 480px) {
    .guess {
      gap: 0.45rem;
    }
    .field {
      font-size: 1.05rem;
      padding: 0.6em;
    }
    .mic .label {
      display: none;
    }
    .send {
      font-size: 0.85rem;
      padding: 0.5em 0.7em;
    }
  }
</style>
