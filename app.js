
"use strict";


/* =========================================================
   PORTFOLIO PLANNER
   Advisor Investment Illustration Tool
   ========================================================= */


/* =========================================================
   HELPERS
   ========================================================= */

function $(selector, root = document) {
  return root.querySelector(selector);
}

function $$(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

function byId(id) {
  return document.getElementById(id);
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function money(value) {
  const n = num(value);

  return `RM ${n.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function percent(value, decimals = 2) {
  const n = num(value);
  return `${n.toFixed(decimals)}%`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function escapeAttribute(value) {
  return escapeHtml(value);
}


/* =========================================================
   PERFORMANCE DATA HELPERS
   Annualized returns must be stored separately from
   cumulative returns in fund_database.json.
   ========================================================= */

function getAnnualizedPerformance(fund, period) {
  const performance = fund?.performance || {};

  // Preferred format:
  // performance: {
  //   "3yAnnualized": 10.58,
  //   "5yAnnualized": 11.82
  // }

  const directKey = `${period}Annualized`;

  if (
    performance[directKey] !== undefined &&
    performance[directKey] !== null &&
    performance[directKey] !== ""
  ) {
    const value = Number(performance[directKey]);
    return Number.isFinite(value) ? value : null;
  }

  // Alternative format:
  // performance: {
  //   annualized: {
  //     "3y": 10.58,
  //     "5y": 11.82
  //   }
  // }

  const nestedValue = performance.annualized?.[period];

  if (
    nestedValue !== undefined &&
    nestedValue !== null &&
    nestedValue !== ""
  ) {
    const value = Number(nestedValue);
    return Number.isFinite(value) ? value : null;
  }

  // Do not fall back to performance["3y"] or performance["5y"].
  // Those fields may contain cumulative returns.
  return null;
}


function getPerformanceValue(fund, period) {
  const performance = fund?.performance || {};

  if (period === "3y" || period === "5y") {
    return getAnnualizedPerformance(fund, period);
  }

  const value = performance[period];

  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}


/* =========================================================
   TRANSACTION INFORMATION HELPERS
   ========================================================= */

function getTransactionInfo(fund) {
  return (
    fund?.transactionInformation ||
    fund?.transactionInfo ||
    fund?.minimumInvestment ||
    {}
  );
}


function getTransactionAmount(fund, type) {
  const info = getTransactionInfo(fund);

  const possibleKeys = {
    initial: [
      "minInitialInvestment",
      "minimumInitialInvestment",
      "minInitial",
      "initial"
    ],

    rsp: [
      "minRspInvestment",
      "minimumRspInvestment",
      "minRSPInvestment",
      "minRSP",
      "rsp"
    ]
  };

  const keys = possibleKeys[type] || [];

  for (const key of keys) {
    const value = info[key];

    if (
      value !== undefined &&
      value !== null &&
      value !== ""
    ) {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    }
  }

  // Also support flat fields at fund level.
  const flatKeys = type === "initial"
    ? [
        "minInitialInvestment",
        "minimumInitialInvestment"
      ]
    : [
        "minRspInvestment",
        "minimumRspInvestment"
      ];

  for (const key of flatKeys) {
    const value = fund?.[key];

    if (
      value !== undefined &&
      value !== null &&
      value !== ""
    ) {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    }
  }

  return null;
}


function formatTransactionAmount(value) {
  return value === null || value === undefined
    ? "—"
    : `MYR ${num(value).toLocaleString("en-MY", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })}`;
}


/* =========================================================
   STATE
   ========================================================= */

const state = {
  funds: [],
  databaseLoaded: false,
  method: "rsp"
};


/* =========================================================
   DOM REFERENCES
   ========================================================= */

const els = {

  dbError: byId("db-error"),

  clientAge: byId("client-age"),

  customHorizonBox: byId("custom-horizon-box"),
  customHorizonYears: byId("horizon-custom-years"),

  eqMin: byId("eq-min"),
  eqMax: byId("eq-max"),

  methodRsp: byId("method-rsp"),
  methodLump: byId("method-lump"),

  fundSelects: [
    byId("fund-select-0"),
    byId("fund-select-1"),
    byId("fund-select-2")
  ],

  fundDetails: [
    byId("fund-details-0"),
    byId("fund-details-1"),
    byId("fund-details-2")
  ],

  fundAmountInputs: [
    byId("fund-amount-0"),
    byId("fund-amount-1"),
    byId("fund-amount-2")
  ],

  fundFactsheetLinks: [
    byId("fund-factsheet-0"),
    byId("fund-factsheet-1"),
    byId("fund-factsheet-2")
  ],

  paRows: byId("pa-rows"),
  paAmountLabel: byId("pa-amount-label"),
  paRspTotal: byId("pa-rsp-total"),
  paPercentTotal: byId("pa-percent-total"),
  paSalesLabel: byId("pa-sales-label"),
  paSalesTotal: byId("pa-sales-total"),
  paExactTotal: byId("pa-exact-total"),
  paPeriod: byId("pa-period"),
  paTotalContribution: byId("pa-total-contribution"),
  paLumpTotal: byId("pa-lump-total"),

  salesDefault: byId("sc-default"),
  salesCustom: byId("sc-custom"),
  customChargeBox: byId("custom-charge-box"),
  customChargePct: byId("custom-charge-pct"),

  sumTotalLabel: byId("sum-total-label"),
  sumTotal: byId("sum-total"),
  sumTotalNote: byId("sum-total-note"),
  sumEquity: byId("sum-equity"),
  sumTarget: byId("sum-target"),
  sumStatus: byId("sum-status"),

  costSales: byId("cost-sales"),
  costSst: byId("cost-sst"),
  costTotal: byId("cost-total"),

  histRows: byId("hist-rows"),

  fdRate: byId("fd-rate"),
  estimateRows: byId("estimate-rows"),
  estimateWarning: byId("estimate-warning"),
  estimateNote: byId("estimate-note"),
  estimateTitle: byId("estimate-title"),
  estimateValueHeader: byId("estimate-value-header"),

  // Scenario assumptions (equity / fixed income return, % p.a.)
  scenarioInputs: {
    bear: { equity: byId("sc-bear-eq"), fixedIncome: byId("sc-bear-fi") },
    base: { equity: byId("sc-base-eq"), fixedIncome: byId("sc-base-fi") },
    bull: { equity: byId("sc-bull-eq"), fixedIncome: byId("sc-bull-fi") }
  },

  advisorRemarks: byId("advisor-remarks")
};


/* =========================================================
   DATABASE
   ========================================================= */

async function loadDatabase() {

  try {

    const response = await fetch("fund_database.json", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(
        `Database request failed: ${response.status}`
      );
    }

    const database = await response.json();

    if (!database || !Array.isArray(database.funds)) {
      throw new Error(
        "Invalid fund database structure."
      );
    }

    state.funds = database.funds.filter(
      fund => fund && fund.status !== "inactive"
    );

    state.databaseLoaded = true;

    hideDatabaseError();

    populateFundDropdowns();

    updateAll();

  } catch (error) {

    console.error("Unable to load fund database:", error);

    state.databaseLoaded = false;

    showDatabaseError();

  }

}


function showDatabaseError() {
  if (!els.dbError) return;
  els.dbError.classList.remove("hidden");
}


function hideDatabaseError() {
  if (!els.dbError) return;
  els.dbError.classList.add("hidden");
}


/* =========================================================
   HORIZON
   ========================================================= */

function getInvestmentYears() {

  const selected = $(
    'input[name="horizon"]:checked'
  );

  if (!selected) {
    return 5;
  }

  if (selected.value === "custom") {

    const custom = num(
      els.customHorizonYears?.value
    );

    return custom > 0 ? custom : 5;
  }

  return num(selected.value) || 5;
}


function updateHorizonUI() {

  const customSelected =
    $('input[name="horizon"]:checked')?.value === "custom";

  if (els.customHorizonBox) {
    els.customHorizonBox.classList.toggle(
      "disabled",
      !customSelected
    );
  }

  if (els.customHorizonYears) {
    els.customHorizonYears.disabled =
      !customSelected;
  }

  updateAll();
}


/* =========================================================
   INVESTMENT METHOD
   ========================================================= */

function getMethod() {
  return els.methodLump?.checked ? "lump" : "rsp";
}


function updateMethodUI(clearAmounts = false) {

  state.method = getMethod();

  document.body.classList.toggle(
    "method-rsp",
    state.method === "rsp"
  );

  document.body.classList.toggle(
    "method-lump",
    state.method === "lump"
  );

  if (els.paAmountLabel) {
    els.paAmountLabel.textContent =
      state.method === "rsp"
        ? "Monthly RSP"
        : "Investment Amount";
  }

  if (els.paSalesLabel) {
    els.paSalesLabel.textContent =
      state.method === "rsp"
        ? "Monthly Sales Cost"
        : "Sales Cost";
  }

  $$(".fc-amount-label").forEach(label => {
    label.textContent =
      state.method === "rsp"
        ? "Monthly RSP"
        : "Investment Amount";
  });

  if (clearAmounts) {
    els.fundAmountInputs.forEach(input => {
      if (input) {
        input.value = "0";
      }
    });
  }

  updateSalesChargeUI();
  updateAll();
}


/* =========================================================
   SALES CHARGE UI
   ========================================================= */

function updateSalesChargeUI() {

  const custom =
    els.salesCustom?.checked === true;

  if (els.customChargeBox) {
    els.customChargeBox.classList.toggle(
      "active",
      custom
    );
  }
}


/* =========================================================
   FUND DROPDOWNS
   ========================================================= */

function populateFundDropdowns() {

  if (!state.databaseLoaded) {
    return;
  }

  els.fundSelects.forEach(select => {

    if (!select) return;

    const currentValue = select.value;

    select.innerHTML = "";

    const placeholder =
      document.createElement("option");

    placeholder.value = "";
    placeholder.textContent = "Select a Fund";

    select.appendChild(placeholder);

    state.funds.forEach(fund => {

      const option =
        document.createElement("option");

      option.value = fund.id;
      option.textContent = fund.name;

      select.appendChild(option);

    });

    if (
      currentValue &&
      state.funds.some(
        fund => fund.id === currentValue
      )
    ) {
      select.value = currentValue;
    }

  });

  updateDuplicateFundOptions();
  updateFundCards();
}


/* =========================================================
   FUND DUPLICATE CONTROL
   ========================================================= */

function updateDuplicateFundOptions() {

  const selectedIds =
    els.fundSelects
      .map(select => select?.value)
      .filter(Boolean);

  els.fundSelects.forEach(currentSelect => {

    if (!currentSelect) return;

    const currentValue = currentSelect.value;

    Array.from(currentSelect.options).forEach(option => {

      if (!option.value) {
        option.disabled = false;
        return;
      }

      option.disabled =
        selectedIds.includes(option.value) &&
        option.value !== currentValue;

    });

  });
}


/* =========================================================
   FUND CARD DISPLAY
   ========================================================= */

function updateFundCards() {

  els.fundSelects.forEach((select, index) => {

    if (!select) return;

    const fundId = select.value;

    const details = els.fundDetails[index];
    const amountInput = els.fundAmountInputs[index];
    const factsheet = els.fundFactsheetLinks[index];

    if (!details) return;

    const fund = state.funds.find(
      item => item.id === fundId
    );

    if (!fund) {

      details.classList.add("hidden");

      if (amountInput) {
        amountInput.value = "0";
      }

      if (factsheet) {
        factsheet.removeAttribute("href");

        factsheet.setAttribute(
          "aria-disabled",
          "true"
        );
      }

      return;
    }

    details.classList.remove("hidden");

    const nameEl = $(".fc-name", details);
    const houseEl = $(".fc-house", details);
    const equityEl = $(".fc-equity", details);
    const fiveYEl = $(".fc-5y", details);

    const minInitialEl =
      $(".fc-min-initial", details);

    const minRspEl =
      $(".fc-min-rsp", details);

    const amountLabel =
      $(".fc-amount-label", details);

    if (nameEl) {
      nameEl.textContent = fund.name || "—";
    }

    if (houseEl) {
      houseEl.textContent = fund.fundHouse || "—";
    }

    if (equityEl) {

      const equity =
        fund.portfolioData?.equityReference;

      equityEl.textContent =
        equity !== undefined &&
        equity !== null &&
        equity !== ""
          ? percent(equity)
          : "—";
    }

    // Display annualized 5Y performance only.
    // Do not use performance["5y"] as a fallback because
    // it may contain a cumulative return.

    if (fiveYEl) {

      const fiveY =
        getAnnualizedPerformance(fund, "5y");

      fiveYEl.textContent =
        fiveY !== null
          ? percent(fiveY)
          : "—";
    }

    // Minimum initial investment

    if (minInitialEl) {

      const minInitial =
        getTransactionAmount(fund, "initial");

      minInitialEl.textContent =
        formatTransactionAmount(minInitial);
    }

    // Minimum RSP investment

    if (minRspEl) {

      const minRsp =
        getTransactionAmount(fund, "rsp");

      minRspEl.textContent =
        formatTransactionAmount(minRsp);
    }

    if (amountLabel) {
      amountLabel.textContent =
        state.method === "rsp"
          ? "Monthly RSP"
          : "Investment Amount";
    }

    if (factsheet) {

      if (fund.officialUrl) {

        factsheet.href = fund.officialUrl;

        factsheet.removeAttribute(
          "aria-disabled"
        );

      } else {

        factsheet.removeAttribute("href");

        factsheet.setAttribute(
          "aria-disabled",
          "true"
        );
      }
    }

  });

  updateDuplicateFundOptions();
}


/* =========================================================
   SELECTED ALLOCATIONS
   ========================================================= */

function getSelectedAllocations() {

  const allocations = [];

  els.fundSelects.forEach((select, index) => {

    if (!select) return;

    const fundId = select.value;

    if (!fundId) return;

    const fund = state.funds.find(
      item => item.id === fundId
    );

    if (!fund) return;

    const amount = num(
      els.fundAmountInputs[index]?.value
    );

    allocations.push({
      fund,
      amount: Number.isFinite(amount) ? amount : 0,
      slot: index
    });

  });

  return allocations;
}


/* =========================================================
   SALES CHARGE
   ========================================================= */

function getFundSalesChargeRate(fund) {

  if (!fund) {
    return 0;
  }

  if (state.method === "rsp") {
    return num(fund.charges?.rspSalesCharge);
  }

  const custom = els.salesCustom?.checked === true;

  if (custom) {
    return num(els.customChargePct?.value);
  }

  return num(fund.charges?.lumpSumSalesCharge);
}


function calculateSalesCharge(amount, fund) {

  const rate = getFundSalesChargeRate(fund);

  return amount * rate / 100;
}


function getSstRate() {
  return 0.08;
}


/* =========================================================
   PORTFOLIO CALCULATION
   ========================================================= */

function calculatePortfolio() {

  const allocations = getSelectedAllocations();

  const grossTotal = allocations.reduce(
    (sum, item) => sum + item.amount,
    0
  );

  let salesTotal = 0;

  const rows = allocations.map(item => {

    const sales = calculateSalesCharge(
      item.amount,
      item.fund
    );

    salesTotal += sales;

    const equity = num(
      item.fund.portfolioData?.equityReference
    );

    // SST is charged on the sales charge only.
    const rowSst = sales * getSstRate();

    return {
      ...item,
      sales,
      sst: rowSst,
      salesCost: sales + rowSst,
      equity,
      // Amount that actually goes into the fund, after Sales Charge + SST.
      // Rows now add up to the footer total (which already deducts SST).
      exactInvestment: item.amount - sales - rowSst
    };

  });

  const sst = salesTotal * getSstRate();

  const amountInvested =
    grossTotal - salesTotal - sst;

  let equityExposure = 0;

  if (grossTotal > 0) {

    equityExposure = rows.reduce(
      (sum, row) =>
        sum + (row.amount * row.equity),
      0
    ) / grossTotal;

  }

  const targetMin = num(els.eqMin?.value);
  const targetMax = num(els.eqMax?.value);

  return {
    rows,
    grossTotal,
    salesTotal,
    sst,
    amountInvested,
    equityExposure,
    targetMin,
    targetMax
  };
}


/* =========================================================
   PORTFOLIO ALLOCATION TABLE
   ========================================================= */

function renderPortfolioAllocation() {

  if (!els.paRows) return;

  const result = calculatePortfolio();
  const years = getInvestmentYears();

  if (els.paPeriod) {
    els.paPeriod.textContent =
      `${years} year${years === 1 ? "" : "s"}`;
  }

  if (result.rows.length === 0) {

    els.paRows.innerHTML = `
      <tr class="is-placeholder">
        <td colspan="6">
          Select funds and enter amounts above.
        </td>
      </tr>
    `;

  } else {

    els.paRows.innerHTML = result.rows.map(row => {

      const portfolioPct =
        result.grossTotal > 0
          ? row.amount / result.grossTotal * 100
          : 0;

      const weightedEquity =
        row.equity * portfolioPct / 100;

      return `
        <tr>
          <td>${escapeHtml(row.fund.name)}</td>
          <td>${money(row.amount)}</td>
          <td>${percent(portfolioPct)}</td>
          <td>${percent(weightedEquity)}</td>
          <td>${money(row.salesCost)}</td>
          <td>${money(row.exactInvestment)}</td>
        </tr>
      `;

    }).join("");

  }

  if (els.paRspTotal) {
    els.paRspTotal.textContent = money(result.grossTotal);
  }

  if (els.paPercentTotal) {
    els.paPercentTotal.textContent =
      result.grossTotal > 0 ? "100.00%" : "—";
  }

  if (els.paSalesTotal) {
    els.paSalesTotal.textContent = money(result.salesTotal + result.sst);
  }

  if (els.paExactTotal) {
    els.paExactTotal.textContent = money(result.amountInvested);
  }

  if (els.paTotalContribution) {
    els.paTotalContribution.textContent =
      money(result.grossTotal * 12 * years);
  }

  if (els.paLumpTotal) {
    els.paLumpTotal.textContent = money(result.grossTotal);
  }
}


/* =========================================================
   PORTFOLIO SUMMARY
   ========================================================= */

function renderSummary() {

  const result = calculatePortfolio();
  const years = getInvestmentYears();
  const hasInvestment = result.grossTotal > 0;

  if (els.sumTotalLabel) {
    els.sumTotalLabel.textContent =
      state.method === "rsp"
        ? "Total Monthly Investment"
        : "Total Investment Amount";
  }

  if (els.sumTotal) {
    els.sumTotal.textContent = money(result.grossTotal);
  }

  if (els.sumTotalNote) {
    els.sumTotalNote.textContent =
      state.method === "rsp"
        ? `Monthly RSP × 12 × ${years} years`
        : "Before Sales Charge and SST";
  }

  if (els.sumEquity) {
    els.sumEquity.textContent =
      hasInvestment
        ? percent(result.equityExposure)
        : "—";
  }

  if (els.sumTarget) {
    els.sumTarget.textContent =
      `${percent(result.targetMin)} – ${percent(result.targetMax)}`;
  }

  if (els.sumStatus) {

    els.sumStatus.className = "badge";

    if (!hasInvestment) {

      els.sumStatus.textContent = "No Investment";

    } else if (result.equityExposure < result.targetMin) {

      els.sumStatus.textContent = "Below Target";
      els.sumStatus.classList.add("warn");

    } else if (result.equityExposure > result.targetMax) {

      els.sumStatus.textContent = "Above Target";
      els.sumStatus.classList.add("bad");

    } else {

      els.sumStatus.textContent = "Within Target";
      els.sumStatus.classList.add("good");

    }
  }

  if (els.costSales) {
    els.costSales.textContent = money(result.salesTotal);
  }

  if (els.costSst) {
    els.costSst.textContent = money(result.sst);
  }

  if (els.costTotal) {
    els.costTotal.textContent = money(result.amountInvested);
  }
}


/* =========================================================
   HISTORICAL PERFORMANCE
   ========================================================= */

function renderHistoricalPerformance() {

  if (!els.histRows) return;

  const allocations = getSelectedAllocations();

  if (allocations.length === 0) {

    els.histRows.innerHTML = `
      <tr class="is-placeholder">
        <td colspan="7">
          Select funds to display historical performance.
        </td>
      </tr>
    `;

    return;
  }

  els.histRows.innerHTML = allocations.map(item => {

    const fund = item.fund;
    const performance = fund.performance || {};

    const ytd = getPerformanceValue(fund, "ytd");
    const oneY = getPerformanceValue(fund, "1y");
    const threeY = getAnnualizedPerformance(fund, "3y");
    const fiveY = getAnnualizedPerformance(fund, "5y");

    const sourceUrl =
      fund.fsmoneUrl ||
      fund.sourceUrl ||
      fund.officialUrl;

    const sourceLabel =
      fund.fsmoneUrl || fund.sourceUrl
        ? "FSMOne Reference"
        : "Official Fund Page";

    const source = sourceUrl
      ? `
        <a
          class="hist-source"
          href="${escapeAttribute(sourceUrl)}"
          target="_blank"
          rel="noopener noreferrer"
        >
          ${sourceLabel}
        </a>
      `
      : "—";

    function displayPerformance(value) {
      return value !== null
        ? percent(value)
        : "—";
    }

    return `
      <tr>
        <td>${escapeHtml(fund.name)}</td>
        <td>${displayPerformance(ytd)}</td>
        <td>${displayPerformance(oneY)}</td>
        <td>${displayPerformance(threeY)}</td>
        <td>${displayPerformance(fiveY)}</td>
        <td>${escapeHtml(performance.dataAsAt || "—")}</td>
        <td>${source}</td>
      </tr>
    `;

  }).join("");
}


/* =========================================================
   WEIGHTED 5Y ANNUALIZED HISTORICAL RATE
   ========================================================= */

function getWeighted5YRate() {

  const allocations = getSelectedAllocations();

  if (allocations.length === 0) {
    return null;
  }

  const valid = allocations
    .map(item => ({
      ...item,
      annualizedRate: getAnnualizedPerformance(
        item.fund,
        "5y"
      )
    }))
    .filter(item => item.annualizedRate !== null);

  if (valid.length !== allocations.length) {
    return null;
  }

  const total = valid.reduce(
    (sum, item) => sum + item.amount,
    0
  );

  if (total <= 0) {
    return null;
  }

  const weighted = valid.reduce(
    (sum, item) => {

      const weight = item.amount / total;

      return sum +
        item.annualizedRate * weight;

    },
    0
  );

  return weighted;
}


/* =========================================================
   FUTURE VALUE
   Fund returns are quoted as effective annual rates, so the
   monthly rate is (1 + r)^(1/12) - 1, not r / 12.
   ========================================================= */

function monthlyRateFromAnnual(annualRate) {

  const r = num(annualRate) / 100;

  if (r <= -1) {
    return -1;
  }

  return Math.pow(1 + r, 1 / 12) - 1;
}


function futureValueLumpSum(
  principal,
  annualRate,
  years
) {

  const r = num(annualRate) / 100;

  return principal * Math.pow(1 + r, years);
}


function futureValueMonthly(
  monthlyAmount,
  annualRate,
  years
) {

  const monthly = monthlyRateFromAnnual(annualRate);

  const periods = Math.round(years * 12);

  if (periods <= 0) {
    return 0;
  }

  if (monthly === 0) {
    return monthlyAmount * periods;
  }

  // End-of-month contributions (ordinary annuity).
  return monthlyAmount * (
    (
      Math.pow(1 + monthly, periods) - 1
    ) / monthly
  );
}


/* =========================================================
   NET RETURN ON WHAT THE CLIENT PAID
   Annualized return measured on the gross amount paid,
   so Sales Charge + SST show up as a lower return.
   ========================================================= */

function annualizedReturnOnContributions(
  futureValue,
  grossAmount,
  years
) {

  if (
    grossAmount <= 0 ||
    years <= 0 ||
    futureValue <= 0
  ) {
    return null;
  }

  if (state.method === "lump") {
    return (
      Math.pow(futureValue / grossAmount, 1 / years) - 1
    ) * 100;
  }

  const periods = Math.round(years * 12);

  const valueAt = monthly =>
    Math.abs(monthly) < 1e-12
      ? grossAmount * periods
      : grossAmount * (
          (Math.pow(1 + monthly, periods) - 1) / monthly
        );

  // valueAt() rises with the rate, so bisection finds it.
  let low = -0.5;
  let high = 0.5;

  for (let i = 0; i < 200; i++) {

    const mid = (low + high) / 2;

    if (valueAt(mid) < futureValue) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const monthly = (low + high) / 2;

  return (Math.pow(1 + monthly, 12) - 1) * 100;
}


/* =========================================================
   SCENARIOS
   Each fund's scenario return =
     Equity Reference × equity return
     + (100% − Equity Reference) × fixed income return
   ========================================================= */

const SCENARIOS = [
  { key: "bear", label: "Bear Scenario" },
  { key: "base", label: "Base Scenario" },
  { key: "bull", label: "Bull Scenario" }
];


function getScenarioAssumption(key) {

  const inputs = els.scenarioInputs?.[key] || {};

  return {
    equity: num(inputs.equity?.value),
    fixedIncome: num(inputs.fixedIncome?.value)
  };
}


function scenarioFundRate(fund, assumption) {

  const equityShare = Math.min(
    Math.max(
      num(fund?.portfolioData?.equityReference),
      0
    ),
    100
  ) / 100;

  return equityShare * assumption.equity +
    (1 - equityShare) * assumption.fixedIncome;
}


/* =========================================================
   PROJECTION
   Each fund grows at its own rate on the amount that
   actually goes in (after Sales Charge + SST).
   ========================================================= */

function projectPortfolio(rows, rateForRow, years) {

  let futureValue = 0;
  let weightedRate = 0;

  const grossTotal = rows.reduce(
    (sum, row) => sum + row.amount,
    0
  );

  rows.forEach(row => {

    const rate = rateForRow(row);

    futureValue += state.method === "rsp"
      ? futureValueMonthly(row.exactInvestment, rate, years)
      : futureValueLumpSum(row.exactInvestment, rate, years);

    if (grossTotal > 0) {
      weightedRate += rate * row.amount / grossTotal;
    }
  });

  return {
    futureValue,
    weightedRate
  };
}


/* =========================================================
   ESTIMATED VALUE (SCENARIOS + HISTORICAL + FD)
   ========================================================= */

function renderEstimate() {

  if (!els.estimateRows) return;

  const result = calculatePortfolio();
  const years = getInvestmentYears();
  const fdRate = num(els.fdRate?.value);

  const yearsLabel =
    `${years}-Year`;

  if (els.estimateTitle) {
    els.estimateTitle.textContent =
      `Estimated ${yearsLabel} Value vs FD`;
  }

  if (els.estimateValueHeader) {
    els.estimateValueHeader.textContent =
      `Estimated ${yearsLabel} Value`;
  }

  if (els.estimateNote) {
    els.estimateNote.classList.add("hidden");
  }

  if (
    result.rows.length === 0 ||
    result.grossTotal <= 0
  ) {

    els.estimateRows.innerHTML = `
      <tr class="is-placeholder">
        <td colspan="6">
          Select funds and enter amounts above.
        </td>
      </tr>
    `;

    if (els.estimateWarning) {
      els.estimateWarning.classList.add("hidden");
    }

    return;
  }

  const totalPaid = state.method === "rsp"
    ? result.grossTotal * Math.round(years * 12)
    : result.grossTotal;

  function buildRow(label, ratePa, futureValue, isReference) {

    if (futureValue === null) {
      return `
        <tr>
          <td>${escapeHtml(label)}</td>
          <td>—</td>
          <td>${money(totalPaid)}</td>
          <td>—</td>
          <td>—</td>
          <td>—</td>
        </tr>
      `;
    }

    const gain = futureValue - totalPaid;

    const netReturn = annualizedReturnOnContributions(
      futureValue,
      result.grossTotal,
      years
    );

    const gainText =
      `${gain < 0 ? "−" : "+"}${money(Math.abs(gain))}`;

    const labelHtml = isReference
      ? `<span style="color:var(--mute)">${escapeHtml(label)}</span>`
      : escapeHtml(label);

    return `
      <tr>
        <td>${labelHtml}</td>
        <td>${percent(ratePa)} p.a.</td>
        <td>${money(totalPaid)}</td>
        <td><strong>${money(futureValue)}</strong></td>
        <td>${gainText}</td>
        <td>${netReturn === null ? "—" : percent(netReturn)}</td>
      </tr>
    `;
  }

  // Bear / Base / Bull

  const scenarioResults = {};

  const scenarioRowsHtml = SCENARIOS.map(scenario => {

    const assumption = getScenarioAssumption(scenario.key);

    const projection = projectPortfolio(
      result.rows,
      row => scenarioFundRate(row.fund, assumption),
      years
    );

    scenarioResults[scenario.key] = projection;

    return buildRow(
      scenario.label,
      projection.weightedRate,
      projection.futureValue,
      false
    );

  }).join("");

  // Historical 5Y reference (only when every fund has it)

  const historicalComplete = result.rows.every(
    row => getAnnualizedPerformance(row.fund, "5y") !== null
  );

  let historicalHtml;
  let historicalRate = null;

  if (historicalComplete) {

    const projection = projectPortfolio(
      result.rows,
      row => getAnnualizedPerformance(row.fund, "5y"),
      years
    );

    historicalRate = projection.weightedRate;

    historicalHtml = buildRow(
      "Historical 5Y Reference",
      projection.weightedRate,
      projection.futureValue,
      true
    );

  } else {

    historicalHtml = buildRow(
      "Historical 5Y Reference",
      null,
      null,
      true
    );
  }

  if (els.estimateWarning) {
    els.estimateWarning.classList.toggle(
      "hidden",
      historicalComplete
    );
  }

  // FD: no sales charge, so it starts from the full amount paid.

  const fdFutureValue = state.method === "rsp"
    ? futureValueMonthly(result.grossTotal, fdRate, years)
    : futureValueLumpSum(result.grossTotal, fdRate, years);

  const fdHtml = buildRow(
    "FD Reference",
    fdRate,
    fdFutureValue,
    true
  );

  els.estimateRows.innerHTML =
    scenarioRowsHtml + historicalHtml + fdHtml;

  // Flag when the past 5 years beat the Bull assumption.

  if (
    els.estimateNote &&
    historicalRate !== null &&
    scenarioResults.bull &&
    historicalRate > scenarioResults.bull.weightedRate
  ) {
    els.estimateNote.classList.remove("hidden");
  }
}


/* =========================================================
   UPDATE ALL
   ========================================================= */

function updateAll() {

  if (!state.databaseLoaded) {
    return;
  }

  updateFundCards();

  renderPortfolioAllocation();

  renderSummary();

  renderHistoricalPerformance();

  renderEstimate();
}


/* =========================================================
   EVENTS
   ========================================================= */

function bindEvents() {

  /* -------------------------
     Horizon
     ------------------------- */

  $$('input[name="horizon"]').forEach(input => {
    input.addEventListener("change", updateHorizonUI);
  });

  if (els.customHorizonYears) {
    els.customHorizonYears.addEventListener(
      "input",
      updateAll
    );
  }


  /* -------------------------
     Portfolio Constraint
     ------------------------- */

  [els.eqMin, els.eqMax].forEach(input => {

    if (!input) return;

    input.addEventListener("input", updateAll);

  });


  /* -------------------------
     Investment Method
     ------------------------- */

  if (els.methodRsp) {
    els.methodRsp.addEventListener(
      "change",
      () => updateMethodUI(true)
    );
  }

  if (els.methodLump) {
    els.methodLump.addEventListener(
      "change",
      () => updateMethodUI(true)
    );
  }


  /* -------------------------
     Fund Dropdowns
     ------------------------- */

  els.fundSelects.forEach(select => {

    if (!select) return;

    select.addEventListener("change", () => {

      updateFundCards();

      renderPortfolioAllocation();

      renderSummary();

      renderHistoricalPerformance();

      renderEstimate();

    });

  });


  /* -------------------------
     Fund Amounts
     ------------------------- */

  els.fundAmountInputs.forEach(input => {

    if (!input) return;

    input.addEventListener("input", () => {

      renderPortfolioAllocation();

      renderSummary();

      renderEstimate();

    });

  });


  /* -------------------------
     Sales Charge
     ------------------------- */

  if (els.salesDefault) {
    els.salesDefault.addEventListener("change", () => {

      updateSalesChargeUI();

      updateAll();

    });
  }

  if (els.salesCustom) {
    els.salesCustom.addEventListener("change", () => {

      updateSalesChargeUI();

      updateAll();

    });
  }

  if (els.customChargePct) {
    els.customChargePct.addEventListener(
      "input",
      updateAll
    );
  }


  /* -------------------------
     FD Rate
     ------------------------- */

  if (els.fdRate) {
    els.fdRate.addEventListener(
      "input",
      renderEstimate
    );
  }


  /* -------------------------
     Scenario Assumptions
     ------------------------- */

  Object.values(els.scenarioInputs || {}).forEach(group => {

    [group.equity, group.fixedIncome].forEach(input => {

      if (!input) return;

      input.addEventListener("input", renderEstimate);

    });

  });


  /* -------------------------
     Age
     ------------------------- */

  if (els.clientAge) {
    els.clientAge.addEventListener("input", () => {
      // Age is for illustration/profile only.
      // It does not automatically change fund selection
      // or portfolio target.
    });
  }

}


/* =========================================================
   INITIALISE
   ========================================================= */

function init() {

  updateMethodUI(false);

  updateHorizonUI();

  bindEvents();

  loadDatabase();

}


if (document.readyState === "loading") {

  document.addEventListener(
    "DOMContentLoaded",
    init
  );

} else {

  init();

}
