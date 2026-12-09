<script lang="ts">
  // Dev-only: /?bumper=start|round|final|end replays a bumper on a loop so it can be tweaked.
  import { INTERLUDE_MS, type InterludeKind, type PlayerInfo } from '../../shared/protocol';
  import Bumper from './Bumper.svelte';

  let { kind }: { kind: InterludeKind } = $props();
  let n = $state(0);
  $effect(() => {
    const t = setInterval(() => n++, INTERLUDE_MS[kind] + 800);
    return () => clearInterval(t);
  });
  const fake = (name: string, color: string, score: number): PlayerInfo => ({
    id: name, name, color, score, connected: true, guessed: false, isHost: false,
  });
  const players = [fake('Gremlin', '#2f5bff', 1240), fake('Noodle', '#ffc21a', 980), fake('Captain Crayon', '#1fbf5f', 615), fake('Zorp', '#ff4fa3', 120)];
</script>

{#key n}
  <Bumper {kind} round={2} rounds={3} {players} />
{/key}
