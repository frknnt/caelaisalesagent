import type { CountMap } from "./types";
import { toCountMap } from "./types";

export type StorageObject = { bucket_id: string; name: string };

export type ErasureDependencies = {
  listObjects: (requestId: string) => Promise<StorageObject[]>;
  removeObjects: (bucket: string, paths: string[]) => Promise<void>;
  complete: (requestId: string) => Promise<unknown>;
};

const BATCH = 100;

/**
 * Removes the subject's uploaded files through the Storage API first, then
 * erases the database rows. The database refuses to complete while any file
 * is left, so a storage failure leaves every row in place (fail closed).
 */
export async function completeErasure(
  requestId: string,
  deps: ErasureDependencies,
): Promise<{ files: number; result: CountMap }> {
  const objects = await deps.listObjects(requestId);
  const byBucket = new Map<string, string[]>();
  for (const object of objects) {
    const paths = byBucket.get(object.bucket_id) ?? [];
    paths.push(object.name);
    byBucket.set(object.bucket_id, paths);
  }
  for (const [bucket, paths] of byBucket) {
    for (let index = 0; index < paths.length; index += BATCH)
      await deps.removeObjects(bucket, paths.slice(index, index + BATCH));
  }
  const result = toCountMap(await deps.complete(requestId));
  return { files: objects.length, result };
}
