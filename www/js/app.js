const nowDate = new Date();
const state = {
  data: loadData(),
  selectedYear: nowDate.getFullYear(),
  selectedMonth: nowDate.getMonth(),
  rangeStartYear: nowDate.getFullYear(),
  rangeEndYear: nowDate.getFullYear() + 1,
  activeGoalsTab: "ahorro",
  analyticsRange: "1M"
};

let isInitialCalendarScroll = true;
let isProgrammaticScroll = false;
let scrollUnlockTimer = null;

// ===== UTILIDADES =====
function escapeHtml(str) {
  const amp = "&";
  return String(str ?? "")
    .replace(/&/g, amp + "amp;")
    .replace(/</g, amp + "lt;")
    .replace(/>/g, amp + "gt;")
    .replace(/"/g, amp + "quot;");
}

function getCategory(type, id) {
  return state.data.categories[type]?.find(c => c.id === id) || { name: "Otro", icon: "📦", color: "#94a3b8" };
}

function getAccountName(id) {
  return state.data.accounts.find(a => a.id === id)?.name || "Efectivo";
}

function getTotalBalance() {
  const base = state.data.accounts.reduce((s, a) => {
    return s + (a.type === "credit" ? -Math.abs(Number(a.balance || 0)) : Number(a.balance || 0));
  }, 0);

  const net = state.data.transactions.reduce((s, t) => {
    const amt = Number(t.amount || 0);
    if (t.type === "income") return s + amt;
    if (t.type === "expense") return s - amt;
    return s; // Las transferencias / pagos no cambian tu saldo total real
  }, 0);

  return Math.round((base + net) * 100) / 100 || 0;
}

function showToast(msg) {
  const root = document.getElementById("toast-root");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function persist() {
  saveData(state.data);
  renderAll();
}

// ===== AVISO DE RESPALDO AUTOMÁTICO =====
function removeBackupBanner() {
  const existing = document.getElementById("backup-banner");
  if (existing) existing.remove();
}

function checkAutoBackup() {
  removeBackupBanner();
  const status = getBackupStatus(state.data.settings);
  if (!status.enabled || !status.due) return;

  const banner = document.createElement("div");
  banner.id = "backup-banner";
  banner.className = "backup-banner";

  const title = document.createElement("strong");
  title.textContent = "Respaldo automático pendiente";

  const sub = document.createElement("small");
  sub.textContent = `Han pasado ${status.daysSince} días desde tu último respaldo completo.`;

  const row = document.createElement("div");
  row.className = "btn-row";
  row.style.marginTop = "0";

  const btnLater = document.createElement("button");
  btnLater.className = "pill-btn";
  btnLater.style.flex = "1";
  btnLater.textContent = "Más tarde";
  btnLater.onclick = () => {
    state.data.settings.backupSnoozeUntil = Date.now() + 24 * 60 * 60 * 1000;
    saveData(state.data);
    removeBackupBanner();
    showToast("Te recordaré mañana");
  };

  const btnNow = document.createElement("button");
  btnNow.className = "btn-primary purple";
  btnNow.style.flex = "1";
  btnNow.style.padding = "10px 14px";
  btnNow.textContent = "Descargar ahora";
  btnNow.onclick = async () => {
    btnNow.disabled = true;
    try {
      const res = await exportFullBackupCSV(state.data);
      removeBackupBanner();
      const label = res?.savedNative
        ? (res.path && !String(res.path).startsWith("content://")
            ? `Guardado en ${res.path}`
            : "Respaldo completo guardado en Descargas")
        : "Respaldo completo guardado";
      showToast(label);
    } catch (err) {
      showToast("No se pudo guardar el respaldo: " + (err?.message || err));
    } finally {
      btnNow.disabled = false;
    }
  };

  row.append(btnLater, btnNow);
  banner.append(title, sub, row);
  document.body.appendChild(banner);
}

// ===== NAVEGACIÓN =====
function switchView(viewId) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById(viewId).classList.add("active");

  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.view === viewId);
  });

  document.getElementById("btn-fab").style.display = viewId === "view-analytics" ? "none" : "flex";

  if (viewId === "view-analytics") {
    document.getElementById("analytics-total-balance").textContent = formatMoney(getTotalBalance());
    renderCharts(state, state.analyticsRange);
  }
}

// ===== ACTUALIZACIÓN LIGERA DE ENCABEZADO Y TIRA DE MESES =====
function updateHeaderSummary() {
  const key = getMonthKey(state.selectedYear, state.selectedMonth);
  const monthTxs = state.data.transactions.filter(t => t.date.startsWith(key));
  const income = monthTxs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const expense = monthTxs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  document.getElementById("header-month-label").textContent =
    `${MONTHS_ES[state.selectedMonth]} Saldo ▾`;
  const balance = state.data.settings.balanceMode === "mensual"
    ? income - expense
    : getTotalBalance();
  document.getElementById("header-balance-amount").textContent = formatMoney(balance);
  document.getElementById("month-income").textContent = formatMoney(income);
  document.getElementById("month-expense").textContent = formatMoney(expense);
}

function syncActiveMonthPill(smooth = true) {
  const strip = document.getElementById("month-strip");
  let activeBtn = null;

  strip.querySelectorAll(".month-pill").forEach(btn => {
    const isMatch = Number(btn.dataset.year) === state.selectedYear && Number(btn.dataset.month) === state.selectedMonth;
    btn.classList.toggle("active", isMatch);
    if (isMatch) activeBtn = btn;
  });

  if (activeBtn) {
    const targetLeft = activeBtn.offsetLeft - (strip.clientWidth / 2) + (activeBtn.offsetWidth / 2);
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: smooth ? "smooth" : "auto" });
  }
}

function scrollToMonth(year, month, smooth = true) {
  if (year < state.rangeStartYear) {
    state.rangeStartYear = year;
    state.selectedYear = year;
    state.selectedMonth = month;
    renderCalendar(true);
    return;
  }
  if (year > state.rangeEndYear) {
    state.rangeEndYear = year;
    state.selectedYear = year;
    state.selectedMonth = month;
    renderCalendar(true);
    return;
  }

  state.selectedYear = year;
  state.selectedMonth = month;
  updateHeaderSummary();
  syncActiveMonthPill(smooth);

  const container = document.getElementById("timeline-container");
  const target = document.getElementById(`month-sec-${year}-${month}`);
  if (!target) return;

  isProgrammaticScroll = true;
  clearTimeout(scrollUnlockTimer);
  container.scrollTo({ top: target.offsetTop, behavior: smooth ? "smooth" : "auto" });
  scrollUnlockTimer = setTimeout(() => {
    isProgrammaticScroll = false;
  }, smooth ? 650 : 80);
}

function detectActiveMonthOnScroll() {
  if (isProgrammaticScroll) return;
  const container = document.getElementById("timeline-container");
  const cRect = container.getBoundingClientRect();
  const sections = container.querySelectorAll(".month-section");
  let current = null;

  sections.forEach(sec => {
    const rect = sec.getBoundingClientRect();
    if (rect.top <= cRect.top + 90) {
      current = sec;
    }
  });

  if (!current && sections.length) current = sections[0];
  if (!current) return;

  const y = Number(current.dataset.year);
  const m = Number(current.dataset.month);
  if (y !== state.selectedYear || m !== state.selectedMonth) {
    state.selectedYear = y;
    state.selectedMonth = m;
    updateHeaderSummary();
    syncActiveMonthPill(true);
  }
}

