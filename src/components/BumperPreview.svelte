<script lang="ts">
  // Dev-only: /?bumper=start|round|final|end replays a bumper on a loop so it can be tweaked.
  import { INTERLUDE_MS, type InterludeKind, type PlayerInfo } from '../../shared/protocol';
  import Bumper from './Bumper.svelte';
  import Winner from './Winner.svelte';

  let { kind }: { kind: InterludeKind | 'winner' } = $props();
  let n = $state(0);
  $effect(() => {
    const t = setInterval(() => n++, kind === 'winner' ? 12000 : INTERLUDE_MS[kind] + 800);
    return () => clearInterval(t);
  });
  const fake = (name: string, color: string, score: number): PlayerInfo => ({
    id: name, name, color, score, connected: true, idle: false, guessed: false, isHost: false, kid: false, inv: [],
  });
  const recap = { round: 1, leaderId: 'Gremlin', mvpId: 'Noodle', mvpPts: 640, climberId: 'Captain Crayon', climbBy: 2 };
  const players = [fake('Gremlin', '#2f5bff', 1240), fake('Noodle', '#ffc21a', 980), fake('Captain Crayon', '#1fbf5f', 615), fake('Zorp', '#ff4fa3', 120)];
</script>

{#key n}
  {#if kind === 'winner'}
    <Winner
      {players}
      isHost
      canRestart
      awards={[
        { icon: '🎨', title: 'Picasso Award', playerId: 'Noodle', detail: '+412 pts for their art' },
        { icon: '⚡', title: 'Speed Demon', playerId: 'Gremlin', detail: 'guessed one in 2.4s' },
        { icon: '🤡', title: 'Chaos Gremlin', playerId: 'Zorp', detail: '31 wrong guesses' },
        { icon: '🧨', title: 'Certified Menace', playerId: 'Captain Crayon', detail: '5 power-ups unleashed' },
      ]}
    />
  {:else}
    <Bumper {kind} round={2} rounds={3} {players} {recap} />
  {/if}
{/key}
