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

  // HELP / MENU
  if (["menu", "help", "bantuan", "start", "/start", "/help"].includes(low)) {
    return { intent: "help", entities: {} };
  }

  // DELETE TRANSACTION
  if (/hapus\s+transaksi/.test(low)) {
    const m = text.match(/hapus\s+transaksi\s+(.+)/i);
    return { intent: "delete_transaction", entities: { note: m ? m[1] : text } };
  }

  // SET BUDGET
  if (/\b(atur budget|budget|anggaran)\b/.test(low) && /\d/.test(low)) {
    return {
      intent: "set_budget",
      entities: { amount: parseAmount(text), note: text },
    };
  }

  // REPORT
  if (/\b(laporan|report|ringkasan|summary|berapa pengeluaran|keuangan bulan)\b/.test(low)) {
    return { intent: "report", entities: {} };
  }

  // WEEKLY REPORT
  if (/\b(weekly|mingguan)\b/.test(low) && !/tugas/.test(low)) {
    return { intent: "weekly_report", entities: {} };
  }

  // ADD WEEKLY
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

  // ADD TASK
  if (/tambah\s+tugas/.test(low)) {
    const m = text.match(/tambah\s+tugas\s+(.+)/i);
    return {
      intent: "add_task",
      entities: { name: m ? m[1] : text, date: null, priority: "Medium", task_category: "Work" },
    };
  }

  // COMPLETE TASK
  if (/selesai\s+(tugas|task)/.test(low)) {
    const m = text.match(/(?:selesai\s+(?:tugas|task))\s+(.+)/i);
    return { intent: "complete_task", entities: { name: m ? m[1] : text } };
  }

  // LIST TASKS
  if (/lihat\s+(tugas|task)|daftar\s+tugas/.test(low)) {
    return { intent: "list_tasks", entities: {} };
  }

  // ADD HABIT
  if (/habit\s+baru|tambah\s+habit/.test(low)) {
    const m = text.match(/(?:habit\s+baru|tambah\s+habit)\s+(.+)/i);
    return {
      intent: "add_habit",
      entities: { habit_name: m ? m[1] : text, habit_category: "Health" },
    };
  }

  // LIST HABITS
  if (/lihat\s+habit|daftar\s+habit/.test(low)) {
    return { intent: "list_habits", entities: {} };
  }

  // CHECK HABIT
  if (/habit\s+.+/i.test(text)) {
    const m = text.match(/habit\s+(.+?)(?:\s+(?:selesai|done|check))?$/i);
    return { intent: "check_habit", entities: { habit_name: m ? m[1] : text } };
  }

  // ADD GOAL
  if (/^(goal|tambah\s+goal)\s+/i.test(low)) {
    const m = text.match(/(?:goal|tambah\s+goal)\s+(.+?)(?:\s+reward\s+(.+))?$/i);
    return {
      intent: "add_goal",
      entities: {
        goal_title: m ? m[1] : text,
        goal_category: "Personal Growth",
        reward: m && m[2] ? m[2] : "",
      },
    };
  }

  // LIST GOALS
  if (/lihat\s+goal|daftar\s+goal|vision/.test(low)) {
    return { intent: "list_goals", entities: {} };
  }

  // TOGGLE GOAL
  if (/goal\s+.+\s+(achieved|selesai)/.test(low)) {
    const m = text.match(/goal\s+(.+?)\s+(?:achieved|selesai)/i);
    return { intent: "toggle_goal", entities: { goal_title: m ? m[1] : text } };
  }

  // INCOME (ada nominal + kata pemasukan)
  const amount = parseAmount(text);
  if (amount > 0) {
    if (/(gaji|pemasukan|income|bonus|freelance|honor|thr|komisi)/.test(low)) {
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

  return { intent: "unknown", entities: {} };
}