// ===== RENDER: SELECTOR HORIZONTAL DE MESES =====
function renderMonthStrip() {
  const strip = document.getElementById("month-strip");
  strip.innerHTML = "";

  for (let y = state.rangeStartYear; y <= state.rangeEndYear; y++) {
    for (let m = 0; m < 12; m++) {
      const btn = document.createElement("button");
      btn.className = "month-pill" + (y === state.selectedYear && m === state.selectedMonth ? " active" : "");
      btn.dataset.year = y;
      btn.dataset.month = m;
      btn.textContent = `${MONTHS_SHORT[m]} ${String(y).slice(2)}`;
      btn.onclick = () => scrollToMonth(y, m, true);
      strip.appendChild(btn);
    }
  }
}

// ===== RENDER: TIMELINE CONTINUO DE TODOS LOS MESES =====
function renderCalendar(forceScrollToSelected = false) {
  renderMonthStrip();
  updateHeaderSummary();

  const container = document.getElementById("timeline-container");
  const prevScrollTop = container.scrollTop;
  container.innerHTML = "";

  const prevYearWrap = document.createElement("div");
  prevYearWrap.className = "year-loader-wrap";
  const prevBtn = document.createElement("button");
  prevBtn.className = "pill-btn";
  prevBtn.textContent = `↑ Ver ${state.rangeStartYear - 1}`;
  prevBtn.onclick = () => {
    const keepY = state.selectedYear;
    const keepM = state.selectedMonth;
    state.rangeStartYear -= 1;
    state.selectedYear = keepY;
    state.selectedMonth = keepM;
    renderCalendar(true);
    showToast(`Año ${state.rangeStartYear} agregado`);
  };
  prevYearWrap.appendChild(prevBtn);
  container.appendChild(prevYearWrap);

  for (let y = state.rangeStartYear; y <= state.rangeEndYear; y++) {
    for (let m = 0; m < 12; m++) {
      const mKey = getMonthKey(y, m);
      const section = document.createElement("div");
      section.className = "month-section";
      section.id = `month-sec-${y}-${m}`;
      section.dataset.year = y;
      section.dataset.month = m;

      const banner = document.createElement("div");
      banner.className = `month-banner m-${m}`;
      banner.innerHTML = `
        ${getMonthBannerSVG(m, `${m}_${y}`)}
        <span class="month-banner-label">${MONTHS_ES[m]} ${y}</span>
      `;
      section.appendChild(banner);

      const weeks = getWeeksOfMonth(y, m);
      weeks.forEach(week => {
        const wTxs = state.data.transactions.filter(t => {
          if (!t.date.startsWith(mKey)) return false;
          const day = Number(t.date.slice(8, 10));
          return day >= week.start && day <= week.end;
        });
        const wInc = wTxs.filter(t => t.type === "income").reduce((s, t) => s + Number(t.amount || 0), 0);
        const wExp = wTxs.filter(t => t.type === "expense").reduce((s, t) => s + Number(t.amount || 0), 0);
        const wTrf = wTxs.filter(t => t.type === "transfer").reduce((s, t) => s + Number(t.amount || 0), 0);
        const defaultDate = `${y}-${String(m + 1).padStart(2, "0")}-${String(week.start).padStart(2, "0")}`;

        const row = document.createElement("div");
        row.className = "week-row";
        row.innerHTML = `
          <span class="week-range">${week.label}</span>
          <div class="week-totals">
            ${wInc > 0 ? `<span class="txt-income">+${formatMoney(wInc)}</span>` : ""}
            ${wExp > 0 ? `<span class="txt-expense">-${formatMoney(wExp)}</span>` : ""}
            ${wTrf > 0 ? `<span style="color:#c084fc; font-size:0.78rem;">⇄ ${formatMoney(wTrf)}</span>` : ""}
          </div>
        `;
        row.onclick = () => openWeekModal(week.label, wTxs, defaultDate);
        section.appendChild(row);
      });

      container.appendChild(section);
    }
  }

  const nextYearWrap = document.createElement("div");
  nextYearWrap.className = "year-loader-wrap";
  const nextBtn = document.createElement("button");
  nextBtn.className = "pill-btn";
  nextBtn.textContent = `↓ Ver ${state.rangeEndYear + 1}`;
  nextBtn.onclick = () => {
    state.rangeEndYear += 1;
    renderCalendar(false);
    showToast(`Año ${state.rangeEndYear} agregado`);
  };
  nextYearWrap.appendChild(nextBtn);
  container.appendChild(nextYearWrap);

  if (isInitialCalendarScroll || forceScrollToSelected) {
    isInitialCalendarScroll = false;
    requestAnimationFrame(() => {
      scrollToMonth(state.selectedYear, state.selectedMonth, false);
    });
  } else {
    container.scrollTop = prevScrollTop;
    syncActiveMonthPill(false);
  }
}

// ===== RENDER: METAS =====
function renderGoals() {
  const counts = { ahorro: 0, prestado: 0, subsidiaria: 0 };
  state.data.goals.forEach(g => { counts[g.tab] = (counts[g.tab] || 0) + 1; });

  document.querySelectorAll("#goals-tabs .seg-tab").forEach(btn => {
    const t = btn.dataset.tab;
    const label = t === "ahorro" ? "AHORRO" : t === "prestado" ? "PRESTADO" : "OTRAS";
    btn.textContent = `${label} (${counts[t] || 0})`;
    btn.classList.toggle("active", t === state.activeGoalsTab);
  });

  const list = document.getElementById("goals-list");
  const filtered = state.data.goals.filter(g => g.tab === state.activeGoalsTab);

  if (!filtered.length) {
    list.innerHTML = `
      <div class="empty-state">
        <p>Sin objetivos establecidos</p>
        <button class="link-btn" onclick="openGoalModal()">Toca para crear</button>
      </div>
    `;
    return;
  }

  list.innerHTML = filtered.map(g => {
    const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100)) : 0;
    return `
      <div class="item-card" style="flex-direction:column; align-items:stretch;">
        <div style="display:flex; justify-content:space-between;">
          <strong>${escapeHtml(g.title)}</strong>
          <span>${pct}%</span>
        </div>
        <small style="color:var(--text-muted); margin-top:2px;">
          ${formatMoney(g.savedAmount)} / ${formatMoney(g.targetAmount)}
        </small>
        <div class="progress-bar">
          <div class="progress-fill" style="width:${pct}%; background:linear-gradient(90deg, #9333ea, #c084fc);"></div>
        </div>
        <div style="display:flex; gap:8px; margin-top:10px;">
          <button class="pill-btn" onclick="openAddToGoalModal('${g.id}')">+ Abonar / Editar</button>
          <button class="pill-btn danger" onclick="confirmDeleteGoal('${g.id}')">Eliminar</button>
        </div>
      </div>
    `;
  }).join("");
}

