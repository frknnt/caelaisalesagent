/**
 * Provider-independent voice/phone port (P6.2). A telephony or realtime voice
 * provider adapter turns its own stream into these events and plays text
 * through `speak`. No provider SDK is part of this task; the deterministic
 * fake in `lib/testing/fake-voice.ts` implements the same contract.
 */

export interface VoiceClock {
  now(): number;
  setTimer(ms: number, run: () => void): () => void;
}

export interface PlaybackOutcome {
  spokenChars: number;
  interrupted: boolean;
}

export interface PlaybackHandle {
  /** Stops audio at once; returns how much of the text was actually heard. */
  cancel(): PlaybackOutcome;
  readonly done: Promise<PlaybackOutcome>;
}

export interface VoiceProvider {
  readonly name: string;
  speak(
    callRef: string,
    text: string,
    events: { onFirstAudio: () => void },
  ): PlaybackHandle;
  transfer(callRef: string, target: string): Promise<void>;
}

export type VoiceEvent =
  | { type: "caller_speech_started" }
  | { type: "caller_utterance"; text: string }
  | { type: "call_ended" };

export interface VoiceRepository {
  start(input: {
    organizationId: string;
    siteId: string;
    provider: string;
    callRefHash: string;
    disclosureVersion: string;
  }): Promise<string>;
  recordConsent(input: {
    organizationId: string;
    sessionId: string;
    granted: boolean;
    textVersion: string;
  }): Promise<"granted" | "declined">;
  appendSegment(input: {
    organizationId: string;
    sessionId: string;
    speaker: "caller" | "agent" | "human";
    body: string;
    interrupted: boolean;
    firstAudioMs: number | null;
  }): Promise<void>;
  transfer(input: {
    organizationId: string;
    sessionId: string;
    reason: "caller_request" | "agent_handoff" | "risk";
  }): Promise<void>;
  end(input: { organizationId: string; sessionId: string }): Promise<void>;
}

export type VoiceReply = { kind: "answer" | "handoff"; text: string };

/** The agent behind the call. Must honour the abort signal. */
export type VoiceResponder = (input: {
  utterance: string;
  history: readonly { role: "user" | "assistant"; content: string }[];
  signal: AbortSignal;
}) => Promise<VoiceReply>;
