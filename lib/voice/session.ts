import { createHash } from "node:crypto";

import type {
  PlaybackHandle,
  VoiceClock,
  VoiceEvent,
  VoiceProvider,
  VoiceReply,
  VoiceRepository,
  VoiceResponder,
} from "./types";

export const VOICE_DISCLOSURE_VERSION = "ai-voice-2026-12-06";
export const VOICE_CONSENT_VERSION = "voice-consent-2026-12-06";

/** Played before anything else: who is speaking and what is recorded. */
export const VOICE_DISCLOSURE_TEXT =
  "Merhaba, ben bir yapay zeka asistaniyim. Istediginiz an temsilci diyerek bir insana baglanabilirsiniz. Gorusmenin yazili dokumunu hizmet kalitesi icin kaydetmemize izin veriyor musunuz? Evet veya hayir diyebilirsiniz.";
export const VOICE_CONSENT_REPEAT_TEXT =
  "Kayit icin lutfen yalnizca evet ya da hayir deyin.";
export const VOICE_CONSENT_GRANTED_TEXT =
  "Tesekkurler, dokum kaydedilecek. Size nasil yardimci olabilirim?";
export const VOICE_CONSENT_DECLINED_TEXT =
  "Anlasildi, dokum kaydedilmeyecek. Size nasil yardimci olabilirim?";
export const VOICE_FILLER_TEXT = "Bir saniye, kontrol ediyorum.";
export const VOICE_TRANSFER_TEXT =
  "Sizi simdi bir temsilciye aktariyorum, lutfen hatta kalin.";

/** First audio after the caller stops talking must come within this. */
export const VOICE_FIRST_AUDIO_BUDGET_MS = 1200;
const DEFAULT_FILLER_AFTER_MS = 700;
const DEFAULT_RESPONDER_TIMEOUT_MS = 6000;

const YES =
  /^(evet|olur|tamam|kabul|onayl[ıi]yorum|izin veriyorum|evet kaydedin)\b/iu;
const NO = /^(hay[ıi]r|istemiyorum|kaydetmeyin|izin vermiyorum|yok)\b/iu;
const TRANSFER =
  /(^|[^\p{L}])(temsilci|insan(?:la|a)?(?=[^\p{L}]|$)|yetkili|operat[öo]r|m[üu][şs]teri hizmetleri)/iu;

export function consentAnswer(text: string): "yes" | "no" | null {
  const value = text.trim().toLocaleLowerCase("tr");
  if (YES.test(value)) return "yes";
  if (NO.test(value)) return "no";
  return null;
}

export function wantsHuman(text: string) {
  return TRANSFER.test(text.toLocaleLowerCase("tr"));
}

export function callRefHash(provider: string, callRef: string) {
  return createHash("sha256").update(`${provider}:${callRef}`).digest("hex");
}

type Phase = "idle" | "consent" | "conversation" | "transferred" | "ended";

export interface VoiceTurnMetric {
  firstAudioMs: number;
  usedFiller: boolean;
}

/**
 * One phone call. Order is fixed: AI disclosure (with the transfer option and
 * the consent question), consent, conversation. Transcript rows are written
 * only after the caller said yes. Barge-in stops audio at once and keeps only
 * what was heard; a late answer to an interrupted turn is dropped. After a
 * transfer the agent never speaks again.
 */
export class VoiceSessionController {
  readonly metrics: VoiceTurnMetric[] = [];
  phase: Phase = "idle";
  sessionId: string | null = null;
  private consent: "pending" | "granted" | "declined" = "pending";
  private consentRetries = 0;
  private generation = 0;
  private current: { handle: PlaybackHandle; text: string } | null = null;
  private pendingAbort: AbortController | null = null;
  private readonly history: { role: "user" | "assistant"; content: string }[] =
    [];

  constructor(
    private readonly deps: {
      organizationId: string;
      siteId: string;
      callRef: string;
      transferTarget: string;
      provider: VoiceProvider;
      repository: VoiceRepository;
      responder: VoiceResponder;
      clock: VoiceClock;
      fillerAfterMs?: number;
      responderTimeoutMs?: number;
    },
  ) {}

