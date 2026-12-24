<script lang="ts">
  import { untrack } from 'svelte';
  import KidToggle from './KidToggle.svelte';

  let {
    code,
    name,
    kid,
    onenter,
  }: {
    code: string | null;
    name: string;
    kid: boolean;
    onenter: (code: string, name: string, kid: boolean) => void;
  } = $props();

  let nameInput = $state(untrack(() => name));
  let kidMode = $state(untrack(() => kid));
  let codeInput = $state(untrack(() => code ?? ''));

  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newCode = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => ALPHA[b % ALPHA.length]).join('');

  const cleanName = $derived(nameInput.trim().slice(0, 16));
  const cleanCode = $derived(codeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''));

  function createRoom() {
    if (!cleanName) return;
    onenter(newCode(), cleanName, kidMode);
  }

  function join(e: Event) {
    e.preventDefault();
    if (!cleanName) return;
    if (code) {
      onenter(code, cleanName, kidMode);
    } else if (cleanCode.length >= 3) {
      onenter(cleanCode, cleanName, kidMode);
    }
  }
</script>

<main>
  <div class="stickers" aria-hidden="true">
    <span class="s1">✏️</span><span class="s2">★</span><span class="s3">?!</span><span class="s4">✦</span>
  </div>

  <h1 class="display">
    <span class="k pink">V</span><span class="k yellow">I</span><span class="k green">B</span><span class="k blue">E</span><span
      class="dash">-o-</span
    >
    <br />
    <span class="riot">SAURUS<span class="dino" aria-hidden="true">🦖</span></span>
  </h1>
  <p class="tag pixel">draw it · guess it · cause chaos</p>

  <form class="card" onsubmit={join}>
    <label>
      <span class="pixel">your name</span>
      <input
        class="field"
        bind:value={nameInput}
        maxlength="16"
        placeholder="Picasso Jr."
        onkeydown={(e) => {
          if (e.key === 'Enter' && !code && !cleanCode) {
            e.preventDefault();
            createRoom();
          }
        }}
      />
    </label>

    <KidToggle on={kidMode} ontoggle={() => (kidMode = !kidMode)} />

    {#if code}
      <p class="joining">Joining room <b class="pixel">{code}</b></p>
      <button class="key green big" disabled={!cleanName}>Jump in →</button>
    {:else}
      <button class="key pink big" type="button" disabled={!cleanName} onclick={createRoom}>New room</button>
      <div class="or pixel">— or join one —</div>
      <div class="row">
        <input class="field code" bind:value={codeInput} maxlength="12" placeholder="CODE" />
        <button class="key yellow" type="submit" disabled={!cleanName || cleanCode.length < 3}>Join</button>
      </div>
    {/if}
  </form>
</main>

<style>
  main {
    height: 100%;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1rem;
    padding: 2rem;
    position: relative;
  }
  h1 {
    margin: 0;
    text-align: center;
    line-height: 1;
  }
  .k {
    display: inline-grid;
    place-items: center;
    width: 1.35em;
    height: 1.35em;
    font-size: clamp(2.2rem, 7vw, 4.5rem);
    margin: 0 0.06em;
    border: 4px solid var(--ink);
    border-radius: 0.22em;
    box-shadow: 0 0.12em 0 var(--ink);
    animation: wobble 2.4s ease-in-out infinite;
  }
  .k:nth-child(2n) { animation-delay: -1.2s; }
  .k:nth-child(3n) { animation-delay: -0.6s; }
  .k.pink { background: var(--pink); }
  .k.yellow { background: var(--yellow); }
  .k.green { background: var(--green); }
  .k.blue { background: var(--blue); color: white; }
  .dash {
    display: inline-block;
    font-size: clamp(1.6rem, 5vw, 3rem);
    margin-left: 0.2em;
    background: var(--orange);
    border: 4px solid var(--ink);
    border-radius: 999px;
    padding: 0 0.35em;
    box-shadow: 0 0.12em 0 var(--ink);
    transform: rotate(8deg) translateY(-0.2em);
    vertical-align: middle;
  }
  .dino {
    display: inline-block;
    -webkit-text-stroke: 0;
    text-shadow: none;
    font-size: 0.6em;
    margin-left: 0.1em;
    transform: rotate(12deg);
    animation: wobble 1.6s ease-in-out infinite;
  }
  .riot {
    display: inline-block;
    margin-top: 0.15em;
    font-size: clamp(3.5rem, 12vw, 8rem);
    color: var(--paper);
    -webkit-text-stroke: 4px var(--ink);
    text-shadow: 7px 7px 0 var(--ink);
    letter-spacing: 0.04em;
    transform: rotate(-3deg);
  }
  .tag {
    margin: 0;
    background: var(--ink);
    color: var(--yellow);
    padding: 0.3em 0.8em;
    border-radius: 6px;
  }
  form {
    width: min(420px, 90vw);
    padding: 1.4rem;
    display: grid;
    gap: 0.9rem;
    margin-top: 0.5rem;
  }
  label {
    display: grid;
    gap: 0.35rem;
  }
  .big {
    font-size: 1.3rem;
    padding: 0.7em;
  }
  .or {
    text-align: center;
    font-size: 0.8rem;
    opacity: 0.6;
  }
  .row {
    display: flex;
    gap: 0.6rem;
  }
  .code {
    text-transform: uppercase;
    font-family: var(--pixel);
    letter-spacing: 0.15em;
  }
  .joining {
    margin: 0;
  }
  .stickers span {
    position: absolute;
    font-family: var(--display);
    font-size: 4rem;
    pointer-events: none;
  }
  .s1 { top: 10%; left: 12%; transform: rotate(-20deg); }
  .s2 { top: 18%; right: 14%; color: var(--yellow); -webkit-text-stroke: 3px var(--ink); font-size: 6rem !important; }
  .s3 { bottom: 14%; left: 16%; color: var(--pink); -webkit-text-stroke: 3px var(--ink); transform: rotate(12deg); }
  .s4 { bottom: 18%; right: 18%; color: var(--blue); -webkit-text-stroke: 2px var(--ink); font-size: 5rem !important; }
</style>
