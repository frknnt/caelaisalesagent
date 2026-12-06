import { handleOrderStatus } from "@/lib/commerce/handlers";
import { commerceRoute } from "@/lib/commerce/route";

export const dynamic = "force-dynamic";

export const POST = commerceRoute(
  "/api/widget/v1/commerce/orders",
  handleOrderStatus,
);