// ===== RENDER: CUENTAS (SALDO) =====
function getAccountSummary(acc) {
  const txDelta = state.data.transactions.reduce((s, t) => {
    const amt = Number(t.amount || 0);
    if (t.type === "income" && t.accountId === acc.id) return s + amt;
    if (t.type === "expense" && t.accountId === acc.id) return s - amt;
    if (t.type === "transfer") {
      let delta = s;
      if (t.accountId === acc.id) delta -= amt;
      if (t.toAccountId === acc.id) delta += amt;
      return delta;
    }
    return s;
  }, 0);

  if (acc.type === "credit") {
    const debt = Math.round((Math.abs(Number(acc.balance || 0)) - txDelta) * 100) / 100 || 0;
    const limit = Number(acc.creditLimit || 0);
    const available = Math.max(0, Math.round((limit - Math.max(0, debt)) * 100) / 100);
    return { isCredit: true, debt, limit, available, current: -debt };
  }

  const current = Math.round((Number(acc.balance || 0) + txDelta) * 100) / 100 || 0;
  return { isCredit: false, debt: 0, limit: 0, available: current, current };
}

function renderAccounts() {
  const list = document.getElementById("accounts-list");
  if (!state.data.accounts.length) {
    list.innerHTML = `
      <div class="empty-state">
        <p>No hay cuentas guardadas</p>
        <button class="link-btn" onclick="openAccountModal()">Toca para crear</button>
      </div>
    `;
    return;
  }

  list.innerHTML = state.data.accounts.map(acc => {
    const summary = getAccountSummary(acc);
    const editBtnHtml = `<button type="button" class="pill-btn" data-edit-account="${escapeHtml(acc.id)}" style="padding:4px 10px; font-size:0.74rem;">Editar</button>`;

    if (summary.isCredit) {
      const { debt, limit, available } = summary;
      const limitText = limit > 0
        ? ` • Disp. ${formatMoney(available)} de ${formatMoney(limit)}`
        : "";
      const payDay = Number(acc.paymentDay);
      const payText = Number.isInteger(payDay) && payDay >= 1 && payDay <= 31
        ? ` • Pago día ${payDay}`
        : "";

      let amountHtml = `<strong>${formatMoney(0)}</strong>`;
      let statusLabel = "Sin deuda";
      if (debt > 0) {
        amountHtml = `<strong class="txt-expense">-${formatMoney(debt)}</strong>`;
        statusLabel = "Deuda";
      } else if (debt < 0) {
        amountHtml = `<strong class="txt-income">+${formatMoney(Math.abs(debt))}</strong>`;
        statusLabel = "Saldo a favor";
      }

      const payBtnHtml = debt > 0 && state.data.accounts.length >= 2
        ? `<button type="button" class="pill-btn" data-pay-credit="${escapeHtml(acc.id)}" style="padding:4px 10px; font-size:0.74rem;">⇄ Pagar</button>`
        : "";

      return `
        <div class="item-card">
          <div style="display:flex; align-items:center;">
            <span class="account-dot" style="background:${acc.color}; box-shadow:0 0 8px ${acc.color}66;"></span>
            <div>
              <strong style="color:${acc.color}">${escapeHtml(acc.name)}</strong>
              <div style="font-size:0.8rem; color:var(--text-muted);">
                Crédito • ${statusLabel}${limitText}${payText}
              </div>
            </div>
          </div>
          <div style="text-align:right; flex-shrink:0;">
            ${amountHtml}
            <div style="display:flex; justify-content:flex-end; gap:6px; margin-top:6px; flex-wrap:wrap;">
              ${payBtnHtml}
              ${editBtnHtml}
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="item-card">
        <div style="display:flex; align-items:center;">
          <span class="account-dot" style="background:${acc.color}; box-shadow:0 0 8px ${acc.color}66;"></span>
          <div>
            <strong style="color:${acc.color}">${escapeHtml(acc.name)}</strong>
            <div style="font-size:0.8rem; color:var(--text-muted);">
              Balance / Débito
            </div>
          </div>
        </div>
        <div style="text-align:right; flex-shrink:0;">
          <strong>${formatMoney(summary.current)}</strong>
          <div style="display:flex; justify-content:flex-end; gap:6px; margin-top:6px;">
            ${editBtnHtml}
          </div>
        </div>
      </div>
    `;
  }).join("");

  list.querySelectorAll("[data-pay-credit]").forEach(btn => {
    btn.onclick = () => openTransactionModal(null, { type: "transfer", toAccountId: btn.dataset.payCredit });
  });
  list.querySelectorAll("[data-edit-account]").forEach(btn => {
    btn.onclick = () => openAccountModal(btn.dataset.editAccount);
  });
}

function renderAll() {
  renderCalendar();
  renderGoals();
  renderAccounts();
  if (document.getElementById("view-analytics").classList.contains("active")) {
    document.getElementById("analytics-total-balance").textContent = formatMoney(getTotalBalance());
    renderCharts(state, state.analyticsRange);
  }
}

// ===== MODALES (con encabezado y ✕ fijos arriba) =====
const modalRoot = document.getElementById("modal-root");

function closeModal() {
  modalRoot.innerHTML = "";
}

function openModal(title, bodyHtml) {
  modalRoot.innerHTML = `
    <div class="modal-backdrop" onclick="if(event.target===this) closeModal()">
      <div class="modal-sheet">
        <div class="modal-title">
          <h2>${title}</h2>
          <button class="icon-btn" onclick="closeModal()">✕</button>
        </div>
        <div class="modal-body">
          ${bodyHtml}
        </div>
      </div>
    </div>
  `;
}

function openConfirmModal(title, message, onConfirm, confirmText = "Eliminar", isPurple = false) {
  openModal(title, `
    <p style="color:var(--text-muted); line-height:1.45; margin-bottom:18px;">${message}</p>
    <div class="btn-row">
      <button class="pill-btn" style="flex:1; padding:12px;" onclick="closeModal()">Cancelar</button>
      <button class="btn-primary ${isPurple ? "purple" : "danger"}" style="flex:1;" id="btn-confirm-action">${confirmText}</button>
    </div>
  `);
  document.getElementById("btn-confirm-action").onclick = () => {
    closeModal();
    onConfirm();
  };
}

// Modal del centro: solo modo de balance
function openBalanceModeModal() {
  const mode = state.data.settings.balanceMode;
  openModal("Modo de balance", `
    <button type="button" class="radio-option ${mode === "mensual" ? "selected" : ""}" data-mode="mensual">
      <span class="radio-circle"></span>
      <span>
        <strong>Saldo mensual</strong>
        <small>Muestra únicamente ingresos menos gastos del mes visible.</small>
      </span>
    </button>
    <button type="button" class="radio-option ${mode === "acumulado" ? "selected" : ""}" data-mode="acumulado">
      <span class="radio-circle"></span>
      <span>
        <strong>Saldo acumulado</strong>
        <small>Muestra la suma total de tus cuentas y movimientos.</small>
      </span>
    </button>
  `);

  document.querySelectorAll(".radio-option[data-mode]").forEach(btn => {
    btn.onclick = () => {
      state.data.settings.balanceMode = btn.dataset.mode;
      saveData(state.data);
      updateHeaderSummary();
      closeModal();
      showToast(btn.dataset.mode === "mensual" ? "Mostrando saldo del mes" : "Mostrando saldo acumulado");
    };
  });
}

// Modal del botón ⋮: DOS apartados distintos (Excel vs Respaldo completo automático)
function openSettingsModal() {
  const status = getBackupStatus(state.data.settings);
  const freq = state.data.settings.autoBackupFrequency || "off";

  openModal("Opciones", `
    <button class="pill-btn" id="btn-jump-today" style="width:100%; padding:12px;">
      Ir al mes actual (${MONTHS_ES[nowDate.getMonth()]} ${nowDate.getFullYear()})
    </button>

    <!-- Apartado 1: Excel (solo movimientos) -->
    <div class="settings-card">
      <h3>📊 Excel (solo movimientos)</h3>
      <p>Exporta o importa tus ingresos, gastos y transferencias en <strong>.csv</strong> para verlos o editarlos en Excel o Google Sheets.</p>
      <button class="btn-primary" id="btn-export-excel" style="margin-bottom:8px;">Exportar movimientos (.csv)</button>
      <label class="pill-btn" style="display:block; text-align:center; padding:11px; cursor:pointer;">
        Importar movimientos (.csv)
        <input type="file" id="input-import-excel" accept=".csv,text/csv" style="display:none;" />
      </label>
    </div>

    <!-- Apartado 2: Respaldo completo y automático -->
    <div class="settings-card backup">
      <h3>🛡️ Respaldo completo y automático</h3>
      <p>Guarda el 100% de la app (cuentas, saldos, categorías, presupuestos, metas y movimientos) en un <strong>.csv</strong> para recuperar todo si cambias de dispositivo.</p>

      <div class="backup-meta">
        <span>Último: <strong>${status.lastLabel}</strong></span>
        <span>Próximo: <strong>${status.nextLabel}</strong></span>
      </div>

      <div class="form-group" style="margin-bottom:12px;">
        <label for="opt-backup-freq">Frecuencia de recordatorio automático</label>
        <select id="opt-backup-freq">
          <option value="off" ${freq === "off" ? "selected" : ""}>Desactivado</option>
          <option value="5d" ${freq === "5d" ? "selected" : ""}>Cada 5 días</option>
          <option value="7d" ${freq === "7d" ? "selected" : ""}>Cada semana (7 días)</option>
          <option value="30d" ${freq === "30d" ? "selected" : ""}>Cada mes (30 días)</option>
        </select>
      </div>

      <button class="btn-primary purple" id="btn-export-full" style="margin-bottom:8px;">Crear respaldo completo (.csv)</button>
      <label class="pill-btn" style="display:block; text-align:center; padding:11px; cursor:pointer;">
        Restaurar respaldo completo (.csv)
        <input type="file" id="input-import-full" accept=".csv,text/csv" style="display:none;" />
      </label>
    </div>
  `);

  document.getElementById("btn-jump-today").onclick = () => {
    closeModal();
    scrollToMonth(nowDate.getFullYear(), nowDate.getMonth(), true);
  };

  // --- Eventos Apartado 1: Excel ---
  const btnExportExcel = document.getElementById("btn-export-excel");
  btnExportExcel.onclick = async () => {
    if (!state.data.transactions.length) {
      showToast("Aún no tienes movimientos para exportar");
      return;
    }
    btnExportExcel.disabled = true;
    try {
      const res = await exportMovementsCSV(state.data);
      const label = res?.savedNative
        ? (res.path && !String(res.path).startsWith("content://")
            ? `Guardado en ${res.path}`
            : "Movimientos guardados en Descargas")
        : "Movimientos exportados para Excel";
      showToast(label);
    } catch (err) {
      showToast("No se pudo guardar el CSV: " + (err?.message || err));
    } finally {
      btnExportExcel.disabled = false;
    }
  };

  document.getElementById("input-import-excel").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    importMovementsCSV(file, state.data, ({ added, skipped }) => {
      closeModal();
      renderAll();
      showToast(`Importados: ${added}${skipped ? ` (${skipped} omitidos)` : ""}`);
    }, (err) => {
      showToast(err?.message || "No se pudo leer el archivo CSV");
    });
  };

  // --- Eventos Apartado 2: Respaldo completo y automático ---
  document.getElementById("opt-backup-freq").onchange = (e) => {
    const newFreq = e.target.value;
    state.data.settings.autoBackupFrequency = newFreq;
    if (newFreq !== "off" && !state.data.settings.lastBackupAt) {
      state.data.settings.lastBackupAt = new Date().toISOString();
    }
    state.data.settings.backupSnoozeUntil = null;
    saveData(state.data);
    checkAutoBackup();
    openSettingsModal();
    showToast(newFreq === "off" ? "Respaldo automático desactivado" : "Frecuencia de respaldo actualizada");
  };

  const btnExportFull = document.getElementById("btn-export-full");
  btnExportFull.onclick = async () => {
    btnExportFull.disabled = true;
    try {
      const res = await exportFullBackupCSV(state.data);
      removeBackupBanner();
      if (document.getElementById("btn-export-full")) {
        openSettingsModal();
      }
      const label = res?.savedNative
        ? (res.path && !String(res.path).startsWith("content://")
            ? `Guardado en ${res.path}`
            : "Respaldo completo guardado en Descargas")
        : "Respaldo completo guardado";
      showToast(label);
    } catch (err) {
      showToast("No se pudo guardar el respaldo: " + (err?.message || err));
    } finally {
      btnExportFull.disabled = false;
    }
  };

  document.getElementById("input-import-full").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    parseFullBackupCSV(file, ({ data: restored, stats }) => {
      openConfirmModal(
        "Restaurar respaldo completo",
        `Esto reemplazará tus datos actuales por el respaldo:<br><br>
- <strong>${stats.accounts}</strong> cuenta(s)<br>
- <strong>${stats.transactions}</strong> movimiento(s)<br>
- <strong>${stats.goals}</strong> meta(s)<br>
- <strong>${stats.budgets}</strong> presupuesto(s)`,
        () => {
          state.data = restored;
          saveData(state.data);
          removeBackupBanner();
          renderAll();
          showToast("Respaldo restaurado por completo");
        },
        "Restaurar todo",
        true
      );
    }, (err) => {
      showToast(err?.message || "No se pudo leer el respaldo");
    });
  };
}

