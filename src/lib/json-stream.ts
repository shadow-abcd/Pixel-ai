// Streams a JSON response incrementally so large exports never build one
// giant object/string in memory (accounts with GBs of base64 media used to
// OOM the function). The builder writes chunks in document order; if it
// throws mid-stream the client receives a truncated body (logged server-side)
// instead of the process running out of memory.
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
