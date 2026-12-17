import { redirect } from "next/navigation";

/**
 * The step-by-step checklist was replaced by the setup wizard, the single
 * way to set up and publish an assistant. Old links land in the wizard.
 */
export default function OnboardingPage() {
  redirect("/app/setup");
}