// Modal: Nuevo Movimiento (+)
function openTransactionModal(defaultDate = null, preset = null) {
  const todayObj = new Date();
  const todayIso = `${todayObj.getFullYear()}-${String(todayObj.getMonth() + 1).padStart(2, "0")}-${String(todayObj.getDate()).padStart(2, "0")}`;
  const fallbackDate = `${state.selectedYear}-${String(state.selectedMonth + 1).padStart(2, "0")}-${String(Math.min(todayObj.getDate(), getDaysInMonth(state.selectedYear, state.selectedMonth))).padStart(2, "0")}`;
  const chosenDate = typeof defaultDate === "string" && defaultDate
    ? defaultDate
    : (preset?.type === "transfer" ? todayIso : fallbackDate);

  const renderCategoryOptions = (type) =>
    state.data.categories[type].map(c => `<option value="${c.id}">${c.icon} ${escapeHtml(c.name)}</option>`).join("");

  const accountOptions = state.data.accounts.map(a => `<option value="${a.id}">${escapeHtml(a.name)}</option>`).join("");

  openModal("Nuevo movimiento", `
    <form id="tx-form">
      <div class="form-group">
        <label>Tipo</label>
        <select id="tx-type">
          <option value="expense">Gasto</option>
          <option value="income">Ingreso</option>
          <option value="transfer">Transferencia / Pago de tarjeta</option>
        </select>
      </div>
      <div class="form-group">
        <label>Monto (MXN)</label>
        <input id="tx-amount" type="number" step="0.01" min="0.01" required placeholder="0.00" />
        <div id="tx-debt-helper" style="display:none; align-items:center; justify-content:space-between; gap:8px; margin-top:8px; padding:8px 10px; border-radius:10px; background:rgba(192,132,252,0.12); font-size:0.82rem;">
          <span id="tx-debt-helper-text" style="color:var(--text-muted);"></span>
          <button type="button" class="pill-btn" id="btn-fill-debt" style="padding:4px 10px; font-size:0.74rem;">Usar deuda</button>
        </div>
      </div>
      <div class="form-group" id="tx-category-group">
        <label>Categoría</label>
        <select id="tx-category">${renderCategoryOptions("expense")}</select>
      </div>
      <div class="form-group">
        <label id="tx-account-label">Cuenta</label>
        <select id="tx-account">${accountOptions}</select>
      </div>
      <div class="form-group" id="tx-to-account-group" style="display:none;">
        <label>Cuenta destino (tarjeta a pagar o cuenta receptora)</label>
        <select id="tx-to-account">${accountOptions}</select>
        <small id="tx-transfer-hint" style="display:none; color:var(--text-muted); margin-top:4px;">
          No altera tus ingresos ni gastos del mes; solo mueve el saldo entre cuentas.
        </small>
      </div>
      <div class="form-group">
        <label>Fecha</label>
        <input id="tx-date" type="date" value="${chosenDate}" required />
      </div>
      <div class="form-group">
        <label>Nota (opcional)</label>
        <input id="tx-note" type="text" placeholder="Ej. Comida, pago mensual Nu..." />
      </div>
      <button type="submit" class="btn-primary" id="tx-submit-btn">Guardar movimiento</button>
    </form>
  `);

  const typeSelect = document.getElementById("tx-type");
  const catGroup = document.getElementById("tx-category-group");
  const catSelect = document.getElementById("tx-category");
  const accLabel = document.getElementById("tx-account-label");
  const accSelect = document.getElementById("tx-account");
  const toAccGroup = document.getElementById("tx-to-account-group");
  const toAccSelect = document.getElementById("tx-to-account");
  const transferHint = document.getElementById("tx-transfer-hint");
  const submitBtn = document.getElementById("tx-submit-btn");
  const debtHelper = document.getElementById("tx-debt-helper");
  const debtHelperText = document.getElementById("tx-debt-helper-text");
  const btnFillDebt = document.getElementById("btn-fill-debt");

  // Seleccionar cuentas iniciales inteligentes para transferencias / pagos
  const setSmartTransferDefaults = () => {
    if (state.data.accounts.length < 2) return;
    const presetTo = preset?.toAccountId && state.data.accounts.some(a => a.id === preset.toAccountId)
      ? preset.toAccountId
      : null;
    const firstDebit = state.data.accounts.find(a => a.type !== "credit" && a.id !== presetTo);
    const firstCredit = state.data.accounts.find(a => a.type === "credit");

    const originId = firstDebit?.id || state.data.accounts.find(a => a.id !== presetTo)?.id || state.data.accounts[0].id;
    const destId = presetTo || (firstCredit && firstCredit.id !== originId ? firstCredit.id : state.data.accounts.find(a => a.id !== originId)?.id);

    accSelect.value = originId;
    if (destId) toAccSelect.value = destId;
  };

  const ensureDifferentAccounts = (changedField) => {
    if (state.data.accounts.length < 2) return;
    if (accSelect.value === toAccSelect.value) {
      const refId = changedField === "to" ? toAccSelect.value : accSelect.value;
      const other = state.data.accounts.find(a => a.id !== refId);
      if (other) {
        if (changedField === "to") accSelect.value = other.id;
        else toAccSelect.value = other.id;
      }
    }
  };

  const updateCreditDebtHint = () => {
    if (typeSelect.value !== "transfer" || state.data.accounts.length < 2) {
      debtHelper.style.display = "none";
      return;
    }
    const destAcc = state.data.accounts.find(a => a.id === toAccSelect.value);
    if (!destAcc || destAcc.type !== "credit") {
      debtHelper.style.display = "none";
      return;
    }
    const { debt } = getAccountSummary(destAcc);
    if (debt > 0) {
      debtHelperText.textContent = `Deuda actual en ${destAcc.name}: ${formatMoney(debt)}`;
      btnFillDebt.dataset.amount = debt.toFixed(2);
      debtHelper.style.display = "flex";
    } else {
      debtHelper.style.display = "none";
    }
  };

  const syncTxFormByType = () => {
    const type = typeSelect.value;
    const isTransfer = type === "transfer";
    catGroup.style.display = isTransfer ? "none" : "block";
    toAccGroup.style.display = isTransfer ? "block" : "none";
    transferHint.style.display = isTransfer ? "block" : "none";
    accLabel.textContent = isTransfer ? "Cuenta origen (sale dinero)" : "Cuenta";
    submitBtn.textContent = isTransfer ? "Guardar pago / transferencia" : "Guardar movimiento";

    if (isTransfer) {
      setSmartTransferDefaults();
    } else {
      catSelect.innerHTML = renderCategoryOptions(type);
    }
    updateCreditDebtHint();
  };

  btnFillDebt.onclick = () => {
    document.getElementById("tx-amount").value = btnFillDebt.dataset.amount;
  };

  typeSelect.onchange = syncTxFormByType;
  accSelect.onchange = () => {
    if (typeSelect.value === "transfer") ensureDifferentAccounts("from");
    updateCreditDebtHint();
  };
  toAccSelect.onchange = () => {
    if (typeSelect.value === "transfer") ensureDifferentAccounts("to");
    updateCreditDebtHint();
  };

  if (preset?.type) {
    typeSelect.value = preset.type;
  }
  syncTxFormByType();

  document.getElementById("tx-form").onsubmit = (e) => {
    e.preventDefault();
    const type = typeSelect.value;
    const amount = parseFloat(document.getElementById("tx-amount").value);
    const accountId = accSelect.value;
    const toAccountId = toAccSelect.value;

    if (!state.data.accounts.length) {
      showToast("Primero agrega una cuenta en Saldo");
      return;
    }
    if (!amount || amount <= 0) {
      showToast("Ingresa un monto válido");
      return;
    }
    if (type === "transfer") {
      if (state.data.accounts.length < 2) {
        showToast("Necesitas al menos 2 cuentas para transferir o pagar");
        return;
      }
      if (accountId === toAccountId) {
        showToast("Elige dos cuentas diferentes");
        return;
      }
    }

    state.data.transactions.push({
      id: uid("tx"),
      type,
      amount,
      categoryId: type === "transfer" ? null : catSelect.value,
      accountId,
      toAccountId: type === "transfer" ? toAccountId : null,
      date: document.getElementById("tx-date").value,
      status: "paid",
      note: document.getElementById("tx-note").value.trim()
    });
    closeModal();
    persist();

    if (type === "transfer") {
      showToast(`Pago / transferencia guardada (${formatMoney(amount)})`);
    } else {
      showToast(type === "income" ? `Ingreso guardado (+${formatMoney(amount)})` : `Gasto guardado (-${formatMoney(amount)})`);
    }
  };
}

