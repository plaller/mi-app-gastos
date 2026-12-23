const STORAGE_KEY = "mis_gastos_data_v1";

const BACKUP_INTERVAL_DAYS = {
  off: 0,
  "5d": 5,
  "7d": 7,
  "30d": 30
};

function normalizePaymentDay(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === "") return null;
  const day = parseInt(raw, 10);
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
}

function loadData() {
  try {
    const base = structuredClone(DEFAULT_DATA);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);

    const accounts = Array.isArray(parsed.accounts)
      ? parsed.accounts.map(a => {
          const type = a.type === "credit" ? "credit" : "balance";
          const rawBal = Number(a.balance || 0);
          const rawLim = Number(a.creditLimit || 0);
          return {
            ...a,
            type,
            balance: type === "credit"
              ? Math.abs(isFinite(rawBal) ? rawBal : 0)
              : (isFinite(rawBal) ? rawBal : 0),
            creditLimit: type === "credit" && isFinite(rawLim) ? Math.max(0, rawLim) : 0,
            paymentDay: type === "credit" ? normalizePaymentDay(a.paymentDay) : null
          };
        })
      : (base.accounts || []);

    const transactions = Array.isArray(parsed.transactions)
      ? parsed.transactions.map(t => ({
          ...t,
          amount: Number(t.amount || 0),
          categoryId: t.type === "transfer" ? null : (t.categoryId ?? null),
          toAccountId: t.type === "transfer" ? (t.toAccountId ?? null) : null
        }))
      : (base.transactions || []);

    return {
      ...base,
      ...parsed,
      accounts,
      transactions,
      settings: {
        ...DEFAULT_DATA.settings,
        autoBackupFrequency: "off",
        lastBackupAt: null,
        backupSnoozeUntil: null,
        ...(parsed.settings || {}),
        animationsEnabled: true
      },
      categories: {
        expense: parsed.categories?.expense?.length ? parsed.categories.expense : base.categories.expense,
        income: parsed.categories?.income?.length ? parsed.categories.income : base.categories.income
      }
    };
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

function getLocalDateKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function saveData(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

// ===== UTILIDADES CSV =====
function csvCell(value, delimiter = ",") {
  const str = String(value ?? "");
  if (str.includes(delimiter) || /["\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function detectCSVDelimiter(text) {
  let commas = 0;
  let semis = 0;
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === "\n" || ch === "\r")) break;
    else if (!inQuotes && ch === ",") commas++;
    else if (!inQuotes && ch === ";") semis++;
  }
  return semis > commas ? ";" : ",";
}

function parseCSV(text, delimiter = ",") {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(cell);
        cell = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(cell);
        if (row.some(c => c.trim() !== "")) rows.push(row);
        row = [];
        cell = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        row.push(cell);
        if (row.some(c => c.trim() !== "")) rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += ch;
      }
    }
  }

  row.push(cell);
  if (row.some(c => c.trim() !== "")) rows.push(row);
  return rows;
}

function parseMoneyNumber(raw) {
  let s = String(raw ?? "").replace(/[$\s]/g, "").trim();
  if (!s) return NaN;
  if (/^-?\d{1,3}(\.\d{3})*,\d+$/.test(s) || /^-?\d+,\d+$/.test(s)) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else {
    s = s.replace(/,/g, "");
  }
  return parseFloat(s);
}

