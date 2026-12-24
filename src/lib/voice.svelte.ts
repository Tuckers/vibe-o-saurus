// Spoken guesses via the browser's speech recognition. Tap once, then just keep talking:
// every phrase is handed over as soon as the speaker pauses, and the keyboard never opens.
import { sfx } from './sfx.svelte';

// Not in TypeScript's DOM types yet; this is the part we use.
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** Quiet for this long means the phrase is done. Safari can take much longer to say so itself. */
const PAUSE_MS = 900;
/** A session that ends sooner than this never really started. */
const TOO_SHORT_MS = 400;
const MAX_FAILURES = 4;

const FATAL: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it in your browser settings',
  'service-not-allowed': 'Turn on Dictation in your device settings to use the mic',
  'audio-capture': "Can't find a microphone",
  network: 'Voice needs an internet connection',
  'language-not-supported': "Voice doesn't support your language",
};

const FILLER = /^(?:um+|uh+|oh|is it|is that|it's|its|it is|that's|that is|i think|i know|maybe|a|an|the)(?:\s+|$)/i;

/** "Um, is it a cat?" → "cat" */
export function cleanPhrase(raw: string): string {
  let text = raw.replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  while (FILLER.test(text)) text = text.replace(FILLER, '');
  return text.slice(0, 40).trim();
}

export class Voice {
  readonly supported = !!recognitionCtor();
  listening = $state(false);
  /** What we've heard of the current phrase so far. */
  heard = $state('');

  private rec: Recognition | null = null;
  private pause: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;

  constructor(
    private onphrase: (text: string) => void,
    private onfail: (message: string) => void,
  ) {}

  toggle() {
    if (this.listening) this.stop();
    else this.start();
  }

  start() {
    if (this.listening) return;
    this.listening = true;
    this.failures = 0;
    sfx.duck(true);
    this.listen();
  }

  stop() {
    if (!this.listening) return;
    this.listening = false;
    this.heard = '';
    clearTimeout(this.pause);
    const rec = this.rec;
    this.rec = null;
    rec?.abort();
    sfx.duck(false);
  }

  private fail(message: string) {
    this.stop();
    this.onfail(message);
  }

  /** One recognition session per phrase: long-running sessions repeat themselves on iOS. */
  private listen() {
    const Ctor = recognitionCtor();
    if (!Ctor) return this.fail("This browser can't listen for guesses");
    const rec = new Ctor();
    const startedAt = Date.now();
    let sent = false;
    this.rec = rec;
    this.heard = '';
    rec.lang = navigator.language || 'en-US';
    rec.interimResults = true;

    const finish = () => {
      clearTimeout(this.pause);
      if (sent || this.rec !== rec) return;
      const text = cleanPhrase(this.heard);
      this.heard = '';
      if (!text) return;
      sent = true;
      this.onphrase(text);
    };

    rec.onresult = (e) => {
      if (sent || this.rec !== rec) return;
      const results = Array.from(e.results);
      this.heard = results.map((r) => r[0].transcript).join(' ');
      this.failures = 0;
      clearTimeout(this.pause);
      const done = () => {
        finish();
        rec.abort(); // onend starts the next session
      };
      if (results.every((r) => r.isFinal)) done();
      else this.pause = setTimeout(done, PAUSE_MS);
    };
    rec.onerror = (e) => {
      // Silence and our own aborts are normal; onend picks those up.
      if (this.rec === rec && FATAL[e.error]) this.fail(FATAL[e.error]);
    };
    rec.onend = () => {
      if (this.rec !== rec) return;
      finish(); // sometimes a session ends without ever marking its last words final
      if (this.rec !== rec) return; // sending the phrase can turn the mic off
      if (!sent && Date.now() - startedAt < TOO_SHORT_MS && ++this.failures >= MAX_FAILURES) {
        return this.fail("The mic isn't working right now. Try again");
      }
      this.listen();
    };
    try {
      rec.start();
    } catch {
      this.fail("The mic couldn't start. Try again");
    }
  }
}