  async start() {
    if (this.phase !== "idle") return;
    this.phase = "consent";
    const played = this.play(VOICE_DISCLOSURE_TEXT, null);
    await played.firstAudio;
    // The session row exists only once the disclosure is audible.
    this.sessionId = await this.deps.repository.start({
      organizationId: this.deps.organizationId,
      siteId: this.deps.siteId,
      provider: this.deps.provider.name,
      callRefHash: callRefHash(this.deps.provider.name, this.deps.callRef),
      disclosureVersion: VOICE_DISCLOSURE_VERSION,
    });
    await played.done;
  }

  async handle(event: VoiceEvent) {
    if (event.type === "call_ended") return this.end();
    if (this.phase === "transferred" || this.phase === "ended") return;
    if (event.type === "caller_speech_started") return this.bargeIn();
    return this.onUtterance(event.text.slice(0, 2000));
  }

  private async onUtterance(text: string) {
    if (!text.trim()) return;
    if (this.phase === "consent") return this.onConsent(text);
    if (this.phase !== "conversation") return;
    await this.record("caller", text, false, null);
    if (wantsHuman(text)) return this.transfer("caller_request");
    this.history.push({ role: "user", content: text });

    this.pendingAbort?.abort();
    const generation = ++this.generation;
    const abort = new AbortController();
    this.pendingAbort = abort;
    const startedAt = this.deps.clock.now();
    let firstAudioAt: number | null = null;
    let usedFiller = false;
    const markAudio = () => {
      if (firstAudioAt === null) firstAudioAt = this.deps.clock.now();
    };

    const cancelFiller = this.deps.clock.setTimer(
      this.deps.fillerAfterMs ?? DEFAULT_FILLER_AFTER_MS,
      () => {
        if (generation !== this.generation || firstAudioAt !== null) return;
        usedFiller = true;
        this.current = {
          handle: this.deps.provider.speak(
            this.deps.callRef,
            VOICE_FILLER_TEXT,
            {
              onFirstAudio: markAudio,
            },
          ),
          text: VOICE_FILLER_TEXT,
        };
      },
    );
    let reply: VoiceReply;
    try {
      reply = await this.withTimeout(
        this.deps.responder({
          utterance: text,
          history: [...this.history],
          signal: abort.signal,
        }),
        abort,
      );
    } catch {
      reply = { kind: "handoff", text: VOICE_TRANSFER_TEXT };
    } finally {
      cancelFiller();
    }
    if (generation !== this.generation || this.phase !== "conversation") return;
    this.pendingAbort = null;
    // A filler still talking is cut, it was never part of the answer.
    if (this.current?.text === VOICE_FILLER_TEXT) {
      this.current.handle.cancel();
      this.current = null;
    }
    if (reply.kind === "handoff") return this.transfer("agent_handoff");
    this.history.push({ role: "assistant", content: reply.text });
    const played = this.play(reply.text, markAudio);
    await played.firstAudio;
    const firstAudioMs = (firstAudioAt ?? this.deps.clock.now()) - startedAt;
    this.metrics.push({ firstAudioMs, usedFiller });
    const outcome = await played.done;
    if (!outcome.interrupted)
      await this.record("agent", reply.text, false, firstAudioMs);
  }

  private async onConsent(text: string) {
    const answer = consentAnswer(text);
    if (answer === null && this.consentRetries === 0) {
      this.consentRetries += 1;
      await this.play(VOICE_CONSENT_REPEAT_TEXT, null).done;
      return;
    }
    const granted = answer === "yes";
    this.consent = await this.deps.repository.recordConsent({
      organizationId: this.deps.organizationId,
      sessionId: this.requireSession(),
      granted,
      textVersion: VOICE_CONSENT_VERSION,
    });
    this.phase = "conversation";
    await this.play(
      this.consent === "granted"
        ? VOICE_CONSENT_GRANTED_TEXT
        : VOICE_CONSENT_DECLINED_TEXT,
      null,
    ).done;
  }

