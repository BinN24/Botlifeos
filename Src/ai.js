export async function parseMessage(text, env) {
  if (!env.GROQ_API_KEY) {
    console.error("AI error: GROQ_API_KEY not set");
    return { intent: "unknown", entities: {} };
  }

  const now = new Date();
  const dayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const today = now.toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  const dayName = dayNames[now.getDay()];
  const year = now.getFullYear();

  const systemPrompt = `Kamu adalah Life OS AI assistant. Parse pesan user Indonesia ke JSON.

Format output:
{
  "intent": "<intent>",
  "entities": { ... }
}

Daftar intent:
- add_expense : "beli kopi 25rb", "makan siang 50k", "bayar listrik 300rb"
- add_income  : "gaji masuk 5jt", "freelance 1jt", "bonus 500rb"
- report      : "laporan bulan ini", "berapa pengeluaran"
- set_budget  : "atur budget 50/30/20 3jt"
- add_task    : "tambah tugas meeting besok"
- list_tasks  : "lihat tugas"
- complete_task: "selesai task meeting"
- add_habit   : "habit baru olahraga"
- check_habit : "habit olahraga selesai"
- list_habits : "lihat habits"
- add_goal    : "goal 100jt pertama reward macbook"
- list_goals  : "lihat goals"
- toggle_goal : "goal menikah achieved"
- add_weekly  : "tugas senin: meeting"
- weekly_report: "lihat weekly"
- delete_transaction: "hapus transaksi kopi"
- help        : "bantuan", "menu", "help"
- unknown     : selain di atas

Entities:
- amount: angka
- category: "Needs" | "Wants" | "Savings" | "Income"
  (makan/transport/tagihan/listrik/bensin -> Needs; hiburan/fashion/hobi/kopi -> Wants; tabungan/investasi -> Savings; gaji/freelance/bonus -> Income)
- note: deskripsi singkat
- date: YYYY-MM-DD (default hari ini)
- name: nama task/goal/transaksi
- priority: "High" | "Medium" | "Low"
- task_category: "Health" | "Work" | "Money" | "Family" | "Personal Growth" | "Chores"
- habit_name: string
- goal_title: string
- goal_category: "Finances" | "Career" | "Health & Wellness" | "Relationships" | "Personal Growth" | "Traveling"
- reward: string
- day_key: "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun"
- text: deskripsi weekly task

Hari ini: ${today} (${dayName}), Bulan: ${month}, Tahun: ${year}

Balas HANYA JSON valid, tanpa markdown.`;

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text },
        ],
        temperature: 0.1,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error(`AI error: Groq HTTP ${res.status} — ${errText.slice(0, 200)}`);
      return { intent: "unknown", entities: {} };
    }

    const data = await res.json();
    const content = data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : "{}";

    let result;
    try {
      result = JSON.parse(content);
    } catch (pe) {
      console.error("AI error: JSON parse failed —", content.slice(0, 200));
      return { intent: "unknown", entities: {} };
    }

    if (!result.entities) result.entities = {};
    return result;
  } catch (e) {
    console.error("AI error:", e && e.message, e && e.name, e && e.stack);
    return { intent: "unknown", entities: {} };
  }
}