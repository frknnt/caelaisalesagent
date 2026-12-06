import { describe, expect, it } from "vitest";

import type { AgentTurnResult } from "@/lib/agent/loop";
import { createAgentVoiceResponder } from "@/lib/voice/agent-responder";
import {
  consentAnswer,
  latencyPercentile,
  VOICE_CONSENT_VERSION,
  VOICE_DISCLOSURE_TEXT,
  VOICE_FILLER_TEXT,
  VOICE_FIRST_AUDIO_BUDGET_MS,
  VOICE_TRANSFER_TEXT,
  VoiceSessionController,
  wantsHuman,
} from "@/lib/voice/session";
import type { VoiceReply, VoiceResponder } from "@/lib/voice/types";
import { PRICE_UNVERIFIED_TEXT } from "@/lib/commerce/price-guard";
import {
  FakeVoiceProvider,
  MemoryVoiceRepository,
  VirtualClock,
} from "@/lib/testing/fake-voice";

const org = "a0000000-0000-4000-8000-000000000001";
const site = "a0000000-0000-4000-8000-000000000101";

/** Responder that answers after `delayMs` of virtual time. */
function scripted(
  clock: VirtualClock,
  replies: readonly (VoiceReply & { delayMs: number })[],
) {
  const calls: { utterance: string; aborted: () => boolean }[] = [];
  let index = 0;
  const responder: VoiceResponder = async ({ utterance, signal }) => {
    calls.push({ utterance, aborted: () => signal.aborted });
    const reply = replies[Math.min(index, replies.length - 1)]!;
    index += 1;
    await clock.sleep(reply.delayMs, signal);
    return { kind: reply.kind, text: reply.text };
  };
  return { responder, calls };
}

function setup(responder: VoiceResponder, clock = new VirtualClock()) {
  const provider = new FakeVoiceProvider(clock, 150, 20);
  const repository = new MemoryVoiceRepository();
  const controller = new VoiceSessionController({
    organizationId: org,
    siteId: site,
    callRef: "call-0001",
    transferTarget: "sales-queue",
    provider,
    repository,
    responder,
    clock,
  });
  return { clock, provider, repository, controller };
}

async function startWithConsent(
  context: ReturnType<typeof setup>,
  answer = "Evet",
) {
  const started = context.controller.start();
  await context.clock.advance(10_000);
  await started;
  const consent = context.controller.handle({
    type: "caller_utterance",
    text: answer,
  });
  await context.clock.advance(10_000);
  await consent;
}

describe("voice session: disclosure and consent", () => {
  it("discloses AI before the session row exists and records consent with its version", async () => {
    const clock = new VirtualClock();
    const { responder } = scripted(clock, [
      { kind: "answer", text: "Tamam.", delayMs: 100 },
    ]);
    const context = setup(responder, clock);
    const started = context.controller.start();
    expect(context.repository.sessions.size).toBe(0);
    await clock.advance(149);
    expect(context.repository.sessions.size).toBe(0);
    await clock.advance(10_000);
    await started;
    expect(context.provider.spoken[0]!.text).toBe(VOICE_DISCLOSURE_TEXT);
    expect(VOICE_DISCLOSURE_TEXT).toMatch(/yapay zeka/);
    expect(VOICE_DISCLOSURE_TEXT).toMatch(/temsilci/);
    const [session] = [...context.repository.sessions.values()];
    expect(session!.consent).toBe("pending");
    await startWithConsent(context, "Evet");
    expect(session!.consent).toBe("granted");
    expect(VOICE_CONSENT_VERSION).toMatch(/^voice-consent-/);
  });

  it("writes no transcript without consent but still serves the caller", async () => {
    const clock = new VirtualClock();
    const { responder, calls } = scripted(clock, [
      { kind: "answer", text: "Kargo iki is gunu surer.", delayMs: 200 },
    ]);
    const context = setup(responder, clock);
    await startWithConsent(context, "Hayir");
    const turn = context.controller.handle({
      type: "caller_utterance",
      text: "Kargo ne kadar surer?",
    });
    await clock.advance(10_000);
    await turn;
    expect(calls).toHaveLength(1);
    expect(context.provider.spoken.at(-1)!.text).toBe(
      "Kargo iki is gunu surer.",
    );
    expect(context.repository.segments).toHaveLength(0);
  });

  it("asks once more on an unclear answer, then treats silence as no", async () => {
    const clock = new VirtualClock();
    const context = setup(
      scripted(clock, [{ kind: "answer", text: "x", delayMs: 1 }]).responder,
      clock,
    );
    await startWithConsent(context, "Bilmiyorum");
    expect([...context.repository.sessions.values()][0]!.consent).toBe(
      "pending",
    );
    const second = context.controller.handle({
      type: "caller_utterance",
      text: "Emin degilim",
    });
    await clock.advance(10_000);
    await second;
    expect([...context.repository.sessions.values()][0]!.consent).toBe(
      "declined",
    );
    expect(consentAnswer("Evet, kaydedebilirsiniz")).toBe("yes");
    expect(consentAnswer("hayır")).toBe("no");
  });
});