// Modal: Detalle de semana
function openWeekModal(label, txs, defaultDate) {
  if (!txs.length) {
    openModal(label, `
      <p style="color:var(--text-muted); margin-bottom:16px;">No hay movimientos registrados en esta semana.</p>
      <button class="btn-primary" onclick="openTransactionModal('${defaultDate}')">+ Agregar movimiento</button>
    `);
    return;
  }

  const wInc = txs.filter(t => t.type === "income").reduce((s, t) => s + Number(t.amount || 0), 0);
  const wExp = txs.filter(t => t.type === "expense").reduce((s, t) => s + Number(t.amount || 0), 0);
  const wNet = wInc - wExp;

  const summary = `
    <div class="week-summary-bar">
      <div class="week-summary-chip">
        <small>Ingresos</small>
        <strong class="txt-income">+${formatMoney(wInc)}</strong>
      </div>
      <div class="week-summary-chip">
        <small>Gastos</small>
        <strong class="txt-expense">-${formatMoney(wExp)}</strong>
      </div>
      <div class="week-summary-chip">
        <small>Neto</small>
        <strong>${formatMoney(wNet)}</strong>
      </div>
    </div>
  `;

  const rows = txs.map(t => {
    if (t.type === "transfer") {
      const destAcc = state.data.accounts.find(a => a.id === t.toAccountId);
      const title = destAcc?.type === "credit" ? "💳 Pago de tarjeta" : "⇄ Transferencia";
      return `
        <div class="item-card">
          <div>
            <strong>${title}</strong>
            <div style="font-size:0.8rem; color:var(--text-muted);">
              ${t.date} • ${escapeHtml(getAccountName(t.accountId))} → ${escapeHtml(getAccountName(t.toAccountId))} ${t.note ? "• " + escapeHtml(t.note) : ""}
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:10px;">
            <strong style="color:#c084fc;">⇄ ${formatMoney(t.amount)}</strong>
            <button class="icon-btn" style="width:32px; height:32px; font-size:0.85rem;" onclick="confirmDeleteTransaction('${t.id}')" title="Eliminar">🗑</button>
          </div>
        </div>
      `;
    }

    const cat = getCategory(t.type, t.categoryId);
    return `
      <div class="item-card">
        <div>
          <strong>${cat.icon} ${escapeHtml(cat.name)}</strong>
          <div style="font-size:0.8rem; color:var(--text-muted);">${t.date} • ${escapeHtml(getAccountName(t.accountId))} ${t.note ? "• " + escapeHtml(t.note) : ""}</div>
        </div>
        <div style="display:flex; align-items:center; gap:10px;">
          <strong class="${t.type === "income" ? "txt-income" : "txt-expense"}">
            ${t.type === "income" ? "+" : "-"}${formatMoney(t.amount)}
          </strong>
          <button class="icon-btn" style="width:32px; height:32px; font-size:0.85rem;" onclick="confirmDeleteTransaction('${t.id}')" title="Eliminar">🗑</button>
        </div>
      </div>
    `;
  }).join("");

  openModal(label, `
    ${summary}
    ${rows}
    <button class="btn-primary" style="margin-top:8px;" onclick="openTransactionModal('${defaultDate}')">+ Agregar en esta semana</button>
  `);
}

