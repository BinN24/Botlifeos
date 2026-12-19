import { parseMessage } from "./ai.js";
import {
  addTransaction, getTransactions, deleteTransaction, findTransactionByNote,
  getBudget, upsertBudget,
  addWeeklyTask, getWeeklyTasks,
  addTask, getTasks, updateTask, findTaskByName,
  addHabit, getHabits, findHabitByName, toggleHabitDay,
  addGoal, getGoals, toggleGoalStatus,
} from "./db.js";

// ============ HELPERS ============
function fmtRp(n) {
  try {
    return "Rp " + Math.round(Number(n) || 0).toLocaleString("id-ID");
  } catch {
    return "Rp 0";
  }
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function monthStr() {
  return new Date().toISOString().slice(0, 7);
}

function dayOfMonth() {
  return new Date().getDate();
}

function healthScore(income, needs, wants, savings) {
  if (income <= 0) {
    return [0, "Belum ada data", "Tambahkan pemasukan untuk mulai menghitung."];
  }
  let score = 0;
  const savingsRate = (savings / income) * 100;
  score += Math.min(Math.round((savingsRate / 20) * 40), 40);
  const needsRate = (needs / income) * 100;
  if (needsRate <= 50) score += 30;
  else if (needsRate <= 70) score += Math.round(30 * (1 - (needsRate - 50) / 20));
  const wantsRate = (wants / income) * 100;
  if (wantsRate <= 30) score += 30;
  else if (wantsRate <= 50) score += Math.round(30 * (1 - (wantsRate - 30) / 20));
  score = Math.max(0, Math.min(100, score));

  if (score >= 85) return [score, "💎 Excellent", "Keuanganmu sangat sehat!"];
  if (score >= 70) return [score, "✅ Good", "Keuangan stabil. Sedikit lagi sempurna."];
  if (score >= 50) return [score, "⚠️ Fair", "Perlu perbaikan. Fokus tingkatkan tabungan."];
  return [score, "🚨 Needs Work", "Pengeluaran terlalu tinggi."];
}

function computeStats(transactions) {
  const income = transactions.filter(t => t.type === "Income").reduce((a, t) => a + Number(t.amount), 0);
  const expense = transactions.filter(t => t.type === "Expense").reduce((a, t) => a + Number(t.amount), 0);
  const needs = transactions.filter(t => t.type === "Expense" && t.category === "Needs").reduce((a, t) => a + Number(t.amount), 0);
  const wants = transactions.filter(t => t.type === "Expense" && t.category === "Wants").reduce((a, t) => a + Number(t.amount), 0);
  const savings = transactions.filter(t => t.type === "Expense" && t.category === "Savings").reduce((a, t) => a + Number(t.amount), 0);
  return {
    income, expense, balance: income - expense,
    needs, wants, savings,
    savings_rate: income > 0 ? Math.round((savings / income) * 100) : 0,
  };
}

// ============ MENU ============
function handleHelp(userId, entities) {
  return (
    "🤖 *Life OS Bot — Menu*\n\n" +
    "*💰 Money*\n" +
    "• `beli kopi 25rb` — catat pengeluaran\n" +
    "• `gaji masuk 5jt` — catat pemasukan\n" +
    "• `laporan bulan ini` — ringkasan + health score\n" +
    "• `atur budget 50/30/20 3jt` — set budget\n" +
    "• `hapus transaksi kopi` — hapus transaksi\n\n" +
    "*📅 Weekly*\n" +
    "• `tugas senin meeting jam 10` — tambah task harian\n" +
    "• `lihat weekly` — progress mingguan\n\n" +
    "*✅ Tasks*\n" +
    "• `tambah tugas desain logo 2026-03-01 high`\n" +
    "• `lihat tugas` — daftar tugas\n" +
    "• `selesai tugas meeting`\n\n" +
    "*⚡ Habits*\n" +
    "• `habit baru olahraga`\n" +
    "• `habit olahraga selesai` — check-in hari ini\n" +
    "• `lihat habits`\n\n" +
    "*🎯 Goals*\n" +
    "• `goal 100jt pertama reward macbook`\n" +
    "• `lihat goals`\n" +
    "• `goal menikah achieved`"
  );
}

// ============ MONEY ============
async function handleAddExpense(userId, entities, env) {
  const amount = parseFloat(entities.amount || 0);
  if (amount <= 0) return "❓ Nominalnya berapa? Contoh: `beli kopi 25rb`";
  let category = entities.category || "Needs";
  if (category === "Income") category = "Wants";
  const note = entities.note || "pengeluaran";
  const tdate = entities.date || todayStr();

  await addTransaction(env, userId, tdate, "Expense", category, amount, note);

  let alert = "";
  const budget = await getBudget(env, userId);
  if (budget && (category === "Needs" || category === "Wants")) {
    const monthTx = await getTransactions(env, userId, tdate.slice(0, 7));
    const stats = computeStats(monthTx);
    const actual = stats[category.toLowerCase()];
    const limit = Number(budget[category.toLowerCase()]) || 0;
    if (limit > 0) {
      const pct = (actual / limit) * 100;
      if (pct >= 100) alert = `\n🚨 *OVER BUDGET ${category}!* (${pct.toFixed(0)}%)`;
      else if (pct >= 80) alert = `\n⚠️ ${category} hampir limit (${pct.toFixed(0)}%)`;
    }
  }

  return (
    `✅ *Tercatat*\n` +
    `💸 ${fmtRp(amount)} — ${note}\n` +
    `📂 ${category} | 📅 ${tdate}${alert}`
  );
}

async function handleAddIncome(userId, entities, env) {
  const amount = parseFloat(entities.amount || 0);
  if (amount <= 0) return "❓ Nominalnya berapa? Contoh: `gaji masuk 5jt`";
  const note = entities.note || "pemasukan";
  const tdate = entities.date || todayStr();
  await addTransaction(env, userId, tdate, "Income", "Income", amount, note);
  return `✅ *Pemasukan tercatat*\n💰 ${fmtRp(amount)} — ${note}\n📅 ${tdate}`;
}

async function handleReport(userId, entities, env) {
  const month = entities.month || monthStr();
  const tx = await getTransactions(env, userId, month);
  if (!tx.length) return `📊 Belum ada transaksi bulan ini (${month}).`;

  const stats = computeStats(tx);
  const budget = (await getBudget(env, userId)) || {};
  const [score, label, desc] = healthScore(stats.income, stats.needs, stats.wants, stats.savings);

  const lines = [
    `📊 *Laporan ${month}*`, "",
    `💰 Pemasukan  : ${fmtRp(stats.income)}`,
    `💸 Pengeluaran: ${fmtRp(stats.expense)}`,
    `⚖️  Saldo     : ${fmtRp(stats.balance)}`,
    `🏦 Savings   : ${stats.savings_rate}%`, "",
    "*Breakdown:*",
    `• Needs  : ${fmtRp(stats.needs)}`,
    `• Wants  : ${fmtRp(stats.wants)}`,
    `• Savings: ${fmtRp(stats.savings)}`,
  ];

  if (budget && budget.needs !== undefined) {
    lines.push("", "*Budget Progress:*");
    for (const [k, emoji] of [["needs", "🔴"], ["wants", "🟣"], ["savings", "🔵"]]) {
      const actual = stats[k];
      const limit = Number(budget[k]) || 0;
      if (limit > 0) {
        const pct = (actual / limit) * 100;
        const filled = Math.min(Math.floor(pct / 10), 10);
        const bar = "█".repeat(filled) + "░".repeat(10 - filled);
        lines.push(`${emoji} ${k.charAt(0).toUpperCase() + k.slice(1).padEnd(7)} ${bar} ${pct.toFixed(0)}%`);
      }
    }
  }

  lines.push("", `❤️ *Health Score*: ${score}/100 — ${label}`, desc);
  return lines.join("\n");
}

async function handleSetBudget(userId, entities, env) {
  const text = entities._raw || "";
  const amount = parseFloat(entities.amount || 0);
  if (amount <= 0) return "❓ Contoh: `atur budget 50/30/20 3jt`";

  let preset = [50, 30, 20];
  const m = text.match(/(\d{1,3})\s*\/\s*(\d{1,3})\s*\/\s*(\d{1,3})/);
  if (m) preset = [parseInt(m[1]), parseInt(m[2]), parseInt(m[3])];

  const needs = Math.round(amount * preset[0] / 100);
  const wants = Math.round(amount * preset[1] / 100);
  const savings = Math.round(amount * preset[2] / 100);

  await upsertBudget(env, userId, amount, needs, wants, savings);

  return (
    `✅ *Budget tersimpan* (preset ${preset[0]}/${preset[1]}/${preset[2]})\n` +
    `🎯 Target Income: ${fmtRp(amount)}\n` +
    `🔴 Needs  : ${fmtRp(needs)}\n` +
    `🟣 Wants  : ${fmtRp(wants)}\n` +
    `🔵 Savings: ${fmtRp(savings)}`
  );
}

async function handleDeleteTransaction(userId, entities, env) {
  const keyword = entities.note || entities.name || entities._raw || "";
  const tx = await findTransactionByNote(env, userId, keyword);
  if (!tx) return `❌ Tidak ditemukan transaksi dengan kata kunci: _${keyword}_`;
  await deleteTransaction(env, userId, tx.id);
  return `🗑️ Dihapus: ${tx.type} ${fmtRp(tx.amount)} — ${tx.note || ""}`;
}

// ============ WEEKLY ============
const DAY_KEYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// JS: 0=Sunday, 6=Saturday -> convert to Mon-Sun index
function todayDayKey() {
  const jsDay = new Date().getDay();
  // JS Sun=0 -> Mon=0 in our array
  // mapping: Sun(0)->Sun(6), Mon(1)->Mon(0), ..., Sat(6)->Sat(5)
  return DAY_KEYS[jsDay === 0 ? 6 : jsDay - 1];
}

async function handleAddWeekly(userId, entities, env) {
  const dayKey = entities.day_key || todayDayKey();
  const text = entities.text || entities.note || entities._raw || "";
  if (!text) return "❓ Contoh: `tugas senin meeting jam 10`";
  await addWeeklyTask(env, userId, dayKey, text);
  return `✅ Weekly task ditambahkan ke *${dayKey}*: _${text}_`;
}

async function handleWeeklyReport(userId, entities, env) {
  const tasks = await getWeeklyTasks(env, userId);
  if (!tasks.length) return "📅 Belum ada weekly task.";
  const byDay = {};
  for (const t of tasks) {
    (byDay[t.day_key] = byDay[t.day_key] || []).push(t);
  }
  const total = tasks.length;
  const done = tasks.filter(t => t.done).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const lines = [`📅 *Weekly Progress* — ${pct}% (${done}/${total})`, ""];
  for (const dk of DAY_KEYS) {
    const items = byDay[dk] || [];
    if (!items.length) continue;
    const d = items.filter(x => x.done).length;
    lines.push(`*${dk}* (${d}/${items.length})`);
    for (const it of items) {
      lines.push(`  ${it.done ? "✅" : "⬜"} ${it.text}`);
    }
  }
  return lines.join("\n");
}

// ============ TASKS ============
async function handleAddTask(userId, entities, env) {
  const name = entities.name || entities.note || entities._raw || "";
  if (!name) return "❓ Contoh: `tambah tugas desain logo 2026-03-01 high`";
  const due = entities.date || todayStr();
  const priority = entities.priority || "Medium";
  const category = entities.task_category || "Work";
  await addTask(env, userId, name, due, priority, "Not Started", category);
  return `✅ *Tugas ditambahkan*\n📝 ${name}\n📅 Due: ${due}\n🔥 Priority: ${priority} | 📂 ${category}`;
}

async function handleListTasks(userId, entities, env) {
  const tasks = await getTasks(env, userId);
  if (!tasks.length) return "📋 Belum ada tugas.";
  const today = todayStr();
  const lines = ["📋 *Daftar Tugas*", ""];
  for (const t of tasks.slice(0, 15)) {
    const done = t.status === "Done";
    const mark = done ? "✅" : (t.due_date < today ? "⚠️" : "⬜");
    lines.push(`${mark} *${t.name}* — due ${t.due_date} [${t.priority}]`);
  }
  if (tasks.length > 15) lines.push(`\n... dan ${tasks.length - 15} tugas lain`);
  return lines.join("\n");
}

async function handleCompleteTask(userId, entities, env) {
  const keyword = entities.name || entities.note || entities._raw || "";
  const t = await findTaskByName(env, userId, keyword);
  if (!t) return `❌ Tugas tidak ditemukan: _${keyword}_`;
  await updateTask(env, userId, t.id, { status: "Done" });
  return `🎉 Selesai: *${t.name}*`;
}

// ============ HABITS ============
async function handleAddHabit(userId, entities, env) {
  const name = entities.habit_name || entities.note || entities._raw || "";
  if (!name) return "❓ Contoh: `habit baru olahraga`";
  const cat = entities.habit_category || "Health";
  await addHabit(env, userId, name, cat, 31);
  return `✅ Habit ditambahkan: *${name}* (${cat})`;
}

async function handleCheckHabit(userId, entities, env) {
  const keyword = entities.habit_name || entities.note || entities._raw || "";
  const h = await findHabitByName(env, userId, keyword);
  if (!h) return `❌ Habit tidak ditemukan: _${keyword}_`;
  const day = dayOfMonth();
  await toggleHabitDay(env, userId, h.id, day);
  const days = Array.from(new Set([...(h.checked_days || []), day])).sort((a, b) => a - b);
  let streak = 0;
  for (let d = day; d >= 1; d--) {
    if (days.includes(d)) streak++;
    else break;
  }
  return (
    `✅ *${h.name}* check-in hari ke-${day}!\n` +
    `📊 Progress: ${days.length}/${h.goal_count || 31}\n` +
    `🔥 Streak: ${streak} hari`
  );
}

async function handleListHabits(userId, entities, env) {
  const habits = await getHabits(env, userId);
  if (!habits.length) return "⚡ Belum ada habit.";
  const day = dayOfMonth();
  const lines = ["⚡ *Habits*", ""];
  let totalChecked = 0, totalGoal = 0;
  for (const h of habits) {
    const checked = (h.checked_days || []).length;
    const goal = h.goal_count || 31;
    totalChecked += checked;
    totalGoal += goal;
    const mark = (h.checked_days || []).includes(day) ? "✅" : "⬜";
    lines.push(`${mark} *${h.name}* — ${checked}/${goal} (${h.category})`);
  }
  const pct = totalGoal ? Math.round((totalChecked / totalGoal) * 100) : 0;
  lines.push("", `📈 Monthly rate: *${pct}%*`);
  return lines.join("\n");
}

// ============ GOALS ============
async function handleAddGoal(userId, entities, env) {
  const title = entities.goal_title || entities.note || entities._raw || "";
  if (!title) return "❓ Contoh: `goal 100jt pertama reward macbook`";
  const cat = entities.goal_category || "Personal Growth";
  const reward = entities.reward || "";
  await addGoal(env, userId, title, cat, reward);
  return `🎯 Goal ditambahkan: *${title}* (${cat})\n🎁 Reward: ${reward || "-"}`;
}

async function handleListGoals(userId, entities, env) {
  const goals = await getGoals(env, userId);
  if (!goals.length) return "🎯 Belum ada goal.";
  const achieved = goals.filter(g => g.status === "Achieved").length;
  const lines = ["🎯 *Vision Board*", "", `📊 Achieved: *${achieved}/${goals.length}*`, ""];
  for (const g of goals) {
    const mark = g.status === "Achieved" ? "✅" : "🔄";
    lines.push(`${mark} *${g.title}* — ${g.category}`);
    if (g.reward) lines.push(`   🎁 ${g.reward}`);
  }
  return lines.join("\n");
}

async function handleToggleGoal(userId, entities, env) {
  const keyword = entities.goal_title || entities.note || entities._raw || "";
  const goals = await getGoals(env, userId);
  const match = goals.find(g => g.title.toLowerCase().includes(keyword.toLowerCase()));
  if (!match) return `❌ Goal tidak ditemukan: _${keyword}_`;
  await toggleGoalStatus(env, userId, match.id);
  const newStatus = match.status !== "Achieved" ? "Achieved ✅" : "In Progress 🔄";
  return `🎯 *${match.title}* → ${newStatus}`;
}

// ============ ROUTER ============
export async function route(userId, text, env) {
  const result = await parseMessage(text, env);
  const intent = result.intent || "unknown";
  const entities = result.entities || {};
  entities._raw = text;

  const mapping = {
    add_expense: handleAddExpense,
    add_income: handleAddIncome,
    report: handleReport,
    set_budget: handleSetBudget,
    add_task: handleAddTask,
    list_tasks: handleListTasks,
    complete_task: handleCompleteTask,
    add_habit: handleAddHabit,
    check_habit: handleCheckHabit,
    list_habits: handleListHabits,
    add_goal: handleAddGoal,
    list_goals: handleListGoals,
    toggle_goal: handleToggleGoal,
    add_weekly: handleAddWeekly,
    weekly_report: handleWeeklyReport,
    delete_transaction: handleDeleteTransaction,
    help: async () => handleHelp(userId, entities),
  };

  if (intent === "unknown") {
    const low = text.toLowerCase().trim();
    if (["menu", "help", "bantuan", "start", "/start", "/help"].includes(low)) {
      return handleHelp(userId, entities);
    }
    if (low.includes("weekly") || low.includes("mingguan")) {
      return handleWeeklyReport(userId, entities, env);
    }
    if (low.includes("habit") && (low.includes("lihat") || low.includes("list"))) {
      return handleListHabits(userId, entities, env);
    }
    if (low.includes("transaksi") && low.includes("hapus")) {
      return handleDeleteTransaction(userId, entities, env);
    }
    return "🤔 Maaf, aku belum paham maksudnya.\nKetik *menu* untuk lihat perintah.";
  }

  const fn = mapping[intent];
  if (!fn) return handleHelp(userId, entities);

  try {
    return await fn(userId, entities, env);
  } catch (e) {
    console.error(`Handler error [${intent}]:`, e);
    return `⚠️ Error saat memproses: ${e.message}`;
  }
}