describe("voice session: latency", () => {
  it("keeps first audio within budget for normal turns (p95 over 20 turns)", async () => {
    const clock = new VirtualClock();
    const delays = Array.from({ length: 20 }, (_, i) => 150 + ((i * 97) % 500));
    const { responder } = scripted(
      clock,
      delays.map((delayMs, i) => ({
        kind: "answer" as const,
        text: `Cevap ${i}`,
        delayMs,
      })),
    );
    const context = setup(responder, clock);
    await startWithConsent(context);
    for (let i = 0; i < delays.length; i += 1) {
      const turn = context.controller.handle({
        type: "caller_utterance",
        text: `Soru ${i}`,
      });
      await clock.advance(10_000);
      await turn;
    }
    expect(context.controller.metrics).toHaveLength(20);
    // Responder time + 150 ms provider first audio, measured on the clock.
    expect(context.controller.metrics[0]!.firstAudioMs).toBe(delays[0]! + 150);
    expect(
      latencyPercentile(context.controller.metrics, 95),
    ).toBeLessThanOrEqual(VOICE_FIRST_AUDIO_BUDGET_MS);
    const stored = context.repository.segments.filter(
      (segment) => segment.speaker === "agent",
    );
    expect(stored.every((segment) => segment.firstAudioMs !== null)).toBe(true);
  });

  it("plays a filler when the agent is slow, so the caller hears something within budget", async () => {
    const clock = new VirtualClock();
    const { responder } = scripted(clock, [
      { kind: "answer", text: "Siparisiniz kargoda.", delayMs: 3_000 },
    ]);
    const context = setup(responder, clock);
    await startWithConsent(context);
    const turn = context.controller.handle({
      type: "caller_utterance",
      text: "Siparisim nerede?",
    });
    await clock.advance(10_000);
    await turn;
    const metric = context.controller.metrics[0]!;
    expect(metric.usedFiller).toBe(true);
    expect(metric.firstAudioMs).toBe(700 + 150);
    expect(metric.firstAudioMs).toBeLessThanOrEqual(
      VOICE_FIRST_AUDIO_BUDGET_MS,
    );
    expect(context.provider.spoken.map((entry) => entry.text)).toContain(
      VOICE_FILLER_TEXT,
    );
    // The filler is not part of the transcript.
    expect(
      context.repository.segments.some((s) => s.body === VOICE_FILLER_TEXT),
    ).toBe(false);
  });

  it("hands off to a human when the agent does not answer in time", async () => {
    const clock = new VirtualClock();
    const { responder, calls } = scripted(clock, [
      { kind: "answer", text: "Cok gec cevap", delayMs: 60_000 },
    ]);
    const context = setup(responder, clock);
    await startWithConsent(context);
    const turn = context.controller.handle({
      type: "caller_utterance",
      text: "Iade nasil yapilir?",
    });
    await clock.advance(20_000);
    await turn;
    expect(calls[0]!.aborted()).toBe(true);
    expect(context.controller.phase).toBe("transferred");
    expect(context.provider.transfers).toEqual([
      { callRef: "call-0001", target: "sales-queue" },
    ]);
    expect(context.provider.spoken.map((e) => e.text)).not.toContain(
      "Cok gec cevap",
    );
  });
});

