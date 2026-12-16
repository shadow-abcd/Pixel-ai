// Streams a JSON response incrementally so large exports never build one
// giant object/string in memory (accounts with GBs of base64 media used to
// OOM the function). The builder writes chunks in document order; if it
// throws mid-stream the client receives a truncated body (logged server-side)
// instead of the process running out of memory.
// Keyset pagination drain: fetches one batch at a time and hands it to
// `process` before asking for the next, so exports never hold more than one
// batch in memory. Stops on the first empty batch and returns how many
// batches were processed.
export async function forEachKeysetBatch<T>(
  fetchBatch: () => Promise<T[]>,
  processBatch: (batch: T[]) => Promise<void> | void,
): Promise<number> {
  let processed = 0;
  for (;;) {
    const batch = await fetchBatch();
    if (!batch.length) return processed;
    await processBatch(batch);
    processed += 1;
  }
}

export function streamedJson(
  build: (write: (chunk: string) => void) => Promise<void>,
  headers: Record<string, string>,
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let finished = false;
      const write = (chunk: string) => {
        if (!finished) controller.enqueue(encoder.encode(chunk));
      };
      try {
        await build(write);
        finished = true;
        controller.close();
      } catch (error) {
        finished = true;
        console.error("Streaming JSON response failed", error);
        controller.error(error);
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store", ...headers } });
}
