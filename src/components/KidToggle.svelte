<script lang="ts">
  let { on, ontoggle }: { on: boolean; ontoggle: () => void } = $props();
</script>

<button type="button" class="kid" class:on role="switch" aria-checked={on} onclick={ontoggle}>
  <span class="bear" aria-hidden="true">🧸</span>
  <span class="text">
    <b class="display">Kid mode</b>
    <small>Easy words + bonus power-ups</small>
  </span>
  <span class="track" aria-hidden="true"><span class="knob"></span></span>
</button>

<style>
  .kid {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    width: 100%;
    padding: 0.5rem 0.7rem;
    text-align: left;
    border: var(--line);
    border-radius: 12px;
    background: var(--paper);
    touch-action: manipulation;
  }
  .kid.on {
    background: var(--mint);
  }
  .bear {
    font-size: 1.5rem;
    line-height: 1;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: grid;
    line-height: 1.2;
  }
  small {
    font-size: 0.72rem;
  }
  .track {
    flex: none;
    width: 44px;
    height: 26px;
    padding: 2px;
    border: 2.5px solid var(--ink);
    border-radius: 13px;
    background: white;
  }
  .on .track {
    background: var(--green);
  }
  .knob {
    display: block;
    width: 17px;
    height: 17px;
    border-radius: 50%;
    background: var(--ink);
    transition: transform 120ms ease;
  }
  .on .knob {
    transform: translateX(18px);
  }
</style>