function normalizeDate(raw) {
  const s = String(raw ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = m[3];
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  return null;
}

function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function triggerCSVDownload(filename, rows) {
  const content = Array.isArray(rows)
    ? "\uFEFF" + rows.join("\r\n")
    : String(rows ?? "");

  const cap = window.Capacitor;
  const fileSharer = cap?.Plugins?.FileSharer;
  const isNative = typeof cap?.isNativePlatform === "function"
    ? cap.isNativePlatform()
    : false;

  if (isNative) {
    if (!fileSharer || typeof fileSharer.save !== "function") {
      throw new Error("Plugin FileSharer no disponible. Ejecuta npx cap sync android y recompila el APK.");
    }
    const result = await fileSharer.save({
      filename,
      contentType: "text/csv",
      base64Data: utf8ToBase64(content),
      android: {
        saveDirectory: "downloads",
        relativePath: "Download/MiAppGastos"
      }
    });
    return { savedNative: true, path: result?.uri || `Download/MiAppGastos/${filename}` };
  }

  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { savedNative: false, path: filename };
}

// ===== 1) EXCEL: EXPORTAR / IMPORTAR SOLO MOVIMIENTOS (.csv) =====
async function exportMovementsCSV(data) {
  const header = ["Fecha", "Tipo", "Monto", "Categoria", "Cuenta", "Estado", "Nota", "CuentaDestino"];
  const rows = [header.join(",")];

  const sorted = [...(data.transactions || [])].sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  sorted.forEach(t => {
    const acc = data.accounts.find(a => a.id === t.accountId);

    if (t.type === "transfer") {
      const destAcc = data.accounts.find(a => a.id === t.toAccountId);
      rows.push([
        csvCell(t.date),
        csvCell("Transferencia"),
        csvCell(Number(t.amount || 0).toFixed(2)),
        csvCell(destAcc?.type === "credit" ? "Pago de tarjeta" : "Transferencia"),
        csvCell(acc ? acc.name : "Efectivo"),
        csvCell(t.status === "pending" ? "Pendiente" : "Pagado"),
        csvCell(t.note || ""),
        csvCell(destAcc ? destAcc.name : "")
      ].join(","));
      return;
    }

    const cat = data.categories[t.type]?.find(c => c.id === t.categoryId);
    rows.push([
      csvCell(t.date),
      csvCell(t.type === "income" ? "Ingreso" : "Gasto"),
      csvCell(Number(t.amount || 0).toFixed(2)),
      csvCell(cat ? cat.name : "Otro"),
      csvCell(acc ? acc.name : "Efectivo"),
      csvCell(t.status === "pending" ? "Pendiente" : "Pagado"),
      csvCell(t.note || ""),
      ""
    ].join(","));
  });

  return await triggerCSVDownload(`movimientos-excel-${new Date().toISOString().slice(0, 10)}.csv`, rows);
}

function importMovementsCSV(file, data, onSuccess, onError) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const text = String(reader.result || "").replace(/^\uFEFF/, "");
      const delimiter = detectCSVDelimiter(text);
      const table = parseCSV(text, delimiter);
      if (table.length < 2) throw new Error("El archivo no tiene movimientos.");

      const firstHeader = String(table[0][0] || "").trim().toLowerCase();
      if (firstHeader === "seccion") {
        throw new Error("Ese archivo es un respaldo completo. Úsalo en 'Restaurar respaldo completo'.");
      }

      const existingKeys = new Set(
        data.transactions.map(t =>
          `${t.date}|${t.type}|${Number(t.amount || 0).toFixed(2)}|${t.categoryId || ""}|${t.accountId || ""}|${t.toAccountId || ""}|${t.note || ""}`
        )
      );

      let added = 0;
      let skipped = 0;

      for (let i = 1; i < table.length; i++) {
        const cols = table[i];
        if (cols.length < 3) { skipped++; continue; }

        const date = normalizeDate(cols[0]);
        const typeRaw = String(cols[1] || "").trim().toLowerCase();
        const amount = parseMoneyNumber(cols[2]);
        const catName = String(cols[3] || "Otro").trim().toLowerCase();
        const cleanAccName = String(cols[4] || "").trim() || "Efectivo";
        const statusRaw = String(cols[5] || "Pagado").trim().toLowerCase();
        const note = String(cols[6] || "").trim();
        const toAccName = String(cols[7] || "").trim();

        if (!date || !isFinite(amount) || amount <= 0) {
          skipped++;
          continue;
        }

        const isTransfer =
          typeRaw.startsWith("trans") ||
          typeRaw.startsWith("pago de tarjeta") ||
          (typeRaw.startsWith("pago") && Boolean(toAccName));

        if (isTransfer) {
          if (!toAccName) {
            skipped++;
            continue;
          }

          let accObj = data.accounts.find(a => a.name.toLowerCase() === cleanAccName.toLowerCase());
          if (!accObj) {
            accObj = {
              id: uid("acc"),
              name: cleanAccName,
              type: "balance",
              balance: 0,
              creditLimit: 0,
              paymentDay: null,
              color: ACCOUNT_COLORS[data.accounts.length % ACCOUNT_COLORS.length]
            };
            data.accounts.push(accObj);
          }

          let toAccObj = data.accounts.find(a => a.name.toLowerCase() === toAccName.toLowerCase());
          if (!toAccObj) {
            const looksLikeCardPayment = catName === "pago de tarjeta" || typeRaw.startsWith("pago de tarjeta");
            toAccObj = {
              id: uid("acc"),
              name: toAccName,
              type: looksLikeCardPayment ? "credit" : "balance",
              balance: 0,
              creditLimit: 0,
              paymentDay: null,
              color: ACCOUNT_COLORS[data.accounts.length % ACCOUNT_COLORS.length]
            };
            data.accounts.push(toAccObj);
          }

          if (accObj.id === toAccObj.id) {
            skipped++;
            continue;
          }

          const txKey = `${date}|transfer|${amount.toFixed(2)}||${accObj.id}|${toAccObj.id}|${note}`;
          if (existingKeys.has(txKey)) {
            skipped++;
            continue;
          }

          existingKeys.add(txKey);
          data.transactions.push({
            id: uid("tx"),
            type: "transfer",
            amount,
            categoryId: null,
            accountId: accObj.id,
            toAccountId: toAccObj.id,
            date,
            status: statusRaw.startsWith("pend") ? "pending" : "paid",
            note
          });
          added++;
          continue;
        }

        const type = typeRaw.startsWith("ing") ? "income" : "expense";
        const catList = data.categories[type] || [];
        const catObj = catList.find(c => c.name.toLowerCase() === catName)
          || catList.find(c => c.name.toLowerCase() === "otro")
          || catList[0];

        let accObj = data.accounts.find(a => a.name.toLowerCase() === cleanAccName.toLowerCase());
        if (!accObj) {
          accObj = {
            id: uid("acc"),
            name: cleanAccName,
            type: "balance",
            balance: 0,
            creditLimit: 0,
            paymentDay: null,
            color: ACCOUNT_COLORS[data.accounts.length % ACCOUNT_COLORS.length]
          };
          data.accounts.push(accObj);
        }

        const catId = catObj ? catObj.id : null;
        const txKey = `${date}|${type}|${amount.toFixed(2)}|${catId || ""}|${accObj.id}||${note}`;
        if (existingKeys.has(txKey)) {
          skipped++;
          continue;
        }

        existingKeys.add(txKey);
        data.transactions.push({
          id: uid("tx"),
          type,
          amount,
          categoryId: catId,
          accountId: accObj.id,
          toAccountId: null,
          date,
          status: statusRaw.startsWith("pend") ? "pending" : "paid",
          note
        });
        added++;
      }

      saveData(data);
      onSuccess({ added, skipped });
    } catch (err) {
      onError(err);
    }
  };
  reader.readAsText(file, "UTF-8");
}