describe("voice session: interruption", () => {
  it("stops audio on barge-in and stores only what the caller heard", async () => {
    const clock = new VirtualClock();
    const long =
      "Bu urunun uc farkli boyutu var ve her birinin kullanimi farklidir, size en uygununu bulalim.";
    const { responder } = scripted(clock, [
      { kind: "answer", text: long, delayMs: 100 },
      { kind: "answer", text: "Elbette, kucuk boy.", delayMs: 100 },
    ]);
    const context = setup(responder, clock);
    await startWithConsent(context);
    const turn = context.controller.handle({
      type: "caller_utterance",
      text: "Hangi boyu almaliyim?",
    });
    // 100 ms answer + 150 ms first audio + 30 chars at 20 ms.
    await clock.advance(100 + 150 + 600);
    await context.controller.handle({ type: "caller_speech_started" });
    await turn;
    const playback = context.provider.spoken.find((e) => e.text === long)!;
    expect(playback.outcome).toEqual({ spokenChars: 30, interrupted: true });
    const agent = context.repository.segments.filter(
      (segment) => segment.speaker === "agent",
    );
    expect(agent).toHaveLength(1);
    expect(agent[0]!.interrupted).toBe(true);
    expect(agent[0]!.body).toBe(`${long.slice(0, 30).trim()}...`);

    const next = context.controller.handle({
      type: "caller_utterance",
      text: "Kucuk olan yeter",
    });
    await clock.advance(10_000);
    await next;
    expect(context.provider.spoken.at(-1)!.text).toBe("Elbette, kucuk boy.");
  });

  it("drops a late answer when the caller talks again before it is spoken", async () => {
    const clock = new VirtualClock();
    const { responder, calls } = scripted(clock, [
      { kind: "answer", text: "Eski soruya cevap", delayMs: 500 },
      { kind: "answer", text: "Yeni soruya cevap", delayMs: 100 },
    ]);
    const context = setup(responder, clock);
    await startWithConsent(context);
    const first = context.controller.handle({
      type: "caller_utterance",
      text: "Fiyat?",
    });
    await clock.advance(200);
    await context.controller.handle({ type: "caller_speech_started" });
    const second = context.controller.handle({
      type: "caller_utterance",
      text: "Pardon, stok var mi?",
    });
    await clock.advance(10_000);
    await Promise.all([first, second]);
    expect(calls[0]!.aborted()).toBe(true);
    const spoken = context.provider.spoken.map((entry) => entry.text);
    expect(spoken).not.toContain("Eski soruya cevap");
    expect(spoken).toContain("Yeni soruya cevap");
  });
});

describe("voice session: human transfer", () => {
  it("transfers on request and the agent stays silent afterwards", async () => {
    const clock = new VirtualClock();
    const { responder, calls } = scripted(clock, [
      { kind: "answer", text: "Cevap", delayMs: 100 },
    ]);
    const context = setup(responder, clock);
    await startWithConsent(context);
    const turn = context.controller.handle({
      type: "caller_utterance",
      text: "Bir temsilciyle gorusmek istiyorum",
    });
    await clock.advance(10_000);
    await turn;
    expect(context.controller.phase).toBe("transferred");
    expect(context.provider.spoken.at(-1)!.text).toBe(VOICE_TRANSFER_TEXT);
    const after = context.controller.handle({
      type: "caller_utterance",
      text: "Alo?",
    });
    await clock.advance(10_000);
    await after;
    expect(calls).toHaveLength(0);
    expect(context.provider.spoken.at(-1)!.text).toBe(VOICE_TRANSFER_TEXT);
    const session = [...context.repository.sessions.values()][0]!;
    expect(session.status).toBe("transferred");
    expect(session.transferReason).toBe("caller_request");
    expect(wantsHuman("müşteri hizmetleri lütfen")).toBe(true);
  });

  it("speaks the guarded text, never an invented price, and hands off on agent handoff", async () => {
    const invented: AgentTurnResult = {
      status: "answered",
      text: "Bu urun 199,90 TL.",
      promptVersion: "v",
      steps: 1,
      costMicros: 0,
      effects: [],
      toolProposals: [],
      toolOutputs: [],
    };
    const priced = createAgentVoiceResponder(async () => invented);
    const reply = await priced({
      utterance: "Fiyat ne?",
      history: [],
      signal: new AbortController().signal,
    });
    expect(reply).toEqual({ kind: "answer", text: PRICE_UNVERIFIED_TEXT });

    const handoff = createAgentVoiceResponder(async () => ({
      status: "handoff",
      reason: "unavailable",
      text: "Aktarim",
      promptVersion: "v",
      steps: 0,
      costMicros: 0,
    }));
    expect(
      (
        await handoff({
          utterance: "x",
          history: [],
          signal: new AbortController().signal,
        })
      ).kind,
    ).toBe("handoff");
  });
});
