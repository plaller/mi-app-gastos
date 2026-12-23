const MONTHS_ES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

const MONTHS_SHORT = [
  "ENE", "FEB", "MAR", "ABR", "MAY", "JUN",
  "JUL", "AGO", "SEPT", "OCT", "NOV", "DIC"
];

const ACCOUNT_COLORS = [
  "#a855f7", "#820ad1", "#c084fc", "#3b82f6", "#06b6d4", "#22c55e",
  "#10b981", "#84cc16", "#f59e0b", "#f97316", "#ec4899", "#ef4444"
];

const DEFAULT_DATA = {
  currency: "MXN",
  settings: {
    balanceMode: "acumulado", // "mensual" | "acumulado"
    startDayOfMonth: 1,
    animationsEnabled: true
  },
  accounts: [
    {
      id: "acc_default",
      name: "Efectivo",
      type: "balance", // "balance" | "credit"
      balance: 0,
      creditLimit: 0,
      paymentDay: null,
      color: "#22c55e"
    }
  ],
  categories: {
    expense: [
      { id: "exp_super", name: "Supermercado", icon: "🛒", color: "#ef4444" },
      { id: "exp_ropa", name: "Ropa", icon: "👕", color: "#3b82f6" },
      { id: "exp_casa", name: "Casa", icon: "🏠", color: "#e5e7eb" },
      { id: "exp_entret", name: "Entretenimiento", icon: "🎉", color: "#f472b6" },
      { id: "exp_transp", name: "Transporte", icon: "🚗", color: "#60a5fa" },
      { id: "exp_regalos", name: "Regalos", icon: "🎁", color: "#fb7185" },
      { id: "exp_viaje", name: "Viaje", icon: "✈️", color: "#38bdf8" },
      { id: "exp_edu", name: "Educación", icon: "🎓", color: "#4ade80" },
      { id: "exp_comida", name: "Comida", icon: "🍔", color: "#f87171" },
      { id: "exp_trabajo", name: "Trabajo", icon: "💼", color: "#a855f7" },
      { id: "exp_elec", name: "Electrónica", icon: "🔌", color: "#facc15" },
      { id: "exp_deporte", name: "Deporte", icon: "🏋️", color: "#a3e635" },
      { id: "exp_rest", name: "Restaurante", icon: "🍽️", color: "#fb923c" },
      { id: "exp_salud", name: "Salud", icon: "💊", color: "#86efac" },
      { id: "exp_comun", name: "Comunicaciones", icon: "📱", color: "#f59e0b" },
      { id: "exp_otro", name: "Otro", icon: "📦", color: "#94a3b8" }
    ],
    income: [
      { id: "inc_salario", name: "Salario", icon: "💵", color: "#60a5fa" },
      { id: "inc_inv", name: "Inversión", icon: "📈", color: "#a3e635" },
      { id: "inc_recomp", name: "Recompensas", icon: "🏅", color: "#f59e0b" },
      { id: "inc_regalos", name: "Regalos", icon: "🎁", color: "#f87171" },
      { id: "inc_negocio", name: "Negocio", icon: "💼", color: "#3b82f6" },
      { id: "inc_otro", name: "Otro", icon: "✨", color: "#94a3b8" }
    ]
  },
  transactions: [],
  budgets: [],
  goals: []
};

function formatMoney(amount) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 2
  }).format(amount || 0);
}