// ===== 2) RESPALDO COMPLETO Y AUTOMÁTICO (.csv) =====
function getBackupStatus(settings) {
  const freq = settings?.autoBackupFrequency || "off";
  const intervalDays = BACKUP_INTERVAL_DAYS[freq] || 0;
  const lastMs = settings?.lastBackupAt ? new Date(settings.lastBackupAt).getTime() : null;
  const now = Date.now();
  const snoozed = Boolean(settings?.backupSnoozeUntil && now < settings.backupSnoozeUntil);

  if (!intervalDays) {
    return { enabled: false, due: false, snoozed: false, daysSince: null, lastLabel: lastMs ? formatShortDate(lastMs) : "Nunca", nextLabel: "Desactivado" };
  }

  const intervalMs = intervalDays * 24 * 60 * 60 * 1000;
  const baseMs = lastMs || now;
  const daysSince = lastMs ? Math.floor((now - lastMs) / (24 * 60 * 60 * 1000)) : 0;
  const due = Boolean(lastMs && (now - lastMs) >= intervalMs && !snoozed);

  return {
    enabled: true,
    due,
    snoozed,
    daysSince,
    intervalDays,
    lastLabel: lastMs ? formatShortDate(lastMs) : "Nunca",
    nextLabel: formatShortDate(baseMs + intervalMs)
  };
}