function confirmDeleteTransaction(id) {
  openConfirmModal(
    "Eliminar movimiento",
    "¿Seguro que quieres borrar este movimiento? Se actualizarán tus saldos y gráficas.",
    () => {
      state.data.transactions = state.data.transactions.filter(t => t.id !== id);
      persist();
      showToast("Movimiento eliminado");
    }
  );
}

// Modal: Agregar / Editar Cuenta
function openAccountModal(editId = null) {
  const accountId = typeof editId === "string" && editId ? editId : null;
  const acc = accountId ? state.data.accounts.find(a => a.id === accountId) : null;
  const isEdit = Boolean(acc);

  const hasMovements = isEdit && state.data.transactions.some(
    t => t.accountId === acc.id || t.toAccountId === acc.id
  );
  const initialType = isEdit && acc.type === "credit" ? "credit" : "balance";
  const initialBalance = isEdit
    ? (initialType === "credit" ? Math.abs(Number(acc.balance || 0)) : Number(acc.balance || 0))
    : 0;
  const initialLimit = isEdit && initialType === "credit" ? Number(acc.creditLimit || 0) : 0;
  const rawSavedPayDay = isEdit ? Number(acc.paymentDay) : NaN;
  const initialPayDay = isEdit && initialType === "credit" && Number.isInteger(rawSavedPayDay) && rawSavedPayDay >= 1 && rawSavedPayDay <= 31
    ? rawSavedPayDay
    : "";
  let selectedColor = isEdit && acc.color ? acc.color : ACCOUNT_COLORS[0];

  const swatchesHtml = ACCOUNT_COLORS.map((hex) => {
    const selected = hex.toLowerCase() === selectedColor.toLowerCase();
    return `
      <button type="button" class="color-swatch ${selected ? "selected" : ""}" data-color="${hex}" style="background:${hex};" aria-label="Color ${hex}">
        ${selected ? "✓" : ""}
      </button>
    `;
  }).join("");

  openModal(isEdit ? "Editar cuenta" : "Agregar nueva cuenta", `
    <form id="acc-form">
      <div class="form-group">
        <label>Nombre</label>
        <input id="acc-name" type="text" required placeholder="Ej. Nu, Efectivo, BBVA" value="${isEdit ? escapeHtml(acc.name) : ""}" />
      </div>
      <div class="form-group">
        <label>Tipo</label>
        <select id="acc-type" ${hasMovements ? "disabled" : ""}>
          <option value="balance" ${initialType === "balance" ? "selected" : ""}>Balance / Débito</option>
          <option value="credit" ${initialType === "credit" ? "selected" : ""}>Crédito</option>
        </select>
        ${hasMovements ? `<small style="display:block; color:var(--text-muted); margin-top:4px;">No puedes cambiar el tipo porque esta cuenta ya tiene movimientos.</small>` : ""}
      </div>
      <div class="form-group">
        <label id="acc-balance-label">${initialType === "credit" ? "Deuda inicial (MXN)" : "Saldo inicial (MXN)"}</label>
        <input id="acc-balance" type="number" step="0.01" value="${initialBalance}" />
        <small id="acc-balance-hint" style="display:${initialType === "credit" ? "block" : "none"}; color:var(--text-muted); margin-top:4px;"></small>
      </div>
      <div class="form-group" id="acc-limit-group" style="display:${initialType === "credit" ? "block" : "none"};">
        <label>Límite de crédito (MXN)</label>
        <input id="acc-limit" type="number" step="0.01" min="0" value="${initialLimit}" />
      </div>
      <div class="form-group" id="acc-payment-group" style="display:${initialType === "credit" ? "block" : "none"};">
        <label>Día de pago (opcional, 1 al 31)</label>
        <input id="acc-payment-day" type="number" min="1" max="31" step="1" placeholder="Ej. 15" value="${initialPayDay}" />
      </div>
      <div class="form-group">
        <label>Color de la cuenta</label>
        <input id="acc-color" type="hidden" value="${escapeHtml(selectedColor)}" />
        <div class="color-grid" id="acc-color-grid">${swatchesHtml}</div>
        <div class="account-preview">
          <span>
            <span class="account-preview-dot" id="preview-dot" style="background:${escapeHtml(selectedColor)};"></span>
            <strong id="preview-name" style="color:${escapeHtml(selectedColor)};">${isEdit ? escapeHtml(acc.name) : "Mi cuenta"}</strong>
          </span>
          <small id="preview-hex" style="color:var(--text-muted);">${escapeHtml(selectedColor.toUpperCase())}</small>
        </div>
      </div>
      <button type="submit" class="btn-primary purple">${isEdit ? "Guardar cambios" : "Agregar cuenta"}</button>
      ${isEdit ? `<button type="button" class="btn-primary danger" id="btn-delete-account" style="margin-top:10px;">Eliminar cuenta</button>` : ""}
    </form>
  `);

  const typeSelect = document.getElementById("acc-type");
  const limitGroup = document.getElementById("acc-limit-group");
  const paymentGroup = document.getElementById("acc-payment-group");
  const balanceLabel = document.getElementById("acc-balance-label");
  const balanceHint = document.getElementById("acc-balance-hint");

  const syncAccountFormByType = () => {
    const isCredit = typeSelect.value === "credit";
    limitGroup.style.display = isCredit ? "block" : "none";
    paymentGroup.style.display = isCredit ? "block" : "none";
    balanceLabel.textContent = isCredit ? (isEdit ? "Deuda inicial (MXN)" : "Deuda actual (MXN)") : "Saldo inicial (MXN)";
    balanceHint.textContent = isEdit
      ? "Deuda base sin contar los movimientos registrados (sin signo menos). Si solo quieres subir tu límite, déjala igual."
      : "Escribe cuánto debes actualmente (sin signo menos). Se restará de tu saldo acumulado.";
    balanceHint.style.display = isCredit ? "block" : "none";
  };

  typeSelect.onchange = syncAccountFormByType;
  syncAccountFormByType();

  const nameInput = document.getElementById("acc-name");
  const previewName = document.getElementById("preview-name");
  const previewDot = document.getElementById("preview-dot");
  const previewHex = document.getElementById("preview-hex");
  const hiddenColor = document.getElementById("acc-color");

  nameInput.oninput = () => {
    previewName.textContent = nameInput.value.trim() || "Mi cuenta";
  };

  document.querySelectorAll("#acc-color-grid .color-swatch").forEach(btn => {
    btn.onclick = () => {
      selectedColor = btn.dataset.color;
      hiddenColor.value = selectedColor;
      document.querySelectorAll("#acc-color-grid .color-swatch").forEach(s => {
        const active = s === btn;
        s.classList.toggle("selected", active);
        s.textContent = active ? "✓" : "";
      });
      previewName.style.color = selectedColor;
      previewDot.style.background = selectedColor;
      previewHex.textContent = selectedColor.toUpperCase();
    };
  });

  if (isEdit) {
    document.getElementById("btn-delete-account").onclick = () => confirmDeleteAccount(acc.id);
  }

  document.getElementById("acc-form").onsubmit = (e) => {
    e.preventDefault();
    const name = nameInput.value.trim();
    if (!name) {
      showToast("Ingresa un nombre válido");
      return;
    }

    const effectiveType = hasMovements ? acc.type : typeSelect.value;
    const isCredit = effectiveType === "credit";
    const rawBalance = parseFloat(document.getElementById("acc-balance").value || 0);
    const rawLimit = parseFloat(document.getElementById("acc-limit").value || 0);
    const rawPayDay = parseInt(document.getElementById("acc-payment-day").value, 10);

    const balance = isCredit
      ? Math.abs(isFinite(rawBalance) ? rawBalance : 0)
      : (isFinite(rawBalance) ? rawBalance : 0);
    const creditLimit = isCredit && isFinite(rawLimit) ? Math.max(0, rawLimit) : 0;
    const paymentDay = isCredit && Number.isInteger(rawPayDay) && rawPayDay >= 1 && rawPayDay <= 31 ? rawPayDay : null;

    if (isEdit) {
      acc.name = name;
      acc.type = effectiveType;
      acc.balance = balance;
      acc.creditLimit = creditLimit;
      acc.paymentDay = paymentDay;
      acc.color = hiddenColor.value;
      closeModal();
      persist();
      showToast(`Cuenta "${name}" actualizada`);
    } else {
      state.data.accounts.push({
        id: uid("acc"),
        name,
        type: effectiveType,
        balance,
        creditLimit,
        paymentDay,
        color: hiddenColor.value
      });
      closeModal();
      persist();
      showToast(`Cuenta "${name}" agregada`);
    }
  };
}