  private async bargeIn() {
    // A pending answer to the previous utterance is no longer wanted.
    this.generation += 1;
    this.pendingAbort?.abort();
    this.pendingAbort = null;
    const current = this.current;
    if (!current) return;
    this.current = null;
    const outcome = current.handle.cancel();
    if (current.text === VOICE_FILLER_TEXT || this.phase !== "conversation")
      return;
    const heard = current.text.slice(0, outcome.spokenChars).trim();
    // The caller only heard this part; the history must not claim more.
    const last = this.history.at(-1);
    if (last?.role === "assistant" && last.content === current.text)
      last.content = heard ? `${heard}...` : "";
    if (heard) await this.record("agent", `${heard}...`, true, null);
  }

  private async transfer(reason: "caller_request" | "agent_handoff") {
    this.generation += 1;
    this.pendingAbort?.abort();
    this.current?.handle.cancel();
    this.current = null;
    // Silent from here on: later caller events are ignored by the agent.
    this.phase = "transferred";
    await this.play(VOICE_TRANSFER_TEXT, null).done;
    await this.deps.repository.transfer({
      organizationId: this.deps.organizationId,
      sessionId: this.requireSession(),
      reason,
    });
    await this.deps.provider.transfer(
      this.deps.callRef,
      this.deps.transferTarget,
    );
  }

  private async end() {
    if (this.phase === "ended") return;
    this.generation += 1;
    this.pendingAbort?.abort();
    this.current?.handle.cancel();
    this.current = null;
    this.phase = "ended";
    if (this.sessionId)
      await this.deps.repository.end({
        organizationId: this.deps.organizationId,
        sessionId: this.sessionId,
      });
  }

  private play(text: string, onFirstAudio: (() => void) | null) {
    let resolveFirst!: () => void;
    const firstAudio = new Promise<void>((resolve) => {
      resolveFirst = resolve;
    });
    const handle = this.deps.provider.speak(this.deps.callRef, text, {
      onFirstAudio: () => {
        onFirstAudio?.();
        resolveFirst();
      },
    });
    this.current = { handle, text };
    const done = handle.done.then((outcome) => {
      resolveFirst();
      if (this.current?.handle === handle) this.current = null;
      return outcome;
    });
    return { firstAudio, done };
  }

  private withTimeout(work: Promise<VoiceReply>, abort: AbortController) {
    return new Promise<VoiceReply>((resolve, reject) => {
      const cancel = this.deps.clock.setTimer(
        this.deps.responderTimeoutMs ?? DEFAULT_RESPONDER_TIMEOUT_MS,
        () => {
          abort.abort();
          reject(new Error("VOICE_RESPONDER_TIMEOUT"));
        },
      );
      work.then(
        (value) => {
          cancel();
          resolve(value);
        },
        (error: unknown) => {
          cancel();
          reject(error instanceof Error ? error : new Error("VOICE_RESPONDER"));
        },
      );
    });
  }

  private async record(
    speaker: "caller" | "agent",
    body: string,
    interrupted: boolean,
    firstAudioMs: number | null,
  ) {
    if (this.consent !== "granted" || !this.sessionId) return;
    await this.deps.repository.appendSegment({
      organizationId: this.deps.organizationId,
      sessionId: this.sessionId,
      speaker,
      body: body.slice(0, 2000),
      interrupted,
      firstAudioMs,
    });
  }

  private requireSession() {
    if (!this.sessionId) throw new Error("VOICE_SESSION_NOT_STARTED");
    return this.sessionId;
  }
}

/** Nearest-rank percentile of the first-audio latencies. */
export function latencyPercentile(
  metrics: readonly VoiceTurnMetric[],
  p: number,
) {
  if (!metrics.length) return 0;
  const sorted = metrics
    .map((metric) => metric.firstAudioMs)
    .sort((a, b) => a - b);
  return sorted[
    Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
  ]!;
}
