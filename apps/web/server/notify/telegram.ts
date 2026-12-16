import { logError } from "@/server/errors/log-error";

/** Alerts the admin chat. Never throws: an alert must not break what triggered it. */
export async function alertAdmin(text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  if (!token || !chatId) {
    console.warn("Telegram is not configured; admin alert skipped.");
    return;
  }
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Telegram answered ${response.status}`);
  } catch (error) {
    await logError(error, { source: "API" });
  }
}
