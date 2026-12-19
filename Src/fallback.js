// Fallback parser tanpa AI — menangani perintah umum lewat regex.
// Dipakai lebih dulu sebelum AI. Kalau fallback tidak paham, baru AI dipanggil.

function parseAmount(text) {
  const m = text.match(/(\d+[\.,]?\d*)\s*(rb|ribu|k|jt|juta|m)?/i);
  if (!m) return 0;
  let val = parseFloat(m[1].replace(/\./g, "").replace(",", "."));
  const unit = (m[2] || "").toLowerCase();
  if (unit === "rb" || unit === "ribu" || unit === "k") val *= 1000;
  else if (unit === "jt" || unit === "juta") val *= 1_000_000;
  else if (unit === "m") val *= 1_000_000_000;
  return val;
}

function classifyExpense(text) {
  const t = text.toLowerCase();
  if (/(tabung|investasi|saham|reksadana|dana darurat|deposito)/.test(t)) return "Savings";
  if (/(baju|celana|sepatu|fashion|nonton|bioskop|game|hobi|langganan|netflix|spotify|hiburan)/.test(t)) return "Wants";
  if (/(makan|nasi|kopi|teh|minum|sarapan|siang|malam|bensin|transport|ojek|grab|gojek|listrik|air|wifi|pulsa|tagihan|sewa|kos|cicilan)/.test(t)) return "Needs";
  return "Wants";
}

export function fallbackParse(text) {
  const low = text.toLowerCase().trim();

  // ==================== GREETING ====================
  if (["halo","hai","hi","tes","test","p","ping","assalamualaikum","selamat pagi","selamat siang","selamat malam"].includes(low)) {
    return { intent: "greeting", entities: {} };
  }

  // ==================== HELP / MENU ====================
  if (["menu","help","bantuan","start","/start","/help","fitur","perintah"].includes(low)) {
    return { intent: "help", entities: {} };
  }

  // ==================== HAPUS TRANSAKSI ====================
  if (/hapus\s+transaksi/.test(low)) {
    const m = text.match(/hapus\s+transaksi\s+(.+)/i);
    return { intent: "delete_transaction", entities: { note: m ? m[1] : text } };
  }

  // ==================== SET BUDGET ====================
  if (/\b(atur\s+budget|set\s+budget|budget|anggaran)\b/.test(low) && /\d/.test(low)) {
    return {
      intent: "set_budget",
      entities: { amount: parseAmount(text), note: text },
    };
  }

  // ==================== REPORT ====================
  if (/\b(laporan|report|ringkasan|summary|berapa\s+pengeluaran|keuangan\s+bulan|keuangan\s+bulan\s+ini)\b/.test(low)) {
    return { intent: "report", entities: {} };
  }

  // ==================== WEEKLY REPORT ====================
  if (/\b(weekly|mingguan)\b/.test(low) && !/tugas/.test(low)) {
    return { intent: "weekly_report", entities: {} };
  }

  // ==================== ADD WEEKLY ====================
  const weeklyMatch = low.match(/tugas\s+(senin|selasa|rabu|kamis|jumat|sabtu|minggu)/);
  if (weeklyMatch) {
    const map = { senin: "Mon", selasa: "Tue", rabu: "Wed", kamis: "Thu", jumat: "Fri", sabtu: "Sat", minggu: "Sun" };
    const dayKey = map[weeklyMatch[1]];
    const textMatch = text.match(/tugas\s+\w+\s*[:\-]?\s*(.+)/i);
    return {
      intent: "add_weekly",
      entities: { day_key: dayKey, text: textMatch ? textMatch[1] : text },
    };
  }

  // ==================== ADD TASK ====================
  if (/(tambah\s+tugas|task\s+baru|new\s+task)/.test(low)) {
    const m = text.match(/(?:tambah\s+tugas|task\s+baru|new\s+task)\s+(.+)/i);
    return {
      intent: "add_task",
      entities: { name: m ? m[1] : text, date: null, priority: "Medium", task_category: "Work" },
    };
  }

  // ==================== COMPLETE TASK ====================
  if (/(selesai\s+(tugas|task)|task\s+.+\s+done|tugas\s+.+\s+selesai)/.test(low)) {
    const m = text.match(/(?:selesai\s+(?:tugas|task)|task|tugas)\s+(.+?)(?:\s+(?:done|selesai))?$/i);
    return { intent: "complete_task", entities: { name: m ? m[1] : text } };
  }

  // ==================== LIST TASKS ====================
  if (/(lihat\s+(tugas|task)|daftar\s+tugas|list\s+task)/.test(low)) {
    return { intent: "list_tasks", entities: {} };
  }

  // ==================== ADD HABIT ====================
  if (/(habit\s+baru|tambah\s+habit|new\s+habit)/.test(low)) {
    const m = text.match(/(?:habit\s+baru|tambah\s+habit|new\s+habit)\s+(.+)/i);
    return {
      intent: "add_habit",
      entities: { habit_name: m ? m[1] : text, habit_category: "Health" },
    };
  }

  // ==================== LIST HABITS ====================
  if (/(lihat\s+habit|daftar\s+habit|list\s+habit)/.test(low)) {
    return { intent: "list_habits", entities: {} };
  }

  // ==================== CHECK HABIT ====================
  if (/^habit\s+.+/i.test(text)) {
    const m = text.match(/habit\s+(.+?)(?:\s+(?:selesai|done|check))?$/i);
    return { intent: "check_habit", entities: { habit_name: m ? m[1] : text } };
  }

  // ==================== ADD GOAL ====================
  if (/^(goal|tambah\s+goal|target\s+baru)\s+/i.test(low)) {
    const m = text.match(/(?:goal|tambah\s+goal|target\s+baru)\s+(.+?)(?:\s+reward\s+(.+))?$/i);
    return {
      intent: "add_goal",
      entities: {
        goal_title: m ? m[1] : text,
        goal_category: "Personal Growth",
        reward: m && m[2] ? m[2] : "",
      },
    };
  }

  // ==================== LIST GOALS ====================
  if (/(lihat\s+goal|daftar\s+goal|vision|list\s+goal)/.test(low)) {
    return { intent: "list_goals", entities: {} };
  }

  // ==================== TOGGLE GOAL ====================
  if (/goal\s+.+\s+(achieved|selesai|tercapai)/.test(low)) {
    const m = text.match(/goal\s+(.+?)\s+(?:achieved|selesai|tercapai)/i);
    return { intent: "toggle_goal", entities: { goal_title: m ? m[1] : text } };
  }

  // ==================== INCOME ====================
  const amount = parseAmount(text);
  if (amount > 0) {
    if (/(gaji|pemasukan|income|bonus|freelance|honor|thr|komisi|masuk)/.test(low)) {
      return {
        intent: "add_income",
        entities: { amount, note: text, category: "Income" },
      };
    }
    return {
      intent: "add_expense",
      entities: { amount, note: text, category: classifyExpense(text) },
    };
  }

  // ==================== DEFAULT ====================
  return { intent: "unknown", entities: {} };
}
