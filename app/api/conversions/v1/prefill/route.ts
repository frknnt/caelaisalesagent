import { handlePrefill } from "@/lib/conversion-state/prefill-handler";
import {
  prefillFromConversation,
  publicState,
} from "@/lib/conversion-state/repository";
import { conversationRoute } from "@/lib/widget/conversation-route";

export const dynamic = "force-dynamic";

export const POST = conversationRoute(
  "/api/conversions/v1/prefill",
  (request, deps) =>
    handlePrefill(request, {
      ...deps,
      async prefill(input) {
        const context = await prefillFromConversation(input);
        return context ? publicState(context) : null;
      },
    }),
);
