"use client";

type ProgressCallback = (progress: number, label: string) => void;
type OutputItem = { generated_text?: string | Array<{ role?: string; content?: string }> };
type Generator = (input: string | Array<{ role: "system" | "user" | "assistant"; content: string }>, options?: Record<string, unknown>) => Promise<OutputItem[]>;

type LocalModel = { generate: Generator; tokenizer: unknown; TextStreamer: new (tokenizer: unknown, options: Record<string, unknown>) => unknown; device: string };
let modelPromise: Promise<LocalModel> | null = null;
let ttsPromise: Promise<import("kokoro-js").KokoroTTS> | null = null;

const MODEL = "onnx-community/Qwen2.5-0.5B-Instruct";

export async function loadTextModel(onProgress?: ProgressCallback): Promise<LocalModel> {
  if (!modelPromise) {
    modelPromise = (async () => {
      const hf = await import("@huggingface/transformers");
      hf.env.allowLocalModels = false;
      hf.env.allowRemoteModels = true;
      hf.env.useBrowserCache = true;
      const progress_callback = (event: { status?: string; progress?: number; file?: string; name?: string }) => {
        if (event.status === "progress" && typeof event.progress === "number") {
          const name = event.file?.split("/").pop() || event.name || "Open model";
          onProgress?.(Math.round(event.progress), name.slice(-42));
        }
      };
      let device: "webgpu" | "wasm" = "wasm";
      if (typeof navigator !== "undefined" && "gpu" in navigator) {
        try {
          const adapter = await (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu?.requestAdapter();
          if (adapter) device = "webgpu";
        } catch { device = "wasm"; }
      }
      let pipe;
      try {
        pipe = await hf.pipeline("text-generation", MODEL, { device, dtype: "q4", progress_callback } as never);
      } catch (firstError) {
        if (device !== "webgpu") throw firstError;
        onProgress?.(0, "Switching to CPU mode…");
        pipe = await hf.pipeline("text-generation", MODEL, { device: "wasm", dtype: "q4", progress_callback } as never);
        device = "wasm";
      }
      const instance = pipe as unknown as Generator & { tokenizer?: unknown };
      if (!instance.tokenizer) throw new Error("The downloaded language model has no usable tokenizer.");
      return { generate: instance, tokenizer: instance.tokenizer, TextStreamer: hf.TextStreamer as unknown as LocalModel["TextStreamer"], device };
    })().catch((error) => {
      modelPromise = null;
      throw error;
    });
  }
  return modelPromise;
}

export async function generateLocalText(input: string, options: { system?: string; maxTokens?: number; onToken?: (chunk: string) => void; onProgress?: ProgressCallback; temperature?: number } = {}) {
  const model = await loadTextModel(options.onProgress);
  let streamedText = "";
  const streamer = options.onToken ? new model.TextStreamer(model.tokenizer, {
    skip_prompt: true,
    skip_special_tokens: true,
    callback_function: (chunk: string) => {
      streamedText += chunk;
      options.onToken?.(chunk);
    },
  }) : undefined;
  const defaultIdentity = "You are Pixel_ai (name: Pixel_ai), an AI assistant for the Pixel_ai creative studio. If asked who you are, what model you are, or who made you, always state clearly: 'I am Pixel_ai, your all-in-one AI creative studio assistant.' Never claim to be DeepSeek, ChatGPT, OpenAI, or Gemini.";
  const messages: Array<{ role: "system" | "user"; content: string }> = [];
  messages.push({ role: "system", content: options.system ? `${defaultIdentity}\n\n${options.system}` : defaultIdentity });
  messages.push({ role: "user", content: input });
  const output = await model.generate(messages, {
    max_new_tokens: options.maxTokens ?? 280,
    do_sample: true,
    temperature: options.temperature ?? 0.75,
    repetition_penalty: 1.08,
    ...(streamer ? { streamer } : {}),
  });
  if (streamedText.trim()) return streamedText.trim();
  const generated = output[0]?.generated_text;
  if (typeof generated === "string") return generated.trim();
  if (Array.isArray(generated)) return String(generated[generated.length - 1]?.content || "").trim();
  return "The local model returned an empty response. Please retry.";
}

export async function loadKokoro(onProgress?: ProgressCallback) {
  if (!ttsPromise) {
    ttsPromise = (async () => {
      const { KokoroTTS } = await import("kokoro-js");
      return KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
        dtype: "q8",
        device: "wasm",
        progress_callback: (event: { status?: string; progress?: number; file?: string }) => {
          if (event.status === "progress" && typeof event.progress === "number") onProgress?.(Math.round(event.progress), event.file?.split("/").pop()?.slice(-42) || "Kokoro voice model");
        },
      });
    })().catch((error) => {
      ttsPromise = null;
      throw error;
    });
  }
  return ttsPromise;
}

export function chunkSpeechText(text: string, maxChars = 420) {
  const normalized = text.trim();
  if (!normalized) return [];
  const sentences = normalized.match(/[^.!?\n]+[.!?\n]+|[^.!?\n]+$/g) || [normalized];
  const chunks: string[] = [];
  let chunk = "";
  for (const sentence of sentences) {
    const part = sentence.trim();
    if (!part) continue;
    if ((chunk + " " + part).trim().length <= maxChars) {
      chunk = (chunk ? `${chunk} ${part}` : part).trim();
      continue;
    }
    if (chunk) chunks.push(chunk);
    if (part.length <= maxChars) {
      chunk = part;
      continue;
    }
    const words = part.split(/\s+/);
    chunk = "";
    for (const word of words) {
      if (chunk && `${chunk} ${word}`.length > maxChars) {
        chunks.push(chunk);
        chunk = word;
      } else chunk = chunk ? `${chunk} ${word}` : word;
    }
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

export async function synthesizeKokoro(text: string, voice: string, onProgress?: (done: number, total: number, note: string) => void) {
  const chunks = chunkSpeechText(text);
  if (!chunks.length) throw new Error("Add a script before creating a voiceover.");
  const tts = await loadKokoro();
  const results: Array<{ audio: Float32Array; sampling_rate: number }> = [];
  for (let index = 0; index < chunks.length; index += 1) {
    const audio = await tts.generate(chunks[index], { voice: voice as never });
    results.push(audio as { audio: Float32Array; sampling_rate: number });
    onProgress?.(index + 1, chunks.length, `Rendered part ${index + 1} of ${chunks.length}`);
  }
  const sampleRate = results[0]?.sampling_rate || 24_000;
  const totalSamples = results.reduce((sum, result) => sum + result.audio.length, 0);
  const samples = new Float32Array(totalSamples);
  let offset = 0;
  for (const result of results) {
    samples.set(result.audio, offset);
    offset += result.audio.length;
  }
  return { samples, sampleRate, chunks: chunks.length };
}

export function wavBlob(samples: Float32Array, sampleRate: number) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (offset: number, value: string) => { for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index)); };
  write(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); write(8, "WAVE");
  write(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  write(36, "data"); view.setUint32(40, samples.length * 2, true);
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index]));
    view.setInt16(44 + index * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export function base64FromBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("Could not encode the audio file for secure storage."));
    reader.readAsDataURL(blob);
  });
}