function confirmDeleteAccount(id) {
  const acc = state.data.accounts.find(a => a.id === id);
  if (!acc) return;

  if (state.data.accounts.length <= 1) {
    showToast("No puedes eliminar tu única cuenta");
    return;
  }

  const linkedCount = state.data.transactions.filter(
    t => t.accountId === id || t.toAccountId === id
  ).length;

  const message = linkedCount > 0
    ? `La cuenta <strong>${escapeHtml(acc.name)}</strong> tiene <strong>${linkedCount}</strong> movimiento(s) o transferencia(s) asociados.<br><br>Si la eliminas, también se borrarán esos registros y se recalcularán tus saldos.`
    : `¿Seguro que quieres eliminar la cuenta <strong>${escapeHtml(acc.name)}</strong>?`;

  openConfirmModal(
    "Eliminar cuenta",
    message,
    () => {
      state.data.transactions = state.data.transactions.filter(
        t => t.accountId !== id && t.toAccountId !== id
      );
      state.data.accounts = state.data.accounts.filter(a => a.id !== id);
      persist();
      showToast(`Cuenta "${acc.name}" eliminada`);
    }
  );
}

// Modal: Nueva Meta
function openGoalModal() {
  openModal("Nueva meta", `
    <form id="goal-form">
      <div class="form-group">
        <label>Tipo</label>
        <select id="goal-tab">
          <option value="ahorro">Ahorro</option>
          <option value="prestado">Prestado</option>
          <option value="subsidiaria">Otra</option>
        </select>
      </div>
      <div class="form-group">
        <label>Nombre</label>
        <input id="goal-title" type="text" required placeholder="Ej. Fondo de emergencia" />
      </div>
      <div class="form-group">
        <label>Monto objetivo (MXN)</label>
        <input id="goal-target" type="number" step="0.01" min="1" required />
      </div>
      <button type="submit" class="btn-primary purple">Crear meta</button>
    </form>
  `);

  document.getElementById("goal-form").onsubmit = (e) => {
    e.preventDefault();
    const title = document.getElementById("goal-title").value.trim();
    state.data.goals.push({
      id: uid("goal"),
      tab: document.getElementById("goal-tab").value,
      title,
      targetAmount: parseFloat(document.getElementById("goal-target").value),
      savedAmount: 0,
      dueDate: null
    });
    closeModal();
    persist();
    showToast(`Meta "${title}" creada`);
  };
}

