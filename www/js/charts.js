let evolutionChartInstance = null;
let categoriesChartInstance = null;

function renderCharts(state, range) {
  const monthsCount = { "1M": 1, "3M": 3, "6M": 6, "1Y": 12 }[range] || 1;
  const labels = [];
  const incomeSeries = [];
  const expenseSeries = [];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(state.selectedYear, state.selectedMonth - i, 1);
    const key = getMonthKey(d.getFullYear(), d.getMonth());
    labels.push(`${MONTHS_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`);

    const txs = state.data.transactions.filter(t => t.date.startsWith(key));
    const inc = txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const exp = txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    incomeSeries.push(inc);
    expenseSeries.push(exp);
  }

  const totalInc = incomeSeries.reduce((a, b) => a + b, 0);
  const totalExp = expenseSeries.reduce((a, b) => a + b, 0);
  document.getElementById("analytics-period-balance").textContent = formatMoney(totalInc - totalExp);

  // Gráfica 1: Evolución mensual (Ingresos vs Gastos)
  const evoCanvas = document.getElementById("chart-evolution");
  if (evolutionChartInstance) evolutionChartInstance.destroy();

  evolutionChartInstance = new Chart(evoCanvas, {
    type: monthsCount === 1 ? "bar" : "line",
    data: {
      labels,
      datasets: [
        {
          label: "Ingresos",
          data: incomeSeries,
          borderColor: "#22c55e",
          backgroundColor: monthsCount === 1 ? "rgba(34,197,94,0.68)" : "rgba(34,197,94,0.22)",
          borderRadius: 10,
          maxBarThickness: 90,
          tension: 0.35,
          fill: monthsCount > 1
        },
        {
          label: "Gastos",
          data: expenseSeries,
          borderColor: "#ef4444",
          backgroundColor: monthsCount === 1 ? "rgba(239,68,68,0.68)" : "rgba(239,68,68,0.22)",
          borderRadius: 10,
          maxBarThickness: 90,
          tension: 0.35,
          fill: monthsCount > 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: "#f4f4f8", usePointStyle: true, padding: 16 } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${formatMoney(ctx.parsed.y)}`
          }
        }
      },
      scales: {
        x: { ticks: { color: "#9898b0" }, grid: { color: "rgba(255,255,255,0.05)" } },
        y: {
          beginAtZero: true,
          ticks: { color: "#9898b0", callback: (v) => "$" + v },
          grid: { color: "rgba(255,255,255,0.05)" }
        }
      }
    }
  });

  // Gráfica 2: Dona de gastos por categoría en el mes seleccionado
  const activeKey = getMonthKey(state.selectedYear, state.selectedMonth);
  const expTxs = state.data.transactions.filter(t => t.type === "expense" && t.date.startsWith(activeKey));
  const grouped = {};
  expTxs.forEach(t => {
    grouped[t.categoryId] = (grouped[t.categoryId] || 0) + t.amount;
  });

  const catLabels = [];
  const catValues = [];
  const catColors = [];

  Object.entries(grouped).forEach(([catId, val]) => {
    const cat = state.data.categories.expense.find(c => c.id === catId);
    catLabels.push(cat ? `${cat.icon} ${cat.name}` : "Otro");
    catValues.push(val);
    catColors.push(cat ? cat.color : "#94a3b8");
  });

  const hasData = catValues.length > 0;
  const catCanvas = document.getElementById("chart-categories");
  if (categoriesChartInstance) categoriesChartInstance.destroy();

  categoriesChartInstance = new Chart(catCanvas, {
    type: "doughnut",
    data: {
      labels: hasData ? catLabels : ["Sin gastos este mes"],
      datasets: [{
        data: hasData ? catValues : [1],
        backgroundColor: hasData ? catColors : ["#3a3a4f"],
        borderWidth: 2,
        borderColor: "#28283b",
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "62%",
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: "#f4f4f8", usePointStyle: true, padding: 14 }
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              if (!hasData) return "Sin gastos registrados";
              const total = catValues.reduce((a, b) => a + b, 0);
              const pct = total > 0 ? Math.round((ctx.parsed / total) * 100) : 0;
              return `${ctx.label}: ${formatMoney(ctx.parsed)} (${pct}%)`;
            }
          }
        }
      }
    }
  });
}