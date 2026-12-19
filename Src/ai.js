export async function parseMessage(text, env) {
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
- add_expense : "beli kopi 25rb", "makan siang 50k", "bayar listrik 300rb", "bensin 100rb"
- add_income  : "gaji masuk 5jt", "freelance 1jt", "bonus 500rb"
- report      : "laporan bulan ini", "berapa pengeluaran", "ringkasan keuangan"
- set_budget  : "atur budget 50/30/20 3jt", "budget bulanan 3jt"
- add_task    : "tambah tugas meeting besok", "task: desain logo 2026-03-01"
- list_tasks  : "lihat tugas", "task list", "daftar tugas"
- complete_task: "selesai task meeting", "task meeting done"
- add_habit   : "habit baru olahraga", "tambah habit baca buku"
- check_habit : "habit olahraga selesai", "check olahraga", "olahraga done"
- list_habits : "lihat habits", "daftar habit"
- add_goal    : "goal 100jt pertama reward macbook"
- list_goals  : "lihat goals", "target saya"
- toggle_goal : "goal menikah achieved"
- add_weekly  : "tugas senin: meeting", "weekly senin meeting jam 10"
- weekly_report: "lihat weekly", "progress mingguan"
- delete_transaction: "hapus transaksi kopi"
- help        : "bantuan", "help", "menu", "apa yang bisa kamu lakukan"
- unknown     : selain di atas

Entities:
- amount        : angka (untuk add_expense / add_income / set_budget)
- category      : "Needs" | "Wants" | "Savings" | "Income"
                   auto-classify: makan/transport/tagihan/listrik/bensin -> Needs
                                  hiburan/fashion/hobi/kopi -> Wants
                                  tabungan/investasi/dana darurat -> Savings
                                  gaji/freelance/bonus -> Income
- note          : deskripsi singkat
- date          : YYYY-MM-DD (default hari ini)
- name          : nama task/transaksi/goal
- priority      : "High" | "Medium" | "Low"
- task_category : "Health" | "Work" | "Money" | "Family" | "Personal Growth" | "Chores"
- habit_name    : string
- habit_category: "Health" | "Productivity" | "Mindset" | "Finance" | "Personal"
- goal_title    : string
- goal_category : "Finances" | "Career" | "Health & Wellness" | "Relationships" | "Personal Growth" | "Traveling"
- reward        : string
- day_key       : "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun"
- text          : deskripsi weekly task

Konteks:
- Hari ini: ${today} (${dayName})
- Bulan ini: ${month}
- Tahun: ${year}

PENTING: balas HANYA JSON valid, tanpa markdown, tanpa teks lain.`;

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
      throw new Error(`Groq ${res.status}: ${errText}`);
    }
    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || "{}";
    const result = JSON.parse(content);
    if (!result.entities) result.entities = {};
    return result;
  } catch (e) {
    console.error("AI error:", e);
    return { intent: "unknown", entities: {} };
  }
}