function formatShortDate(ms) {
  return new Date(ms).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

async function exportFullBackupCSV(data) {
  const nowIso = new Date().toISOString();

  const header = ["Seccion", "ID", "Campo1", "Campo2", "Campo3", "Campo4", "Campo5", "Campo6", "Campo7", "Campo8"];
  const rows = [header.join(",")];

  const pushRow = (arr) => rows.push(arr.map(v => csvCell(v)).join(","));

  // Configuración
  pushRow(["CONFIG", "currency", data.currency || "MXN", "", "", "", "", "", "", ""]);
  pushRow(["CONFIG", "balanceMode", data.settings.balanceMode || "acumulado", "", "", "", "", "", "", ""]);
  pushRow(["CONFIG", "startDayOfMonth", data.settings.startDayOfMonth || 1, "", "", "", "", "", "", ""]);
  pushRow(["CONFIG", "autoBackupFrequency", data.settings.autoBackupFrequency || "off", "", "", "", "", "", "", ""]);
  pushRow(["CONFIG", "lastBackupAt", nowIso, "", "", "", "", "", "", ""]);

  // Categorías
  ["expense", "income"].forEach(type => {
    (data.categories[type] || []).forEach(c => {
      pushRow(["CATEGORIA", c.id, type, c.name, c.icon, c.color, "", "", "", ""]);
    });
  });

  // Cuentas
  (data.accounts || []).forEach(a => {
    const isCredit = a.type === "credit";
    const bal = isCredit ? Math.abs(Number(a.balance || 0)) : Number(a.balance || 0);
    const lim = isCredit ? Math.max(0, Number(a.creditLimit || 0)) : 0;
    const payDay = isCredit ? (normalizePaymentDay(a.paymentDay) ?? "") : "";
    pushRow(["CUENTA", a.id, a.name, a.type, bal.toFixed(2), lim.toFixed(2), payDay, a.color, "", ""]);
  });

  // Presupuestos
  (data.budgets || []).forEach(b => {
    pushRow(["PRESUPUESTO", b.id, b.categoryId, b.period || "monthly", Number(b.limit || 0).toFixed(2), "", "", "", "", ""]);
  });

  // Metas
  (data.goals || []).forEach(g => {
    pushRow(["META", g.id, g.title, g.tab || "ahorro", Number(g.targetAmount || 0).toFixed(2), Number(g.savedAmount || 0).toFixed(2), g.dueDate || "", "", "", ""]);
  });

  // Movimientos
  const sorted = [...(data.transactions || [])].sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  sorted.forEach(t => {
    pushRow([
      "MOVIMIENTO",
      t.id,
      t.type,
      t.date,
      Number(t.amount || 0).toFixed(2),
      t.type === "transfer" ? "" : (t.categoryId || ""),
      t.accountId || "",
      t.status || "paid",
      t.note || "",
      t.type === "transfer" ? (t.toAccountId || "") : ""
    ]);
  });

  const result = await triggerCSVDownload(`respaldo-completo-mis-gastos-${nowIso.slice(0, 10)}.csv`, rows);
  data.settings.lastBackupAt = nowIso;
  data.settings.backupSnoozeUntil = null;
  saveData(data);
  return result;
}

function parseFullBackupCSV(file, onSuccess, onError) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const text = String(reader.result || "").replace(/^\uFEFF/, "");
      const delimiter = detectCSVDelimiter(text);
      const table = parseCSV(text, delimiter);
      if (table.length < 2) throw new Error("El archivo de respaldo está vacío.");

      const firstHeader = String(table[0][0] || "").trim().toLowerCase();
      if (firstHeader !== "seccion") {
        throw new Error("Este archivo no es un respaldo completo. Si es de Excel, úsalo en 'Importar movimientos'.");
      }

      const restored = {
        currency: "MXN",
        settings: {
          ...DEFAULT_DATA.settings,
          autoBackupFrequency: "off",
          lastBackupAt: new Date().toISOString(),
          backupSnoozeUntil: null,
          animationsEnabled: true
        },
        accounts: [],
        categories: { expense: [], income: [] },
        transactions: [],
        budgets: [],
        goals: []
      };

      let validRows = 0;

      for (let i = 1; i < table.length; i++) {
        const [secRaw, id, c1, c2, c3, c4, c5, c6, c7, c8] = table[i];
        const sec = String(secRaw || "").trim().toUpperCase();

        if (sec === "CONFIG") {
          if (id === "currency" && c1) restored.currency = c1;
          else if (id === "balanceMode" && (c1 === "mensual" || c1 === "acumulado")) restored.settings.balanceMode = c1;
          else if (id === "startDayOfMonth") restored.settings.startDayOfMonth = Number(c1) || 1;
          else if (id === "autoBackupFrequency" && BACKUP_INTERVAL_DAYS[c1] !== undefined) restored.settings.autoBackupFrequency = c1;
          validRows++;
        } else if (sec === "CATEGORIA" && (c1 === "expense" || c1 === "income")) {
          restored.categories[c1].push({
            id: id || uid(c1 === "income" ? "inc" : "exp"),
            name: c2 || "Otro",
            icon: c3 || "📦",
            color: c4 || "#94a3b8"
          });
          validRows++;
        } else if (sec === "CUENTA") {
          const type = c2 === "credit" ? "credit" : "balance";
          const bal = parseMoneyNumber(c3);
          const lim = parseMoneyNumber(c4);
          restored.accounts.push({
            id: id || uid("acc"),
            name: c1 || "Cuenta",
            type,
            balance: type === "credit"
              ? Math.abs(isFinite(bal) ? bal : 0)
              : (isFinite(bal) ? bal : 0),
            creditLimit: type === "credit" && isFinite(lim) ? Math.max(0, lim) : 0,
            paymentDay: type === "credit" ? normalizePaymentDay(c5) : null,
            color: c6 || ACCOUNT_COLORS[restored.accounts.length % ACCOUNT_COLORS.length]
          });
          validRows++;
        } else if (sec === "PRESUPUESTO") {
          const limit = parseMoneyNumber(c3);
          if (c1 && isFinite(limit) && limit > 0) {
            restored.budgets.push({
              id: id || uid("bud"),
              categoryId: c1,
              period: c2 || "monthly",
              limit
            });
            validRows++;
          }
        } else if (sec === "META") {
          const target = parseMoneyNumber(c3);
          const saved = parseMoneyNumber(c4);
          restored.goals.push({
            id: id || uid("goal"),
            title: c1 || "Meta",
            tab: ["ahorro", "prestado", "subsidiaria"].includes(c2) ? c2 : "ahorro",
            targetAmount: isFinite(target) ? target : 0,
            savedAmount: isFinite(saved) ? saved : 0,
            dueDate: c5 || null
          });
          validRows++;
        } else if (sec === "MOVIMIENTO") {
          const typeRaw = String(c1 || "").trim().toLowerCase();
          const type = typeRaw === "income"
            ? "income"
            : typeRaw === "transfer"
              ? "transfer"
              : "expense";
          const date = normalizeDate(c2);
          const amount = parseMoneyNumber(c3);
          const accountId = String(c5 || "").trim() || "acc_default";
          const toAccountId = String(c8 || "").trim();

          if (date && isFinite(amount) && amount > 0) {
            if (type === "transfer") {
              if (toAccountId && toAccountId !== accountId) {
                restored.transactions.push({
                  id: id || uid("tx"),
                  type: "transfer",
                  date,
                  amount,
                  categoryId: null,
                  accountId,
                  toAccountId,
                  status: c6 === "pending" ? "pending" : "paid",
                  note: c7 || ""
                });
                validRows++;
              }
            } else {
              restored.transactions.push({
                id: id || uid("tx"),
                type,
                date,
                amount,
                categoryId: c4 || (type === "expense" ? "exp_otro" : ""),
                accountId,
                toAccountId: null,
                status: c6 === "pending" ? "pending" : "paid",
                note: c7 || ""
              });
              validRows++;
            }
          }
        }
      }

      if (!validRows) throw new Error("No se encontraron datos válidos en el respaldo.");
      if (!restored.categories.expense.length) restored.categories.expense = structuredClone(DEFAULT_DATA.categories.expense);
      if (!restored.categories.income.length) restored.categories.income = structuredClone(DEFAULT_DATA.categories.income);
      if (!restored.accounts.length) restored.accounts = structuredClone(DEFAULT_DATA.accounts);

      onSuccess({
        data: restored,
        stats: {
          accounts: restored.accounts.length,
          transactions: restored.transactions.length,
          goals: restored.goals.length,
          budgets: restored.budgets.length
        }
      });
    } catch (err) {
      onError(err);
    }
  };
  reader.readAsText(file, "UTF-8");
}