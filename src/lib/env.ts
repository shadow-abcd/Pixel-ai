export const hasEmailDelivery = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
export const hasGeminiImage = Boolean(process.env.GEMINI_API_KEY);

export function appOrigin() {
  return (process.env.APP_ORIGIN || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}
export const hasOpenRouter = Boolean(process.env.OPENROUTER_API_KEY);
export const hasHuggingFace = Boolean(process.env.HF_TOKEN);
