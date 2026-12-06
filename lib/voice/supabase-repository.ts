import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

import type { VoiceRepository } from "./types";

/** Service-role RPCs; the database enforces disclosure, consent and silence. */
export const supabaseVoiceRepository: VoiceRepository = {
  async start(input) {
    const { data, error } = await createAdminClient().rpc(
      "voice_start_session",
      {
        p_organization_id: input.organizationId,
        p_site_id: input.siteId,
        p_provider: input.provider,
        p_call_ref_hash: input.callRefHash,
        p_disclosure_version: input.disclosureVersion,
      },
    );
    if (error || !data) throw new Error("VOICE_SESSION_START_FAILED");
    return data;
  },
  async recordConsent(input) {
    const { data, error } = await createAdminClient().rpc(
      "voice_record_consent",
      {
        p_organization_id: input.organizationId,
        p_session_id: input.sessionId,
        p_granted: input.granted,
        p_text_version: input.textVersion,
      },
    );
    if (error || (data !== "granted" && data !== "declined"))
      throw new Error("VOICE_CONSENT_FAILED");
    return data;
  },
  async appendSegment(input) {
    const { error } = await createAdminClient().rpc("voice_append_segment", {
      p_organization_id: input.organizationId,
      p_session_id: input.sessionId,
      p_speaker: input.speaker,
      p_body: input.body,
      p_interrupted: input.interrupted,
      ...(input.firstAudioMs === null
        ? {}
        : { p_first_audio_ms: input.firstAudioMs }),
    });
    if (error) throw new Error("VOICE_SEGMENT_FAILED");
  },
  async transfer(input) {
    const { error } = await createAdminClient().rpc("voice_transfer_session", {
      p_organization_id: input.organizationId,
      p_session_id: input.sessionId,
      p_reason: input.reason,
    });
    if (error) throw new Error("VOICE_TRANSFER_FAILED");
  },
  async end(input) {
    const { error } = await createAdminClient().rpc("voice_end_session", {
      p_organization_id: input.organizationId,
      p_session_id: input.sessionId,
    });
    if (error) throw new Error("VOICE_END_FAILED");
  },
};
