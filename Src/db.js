async function sb(env, method, path, body = null, params = {}) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    console.error("SB error: SUPABASE credentials missing");
    throw new Error("Supabase credentials missing");
  }

  const url = new URL(`${env.SUPABASE_URL}/rest/v1/${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, v);
  }
  const headers = {
    "apikey": env.SUPABASE_ANON_KEY,
    "Content-Type": "application/json",
  };
  if (method === "POST") {
    headers["Prefer"] = params.on_conflict
    ? "resolution=merge-duplicates,return=representation"
    : "return=representation";
  }
  const res = await fetch(url.toString(), {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const t = await res.text();
    console.error(`SB ${method} ${path} ${res.status}: ${t.slice(0, 200)}`);
    throw new Error(`SB ${method} ${path} ${res.status}`);
  }
  const txt = await res.text();
  return txt ? JSON.parse(txt) : [];
}

// ============ TRANSACTIONS ============
export async function addTransaction(env, userId, date, txType, category, amount, note = "") {
  return sb(env, "POST", "transactions", {
    user_id: String(userId), date, type: txType, category,
    amount: parseFloat(amount), note,
  });
}
export async function getTransactions(env, userId, month = null) {
  const params = { user_id: `eq.${userId}`, order: "date.desc" };

  if (month) {
    const [year, m] = month.split("-").map(Number);
    const nextMonth = m === 12 ? `${year + 1}-01` : `${year}-${String(m + 1).padStart(2, "0")}`;
    params.and = `(date.gte.${month}-01,date.lt.${nextMonth}-01)`;
  }

  return sb(env, "GET", "transactions", null, params);
}
export async function deleteTransaction(env, userId, txId) {
  return sb(env, "DELETE", "transactions", null, {
    id: `eq.${txId}`, user_id: `eq.${userId}`,
  });
}
export async function findTransactionByNote(env, userId, keyword) {
  const rows = await getTransactions(env, userId);
  return rows.find(r => (r.note || "").toLowerCase().includes(keyword.toLowerCase())) || null;
}

// ============ BUDGETS ============
export async function getBudget(env, userId) {
  const rows = await sb(env, "GET", "budgets", null, { user_id: `eq.${userId}` });
  return rows[0] || null;
}
export async function upsertBudget(env, userId, targetIncome, needs, wants, savings) {
  return sb(env, "POST", "budgets", {
    user_id: String(userId),
    target_income: parseFloat(targetIncome),
    needs: parseFloat(needs),
    wants: parseFloat(wants),
    savings: parseFloat(savings),
  }, { on_conflict: "user_id" });
}

// ============ WEEKLY ============
export async function addWeeklyTask(env, userId, dayKey, text) {
  return sb(env, "POST", "weekly_tasks", {
    user_id: String(userId), day_key: dayKey, text, done: false,
  });
}
export async function getWeeklyTasks(env, userId) {
  return sb(env, "GET", "weekly_tasks", null, { user_id: `eq.${userId}` });
}

// ============ TASKS ============
export async function addTask(env, userId, name, dueDate, priority, status, category) {
  return sb(env, "POST", "tasks", {
    user_id: String(userId), name, due_date: dueDate,
    priority, status, category,
  });
}
export async function getTasks(env, userId) {
  return sb(env, "GET", "tasks", null, {
    user_id: `eq.${userId}`, order: "due_date.asc",
  });
}
export async function updateTask(env, userId, taskId, fields) {
  return sb(env, "PATCH", "tasks", fields, {
    id: `eq.${taskId}`, user_id: `eq.${userId}`,
  });
}
export async function findTaskByName(env, userId, keyword) {
  const tasks = await getTasks(env, userId);
  return tasks.find(t => (t.name || "").toLowerCase().includes(keyword.toLowerCase())) || null;
}

// ============ HABITS ============
export async function addHabit(env, userId, name, category, goalCount = 31) {
  return sb(env, "POST", "habits", {
    user_id: String(userId), name, category,
    goal_count: goalCount, checked_days: [],
  });
}
export async function getHabits(env, userId) {
  return sb(env, "GET", "habits", null, { user_id: `eq.${userId}` });
}
export async function findHabitByName(env, userId, keyword) {
  const habits = await getHabits(env, userId);
  return habits.find(h => (h.name || "").toLowerCase().includes(keyword.toLowerCase())) || null;
}
export async function toggleHabitDay(env, userId, habitId, day) {
  const rows = await sb(env, "GET", "habits", null, {
    id: `eq.${habitId}`, user_id: `eq.${userId}`,
  });
  if (!rows.length) return null;
  const h = rows[0];
  const days = new Set(h.checked_days || []);
  if (days.has(day)) days.delete(day); else days.add(day);
  const sorted = Array.from(days).sort((a, b) => a - b);
  return sb(env, "PATCH", "habits", { checked_days: sorted }, { id: `eq.${habitId}` });
}

// ============ GOALS ============
export async function addGoal(env, userId, title, category, reward = "", imageUrl = "", status = "In Progress") {
  return sb(env, "POST", "goals", {
    user_id: String(userId), title, category, reward,
    image_url: imageUrl, status,
  });
}
export async function getGoals(env, userId) {
  return sb(env, "GET", "goals", null, { user_id: `eq.${userId}` });
}
export async function toggleGoalStatus(env, userId, goalId) {
  const rows = await sb(env, "GET", "goals", null, {
    id: `eq.${goalId}`, user_id: `eq.${userId}`,
  });
  if (!rows.length) return null;
  const newStatus = rows[0].status === "Achieved" ? "In Progress" : "Achieved";
  return sb(env, "PATCH", "goals", { status: newStatus }, { id: `eq.${goalId}` });
}
