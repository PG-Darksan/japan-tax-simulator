/* ==========================================================================
   日本の税金シミュレーター — Interactive UI Controller (app.js)
   ========================================================================== */

(function () {
  "use strict";

  const DATA = window.TAX_DATA;
  const TE = window.TaxEngine;

  if (!DATA || !TE) {
    console.error("TAX_DATA or TaxEngine is not loaded.");
    return;
  }

  let nextItemUid = 1;

  const state = {
    regime: "2026", // "2026" | "2028_crypto" | "2025" | "2024"
    unit: "man",    // "man" | "yen"
    activePresetId: "crypto_futures_worker",
    pickerCategory: "all",
    pickerQuery: "",
    activeGuideId: DATA.TAX_GUIDE_CASES[0].id,
    items: [],
    deductions: {
      socialMode: "auto_employee",
      socialManual: 0,
      includeSocialInTakeHome: true,
      hasSpouse: false,
      dependentsGeneral: 0,
      dependentsSpecific: 0,
      dependentsElderly: 0,
      ideco: 0,
      lifeInsurance: 0,
      medical: 0,
      otherDeduction: 0,
      furusato: 0,
      businessTaxRate: 0.05
    }
  };

  const REGIME_LABELS = {
    "2026": "2026年（令和8年・現行）",
    "2028_crypto": "2028見込み（暗号資産分離20.315%）",
    "2025": "2025年（令和7年）",
    "2024": "2024年以前（令和6年以前）"
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toDisplayUnit(yen) {
    const n = Number(yen) || 0;
    if (state.unit === "man") {
      const val = n / 10000;
      return Number.isInteger(val) ? String(val) : String(Math.round(val * 1000) / 1000);
    }
    return String(Math.round(n));
  }

  function fromDisplayUnit(rawStr) {
    const cleaned = String(rawStr || "").replace(/,/g, "").trim();
    if (cleaned === "" || cleaned === "-") return 0;
    const n = Number(cleaned);
    if (!Number.isFinite(n)) return 0;
    return state.unit === "man" ? Math.round(n * 10000) : Math.round(n);
  }

  function unitLabel() {
    return state.unit === "man" ? "万円" : "円";
  }

  function formatPct(ratio) {
    if (!Number.isFinite(ratio) || ratio <= 0) return "0.0%";
    return `${(ratio * 100).toFixed(1)}%`;
  }

  function createItemFromType(typeId, overrides) {
    const def = DATA.INCOME_TYPES[typeId];
    if (!def) return null;
    const item = {
      uid: nextItemUid++,
      type: typeId,
      amount: overrides && overrides.amount !== undefined ? overrides.amount : def.defaultAmount,
      expense: overrides && overrides.expense !== undefined ? overrides.expense : (def.defaultExpense || 0)
    };
    if (def.hasWithholding) {
      item.withholding = overrides && overrides.withholding !== undefined ? overrides.withholding : 0;
    }
    if (def.hasCryptoVenue) {
      item.cryptoVenue = (overrides && overrides.cryptoVenue) || def.defaultCryptoVenue || "overseas";
    }
    if (def.hasStockAccount) {
      item.stockAccount = (overrides && overrides.stockAccount) || def.defaultStockAccount || "tokutei_withholding";
    }
    if (def.hasDividendMode) {
      item.dividendMode = (overrides && overrides.dividendMode) || def.defaultDividendMode || "withholding";
    }
    if (def.hasBlueReturn) {
      item.blueReturn = overrides && overrides.blueReturn !== undefined ? overrides.blueReturn : (def.defaultBlueReturn || 650000);
    }
    if (def.hasFleaMode) {
      item.fleaMode = (overrides && overrides.fleaMode) || def.defaultFleaMode || "profit";
    }
    if (def.hasServiceYears) {
      item.serviceYears = overrides && overrides.serviceYears !== undefined ? overrides.serviceYears : (def.defaultServiceYears || 15);
    }
    return item;
  }

  function applyPreset(presetId) {
    const preset = DATA.PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    state.activePresetId = preset.id;
    state.regime = preset.regime || "2026";
    state.items = preset.items.map((raw) => createItemFromType(raw.type, raw)).filter(Boolean);
    state.deductions = {
      socialMode: "auto_employee",
      socialManual: 0,
      includeSocialInTakeHome: true,
      hasSpouse: false,
      dependentsGeneral: 0,
      dependentsSpecific: 0,
      dependentsElderly: 0,
      ideco: 0,
      lifeInsurance: 0,
      medical: 0,
      otherDeduction: 0,
      furusato: 0,
      businessTaxRate: 0.05,
      ...(preset.deductions || {})
    };
    syncAllUI();
  }

  // --- URL Share State Encoding/Decoding ---
  function encodeShareState() {
    const payload = {
      r: state.regime,
      u: state.unit,
      i: state.items.map((it) => {
        const o = { t: it.type, a: it.amount };
        if (it.expense) o.e = it.expense;
        if (it.withholding) o.w = it.withholding;
        if (it.cryptoVenue) o.cv = it.cryptoVenue;
        if (it.stockAccount) o.sa = it.stockAccount;
        if (it.dividendMode) o.dm = it.dividendMode;
        if (it.blueReturn !== undefined) o.br = it.blueReturn;
        if (it.fleaMode) o.fm = it.fleaMode;
        if (it.serviceYears) o.sy = it.serviceYears;
        return o;
      }),
      d: state.deductions
    };
    try {
      const json = JSON.stringify(payload);
      return btoa(unescape(encodeURIComponent(json)));
    } catch (_) {
      return "";
    }
  }

  function tryLoadFromHash() {
    const hash = window.location.hash || "";
    const match = hash.match(/state=([A-Za-z0-9+/=]+)/);
    if (!match) return false;
    try {
      const json = decodeURIComponent(escape(atob(match[1])));
      const parsed = JSON.parse(json);
      if (!parsed || !Array.isArray(parsed.i)) return false;
      state.regime = REGIME_LABELS[parsed.r] ? parsed.r : "2026";
      state.unit = parsed.u === "yen" ? "yen" : "man";
      state.activePresetId = "";
      state.items = parsed.i
        .map((o) =>
          createItemFromType(o.t, {
            amount: Number(o.a) || 0,
            expense: Number(o.e) || 0,
            withholding: Number(o.w) || 0,
            cryptoVenue: o.cv,
            stockAccount: o.sa,
            dividendMode: o.dm,
            blueReturn: o.br,
            fleaMode: o.fm,
            serviceYears: o.sy
          })
        )
        .filter(Boolean);
      if (parsed.d && typeof parsed.d === "object") {
        state.deductions = { ...state.deductions, ...parsed.d };
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  // --- Toast ---
  let toastTimer = null;
  function showToast(message) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      el.classList.remove("is-visible");
    }, 2400);
  }

  // --- Render Functions ---
  function renderRegimeButtons() {
    document.querySelectorAll("[data-regime]").forEach((btn) => {
      const active = btn.getAttribute("data-regime") === state.regime;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function renderUnitToggle() {
    document.querySelectorAll("[data-unit]").forEach((btn) => {
      const active = btn.getAttribute("data-unit") === state.unit;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function renderPresets() {
    const container = document.getElementById("preset-grid");
    if (!container) return;
    container.innerHTML = DATA.PRESETS.map((p) => {
      const active = state.activePresetId === p.id;
      return `
        <button type="button" class="preset-card${active ? " is-active" : ""}" data-preset-id="${escapeHtml(p.id)}" title="${escapeHtml(p.description)}">
          <span class="preset-card-top">
            <span class="preset-card-title">${escapeHtml(p.label)}</span>
            <span class="preset-card-badge">${escapeHtml(p.badge)}</span>
          </span>
          <span class="preset-card-summary">${escapeHtml(p.summary)}</span>
        </button>
      `;
    }).join("");
  }

  function renderIncomeRows() {
    const container = document.getElementById("income-list");
    if (!container) return;

    if (state.items.length === 0) {
      container.innerHTML = `
        <div class="income-empty">
          <p>まだ収入が登録されていません。下の「収入タイプを追加」または上のプリセットから選んでください。</p>
          <button type="button" class="btn btn-primary btn-sm" id="empty-add-salary-btn">＋ まずは本業給与を追加</button>
        </div>
      `;
      return;
    }

    const u = unitLabel();

    container.innerHTML = state.items
      .map((item) => {
        const def = DATA.INCOME_TYPES[item.type];
        if (!def) return "";

        let dynamicBadge = def.taxTag;
        let dynamicTone = def.taxBadgeTone;
        if ((item.type === "crypto_spot" || item.type === "crypto_futures") && state.regime === "2028_crypto") {
          if (item.cryptoVenue === "domestic") {
            dynamicBadge = "2028改正・分離課税 20.315%";
            dynamicTone = "pine";
          } else {
            dynamicBadge = "海外/DEX・総合課税のまま";
            dynamicTone = "vermilion";
          }
        } else if (item.type === "flea_market") {
          dynamicBadge = item.fleaMode === "personal" ? "非課税（生活用動産）" : "雑所得・総合課税";
          dynamicTone = item.fleaMode === "personal" ? "pine" : "ochre";
        }

        const extraFields = [];

        if (def.hasExpense) {
          extraFields.push(`
            <div class="field">
              <label class="field-label" for="exp-${item.uid}">
                <span>${escapeHtml(def.expenseLabel || "必要経費")}</span>
                <span class="field-sub-val tabular" data-preview-exp="${item.uid}">${TE.formatYen(item.expense)}</span>
              </label>
              <div class="input-wrap">
                <input id="exp-${item.uid}" type="number" step="${state.unit === "man" ? "0.1" : "1000"}" min="0"
                  class="num-input" data-uid="${item.uid}" data-field="expense"
                  value="${escapeHtml(toDisplayUnit(item.expense))}">
                <span class="input-unit">${u}</span>
              </div>
            </div>
          `);
        }

        if (def.hasWithholding) {
          extraFields.push(`
            <div class="field">
              <label class="field-label" for="wh-${item.uid}">
                <span>${escapeHtml(def.withholdingLabel || "源泉徴収税額")}</span>
                <span class="field-sub-val tabular" data-preview-wh="${item.uid}">${TE.formatYen(item.withholding)}</span>
              </label>
              <div class="input-wrap">
                <input id="wh-${item.uid}" type="number" step="${state.unit === "man" ? "0.1" : "100"}" min="0"
                  class="num-input" data-uid="${item.uid}" data-field="withholding"
                  value="${escapeHtml(toDisplayUnit(item.withholding))}">
                <span class="input-unit">${u}</span>
              </div>
            </div>
          `);
        }

        if (def.hasCryptoVenue) {
          extraFields.push(`
            <div class="field">
              <label class="field-label" for="cv-${item.uid}">取引所区分（2028改正の判定用）</label>
              <select id="cv-${item.uid}" class="select-input" data-uid="${item.uid}" data-field="cryptoVenue">
                <option value="overseas"${item.cryptoVenue === "overseas" ? " selected" : ""}>海外取引所・DEX（Bybit/Hyperliquid等）</option>
                <option value="domestic"${item.cryptoVenue === "domestic" ? " selected" : ""}>国内登録業者（金融庁登録）</option>
              </select>
            </div>
          `);
        }

        if (def.hasStockAccount) {
          extraFields.push(`
            <div class="field">
              <label class="field-label" for="sa-${item.uid}">口座・申告区分</label>
              <select id="sa-${item.uid}" class="select-input" data-uid="${item.uid}" data-field="stockAccount">
                <option value="tokutei_withholding"${item.stockAccount === "tokutei_withholding" ? " selected" : ""}>特定口座（源泉徴収あり・申告不要）</option>
                <option value="filing"${item.stockAccount === "filing" ? " selected" : ""}>特定口座（源泉なし）／一般口座／確定申告</option>
              </select>
            </div>
          `);
        }

        if (def.hasDividendMode) {
          extraFields.push(`
            <div class="field">
              <label class="field-label" for="dm-${item.uid}">配当の課税方式</label>
              <select id="dm-${item.uid}" class="select-input" data-uid="${item.uid}" data-field="dividendMode">
                <option value="withholding"${item.dividendMode === "withholding" ? " selected" : ""}>申告不要（源泉徴収 20.315%）</option>
                <option value="separate"${item.dividendMode === "separate" ? " selected" : ""}>申告分離課税（株の損失と通算可）</option>
                <option value="general"${item.dividendMode === "general" ? " selected" : ""}>総合課税（配当控除10%適用）</option>
              </select>
            </div>
          `);
        }

        if (def.hasBlueReturn) {
          extraFields.push(`
            <div class="field">
              <label class="field-label" for="br-${item.uid}">青色申告特別控除</label>
              <select id="br-${item.uid}" class="select-input" data-uid="${item.uid}" data-field="blueReturn">
                <option value="650000"${Number(item.blueReturn) === 650000 ? " selected" : ""}>青色申告 65万円（e-Tax・複式簿記）</option>
                <option value="550000"${Number(item.blueReturn) === 550000 ? " selected" : ""}>青色申告 55万円（書面・複式簿記）</option>
                <option value="100000"${Number(item.blueReturn) === 100000 ? " selected" : ""}>青色申告 10万円（簡易簿記）</option>
                <option value="0"${Number(item.blueReturn) === 0 ? " selected" : ""}>白色申告（特別控除なし 0円）</option>
              </select>
            </div>
          `);
        }

        if (def.hasFleaMode) {
          extraFields.push(`
            <div class="field">
              <label class="field-label" for="fm-${item.uid}">販売の目的</label>
              <select id="fm-${item.uid}" class="select-input" data-uid="${item.uid}" data-field="fleaMode">
                <option value="profit"${item.fleaMode === "profit" ? " selected" : ""}>せどり・転売・営利販売（課税対象）</option>
                <option value="personal"${item.fleaMode === "personal" ? " selected" : ""}>自宅の不用品処分（生活用動産・非課税）</option>
              </select>
            </div>
          `);
        }

        if (def.hasServiceYears) {
          extraFields.push(`
            <div class="field">
              <label class="field-label" for="sy-${item.uid}">勤続年数（1年未満切上げ）</label>
              <div class="input-wrap">
                <input id="sy-${item.uid}" type="number" step="1" min="1" max="60"
                  class="num-input" data-uid="${item.uid}" data-field="serviceYears"
                  value="${escapeHtml(item.serviceYears || 15)}">
                <span class="input-unit">年</span>
              </div>
            </div>
          `);
        }

        const quickChipsHtml = (def.quickSteps || [])
          .map(
            (step) =>
              `<button type="button" class="quick-chip" data-quick-uid="${item.uid}" data-quick-delta="${step}">＋${TE.formatMan(step)}</button>`
          )
          .join("");

        return `
          <article class="income-row" data-row-uid="${item.uid}">
            <div class="income-row-head">
              <div class="income-row-meta">
                <div class="income-row-title-line">
                  <span class="income-row-name">${escapeHtml(def.name)}</span>
                  <span class="tax-badge tax-badge--${escapeHtml(dynamicTone)}">${escapeHtml(dynamicBadge)}</span>
                </div>
              </div>
              <button type="button" class="income-remove-btn" data-remove-uid="${item.uid}" aria-label="${escapeHtml(def.name)}を削除">✕ 削除</button>
            </div>
            <div class="income-fields">
              <div class="field">
                <label class="field-label" for="amt-${item.uid}">
                  <span>${escapeHtml(def.amountLabel)}</span>
                  <span class="field-sub-val tabular" data-preview-amt="${item.uid}">${TE.formatYen(item.amount)}</span>
                </label>
                <div class="input-wrap">
                  <input id="amt-${item.uid}" type="number" step="${state.unit === "man" ? "0.5" : "10000"}"
                    ${def.allowNegative ? "" : 'min="0"'}
                    class="num-input" data-uid="${item.uid}" data-field="amount"
                    value="${escapeHtml(toDisplayUnit(item.amount))}">
                  <span class="input-unit">${u}</span>
                </div>
              </div>
              ${extraFields.join("")}
            </div>
            <div class="quick-chips">
              ${quickChipsHtml}
              ${def.allowNegative ? `<button type="button" class="quick-chip" data-quick-uid="${item.uid}" data-quick-delta="-500000">−50万円</button>` : ""}
              <button type="button" class="quick-chip" data-quick-uid="${item.uid}" data-quick-zero="1">0に戻す</button>
            </div>
            <p class="income-tip">${escapeHtml(def.tip)}</p>
          </article>
        `;
      })
      .join("");
  }

  function renderIncomePicker() {
    const tabsEl = document.getElementById("picker-cat-tabs");
    const gridEl = document.getElementById("picker-grid");
    if (!tabsEl || !gridEl) return;

    const allCats = [{ id: "all", short: "すべて" }, ...DATA.INCOME_CATEGORIES];
    tabsEl.innerHTML = allCats
      .map(
        (c) =>
          `<button type="button" class="cat-tab${state.pickerCategory === c.id ? " is-active" : ""}" data-picker-cat="${escapeHtml(c.id)}">${escapeHtml(c.short)}</button>`
      )
      .join("");

    const q = state.pickerQuery.trim().toLowerCase();
    const list = Object.values(DATA.INCOME_TYPES).filter((t) => {
      if (state.pickerCategory !== "all" && t.category !== state.pickerCategory) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.shortName.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.taxTag.toLowerCase().includes(q)
      );
    });

    if (list.length === 0) {
      gridEl.innerHTML = `<div style="grid-column:1/-1;color:var(--ink-muted);font-size:13px;padding:10px 4px;">該当する収入タイプが見つかりませんでした。別のキーワードをお試しください。</div>`;
      return;
    }

    gridEl.innerHTML = list
      .map(
        (t) => `
        <button type="button" class="picker-item" data-add-type="${escapeHtml(t.id)}" title="${escapeHtml(t.description)}">
          <span class="picker-item-top">
            <span class="picker-item-name">${escapeHtml(t.shortName)}</span>
            <span class="picker-item-plus" aria-hidden="true">＋</span>
          </span>
          <span class="picker-item-tag">${escapeHtml(t.taxTag)}</span>
        </button>
      `
      )
      .join("");
  }

  function syncDeductionInputs() {
    const d = state.deductions;
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) {
        el.value = val;
      }
    };
    const setChecked = (id, checked) => {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(checked);
    };

    setVal("ded-social-mode", d.socialMode);
    setVal("ded-social-manual", toDisplayUnit(d.socialManual));
    setChecked("ded-include-social", d.includeSocialInTakeHome);
    setChecked("ded-spouse", d.hasSpouse);
    setVal("ded-dep-general", d.dependentsGeneral);
    setVal("ded-dep-specific", d.dependentsSpecific);
    setVal("ded-dep-elderly", d.dependentsElderly);
    setVal("ded-ideco", toDisplayUnit(d.ideco));
    setVal("ded-life-ins", toDisplayUnit(d.lifeInsurance));
    setVal("ded-medical", toDisplayUnit(d.medical));
    setVal("ded-furusato", toDisplayUnit(d.furusato));
    setVal("ded-business-tax-rate", String(d.businessTaxRate));

    const manualWrap = document.getElementById("ded-social-manual-wrap");
    if (manualWrap) {
      manualWrap.style.display = d.socialMode === "manual" ? "" : "none";
    }

    document.querySelectorAll("[data-ded-unit]").forEach((el) => {
      el.textContent = unitLabel();
    });
  }

  function renderCalculationOutputs() {
    const res = TE.calculateTax({
      regime: state.regime,
      items: state.items,
      deductions: state.deductions
    });
    const comparisons = TE.buildComparisons(
      { regime: state.regime, items: state.items, deductions: state.deductions },
      res
    );

    const s = res.summary;
    const inc = res.incomeBreakdown;
    const ded = res.deductionBreakdown;
    const taxb = res.taxableBreakdown;

    // Hero Result Card
    const setTxt = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setTxt("res-regime-pill", REGIME_LABELS[state.regime] || state.regime);
    setTxt("res-total-tax", TE.formatYen(s.totalTax));
    setTxt("res-effective-rate", formatPct(s.effectiveTaxRate));
    setTxt("res-take-home", TE.formatYen(s.takeHome));
    setTxt("res-take-home-label", s.includeSocialInTakeHome ? "推定手取り（税・社保後）" : "推定手取り（税金のみ控除）");
    setTxt("res-profit-total", TE.formatYen(s.totalEconomicProfit));

    // Mobile Sticky Summary Bar
    setTxt("mob-total-tax", TE.formatYen(s.totalTax));
    setTxt("mob-take-home", TE.formatYen(s.takeHome));

    // Deductions summary strip
    setTxt("ded-basic-auto", `所得税 ${TE.formatMan(ded.basicDedIncome)} / 住民税 ${TE.formatMan(ded.basicDedResident)}`);
    setTxt("ded-social-auto", TE.formatYen(s.socialInsurance));
    setTxt("ded-furusato-hint", s.furusatoLimitEstimate > 0 ? `目安 約${TE.formatYen(s.furusatoLimitEstimate)}` : "対象外");

    // Stacked Distribution Bar
    const denom = Math.max(1, s.totalEconomicProfit);
    const takeHomePct = Math.max(0, Math.min(100, (Math.max(0, s.takeHome) / denom) * 100));
    const incomeTaxPct = Math.max(0, Math.min(100, (s.totalIncomeTax / denom) * 100));
    const residentTaxPct = Math.max(0, Math.min(100, (s.totalResidentTax / denom) * 100));
    const bizTaxPct = Math.max(0, Math.min(100, (s.personalBusinessTax / denom) * 100));
    const socialPct = s.includeSocialInTakeHome ? Math.max(0, Math.min(100, (s.socialInsurance / denom) * 100)) : 0;

    const setWidth = (id, pct) => {
      const el = document.getElementById(id);
      if (el) el.style.width = `${pct.toFixed(2)}%`;
    };
    setWidth("seg-takehome", takeHomePct);
    setWidth("seg-income", incomeTaxPct);
    setWidth("seg-resident", residentTaxPct);
    setWidth("seg-business", bizTaxPct);
    setWidth("seg-social", socialPct);

    const legendEl = document.getElementById("dist-legend");
    if (legendEl) {
      const parts = [
        `<span class="dist-legend-item"><span class="dist-dot" style="background:#34d399"></span>手取り ${takeHomePct.toFixed(1)}%</span>`,
        `<span class="dist-legend-item"><span class="dist-dot" style="background:#60a5fa"></span>所得税 ${incomeTaxPct.toFixed(1)}%</span>`,
        `<span class="dist-legend-item"><span class="dist-dot" style="background:#fbbf24"></span>住民税 ${residentTaxPct.toFixed(1)}%</span>`
      ];
      if (s.personalBusinessTax > 0) {
        parts.push(`<span class="dist-legend-item"><span class="dist-dot" style="background:#f87171"></span>事業税 ${bizTaxPct.toFixed(1)}%</span>`);
      }
      if (s.includeSocialInTakeHome && s.socialInsurance > 0) {
        parts.push(`<span class="dist-legend-item"><span class="dist-dot" style="background:#94a3b8"></span>社保 ${socialPct.toFixed(1)}%</span>`);
      }
      legendEl.innerHTML = parts.join("");
    }

    // Ledger Table
    const ledgerBody = document.getElementById("result-ledger-body");
    if (ledgerBody) {
      const rows = [
        `<tr><th>純利益合計（収入−経費）</th><td>${TE.formatYen(s.totalEconomicProfit)}</td></tr>`,
        `<tr><th>所得税（復興特別所得税含む）</th><td>${TE.formatYen(s.totalIncomeTax)}</td></tr>`,
        `<tr class="is-sub"><th>うち復興特別所得税（2.1%）</th><td>${TE.formatYen(s.reconstructionTax)}</td></tr>`,
        `<tr><th>住民税（所得割＋均等割）</th><td>${TE.formatYen(s.totalResidentTax)}</td></tr>`,
        `<tr class="is-sub"><th>うち均等割・森林環境税</th><td>${TE.formatYen(s.residentTaxPerCapita)}</td></tr>`
      ];
      if (s.personalBusinessTax > 0) {
        rows.push(`<tr><th>個人事業税（290万超部分）</th><td>${TE.formatYen(s.personalBusinessTax)}</td></tr>`);
      }
      rows.push(`<tr class="is-total"><th>税金合計（実効税率 ${formatPct(s.effectiveTaxRate)}）</th><td>${TE.formatYen(s.totalTax)}</td></tr>`);
      if (s.socialInsurance > 0) {
        rows.push(`<tr><th>社会保険料（${state.deductions.socialMode === "manual" ? "手入力" : "概算目安"}）</th><td>${TE.formatYen(s.socialInsurance)}</td></tr>`);
      }
      if (s.alreadyWithheldSeparate > 0) {
        rows.push(`<tr class="is-sub"><th>特定口座等で自動源泉徴収済み</th><td>${TE.formatYen(s.alreadyWithheldSeparate)}</td></tr>`);
      }
      if (s.furusatoLimitEstimate > 0) {
        rows.push(`<tr class="is-sub"><th>ふるさと納税 自己負担2,000円上限目安</th><td>約 ${TE.formatYen(s.furusatoLimitEstimate)}</td></tr>`);
      }
      ledgerBody.innerHTML = rows.join("");
    }

    // Marginal Rate Callout
    const marginalEl = document.getElementById("marginal-callout");
    if (marginalEl) {
      if (s.totalEconomicProfit <= 0) {
        marginalEl.innerHTML = "収入を入力すると、あと10万円追加で稼いだ時の税負担目安（限界税率）が表示されます。";
      } else if (res.progressive.taxable > 0) {
        const extra10ManTax = Math.round(100000 * s.marginalCombinedRate);
        const extra10ManKeep = 100000 - extra10ManTax;
        marginalEl.innerHTML = `
          <strong>限界税率インサイト（総合課税）：</strong>
          現在の最高適用税率は<strong>所得税 ${Math.round(s.marginalIncomeTaxRate * 100)}% ＋ 住民税 10%（計約 ${(s.marginalCombinedRate * 100).toFixed(1)}%）</strong>です。
          この状態から仮想通貨や副業など総合課税で<strong>あと10万円</strong>稼ぐと、税金は約 <strong>${TE.formatYen(extra10ManTax)}</strong> 増え、手元に残るのは約 <strong>${TE.formatYen(extra10ManKeep)}</strong> です。
        `;
      } else {
        marginalEl.innerHTML = `
          <strong>限界税率インサイト：</strong>
          現在の総合課税所得は控除内に収まっています（総合課税の所得税率 <strong>0%</strong>）。ただし住民税の基礎控除（43万円）を超えると住民税10%が課されます。
        `;
      }
    }

    // Diagnostics Alerts
    const diagEl = document.getElementById("diagnostics-list");
    if (diagEl) {
      diagEl.innerHTML = res.diagnostics
        .map(
          (d) => `
          <div class="diag-item diag-item--${escapeHtml(d.level)}">
            <span class="diag-badge">${escapeHtml(d.badge)}</span>
            <h4 class="diag-title">${escapeHtml(d.title)}</h4>
            <p class="diag-detail">${escapeHtml(d.detail)}</p>
          </div>
        `
        )
        .join("");
    }

    // Bracket Staircase Visual
    renderBracketChart(res);

    // Comparison Chart
    renderComparisonChart(comparisons, s.totalTax);

    // 4-Step Transparent Ledger
    renderCalculationSteps(res, inc, ded, taxb, s);

    // Store latest result for copy action
    state._lastResult = res;
  }

  function renderBracketChart(res) {
    const container = document.getElementById("bracket-chart");
    if (!container) return;

    const taxable = res.progressive.taxable;
    const maxBracketAmount = Math.max(
      1950000,
      ...res.progressive.breakdown.map((b) => b.amountInBracket)
    );

    container.innerHTML = res.progressive.breakdown
      .map((b, idx) => {
        const isReached = b.amountInBracket > 0;
        const isHigh = isReached && b.rate >= 0.33;
        const cap = b.max === Infinity ? Math.max(b.amountInBracket, 10000000) : b.max - b.min;
        // 視認性のため各層の上限に対する充填率を表示（最上位45%層は最大値比率）
        const fillPct = isReached
          ? b.max === Infinity
            ? Math.min(100, Math.max(14, (b.amountInBracket / maxBracketAmount) * 100))
            : Math.min(100, Math.max(4, (b.amountInBracket / cap) * 100))
          : 0;

        const amtText = isReached
          ? `${b.label}（対象 ${TE.formatMan(b.amountInBracket)}）`
          : `${b.label}`;

        return `
          <div class="bracket-row${isReached ? " is-active" : ""}${isHigh ? " is-high" : ""}" data-bracket-idx="${idx}">
            <div class="bracket-meta">
              <div class="bracket-left">
                <span class="bracket-rate">${Math.round(b.rate * 100)}%</span>
                <span class="bracket-range-label">${escapeHtml(amtText)}</span>
              </div>
              <span class="bracket-tax">${isReached ? TE.formatYen(b.taxInBracket) : "—"}</span>
            </div>
            <div class="bracket-track">
              <div class="bracket-fill" style="width:${fillPct.toFixed(1)}%"></div>
            </div>
          </div>
        `;
      })
      .join("");

    const sub = document.getElementById("bracket-chart-sub");
    if (sub) {
      sub.textContent =
        taxable > 0
          ? `総合課税の課税所得 ${TE.formatYen(taxable)} がどの税率帯に配分されているか（所得税本税：${TE.formatYen(res.progressive.tax)}）`
          : "総合課税の課税所得は 0円 です（申告分離課税・非課税のみ、または控除内）。";
    }
  }

  function renderComparisonChart(comparisons, currentTax) {
    const container = document.getElementById("comparison-chart");
    if (!container) return;

    if (!comparisons || comparisons.length === 0) {
      container.innerHTML = `<p style="color:var(--ink-muted);font-size:13px;margin:0;">利益がプラスになると、他の課税方式（株20.315%・2028年暗号資産分離課税・給与単体）との比較が表示されます。</p>`;
      return;
    }

    const maxTax = Math.max(1, ...comparisons.map((c) => c.tax));

    container.innerHTML = comparisons
      .map((c) => {
        const pct = Math.min(100, Math.max(2, (c.tax / maxTax) * 100));
        const diff = c.tax - currentTax;
        let diffHtml = "";
        if (!c.isCurrent && diff !== 0) {
          const sign = diff > 0 ? "+" : "−";
          const cls = diff < 0 ? "comp-diff--save" : "comp-diff--more";
          diffHtml = `<span class="comp-diff ${cls}">(${sign}${TE.formatYen(Math.abs(diff))})</span>`;
        }
        const cheaperClass = !c.isCurrent && diff < 0 ? " is-cheaper" : "";
        return `
          <div class="comp-item${c.isCurrent ? " is-current" : ""}${cheaperClass}">
            <div class="comp-head">
              <span class="comp-label">${escapeHtml(c.label)}</span>
              <span class="comp-val">${TE.formatYen(c.tax)} (${formatPct(c.effectiveRate)})${diffHtml}</span>
            </div>
            <div class="comp-bar-bg">
              <div class="comp-bar-fill" style="width:${pct.toFixed(1)}%"></div>
            </div>
            <span class="comp-note">${escapeHtml(c.note)}</span>
          </div>
        `;
      })
      .join("");
  }

  function renderCalculationSteps(res, inc, ded, taxb, s) {
    const container = document.getElementById("steps-grid");
    if (!container) return;

    const step1 = [];
    if (inc.totalSalaryGross > 0) {
      step1.push(["給与収入合計", TE.formatYen(inc.totalSalaryGross)]);
      step1.push(["給与所得控除", `−${TE.formatYen(inc.salaryDeductionIncome)}`]);
      step1.push(["給与所得", TE.formatYen(inc.salaryIncome)]);
    }
    if (inc.businessRawNet !== 0) {
      step1.push(["事業所得（青色控除後）", TE.formatYen(inc.businessIncome)]);
    }
    if (inc.realEstateNet !== 0) {
      step1.push(["不動産所得", TE.formatYen(inc.realEstateNet)]);
    }
    if (inc.miscGeneralRawSum !== 0) {
      step1.push(["雑所得（総合課税）", TE.formatYen(inc.miscGeneralIncome)]);
    }
    if (inc.tempGrossNet > 0) {
      step1.push(["一時所得（1/2後）", TE.formatYen(inc.tempTaxablePortion)]);
    }
    if (inc.divGeneral > 0) {
      step1.push(["配当所得（総合）", TE.formatYen(inc.divGeneral)]);
    }
    if (inc.stockWithholdingPositive > 0 || inc.divWithholding > 0) {
      step1.push(["特定口座（申告不要）", TE.formatYen(inc.stockWithholdingPositive + inc.divWithholding)]);
    }
    if (inc.separateStockFilingIncome > 0) {
      step1.push(["株・配当（申告分離）", TE.formatYen(inc.separateStockFilingIncome)]);
    }
    if (inc.separateFuturesIncome > 0) {
      step1.push(["先物・国内FX（分離）", TE.formatYen(inc.separateFuturesIncome)]);
    }
    if (inc.separateCryptoSpotIncome > 0) {
      step1.push(["特定暗号資産現物（分離）", TE.formatYen(inc.separateCryptoSpotIncome)]);
    }
    if (inc.stockNisaProfit + inc.lotteryTaxFree + inc.fleaTaxFreeProfit > 0) {
      step1.push(["非課税所得（NISA等）", TE.formatYen(inc.stockNisaProfit + inc.lotteryTaxFree + inc.fleaTaxFreeProfit)]);
    }
    if (inc.retirementGross > 0) {
      step1.push(["退職所得（課税分）", TE.formatYen(inc.retirementTaxable)]);
    }
    if (step1.length === 0) {
      step1.push(["所得データなし", "0円"]);
    }

    const step2 = [
      ["基礎控除（所得税）", TE.formatYen(ded.basicDedIncome)],
      ["基礎控除（住民税）", TE.formatYen(ded.basicDedResident)],
      ["社会保険料控除", TE.formatYen(ded.socialInsurance)]
    ];
    if (ded.spouseIncomeDed > 0) step2.push(["配偶者控除", TE.formatYen(ded.spouseIncomeDed)]);
    if (ded.dependentsIncomeDed > 0) step2.push(["扶養控除", TE.formatYen(ded.dependentsIncomeDed)]);
    if (ded.idecoDed > 0) step2.push(["iDeCo・小規模共済", TE.formatYen(ded.idecoDed)]);
    if (ded.lifeInsIncomeDed > 0) step2.push(["生命保険料控除", TE.formatYen(ded.lifeInsIncomeDed)]);
    if (ded.medicalDed > 0) step2.push(["医療費控除", TE.formatYen(ded.medicalDed)]);
    if (ded.furusatoIncomeDed > 0) step2.push(["ふるさと納税寄付控除", TE.formatYen(ded.furusatoIncomeDed)]);
    step2.push(["所得控除合計（所得税）", TE.formatYen(ded.totalIncomeDeductions)]);

    const step3 = [
      ["合計所得金額（判定用）", TE.formatYen(inc.totalIncomeForBasicCheck)],
      ["総合課税 課税所得(所得)", TE.formatYen(taxb.taxableGeneralIncome)],
      ["総合課税 課税所得(住民)", TE.formatYen(taxb.taxableGeneralResident)]
    ];
    if (taxb.separateFilingTaxableIncome > 0) {
      step3.push(["申告分離 課税所得(所得)", TE.formatYen(taxb.separateFilingTaxableIncome)]);
    }
    if (taxb.withholdingSeparateGross > 0) {
      step3.push(["源泉分離 対象額", TE.formatYen(taxb.withholdingSeparateGross)]);
    }
    if (taxb.retirementTaxable > 0) {
      step3.push(["退職所得 課税額", TE.formatYen(taxb.retirementTaxable)]);
    }

    const step4 = [
      ["所得税本税", TE.formatYen(s.incomeTaxBase)],
      ["復興特別所得税（2.1%）", TE.formatYen(s.reconstructionTax)],
      ["住民税合計", TE.formatYen(s.totalResidentTax)]
    ];
    if (s.personalBusinessTax > 0) {
      step4.push(["個人事業税", TE.formatYen(s.personalBusinessTax)]);
    }
    step4.push(["税金合計", TE.formatYen(s.totalTax)]);

    const renderCol = (num, title, lines) => `
      <div class="step-col">
        <div class="step-num">${num}</div>
        <h4 class="step-heading">${title}</h4>
        <div class="step-lines">
          ${lines.map(([k, v]) => `<div class="step-line"><span>${escapeHtml(k)}</span><strong>${escapeHtml(v)}</strong></div>`).join("")}
        </div>
      </div>
    `;

    container.innerHTML =
      renderCol("STEP 01", "収入 → 所得区分＆通算", step1) +
      renderCol("STEP 02", "所得控除（2026年基準）", step2) +
      renderCol("STEP 03", "課税所得金額の決定", step3) +
      renderCol("STEP 04", "最終税額の確定", step4);
  }

  function renderGuideSection() {
    const tabsEl = document.getElementById("guide-tabs");
    const contentEl = document.getElementById("guide-content");
    if (!tabsEl || !contentEl) return;

    tabsEl.innerHTML = DATA.TAX_GUIDE_CASES.map(
      (g) =>
        `<button type="button" class="guide-tab${g.id === state.activeGuideId ? " is-active" : ""}" data-guide-id="${escapeHtml(g.id)}">${escapeHtml(g.tab)}</button>`
    ).join("");

    const active = DATA.TAX_GUIDE_CASES.find((g) => g.id === state.activeGuideId) || DATA.TAX_GUIDE_CASES[0];
    contentEl.innerHTML = `
      <article class="guide-card">
        <span class="guide-card-kicker">${escapeHtml(active.kicker)}</span>
        <h3 class="guide-card-title">${escapeHtml(active.title)}</h3>
        <p class="guide-card-lead">${escapeHtml(active.lead)}</p>
        <div class="guide-points">
          ${active.points
            .map(
              (pt) => `
              <div class="guide-point">
                <h4>${escapeHtml(pt.heading)}</h4>
                <p>${escapeHtml(pt.body)}</p>
              </div>
            `
            )
            .join("")}
        </div>
      </article>
    `;
  }

  function renderFaqs() {
    const faqEl = document.getElementById("faq-list");
    if (!faqEl) return;
    faqEl.innerHTML = DATA.TAX_FAQS.map(
      (item, idx) => `
      <details class="faq-item"${idx === 0 ? " open" : ""}>
        <summary>${escapeHtml(item.q)}</summary>
        <div class="faq-answer">${escapeHtml(item.a)}</div>
      </details>
    `
    ).join("");
  }

  function syncAllUI() {
    renderRegimeButtons();
    renderUnitToggle();
    renderPresets();
    renderIncomeRows();
    renderIncomePicker();
    syncDeductionInputs();
    renderCalculationOutputs();
  }

  // --- Event Wiring ---
  function bindEvents() {
    // Tax regime buttons
    document.querySelectorAll("[data-regime]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.regime = btn.getAttribute("data-regime") || "2026";
        renderRegimeButtons();
        renderIncomeRows();
        renderCalculationOutputs();
      });
    });

    // Unit toggle buttons
    document.querySelectorAll("[data-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextUnit = btn.getAttribute("data-unit");
        if (nextUnit && nextUnit !== state.unit) {
          state.unit = nextUnit;
          renderUnitToggle();
          renderIncomeRows();
          syncDeductionInputs();
        }
      });
    });

    // Clear all button
    const clearBtn = document.getElementById("clear-all-btn");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.items = [];
        state.activePresetId = "";
        renderPresets();
        renderIncomeRows();
        renderCalculationOutputs();
        showToast("すべての収入をクリアしました");
      });
    }

    // Presets
    const presetGrid = document.getElementById("preset-grid");
    if (presetGrid) {
      presetGrid.addEventListener("click", (e) => {
        const card = e.target.closest("[data-preset-id]");
        if (!card) return;
        applyPreset(card.getAttribute("data-preset-id"));
        showToast(`プリセット「${card.querySelector(".preset-card-title").textContent}」を適用しました`);
      });
    }

    // Income list interactions (delegated so inputs keep focus!)
    const incomeList = document.getElementById("income-list");
    if (incomeList) {
      incomeList.addEventListener("click", (e) => {
        const emptyAdd = e.target.closest("#empty-add-salary-btn");
        if (emptyAdd) {
          const item = createItemFromType("salary_main");
          if (item) {
            state.items.push(item);
            state.activePresetId = "";
            renderPresets();
            renderIncomeRows();
            renderCalculationOutputs();
          }
          return;
        }

        const removeBtn = e.target.closest("[data-remove-uid]");
        if (removeBtn) {
          const uid = Number(removeBtn.getAttribute("data-remove-uid"));
          state.items = state.items.filter((it) => it.uid !== uid);
          state.activePresetId = "";
          renderPresets();
          renderIncomeRows();
          renderCalculationOutputs();
          return;
        }

        const quickBtn = e.target.closest("[data-quick-uid]");
        if (quickBtn) {
          const uid = Number(quickBtn.getAttribute("data-quick-uid"));
          const item = state.items.find((it) => it.uid === uid);
          if (!item) return;
          const def = DATA.INCOME_TYPES[item.type];
          if (quickBtn.hasAttribute("data-quick-zero")) {
            item.amount = 0;
          } else {
            const delta = Number(quickBtn.getAttribute("data-quick-delta")) || 0;
            const nextVal = item.amount + delta;
            item.amount = def && !def.allowNegative ? Math.max(0, nextVal) : nextVal;
          }
          state.activePresetId = "";
          renderPresets();
          renderIncomeRows();
          renderCalculationOutputs();
        }
      });

      incomeList.addEventListener("input", (e) => {
        const target = e.target;
        if (!target || !target.hasAttribute("data-uid")) return;
        const uid = Number(target.getAttribute("data-uid"));
        const field = target.getAttribute("data-field");
        const item = state.items.find((it) => it.uid === uid);
        if (!item) return;

        state.activePresetId = "";
        if (field === "amount") {
          const def = DATA.INCOME_TYPES[item.type];
          const val = fromDisplayUnit(target.value);
          item.amount = def && !def.allowNegative ? Math.max(0, val) : val;
          const prev = incomeList.querySelector(`[data-preview-amt="${uid}"]`);
          if (prev) prev.textContent = TE.formatYen(item.amount);
        } else if (field === "expense") {
          item.expense = Math.max(0, fromDisplayUnit(target.value));
          const prev = incomeList.querySelector(`[data-preview-exp="${uid}"]`);
          if (prev) prev.textContent = TE.formatYen(item.expense);
        } else if (field === "withholding") {
          item.withholding = Math.max(0, fromDisplayUnit(target.value));
          const prev = incomeList.querySelector(`[data-preview-wh="${uid}"]`);
          if (prev) prev.textContent = TE.formatYen(item.withholding);
        } else if (field === "serviceYears") {
          item.serviceYears = Math.max(1, Math.min(60, Math.floor(Number(target.value) || 1)));
        }

        renderCalculationOutputs();
      });

      incomeList.addEventListener("change", (e) => {
        const target = e.target;
        if (!target || !target.hasAttribute("data-uid")) return;
        const uid = Number(target.getAttribute("data-uid"));
        const field = target.getAttribute("data-field");
        const item = state.items.find((it) => it.uid === uid);
        if (!item) return;

        if (field === "cryptoVenue" || field === "stockAccount" || field === "dividendMode" || field === "fleaMode") {
          item[field] = target.value;
          state.activePresetId = "";
          renderIncomeRows();
          renderCalculationOutputs();
        } else if (field === "blueReturn") {
          item.blueReturn = Number(target.value) || 0;
          state.activePresetId = "";
          renderCalculationOutputs();
        }
      });
    }

    // Income Picker
    const pickerTabs = document.getElementById("picker-cat-tabs");
    if (pickerTabs) {
      pickerTabs.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-picker-cat]");
        if (!btn) return;
        state.pickerCategory = btn.getAttribute("data-picker-cat") || "all";
        renderIncomePicker();
      });
    }

    const pickerSearch = document.getElementById("picker-search");
    if (pickerSearch) {
      pickerSearch.addEventListener("input", () => {
        state.pickerQuery = pickerSearch.value || "";
        renderIncomePicker();
      });
    }

    const pickerGrid = document.getElementById("picker-grid");
    if (pickerGrid) {
      pickerGrid.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-add-type]");
        if (!btn) return;
        const typeId = btn.getAttribute("data-add-type");
        const newItem = createItemFromType(typeId);
        if (!newItem) return;
        state.items.push(newItem);
        state.activePresetId = "";
        renderPresets();
        renderIncomeRows();
        renderCalculationOutputs();

        const addedEl = document.querySelector(`[data-row-uid="${newItem.uid}"]`);
        if (addedEl) {
          addedEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
        showToast(`「${DATA.INCOME_TYPES[typeId].shortName}」を追加しました`);
      });
    }

    // Deductions inputs
    const bindDed = (id, handler) => {
      const el = document.getElementById(id);
      if (!el) return;
      const evt = el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input";
      el.addEventListener(evt, () => {
        state.activePresetId = "";
        handler(el);
        renderCalculationOutputs();
      });
    };

    bindDed("ded-social-mode", (el) => {
      state.deductions.socialMode = el.value;
      const wrap = document.getElementById("ded-social-manual-wrap");
      if (wrap) wrap.style.display = el.value === "manual" ? "" : "none";
    });
    bindDed("ded-social-manual", (el) => {
      state.deductions.socialManual = Math.max(0, fromDisplayUnit(el.value));
    });
    bindDed("ded-include-social", (el) => {
      state.deductions.includeSocialInTakeHome = el.checked;
    });
    bindDed("ded-spouse", (el) => {
      state.deductions.hasSpouse = el.checked;
    });
    bindDed("ded-dep-general", (el) => {
      state.deductions.dependentsGeneral = Math.max(0, Math.floor(Number(el.value) || 0));
    });
    bindDed("ded-dep-specific", (el) => {
      state.deductions.dependentsSpecific = Math.max(0, Math.floor(Number(el.value) || 0));
    });
    bindDed("ded-dep-elderly", (el) => {
      state.deductions.dependentsElderly = Math.max(0, Math.floor(Number(el.value) || 0));
    });
    bindDed("ded-ideco", (el) => {
      state.deductions.ideco = Math.max(0, fromDisplayUnit(el.value));
    });
    bindDed("ded-life-ins", (el) => {
      state.deductions.lifeInsurance = Math.max(0, fromDisplayUnit(el.value));
    });
    bindDed("ded-medical", (el) => {
      state.deductions.medical = Math.max(0, fromDisplayUnit(el.value));
    });
    bindDed("ded-furusato", (el) => {
      state.deductions.furusato = Math.max(0, fromDisplayUnit(el.value));
    });
    bindDed("ded-business-tax-rate", (el) => {
      state.deductions.businessTaxRate = Number(el.value) || 0;
    });

    // Share URL button
    const copyUrlBtn = document.getElementById("copy-url-btn");
    if (copyUrlBtn) {
      copyUrlBtn.addEventListener("click", () => {
        const encoded = encodeShareState();
        const url = `${window.location.origin}${window.location.pathname}#state=${encoded}`;
        window.history.replaceState(null, "", `#state=${encoded}`);
        copyToClipboard(url, "試算URLをコピーしました");
      });
    }

    // Copy summary text button
    const copySummaryBtn = document.getElementById("copy-summary-btn");
    if (copySummaryBtn) {
      copySummaryBtn.addEventListener("click", () => {
        const res = state._lastResult;
        if (!res) return;
        const s = res.summary;
        const lines = [
          `【日本の税金シミュレーター 試算結果】`,
          `適用税制: ${REGIME_LABELS[state.regime]}`,
          `収入構成: ${res.itemSummaries.map((it) => `${it.label} ${TE.formatMan(it.net)}`).join(" / ") || "なし"}`,
          `純利益合計: ${TE.formatYen(s.totalEconomicProfit)}`,
          `税金合計: ${TE.formatYen(s.totalTax)}（実効税率 ${formatPct(s.effectiveTaxRate)}）`,
          `  - 所得税（復興税含）: ${TE.formatYen(s.totalIncomeTax)}`,
          `  - 住民税: ${TE.formatYen(s.totalResidentTax)}`,
          ...(s.personalBusinessTax > 0 ? [`  - 個人事業税: ${TE.formatYen(s.personalBusinessTax)}`] : []),
          ...(s.socialInsurance > 0 ? [`社会保険料目安: ${TE.formatYen(s.socialInsurance)}`] : []),
          `推定手取り: ${TE.formatYen(s.takeHome)}`,
          `URL: ${window.location.origin}${window.location.pathname}`
        ];
        copyToClipboard(lines.join("\n"), "試算結果テキストをコピーしました");
      });
    }

    // Guide tabs
    const guideTabs = document.getElementById("guide-tabs");
    if (guideTabs) {
      guideTabs.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-guide-id]");
        if (!btn) return;
        state.activeGuideId = btn.getAttribute("data-guide-id");
        renderGuideSection();
      });
    }

    // Mobile sticky summary bar visibility
    const resultHero = document.getElementById("result-hero-card");
    const mobileBar = document.getElementById("mobile-summary-bar");
    if (resultHero && mobileBar && typeof IntersectionObserver === "function") {
      const obs = new IntersectionObserver(
        (entries) => {
          const visible = entries[0] && entries[0].isIntersecting;
          mobileBar.classList.toggle("is-hidden", visible);
        },
        { threshold: 0.1 }
      );
      obs.observe(resultHero);
    }
  }

  function copyToClipboard(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(successMsg))
        .catch(() => fallbackCopy(text, successMsg));
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(successMsg);
    } catch (_) {
      showToast("コピーに失敗しました");
    }
    document.body.removeChild(ta);
  }

  // --- Bootstrap ---
  document.addEventListener("DOMContentLoaded", () => {
    const loadedFromUrl = tryLoadFromHash();
    if (!loadedFromUrl) {
      applyPreset("crypto_futures_worker");
    } else {
      syncAllUI();
    }
    renderGuideSection();
    renderFaqs();
    bindEvents();

    if (typeof window.initTaxVisitorCounter === "function") {
      window.initTaxVisitorCounter();
    }
  });
})();
