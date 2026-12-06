// Moved to lib/runtime so production code (P6.2 commerce registry) can use
// the same gate without importing a test module.
export { isTestHarnessEnabled } from "@/lib/runtime/harness-gate";
