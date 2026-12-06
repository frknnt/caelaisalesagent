import type {
  PlaybackHandle,
  PlaybackOutcome,
  VoiceClock,
  VoiceProvider,
  VoiceRepository,
} from "@/lib/voice/types";

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

/** Deterministic clock: time moves only when a test calls `advance`. */
export class VirtualClock implements VoiceClock {
  private time = 0;
  private sequence = 0;
  private timers: { at: number; id: number; run: () => void }[] = [];

  now() {
    return this.time;
  }

  setTimer(ms: number, run: () => void) {
    const id = ++this.sequence;
    this.timers.push({ at: this.time + Math.max(0, ms), id, run });
    return () => {
      this.timers = this.timers.filter((timer) => timer.id !== id);
    };
  }

  sleep(ms: number, signal?: AbortSignal) {
    return new Promise<void>((resolve, reject) => {
      const cancel = this.setTimer(ms, resolve);
      signal?.addEventListener("abort", () => {
        cancel();
        reject(new DOMException("Aborted", "AbortError"));
      });
    });
  }

  /** Runs every timer due within `ms`, letting promises settle in between. */
  async advance(ms: number) {
    const end = this.time + ms;
    for (;;) {
      await flush();
      const next = [...this.timers]
        .filter((timer) => timer.at <= end)
        .sort((left, right) => left.at - right.at || left.id - right.id)[0];
      if (!next) break;
      this.timers = this.timers.filter((timer) => timer.id !== next.id);
      this.time = next.at;
      next.run();
    }
    this.time = end;
    await flush();
  }
}

/**
 * Text-to-speech and telephony stand-in: first audio after `firstAudioMs`,
 * then `msPerChar` per character; cancel reports what was heard.
 */
export class FakeVoiceProvider implements VoiceProvider {
  readonly name = "fake";
  readonly spoken: { text: string; outcome: PlaybackOutcome | null }[] = [];
  readonly transfers: { callRef: string; target: string }[] = [];

  constructor(
    private readonly clock: VirtualClock,
    private readonly firstAudioMs = 150,
    private readonly msPerChar = 40,
  ) {}

  speak(
    _callRef: string,
    text: string,
    events: { onFirstAudio: () => void },
  ): PlaybackHandle {
    const entry: { text: string; outcome: PlaybackOutcome | null } = {
      text,
      outcome: null,
    };
    this.spoken.push(entry);
    const startedAt = this.clock.now();
    let resolveDone!: (outcome: PlaybackOutcome) => void;
    const done = new Promise<PlaybackOutcome>((resolve) => {
      resolveDone = resolve;
    });
    const finish = (outcome: PlaybackOutcome) => {
      if (entry.outcome) return entry.outcome;
      entry.outcome = outcome;
      cancelFirst();
      cancelEnd();
      resolveDone(outcome);
      return outcome;
    };
    const cancelFirst = this.clock.setTimer(this.firstAudioMs, () =>
      events.onFirstAudio(),
    );
    const cancelEnd = this.clock.setTimer(
      this.firstAudioMs + text.length * this.msPerChar,
      () => finish({ spokenChars: text.length, interrupted: false }),
    );
    return {
      done,
      cancel: () => {
        const elapsed = this.clock.now() - startedAt - this.firstAudioMs;
        return finish({
          spokenChars: Math.max(
            0,
            Math.min(text.length, Math.floor(elapsed / this.msPerChar)),
          ),
          interrupted: true,
        });
      },
    };
  }

  async transfer(callRef: string, target: string) {
    this.transfers.push({ callRef, target });
  }
}

/** Mirrors the P6.2 voice RPC rules: disclosure, consent, silenced agent. */
export class MemoryVoiceRepository implements VoiceRepository {
  readonly sessions = new Map<
    string,
    {
      organizationId: string;
      disclosureVersion: string;
      consent: "pending" | "granted" | "declined";
      status: "active" | "transferred" | "ended";
      transferReason: string | null;
    }
  >();
  readonly segments: {
    sessionId: string;
    speaker: string;
    body: string;
    interrupted: boolean;
    firstAudioMs: number | null;
  }[] = [];

  private session(organizationId: string, sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (!session || session.organizationId !== organizationId)
      throw new Error("voice_session_not_found");
    return session;
  }

  async start(input: Parameters<VoiceRepository["start"]>[0]) {
    if (!input.disclosureVersion)
      throw new Error("voice_ai_disclosure_required");
    const id = `voice-${input.callRefHash.slice(0, 8)}`;
    if (!this.sessions.has(id))
      this.sessions.set(id, {
        organizationId: input.organizationId,
        disclosureVersion: input.disclosureVersion,
        consent: "pending",
        status: "active",
        transferReason: null,
      });
    return id;
  }

  async recordConsent(input: Parameters<VoiceRepository["recordConsent"]>[0]) {
    const session = this.session(input.organizationId, input.sessionId);
    if (session.consent === "pending")
      session.consent = input.granted ? "granted" : "declined";
    return session.consent as "granted" | "declined";
  }

  async appendSegment(input: Parameters<VoiceRepository["appendSegment"]>[0]) {
    const session = this.session(input.organizationId, input.sessionId);
    if (session.consent !== "granted")
      throw new Error("voice_transcript_consent_required");
    if (session.status === "ended") throw new Error("voice_session_ended");
    if (session.status === "transferred" && input.speaker === "agent")
      throw new Error("voice_agent_silenced");
    this.segments.push({ ...input });
  }

  async transfer(input: Parameters<VoiceRepository["transfer"]>[0]) {
    const session = this.session(input.organizationId, input.sessionId);
    if (session.status === "active") {
      session.status = "transferred";
      session.transferReason = input.reason;
    }
  }

  async end(input: Parameters<VoiceRepository["end"]>[0]) {
    this.session(input.organizationId, input.sessionId).status = "ended";
  }
}