function getMonthKey(year, month) {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function getWeeksOfMonth(year, month) {
  const days = getDaysInMonth(year, month);
  const ranges = [
    [1, 6],
    [7, 13],
    [14, 20],
    [21, 27],
    [28, days]
  ];
  return ranges
    .filter(([start]) => start <= days)
    .map(([start, end], i) => ({
      index: i + 1,
      start,
      end: Math.min(end, days),
      label: `${MONTHS_SHORT[month].toLowerCase()} ${String(start).padStart(2, "0")} - ${String(Math.min(end, days)).padStart(2, "0")}`
    }));
}

function uid(prefix = "id") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// ===== PAISAJES VECTORIALES SUAVES POR MES =====
function starShape(cx, cy, r, cls = "", fill = "#e9d5ff") {
  const ir = r * 0.28;
  return `<path class="b-star ${cls}" fill="${fill}" d="M${cx} ${cy - r} Q${cx + ir} ${cy - ir} ${cx + r} ${cy} Q${cx + ir} ${cy + ir} ${cx} ${cy + r} Q${cx - ir} ${cy + ir} ${cx - r} ${cy} Q${cx - ir} ${cy - ir} ${cx} ${cy - r}Z"/>`;
}

function pineTree(x, y, s, fill) {
  return `<g transform="translate(${x},${y}) scale(${s})" fill="${fill}">
    <rect x="-2.5" y="18" width="5" height="14" rx="2"/>
    <path d="M0 -24 L13 0 L-13 0 Z"/>
    <path d="M0 -10 L17 18 L-17 18 Z"/>
  </g>`;
}

function roundTree(x, y, s, fill) {
  return `<g transform="translate(${x},${y}) scale(${s})" fill="${fill}">
    <rect x="-3" y="8" width="6" height="22" rx="3"/>
    <circle cx="0" cy="-6" r="15"/>
    <circle cx="-11" cy="2" r="10"/>
    <circle cx="11" cy="2" r="10"/>
  </g>`;
}

function bareTree(x, y, s, fill) {
  return `<g transform="translate(${x},${y}) scale(${s})" fill="${fill}">
    <path d="M-5 44 L-4 -10 Q-16 -24 -22 -30 Q-14 -30 -5 -18 L-4 -38 L2 -38 L3 -16 Q13 -24 20 -26 Q14 -17 4 -6 L5 44 Z"/>
  </g>`;
}

const MONTH_THEMES = {
  0: { // Enero - Bosque de pinos azul/violeta
    skyTop: "#6172b8", skyMid: "#9484c4", skyBot: "#455a9e",
    hill1: "#3c548f", hill2: "#1f4782", hill3: "#0d356b",
    orb: { cx: 610, cy: 48, r: 22, color: "#e0e7ff", op: 0.25 },
    treeColor1: "#1a4279", treeColor2: "#0b2c5c",
    kind: "pines", fx: "snow"
  },
  1: { // Febrero - Atardecer rosado/malva suave
    skyTop: "#6f3c7c", skyMid: "#b5699e", skyBot: "#6b3869",
    hill1: "#7f4578", hill2: "#5e2b5c", hill3: "#401a42",
    orb: { cx: 220, cy: 62, r: 28, color: "#fbcfe8", op: 0.35 },
    treeColor1: "#4d214c", treeColor2: "#331336",
    kind: "round", fx: "petals"
  },
  2: { // Marzo - Primavera salvia/menta pastel
    skyTop: "#366b73", skyMid: "#6cb0a7", skyBot: "#3a7d75",
    hill1: "#327a6f", hill2: "#246159", hill3: "#184742",
    orb: { cx: 630, cy: 52, r: 26, color: "#fef3c7", op: 0.4 },
    treeColor1: "#1d524c", treeColor2: "#123834",
    kind: "round", fx: "fireflies"
  },
  3: { // Abril - Nubes pastel y lluvia suave
    skyTop: "#496999", skyMid: "#7ea1cc", skyBot: "#496d9c",
    hill1: "#405f8c", hill2: "#2c466e", hill3: "#1d3252",
    orb: { cx: 180, cy: 56, r: 24, color: "#e0f2fe", op: 0.25 },
    treeColor1: "#243b5e", treeColor2: "#152640",
    kind: "pines", fx: "rain"
  },
  4: { // Mayo - Dorado suave y malva
    skyTop: "#7a4e6e", skyMid: "#d4947a", skyBot: "#855259",
    hill1: "#7d495b", hill2: "#5c3044", hill3: "#3d1e30",
    orb: { cx: 615, cy: 68, r: 30, color: "#fde68a", op: 0.45 },
    treeColor1: "#472335", treeColor2: "#2e1522",
    kind: "round", fx: "fireflies"
  },
  5: { // Junio - Costa azul-petróleo brumosa
    skyTop: "#2f5770", skyMid: "#5b8fa3", skyBot: "#2c5b6e",
    hill1: "#2e5e70", hill2: "#1e4557", hill3: "#132f3d",
    orb: { cx: 215, cy: 52, r: 22, color: "#bae6fd", op: 0.3 },
    treeColor1: "#173747", treeColor2: "#0e2430",
    kind: "pines", fx: "rain"
  },
  6: { // Julio - Bosque esmeralda nocturno
    skyTop: "#24474e", skyMid: "#468077", skyBot: "#214f49",
    hill1: "#265952", hill2: "#1a403c", hill3: "#102b29",
    orb: { cx: 625, cy: 48, r: 22, color: "#d1fae5", op: 0.3 },
    treeColor1: "#133633", treeColor2: "#0b2422",
    kind: "pines", fx: "fireflies"
  },
  7: { // Agosto - Noche cósmica violeta con fugaz
    skyTop: "#362578", skyMid: "#6941b0", skyBot: "#3a2273",
    hill1: "#432882", hill2: "#301963", hill3: "#1f0e47",
    orb: { cx: 200, cy: 46, r: 20, color: "#e9d5ff", op: 0.3 },
    treeColor1: "#251152", treeColor2: "#160836",
    kind: "round", fx: "meteor"
  },
  8: { // Septiembre - Crepúsculo cálido y luces suaves
    skyTop: "#2f4e63", skyMid: "#875c78", skyBot: "#364559",
    hill1: "#454261", hill2: "#2f2c4a", hill3: "#1d1b33",
    orb: { cx: 620, cy: 54, r: 26, color: "#fde68a", op: 0.32 },
    treeColor1: "#24213b", treeColor2: "#161429",
    kind: "round", fx: "fireflies"
  },
  9: { // Octubre - Otoño suave y luna ámbar
    skyTop: "#4b2c5c", skyMid: "#9c5651", skyBot: "#5c2e45",
    hill1: "#6e383f", hill2: "#4d2431", hill3: "#301521",
    orb: { cx: 610, cy: 50, r: 26, color: "#fed7aa", op: 0.45 },
    treeColor1: "#3d1a26", treeColor2: "#260f18",
    kind: "round", fx: "leaves"
  },
  10: { // Noviembre - Violeta místico con cempasúchil
    skyTop: "#3a2561", skyMid: "#6b4787", skyBot: "#3f2659",
    hill1: "#4d2e69", hill2: "#341d4d", hill3: "#201033",
    orb: { cx: 205, cy: 52, r: 24, color: "#fcd34d", op: 0.3 },
    treeColor1: "#29143d", treeColor2: "#190a29",
    kind: "bare", fx: "petals"
  },
  11: { // Diciembre - Noche morada suave (estilo captura)
    skyTop: "#4b419b", skyMid: "#7d68c7", skyBot: "#4c3599",
    hill1: "#583fa8", hill2: "#3f2294", hill3: "#2d1175",
    orb: { cx: 625, cy: 48, r: 22, color: "#e9d5ff", op: 0.25 },
    treeColor1: "#351b7a", treeColor2: "#230d61",
    kind: "december", fx: "snow"
  }
};

function getMonthBannerSVG(month, uniqueKey) {
  const t = MONTH_THEMES[month] || MONTH_THEMES[11];
  const gSky = `sky_${uniqueKey}`;
  const gOrb = `orb_${uniqueKey}`;

  let trees = "";
  if (t.kind === "december") {
    trees = `
      ${bareTree(68, 128, 1.05, t.treeColor2)}
      ${roundTree(195, 138, 0.72, t.treeColor1)}
      ${roundTree(238, 144, 0.62, t.treeColor1)}
      ${roundTree(275, 146, 0.56, t.treeColor1)}
      ${roundTree(505, 134, 0.68, t.treeColor1)}
      ${roundTree(695, 126, 0.92, t.treeColor2)}
      ${roundTree(742, 138, 0.65, t.treeColor1)}
    `;
  } else if (t.kind === "pines") {
    trees = `
      ${pineTree(58, 126, 1.15, t.treeColor2)}
      ${pineTree(106, 136, 0.82, t.treeColor1)}
      ${pineTree(178, 142, 0.65, t.treeColor1)}
      ${pineTree(240, 144, 0.55, t.treeColor1)}
      ${pineTree(485, 142, 0.6, t.treeColor1)}
      ${pineTree(545, 138, 0.72, t.treeColor1)}
      ${pineTree(688, 128, 1.05, t.treeColor2)}
      ${pineTree(742, 136, 0.85, t.treeColor1)}
    `;
  } else if (t.kind === "bare") {
    trees = `
      ${bareTree(85, 128, 1.0, t.treeColor2)}
      ${roundTree(230, 142, 0.65, t.treeColor1)}
      ${bareTree(695, 132, 0.88, t.treeColor2)}
    `;
  } else {
    trees = `
      ${roundTree(76, 132, 0.95, t.treeColor2)}
      ${roundTree(122, 142, 0.65, t.treeColor1)}
      ${roundTree(555, 140, 0.62, t.treeColor1)}
      ${roundTree(702, 128, 1.0, t.treeColor2)}
      ${roundTree(752, 142, 0.65, t.treeColor1)}
    `;
  }

  let fx = "";
  if (t.fx === "snow") {
    fx = `
      <circle class="b-fall" cx="95" cy="10" r="2.2" fill="#fff" opacity="0.75"/>
      <circle class="b-fall f2" cx="240" cy="20" r="1.8" fill="#e9d5ff" opacity="0.7"/>
      <circle class="b-fall f3" cx="420" cy="8" r="2.4" fill="#fff" opacity="0.65"/>
      <circle class="b-fall f4" cx="595" cy="16" r="1.9" fill="#e9d5ff" opacity="0.8"/>
      <circle class="b-fall f2" cx="725" cy="12" r="2.1" fill="#fff" opacity="0.7"/>
    `;
  } else if (t.fx === "rain") {
    fx = `
      <line class="b-rain" x1="120" y1="0" x2="108" y2="26" stroke="#bae6fd" stroke-width="1.3" stroke-linecap="round"/>
      <line class="b-rain r2" x1="290" y1="0" x2="278" y2="26" stroke="#bae6fd" stroke-width="1.2" stroke-linecap="round"/>
      <line class="b-rain r3" x1="470" y1="0" x2="458" y2="26" stroke="#bae6fd" stroke-width="1.3" stroke-linecap="round"/>
      <line class="b-rain r2" x1="650" y1="0" x2="638" y2="26" stroke="#bae6fd" stroke-width="1.2" stroke-linecap="round"/>
    `;
  } else if (t.fx === "petals") {
    const pColor = month === 10 ? "#fbbf24" : "#f9a8d4";
    fx = `
      <ellipse class="b-leaf" cx="140" cy="10" rx="4" ry="2.2" fill="${pColor}" opacity="0.75"/>
      <ellipse class="b-leaf l2" cx="350" cy="16" rx="3.5" ry="2" fill="${pColor}" opacity="0.68"/>
      <ellipse class="b-fall f3" cx="580" cy="12" rx="4" ry="2.2" fill="${pColor}" opacity="0.72"/>
    `;
  } else if (t.fx === "leaves") {
    fx = `
      <ellipse class="b-leaf" cx="160" cy="8" rx="5" ry="2.5" fill="#fb923c" opacity="0.8"/>
      <ellipse class="b-leaf l2" cx="490" cy="12" rx="4.5" ry="2.3" fill="#fbbf24" opacity="0.78"/>
      <ellipse class="b-leaf" cx="680" cy="18" rx="4.2" ry="2.2" fill="#f97316" opacity="0.7"/>
    `;
  } else if (t.fx === "meteor") {
    fx = `
      <g class="b-shoot">
        <line x1="640" y1="22" x2="690" y2="4" stroke="#f5d0fe" stroke-width="2" stroke-linecap="round"/>
        <circle cx="640" cy="22" r="2.2" fill="#fff"/>
      </g>
    `;
  } else {
    fx = `
      <circle class="b-rise" cx="170" cy="122" r="2.3" fill="#fde68a" opacity="0.85"/>
      <circle class="b-rise u2" cx="395" cy="118" r="2" fill="#fef08a" opacity="0.75"/>
      <circle class="b-rise u3" cx="615" cy="124" r="2.5" fill="#fde68a" opacity="0.82"/>
      <circle class="b-rise u2" cx="710" cy="112" r="1.9" fill="#fef08a" opacity="0.7"/>
    `;
  }

  return `
    <svg class="month-banner-svg" viewBox="0 0 800 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${gSky}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${t.skyTop}"/>
          <stop offset="55%" stop-color="${t.skyMid}"/>
          <stop offset="100%" stop-color="${t.skyBot}"/>
        </linearGradient>
        <radialGradient id="${gOrb}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${t.orb.color}" stop-opacity="${t.orb.op}"/>
          <stop offset="100%" stop-color="${t.orb.color}" stop-opacity="0"/>
        </radialGradient>
      </defs>

      <!-- Cielo suave -->
      <rect width="800" height="180" fill="url(#${gSky})"/>
      <circle cx="${t.orb.cx}" cy="${t.orb.cy}" r="${t.orb.r * 2.5}" fill="url(#${gOrb})"/>
      <circle cx="${t.orb.cx}" cy="${t.orb.cy}" r="${t.orb.r * 0.65}" fill="${t.orb.color}" opacity="0.75"/>

      <!-- Estrellas suaves de 4 puntas -->
      ${starShape(135, 36, 5.5, "", "#f3e8ff")}
      ${starShape(260, 58, 4.2, "s2", "#e9d5ff")}
      ${starShape(495, 34, 6.2, "s3", "#fff")}
      ${starShape(685, 56, 4.8, "s4", "#ddd6fe")}
      <circle class="b-star s2" cx="195" cy="24" r="1.8" fill="#fff" opacity="0.7"/>
      <circle class="b-star s4" cx="565" cy="54" r="1.6" fill="#fff" opacity="0.65"/>

      <!-- Nubes / neblina suave -->
      <g class="b-cloud" fill="#fff" opacity="0.1">
        <ellipse cx="145" cy="76" rx="68" ry="13"/>
        <ellipse cx="182" cy="70" rx="42" ry="10"/>
      </g>
      <g class="b-cloud c2" fill="#fff" opacity="0.09">
        <ellipse cx="620" cy="84" rx="74" ry="12"/>
        <ellipse cx="585" cy="78" rx="40" ry="10"/>
      </g>

      <!-- Colinas traseras -->
      <path d="M0 132 Q190 74 390 120 T800 108 L800 180 L0 180 Z" fill="${t.hill1}" opacity="0.72"/>

      <!-- Colina media -->
      <path d="M0 128 Q160 98 350 138 Q560 176 800 112 L800 180 L0 180 Z" fill="${t.hill2}" opacity="0.92"/>

      <!-- Árboles suaves -->
      <g opacity="0.9">${trees}</g>

      <!-- Colina frontal -->
      <path d="M0 148 Q210 114 430 156 T800 138 L800 180 L0 180 Z" fill="${t.hill3}"/>

      <!-- Arbustos decorativos bajos -->
      <ellipse cx="155" cy="172" rx="42" ry="16" fill="${t.treeColor2}" opacity="0.55"/>
      <ellipse cx="670" cy="170" rx="54" ry="20" fill="${t.treeColor2}" opacity="0.6"/>

      <!-- Efectos animados del mes -->
      ${fx}
    </svg>
  `;
}