// Modal: Abonar / Retirar meta
function openAddToGoalModal(id) {
  const g = state.data.goals.find(item => item.id === id);
  if (!g) return;
  let mode = "add";
  const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100)) : 0;

  openModal(escapeHtml(g.title), `
    <div style="margin-bottom:14px;">
      <div style="display:flex; justify-content:space-between; font-size:0.9rem;">
        <span style="color:var(--text-muted);">${formatMoney(g.savedAmount)} / ${formatMoney(g.targetAmount)}</span>
        <strong>${pct}%</strong>
      </div>
      <div class="progress-bar">
        <div class="progress-fill" style="width:${pct}%; background:linear-gradient(90deg, #9333ea, #c084fc);"></div>
      </div>
    </div>

    <div class="segmented-tabs" style="margin:0 0 14px;">
      <button type="button" class="seg-tab active" id="goal-mode-add">+ Abonar</button>
      <button type="button" class="seg-tab" id="goal-mode-sub">− Retirar</button>
    </div>

    <div class="quick-chips">
      <button type="button" class="pill-btn" data-quick="100">$100</button>
      <button type="button" class="pill-btn" data-quick="200">$200</button>
      <button type="button" class="pill-btn" data-quick="500">$500</button>
      <button type="button" class="pill-btn" data-quick="1000">$1,000</button>
    </div>

    <form id="goal-move-form">
      <div class="form-group">
        <label id="goal-amount-label">Monto a abonar (MXN)</label>
        <input id="goal-move-amount" type="number" step="0.01" min="0.01" required placeholder="0.00" autofocus />
      </div>
      <button type="submit" class="btn-primary purple" id="goal-move-submit">Confirmar abono</button>
    </form>
  `);

  const btnAdd = document.getElementById("goal-mode-add");
  const btnSub = document.getElementById("goal-mode-sub");
  const lbl = document.getElementById("goal-amount-label");
  const submitBtn = document.getElementById("goal-move-submit");
  const amountInput = document.getElementById("goal-move-amount");

  btnAdd.onclick = () => {
    mode = "add";
    btnAdd.classList.add("active");
    btnSub.classList.remove("active");
    lbl.textContent = "Monto a abonar (MXN)";
    submitBtn.textContent = "Confirmar abono";
  };

  btnSub.onclick = () => {
    mode = "sub";
    btnSub.classList.add("active");
    btnAdd.classList.remove("active");
    lbl.textContent = "Monto a retirar (MXN)";
    submitBtn.textContent = "Confirmar retiro";
  };

  document.querySelectorAll("[data-quick]").forEach(chip => {
    chip.onclick = () => {
      amountInput.value = chip.dataset.quick;
    };
  });

  document.getElementById("goal-move-form").onsubmit = (e) => {
    e.preventDefault();
    const val = parseFloat(amountInput.value);
    if (!val || val <= 0) return;

    if (mode === "add") {
      g.savedAmount += val;
      showToast(`+${formatMoney(val)} abonados a ${g.title}`);
    } else {
      g.savedAmount = Math.max(0, g.savedAmount - val);
      showToast(`-${formatMoney(val)} retirados de ${g.title}`);
    }
    closeModal();
    persist();
  };
}

function confirmDeleteGoal(id) {
  const g = state.data.goals.find(item => item.id === id);
  if (!g) return;
  openConfirmModal(
    "Eliminar meta",
    `¿Seguro que quieres eliminar "${escapeHtml(g.title)}"?`,
    () => {
      state.data.goals = state.data.goals.filter(item => item.id !== id);
      persist();
      showToast("Meta eliminada");
    }
  );
}

// Modal: Presupuestos
function openBudgetsModal() {
  const key = getMonthKey(state.selectedYear, state.selectedMonth);
  const cards = state.data.budgets.map(b => {
    const cat = getCategory("expense", b.categoryId);
    const spent = state.data.transactions
      .filter(t => t.type === "expense" && t.categoryId === b.categoryId && t.date.startsWith(key))
      .reduce((s, t) => s + t.amount, 0);
    const pct = Math.min(100, Math.round((spent / b.limit) * 100));
    return `
      <div class="item-card" style="flex-direction:column; align-items:stretch;">
        <div style="display:flex; justify-content:space-between;">
          <strong>${cat.icon} ${escapeHtml(cat.name)}</strong>
          <span>${pct}% (${formatMoney(b.limit - spent)} rest.)</span>
        </div>
        <div class="progress-bar">
          <div class="progress-fill" style="width:${pct}%; background:${cat.color};"></div>
        </div>
      </div>
    `;
  }).join("");

  const opts = state.data.categories.expense.map(c => `<option value="${c.id}">${c.icon} ${escapeHtml(c.name)}</option>`).join("");

  openModal("Presupuestos mensuales", `
    ${cards || `<p style="color:var(--text-muted); margin-bottom:14px;">Aún no tienes presupuestos asignados.</p>`}
    <form id="budget-form" style="margin-top:16px;">
      <div class="form-group">
        <label>Categoría</label>
        <select id="bud-cat">${opts}</select>
      </div>
      <div class="form-group">
        <label>Límite mensual (MXN)</label>
        <input id="bud-limit" type="number" step="0.01" min="1" required placeholder="1500" />
      </div>
      <button type="submit" class="btn-primary purple">+ Agregar presupuesto</button>
    </form>
  `);

  document.getElementById("budget-form").onsubmit = (e) => {
    e.preventDefault();
    const catId = document.getElementById("bud-cat").value;
    const limit = parseFloat(document.getElementById("bud-limit").value);
    const existing = state.data.budgets.find(b => b.categoryId === catId);
    if (existing) existing.limit = limit;
    else state.data.budgets.push({ id: uid("bud"), categoryId: catId, period: "monthly", limit });
    persist();
    showToast("Presupuesto guardado");
    openBudgetsModal();
  };
}

// Modal: Categorías
function openCategoriesModal() {
  const listHtml = (type) => state.data.categories[type]
    .map(c => `<div class="item-card"><span>${c.icon} ${escapeHtml(c.name)}</span><span style="width:14px;height:14px;border-radius:50%;background:${c.color};display:inline-block;"></span></div>`)
    .join("");

  openModal("Categorías", `
    <h3 style="margin-bottom:8px; color:var(--expense);">Gastos</h3>
    ${listHtml("expense")}
    <h3 style="margin:14px 0 8px; color:var(--income);">Ingresos</h3>
    ${listHtml("income")}
  `);
}

// ===== EVENTOS INICIALES =====
document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.onclick = () => switchView(btn.dataset.view);
});

document.getElementById("timeline-container").addEventListener("scroll", detectActiveMonthOnScroll, { passive: true });

document.getElementById("btn-fab").onclick = () => openTransactionModal();
document.getElementById("btn-add-account").onclick = () => openAccountModal();
document.getElementById("btn-empty-account").onclick = () => openAccountModal();
document.getElementById("btn-add-goal").onclick = openGoalModal;
document.getElementById("btn-empty-goal").onclick = openGoalModal;
document.getElementById("btn-open-budgets").onclick = openBudgetsModal;
document.getElementById("btn-open-categories").onclick = openCategoriesModal;
document.getElementById("btn-open-settings").onclick = openSettingsModal;
document.getElementById("btn-balance-mode").onclick = openBalanceModeModal;

document.getElementById("btn-open-analytics").onclick = () => switchView("view-analytics");
document.getElementById("btn-close-analytics").onclick = () => switchView("view-calendar");

document.querySelectorAll("#goals-tabs .seg-tab").forEach(btn => {
  btn.onclick = () => {
    state.activeGoalsTab = btn.dataset.tab;
    renderGoals();
  };
});

document.querySelectorAll("#analytics-range .range-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll("#analytics-range .range-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    state.analyticsRange = btn.dataset.range;
    renderCharts(state, state.analyticsRange);
  };
});

renderAll();
checkAutoBackup();