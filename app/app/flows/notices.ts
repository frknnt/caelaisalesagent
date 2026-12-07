export type Notice = { tone: "ok" | "error"; text: string };

export const NOTICES: Record<string, Notice> = {
  draft_saved: {
    tone: "ok",
    text: "Draft saved as a new form version. Visitors still see the published version.",
  },
  published: {
    tone: "ok",
    text: "Published. New sessions use this version; open sessions keep theirs.",
  },
  rolled_back: {
    tone: "ok",
    text: "Rolled back. The earlier version and its canvas are live again.",
  },
  cloned: {
    tone: "ok",
    text: "Template cloned as a draft form on this site. Review it, then publish.",
  },
  update_applied: {
    tone: "ok",
    text: "Template update saved as a draft. Nothing changed for visitors until you publish.",
  },
  template_submitted: {
    tone: "ok",
    text: "Template version stored and scanned. Check its status below.",
  },
  review_approved: { tone: "ok", text: "Approved. The version is now listed." },
  review_rejected: {
    tone: "ok",
    text: "Rejected. The version stays unlisted.",
  },
  canvas_invalid: {
    tone: "error",
    text: "The canvas has problems (see the issue list). Nothing was saved.",
  },
  invalid_input: { tone: "error", text: "Some input was missing or invalid." },
  name_taken: {
    tone: "error",
    text: "That name is already used. Choose another name.",
  },
  flow_broken_connector: {
    tone: "error",
    text: "A tool node points to a connector that is missing, disabled, expired or for another site. Nothing changed.",
  },
  flow_dead_end: {
    tone: "error",
    text: "A node is not attached to any step (dead end). Nothing changed.",
  },
  flow_unreachable_field: {
    tone: "error",
    text: "A condition can never be met, so its field is unreachable. Nothing changed.",
  },
  flow_missing_result_template: {
    tone: "error",
    text: "A result node needs a published result template of this site.",
  },
  flow_missing_route: {
    tone: "error",
    text: "A route node points to a qualification route that no longer exists.",
  },
  flow_invalid_layout: {
    tone: "error",
    text: "The canvas layout was invalid.",
  },
  invalid_conversion_schema: {
    tone: "error",
    text: "The form failed validation (for example a condition reading a later answer). Nothing changed.",
  },
  draft_conflict: {
    tone: "error",
    text: "Someone saved a newer draft. Reload and apply your change again.",
  },
  publish_conflict: {
    tone: "error",
    text: "Only the current draft can be published.",
  },
  rollback_conflict: {
    tone: "error",
    text: "That version cannot be rolled back to.",
  },
  flow_permission_denied: {
    tone: "error",
    text: "Your role cannot make this change.",
  },
  flow_template_not_available: {
    tone: "error",
    text: "That template version is not available: it is private, blocked or still waiting for review.",
  },
  flow_template_scan_failed: {
    tone: "error",
    text: "The security scan found a problem, so the version cannot be approved.",
  },
  flow_template_integrity: {
    tone: "error",
    text: "The template content does not match its fingerprint and was not used.",
  },
  flow_review_permission_denied: {
    tone: "error",
    text: "Only Cael marketplace reviewers can review public templates.",
  },
  flow_review_own_template: {
    tone: "error",
    text: "Reviewers cannot review templates of their own organization.",
  },
  flow_review_not_pending: {
    tone: "error",
    text: "That version was already decided.",
  },
  flow_review_note_required: {
    tone: "error",
    text: "Write a review note (3 to 500 characters).",
  },
  flow_update_not_newer: {
    tone: "error",
    text: "That version is not newer than the clone.",
  },
  action_failed: {
    tone: "error",
    text: "The action failed. Nothing was changed.",
  },
};

export function noticeFor(code: string | null): Notice | null {
  return code ? (NOTICES[code] ?? NOTICES.action_failed!) : null;
}
