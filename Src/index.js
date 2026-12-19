import { route } from "./handlers.js";

export default {
  async fetch(request, env, ctx) {
    // Health check untuk GET
    if (request.method !== "POST") {
      return new Response(JSON.stringify({ status: "ok", service: "lifeos-tg-bot" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    try {
      const update = await request.json();
      ctx.waitUntil(handleUpdate(update, env));
    } catch (e) {
      console.error("fetch error:", e);
    }
    return new Response("OK", { status: 200 });
  },
};

async function handleUpdate(update, env) {
  const message = update.message;
  if (!message || !message.text) return;

  const chatId = message.chat.id;
  const userId = String(message.from.id);
  const text = message.text;

  console.log(`<< [${userId}] ${text}`);

  let reply;
  try {
    reply = await route(userId, text, env);
  } catch (e) {
    console.error("Route error:", e);
    reply = `⚠️ Error: ${e.message}`;
  }

  await sendMessage(env, chatId, reply);
  console.log(`>> ${reply.slice(0, 80)}`);
}

async function sendMessage(env, chatId, text) {
  // Telegram max 4096 char, split jadi 4000
  const chunks = [];
  for (let i = 0; i < text.length; i += 4000) {
    chunks.push(text.slice(i, i + 4000));
  }

  for (const chunk of chunks) {
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: chunk,
            parse_mode: "Markdown",
          }),
        }
      );
      if (!res.ok) {
        // fallback plain text kalau Markdown gagal parse
        await fetch(
          `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: chatId, text: chunk }),
          }
        );
      }
    } catch (e) {
      console.error("sendMessage error:", e);
    }
  }
}