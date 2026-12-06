import "server-only";

import type { Json } from "@/db/database.types";
import { createAdminClient } from "@/lib/supabase/admin";

import type {
  CommerceRepository,
  ConfirmOutcome,
  PaymentApplied,
  StoredCheckout,
} from "./repository";
import type { CartLine } from "./types";

const confirmErrors: Record<string, ConfirmOutcome["status"]> = {
  commerce_checkout_not_found: "not_found",
  commerce_checkout_not_confirmable: "not_confirmable",
  commerce_checkout_expired: "expired",
  commerce_quote_changed: "quote_changed",
  commerce_redirect_invalid: "redirect_invalid",
};

function knownError(message: string | undefined, codes: readonly string[]) {
  return codes.find((code) => message?.includes(code)) ?? null;
}

/** Service-role RPC calls; the database re-checks tenant, session and quote. */
export const supabaseCommerceRepository: CommerceRepository = {
  async createCheckout(input) {
    const { data, error } = await createAdminClient().rpc(
      "commerce_create_checkout",
      {
        p_organization_id: input.organizationId,
        p_site_id: input.siteId,
        p_widget_session_id: input.widgetSessionId,
        p_provider: input.provider,
        p_idempotency_key: input.idempotencyKey,
        p_currency: input.currency,
        p_lines: input.lines as unknown as Json,
        p_quote_hash: input.quoteHash,
      },
    );
    if (error || !data) throw new Error("COMMERCE_CHECKOUT_CREATE_FAILED");
    return data;
  },

  async getCheckout(input) {
    const { data, error } = await createAdminClient()
      .from("commerce_checkouts")
      .select(
        "id, provider, status, currency, lines, total_minor, quote_hash, idempotency_key, redirect_url, expires_at",
      )
      .eq("organization_id", input.organizationId)
      .eq("id", input.checkoutId)
      .eq("widget_session_id", input.widgetSessionId)
      .maybeSingle();
    if (error) throw new Error("COMMERCE_CHECKOUT_READ_FAILED");
    if (!data) return null;
    return {
      id: data.id,
      provider: data.provider,
      status: data.status as StoredCheckout["status"],
      currency: data.currency,
      lines: data.lines as unknown as CartLine[],
      totalMinor: Number(data.total_minor),
      quoteHash: data.quote_hash,
      idempotencyKey: data.idempotency_key,
      redirectUrl: data.redirect_url,
      expiresAt: data.expires_at,
    };
  },

  async confirmCheckout(input) {
    const { data, error } = await createAdminClient().rpc(
      "commerce_confirm_checkout",
      {
        p_organization_id: input.organizationId,
        p_checkout_id: input.checkoutId,
        p_widget_session_id: input.widgetSessionId,
        p_quote_hash: input.quoteHash,
        p_provider_ref: input.providerRef,
        p_redirect_url: input.redirectUrl,
      },
    );
    if (error) {
      const code = knownError(error.message, Object.keys(confirmErrors));
      if (code) return { status: confirmErrors[code]! } as ConfirmOutcome;
      throw new Error("COMMERCE_CHECKOUT_CONFIRM_FAILED");
    }
    return { status: "redirect", redirectUrl: data };
  },

  async applyPaymentEvent(input) {
    const { data, error } = await createAdminClient().rpc(
      "commerce_apply_payment_event",
      {
        p_provider: input.provider,
        p_event_id: input.eventId,
        p_provider_ref: input.providerRef,
        p_outcome: input.outcome,
        p_amount_minor: input.amountMinor,
        p_currency: input.currency,
        p_order_ref: input.orderRef,
        p_customer_contact_hash: input.customerContactHash,
      },
    );
    if (error) {
      if (knownError(error.message, ["commerce_checkout_unknown"]))
        return "unknown_checkout";
      throw new Error("COMMERCE_PAYMENT_EVENT_FAILED");
    }
    return data as PaymentApplied;
  },

  async updateOrderStatus(input) {
    const { error } = await createAdminClient().rpc(
      "commerce_update_order_status",
      {
        p_organization_id: input.organizationId,
        p_provider: input.provider,
        p_order_ref: input.orderRef,
        p_status: input.status,
      },
    );
    if (error) {
      if (knownError(error.message, ["commerce_order_not_found"])) return false;
      throw new Error("COMMERCE_ORDER_STATUS_FAILED");
    }
    return true;
  },

  async startIdentityChallenge(input) {
    const { data, error } = await createAdminClient().rpc(
      "commerce_start_identity_challenge",
      {
        p_organization_id: input.organizationId,
        p_site_id: input.siteId,
        p_widget_session_id: input.widgetSessionId,
        p_contact_hash: input.contactHash,
        p_code_hash: input.codeHash,
      },
    );
    if (error) {
      if (knownError(error.message, ["commerce_identity_rate_limited"]))
        return { rateLimited: true };
      throw new Error("COMMERCE_IDENTITY_START_FAILED");
    }
    return { challengeId: data };
  },

  async verifyIdentityChallenge(input) {
    const { data, error } = await createAdminClient().rpc(
      "commerce_verify_identity_challenge",
      {
        p_organization_id: input.organizationId,
        p_challenge_id: input.challengeId,
        p_widget_session_id: input.widgetSessionId,
        p_code_hash: input.codeHash,
      },
    );
    if (error) throw new Error("COMMERCE_IDENTITY_VERIFY_FAILED");
    return data === true;
  },

  async verifiedOrderStatus(input) {
    const { data, error } = await createAdminClient().rpc(
      "commerce_verified_order_status",
      {
        p_organization_id: input.organizationId,
        p_widget_session_id: input.widgetSessionId,
        p_challenge_id: input.challengeId,
        p_order_ref: input.orderRef,
      },
    );
    if (error) throw new Error("COMMERCE_ORDER_LOOKUP_FAILED");
    const row = data?.[0];
    if (!row) return null;
    return {
      orderRef: row.order_ref,
      status: row.status,
      totalMinor: Number(row.total_minor),
      currency: row.currency,
      updatedAt: row.updated_at,
    };
  },
};
