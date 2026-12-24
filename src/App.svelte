<script lang="ts">
  import type { InterludeKind } from '../shared/protocol';
  import BumperPreview from './components/BumperPreview.svelte';
  import Home from './components/Home.svelte';
  import Room from './components/Room.svelte';
  import { sfx } from './lib/sfx.svelte';

  const codeFromPath = () => {
    const m = location.pathname.match(/^\/([A-Za-z0-9]{3,12})\/?$/);
    return m ? m[1].toUpperCase() : null;
  };

  let code = $state(codeFromPath());
  let name = $state(localStorage.getItem('dr-name') ?? '');
  let kid = $state(localStorage.getItem('dr-kid') === '1');
  let joined = $state(false);
  const previewBumper = import.meta.env.DEV
    ? (new URLSearchParams(location.search).get('bumper') as InterludeKind | 'winner' | null)
    : null;

  // Browsers only allow audio after a tap or key press.
  $effect(() => sfx.unlockOnGesture());

  $effect(() => {
    const onPop = () => {
      code = codeFromPath();
      joined = false;
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  });

  function enter(roomCode: string, playerName: string, kidMode: boolean) {
    name = playerName;
    kid = kidMode;
    localStorage.setItem('dr-kid', kidMode ? '1' : '0');
    localStorage.setItem('dr-name', playerName);
    if (roomCode !== code) history.pushState(null, '', `/${roomCode}`);
    code = roomCode;
    joined = true;
  }

  function leave() {
    history.pushState(null, '', '/');
    code = null;
    joined = false;
  }
</script>

{#if previewBumper}
  <BumperPreview kind={previewBumper} />
{:else if joined && code}
  {#key code}
    <Room {code} {name} {kid} onleave={leave} />
  {/key}
{:else}
  <Home {code} {name} {kid} onenter={enter} />
{/if}
