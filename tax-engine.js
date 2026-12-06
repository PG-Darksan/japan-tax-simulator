/* ==========================================================================
   日本の税金シミュレーター — 高精度税額計算エンジン (tax-engine.js)
   - 令和8年（2026年）最新税制（基礎控除最大104万円・給与所得控除74万円等）対応
   - 令和7年（2025年）・令和6年以前・令和8年度改正暗号資産分離課税（2028年見込み）対応
   - ブラウザ（window.TaxEngine）および Node.js（module.exports）両対応
   ========================================================================== */

(function (global) {
  "use strict";

  const INCOME_TAX_BRACKETS = [
    { min: 0, max: 1950000, rate: 0.05, deduction: 0, label: "195万円以下" },
    { min: 1950000, max: 3300000, rate: 0.10, deduction: 97500, label: "195万超〜330万円" },
    { min: 3300000, max: 6950000, rate: 0.20, deduction: 427500, label: "330万超〜695万円" },
    { min: 6950000, max: 9000000, rate: 0.23, deduction: 636000, label: "695万超〜900万円" },
    { min: 9000000, max: 18000000, rate: 0.33, deduction: 1536000, label: "900万超〜1,800万円" },
    { min: 18000000, max: 40000000, rate: 0.40, deduction: 2796000, label: "1,800万超〜4,000万円" },
    { min: 40000000, max: Infinity, rate: 0.45, deduction: 4796000, label: "4,000万円超" }
  ];

  const RECONSTRUCTION_RATE = 0.021; // 復興特別所得税 2.1%（2027年以降は復興1.1%+防衛1.0%=計2.1%で実質同率）
  const SEPARATE_INCOME_RATE = 0.15;
  const SEPARATE_RESIDENT_RATE = 0.05;
  const SEPARATE_TOTAL_RATE = 0.20315;

  function floorTo(value, unit) {
    if (!Number.isFinite(value) || value <= 0) return 0;
    return Math.floor(value / unit) * unit;
  }

  function safeNum(val) {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }

  /**
   * 給与所得控除（国税庁 No.1410 準拠）
   */
  function calcSalaryDeduction(grossSalary, regime) {
    const s = Math.max(0, safeNum(grossSalary));
    if (s <= 0) return 0;

    if (regime === "2024") {
      if (s <= 1625000) return Math.min(s, 550000);
      if (s <= 1800000) return Math.floor(s * 0.40) - 100000;
      if (s <= 3600000) return Math.floor(s * 0.30) + 80000;
      if (s <= 6600000) return Math.floor(s * 0.20) + 440000;
      if (s <= 8500000) return Math.floor(s * 0.10) + 1100000;
      return 1950000;
    }

    if (regime === "2025") {
      if (s <= 1900000) return Math.min(s, 650000);
      if (s <= 3600000) return Math.floor(s * 0.30) + 80000;
      if (s <= 6600000) return Math.floor(s * 0.20) + 440000;
      if (s <= 8500000) return Math.floor(s * 0.10) + 1100000;
      return 1950000;
    }

    // 2026（令和8年分・令和9年分）および 2028_crypto
    if (s <= 2200000) return Math.min(s, 740000);
    if (s <= 3600000) return Math.floor(s * 0.30) + 80000;
    if (s <= 6600000) return Math.floor(s * 0.20) + 440000;
    if (s <= 8500000) return Math.floor(s * 0.10) + 1100000;
    return 1950000;
  }

  /**
   * 所得税の基礎控除（国税庁 No.1199 準拠）
   */
  function calcBasicDeductionIncome(totalIncome, regime) {
    const inc = Math.max(0, safeNum(totalIncome));
    if (inc > 25000000) return 0;
    if (inc > 24500000) return 160000;
    if (inc > 24000000) return 320000;
    if (inc > 23500000) return 480000;

    if (regime === "2024") {
      return 480000;
    }

    if (regime === "2025") {
      if (inc <= 1320000) return 950000;
      if (inc <= 3360000) return 880000;
      if (inc <= 4890000) return 680000;
      if (inc <= 6550000) return 630000;
      return 580000;
    }

    // 2026（令和8年分・令和9年分）および 2028_crypto
    if (inc <= 4890000) return 1040000;
    if (inc <= 6550000) return 670000;
    return 620000;
  }

  /**
   * 住民税の基礎控除（令和8年度改正後も最高43万円据え置き）
   */
  function calcBasicDeductionResident(totalIncome) {
    const inc = Math.max(0, safeNum(totalIncome));
    if (inc > 25000000) return 0;
    if (inc > 24500000) return 150000;
    if (inc > 24000000) return 290000;
    return 430000;
  }

  /**
   * 所得税の累進計算（速算表＋ブラケット別詳細）
   */
  function calcProgressiveIncomeTax(taxableAmount) {
    const taxable = floorTo(taxableAmount, 1000);
    if (taxable <= 0) {
      return {
        taxable: 0,
        tax: 0,
        marginalRate: 0,
        bracketIndex: -1,
        breakdown: INCOME_TAX_BRACKETS.map((b) => ({
          ...b,
          amountInBracket: 0,
          taxInBracket: 0
        }))
      };
    }

    let matched = INCOME_TAX_BRACKETS[0];
    let bracketIndex = 0;
    for (let i = 0; i < INCOME_TAX_BRACKETS.length; i++) {
      const b = INCOME_TAX_BRACKETS[i];
      if (taxable > b.min && taxable <= b.max) {
        matched = b;
        bracketIndex = i;
        break;
      }
      if (b.max === Infinity && taxable > b.min) {
        matched = b;
        bracketIndex = i;
      }
    }

    const tax = Math.max(0, Math.floor(taxable * matched.rate - matched.deduction));
    const breakdown = INCOME_TAX_BRACKETS.map((b) => {
      const upper = b.max === Infinity ? taxable : Math.min(taxable, b.max);
      const amountInBracket = Math.max(0, upper - b.min);
      const taxInBracket = Math.floor(amountInBracket * b.rate);
      return {
        ...b,
        amountInBracket,
        taxInBracket
      };
    });

    return {
      taxable,
      tax,
      marginalRate: matched.rate,
      bracketIndex,
      breakdown
    };
  }

  /**
   * 社会保険料の概算計算
   */
  function estimateSocialInsurance(mode, manualAmount, salaryForShakai, nonSalaryTotalIncome) {
    if (mode === "manual") {
      return Math.max(0, Math.floor(safeNum(manualAmount)));
    }
    if (mode === "auto_employee") {
      const s = Math.max(0, safeNum(salaryForShakai));
      if (s <= 0) return 0;
      // 会社員目安（健康保険約4.95%・厚生年金9.15%上限考慮・雇用保険0.55%）
      const healthBase = Math.min(s, 16680000);
      const pensionBase = Math.min(s, 9600000);
      const health = healthBase * 0.0495;
      const pension = pensionBase * 0.0915;
      const employment = s * 0.0055;
      return Math.floor(health + pension + employment);
    }
    if (mode === "auto_self") {
      // 国民年金（令和8年度目安 年約21万円）＋ 国民健康保険（所得-43万円の約10.5%、上限約109万円）
      const nationalPension = 215000;
      const nhiBase = Math.max(0, safeNum(nonSalaryTotalIncome) - 430000);
      const nhi = Math.min(1090000, Math.floor(nhiBase * 0.105) + 60000);
      return nationalPension + (nonSalaryTotalIncome > 0 ? nhi : 20000);
    }
    return 0;
  }

  /**
   * メイン税額計算関数
   */
  function calculateTax(input) {
    const regime = input.regime || "2026"; // "2026" | "2025" | "2024" | "2028_crypto"
    const items = Array.isArray(input.items) ? input.items : [];
    const ded = input.deductions || {};
    const isCryptoSeparateRegime = regime === "2028_crypto";

    // --- 1. 各収入の集計 ---
    let salaryMainGross = 0;
    let salaryTimeeGross = 0;
    let salaryPartGross = 0;
    let salarySubWithholding = 0;

    let businessRawNet = 0; // 青色控除前（経費差引後）
    let businessBlueRequested = 0;
    let businessRevenue = 0;
    let businessExpense = 0;

    let realEstateNet = 0;
    let realEstateRevenue = 0;
    let realEstateExpense = 0;

    let miscGeneralItems = [];
    let cryptoSpotDomesticNet = 0;
    let cryptoFuturesDomesticNet = 0;
    let cryptoOverseasOrDefiNet = 0;
    let cryptoTotalNet = 0;
    let hasAnyCrypto = false;
    let hasDomesticCrypto = false;
    let hasOverseasCrypto = false;
    let hasCryptoFutures = false;

    let stockWithholdingNet = 0; // 特定口座（源泉あり・申告不要）
    let stockFilingNet = 0;      // 特定口座（源泉なし）／一般口座／申告する株
    let stockNisaProfit = 0;
    let stockLossCarryNotice = false;

    let divWithholding = 0;
    let divSeparate = 0;
    let divGeneral = 0;

    let fxDomesticNet = 0;
    let fxOverseasNet = 0;

    let tempGrossNet = 0; // 一時所得（収入−直接支出）
    let lotteryTaxFree = 0;
    let fleaTaxFreeProfit = 0;

    let retirementGross = 0;
    let retirementDeductionTotal = 0;
    let retirementTaxable = 0;

    let totalGrossRevenue = 0;
    let totalExpenses = 0;
    let totalEconomicProfit = 0; // 経済的純利益（収入−経費、非課税含む）

    const itemSummaries = [];

    for (const item of items) {
      const type = item.type;
      const amount = safeNum(item.amount);
      const expense = Math.max(0, safeNum(item.expense));
      const net = amount - expense;

      if (amount === 0 && expense === 0) continue;

      if (type === "salary_main") {
        salaryMainGross += Math.max(0, amount);
        totalGrossRevenue += Math.max(0, amount);
        totalEconomicProfit += Math.max(0, amount);
        itemSummaries.push({ type, label: "本業給与", amount: Math.max(0, amount), expense: 0, net: Math.max(0, amount), bucket: "給与所得" });
      } else if (type === "salary_timee") {
        const g = Math.max(0, amount);
        salaryTimeeGross += g;
        salarySubWithholding += Math.max(0, safeNum(item.withholding));
        totalGrossRevenue += g;
        totalEconomicProfit += g;
        itemSummaries.push({ type, label: "タイミー等", amount: g, expense: 0, net: g, bucket: "給与所得（合算）" });
      } else if (type === "salary_part") {
        const g = Math.max(0, amount);
        salaryPartGross += g;
        salarySubWithholding += Math.max(0, safeNum(item.withholding));
        totalGrossRevenue += g;
        totalEconomicProfit += g;
        itemSummaries.push({ type, label: "掛け持ちバイト", amount: g, expense: 0, net: g, bucket: "給与所得（合算）" });
      } else if (type === "crypto_futures") {
        hasAnyCrypto = true;
        hasCryptoFutures = true;
        const venue = item.cryptoVenue || "overseas";
        cryptoTotalNet += net;
        totalGrossRevenue += amount;
        totalExpenses += expense;
        totalEconomicProfit += net;
        if (venue === "domestic") {
          hasDomesticCrypto = true;
          cryptoFuturesDomesticNet += net;
          if (!isCryptoSeparateRegime) {
            miscGeneralItems.push({ label: "仮想通貨先物（国内）", net });
          }
          itemSummaries.push({
            type,
            label: "仮想通貨先物（国内登録業者）",
            amount,
            expense,
            net,
            bucket: isCryptoSeparateRegime ? "先物・分離課税20.315%(改正後)" : "雑所得・総合課税"
          });
        } else {
          hasOverseasCrypto = true;
          cryptoOverseasOrDefiNet += net;
          miscGeneralItems.push({ label: "仮想通貨先物（海外/DEX）", net });
          itemSummaries.push({
            type,
            label: "仮想通貨先物（海外取引所/DEX）",
            amount,
            expense,
            net,
            bucket: "雑所得・総合課税"
          });
        }
      } else if (type === "crypto_spot") {
        hasAnyCrypto = true;
        const venue = item.cryptoVenue || "domestic";
        cryptoTotalNet += net;
        totalGrossRevenue += amount;
        totalExpenses += expense;
        totalEconomicProfit += net;
        if (venue === "domestic") {
          hasDomesticCrypto = true;
          cryptoSpotDomesticNet += net;
          if (!isCryptoSeparateRegime) {
            miscGeneralItems.push({ label: "仮想通貨現物（国内）", net });
          }
          itemSummaries.push({
            type,
            label: "仮想通貨現物（国内登録業者）",
            amount,
            expense,
            net,
            bucket: isCryptoSeparateRegime ? "特定暗号資産・分離20.315%(改正後)" : "雑所得・総合課税"
          });
        } else {
          hasOverseasCrypto = true;
          cryptoOverseasOrDefiNet += net;
          miscGeneralItems.push({ label: "仮想通貨現物（海外/DEX）", net });
          itemSummaries.push({
            type,
            label: "仮想通貨現物（海外取引所/DEX）",
            amount,
            expense,
            net,
            bucket: "雑所得・総合課税"
          });
        }
      } else if (type === "crypto_defi") {
        hasAnyCrypto = true;
        hasOverseasCrypto = true;
        cryptoTotalNet += net;
        cryptoOverseasOrDefiNet += net;
        totalGrossRevenue += amount;
        totalExpenses += expense;
        totalEconomicProfit += net;
        miscGeneralItems.push({ label: "ステーキング・DeFi等", net });
        itemSummaries.push({ type, label: "ステーキング・DeFi等", amount, expense, net, bucket: "雑所得・総合課税" });
      } else if (type === "stock_gain") {
        const mode = item.stockAccount || "tokutei_withholding";
        totalGrossRevenue += amount;
        totalEconomicProfit += amount;
        if (mode === "tokutei_withholding") {
          stockWithholdingNet += amount;
          itemSummaries.push({ type, label: "上場株・投信（特定・源泉あり）", amount, expense: 0, net: amount, bucket: "申告不要 20.315%" });
        } else {
          stockFilingNet += amount;
          itemSummaries.push({ type, label: "上場株・投信（確定申告）", amount, expense: 0, net: amount, bucket: "申告分離 20.315%" });
        }
      } else if (type === "stock_nisa") {
        const g = Math.max(0, amount);
        stockNisaProfit += g;
        totalGrossRevenue += g;
        totalEconomicProfit += g;
        itemSummaries.push({ type, label: "NISA運用益", amount: g, expense: 0, net: g, bucket: "非課税 0%" });
      } else if (type === "stock_dividend") {
        const g = Math.max(0, amount);
        const mode = item.dividendMode || "withholding";
        totalGrossRevenue += g;
        totalEconomicProfit += g;
        if (mode === "withholding") {
          divWithholding += g;
          itemSummaries.push({ type, label: "配当金（申告不要）", amount: g, expense: 0, net: g, bucket: "源泉徴収 20.315%" });
        } else if (mode === "separate") {
          divSeparate += g;
          itemSummaries.push({ type, label: "配当金（申告分離）", amount: g, expense: 0, net: g, bucket: "申告分離 20.315%" });
        } else {
          divGeneral += g;
          itemSummaries.push({ type, label: "配当金（総合課税）", amount: g, expense: 0, net: g, bucket: "総合課税（配当控除）" });
        }
      } else if (type === "fx_domestic") {
        fxDomesticNet += net;
        totalGrossRevenue += amount;
        totalExpenses += expense;
        totalEconomicProfit += net;
        itemSummaries.push({ type, label: "国内FX・日経225先物", amount, expense, net, bucket: "先物・申告分離 20.315%" });
      } else if (type === "fx_overseas") {
        fxOverseasNet += net;
        totalGrossRevenue += amount;
        totalExpenses += expense;
        totalEconomicProfit += net;
        miscGeneralItems.push({ label: "海外FX", net });
        itemSummaries.push({ type, label: "海外FX", amount, expense, net, bucket: "雑所得・総合課税" });
      } else if (type === "business_freelance") {
        const rev = Math.max(0, amount);
        businessRevenue += rev;
        businessExpense += expense;
        businessRawNet += rev - expense;
        businessBlueRequested = Math.max(businessBlueRequested, safeNum(item.blueReturn ?? 650000));
        totalGrossRevenue += rev;
        totalExpenses += expense;
        totalEconomicProfit += rev - expense;
        itemSummaries.push({ type, label: "個人事業・フリーランス", amount: rev, expense, net: rev - expense, bucket: "事業所得・総合課税" });
      } else if (type === "side_misc") {
        const rev = Math.max(0, amount);
        totalGrossRevenue += rev;
        totalExpenses += expense;
        totalEconomicProfit += rev - expense;
        miscGeneralItems.push({ label: "副業業務委託等", net: rev - expense });
        itemSummaries.push({ type, label: "副業（雑所得）", amount: rev, expense, net: rev - expense, bucket: "雑所得・総合課税" });
      } else if (type === "flea_market") {
        const rev = Math.max(0, amount);
        const mode = item.fleaMode || "profit";
        totalGrossRevenue += rev;
        totalExpenses += expense;
        totalEconomicProfit += rev - expense;
        if (mode === "personal") {
          fleaTaxFreeProfit += Math.max(0, rev - expense);
          itemSummaries.push({ type, label: "フリマ（不用品処分）", amount: rev, expense, net: rev - expense, bucket: "非課税（生活用動産）" });
        } else {
          miscGeneralItems.push({ label: "フリマ転売・せどり", net: rev - expense });
          itemSummaries.push({ type, label: "フリマ（せどり・営利）", amount: rev, expense, net: rev - expense, bucket: "雑所得・総合課税" });
        }
      } else if (type === "real_estate") {
        const rev = Math.max(0, amount);
        realEstateRevenue += rev;
        realEstateExpense += expense;
        realEstateNet += rev - expense;
        totalGrossRevenue += rev;
        totalExpenses += expense;
        totalEconomicProfit += rev - expense;
        itemSummaries.push({ type, label: "不動産所得", amount: rev, expense, net: rev - expense, bucket: "不動産所得・総合課税" });
      } else if (type === "gambling_temp") {
        const rev = Math.max(0, amount);
        tempGrossNet += Math.max(0, rev - expense);
        totalGrossRevenue += rev;
        totalExpenses += expense;
        totalEconomicProfit += rev - expense;
        itemSummaries.push({ type, label: "競馬・一時収入", amount: rev, expense, net: rev - expense, bucket: "一時所得（50万控除＋1/2）" });
      } else if (type === "lottery_taxfree") {
        const g = Math.max(0, amount);
        lotteryTaxFree += g;
        totalGrossRevenue += g;
        totalEconomicProfit += g;
        itemSummaries.push({ type, label: "宝くじ・toto", amount: g, expense: 0, net: g, bucket: "非課税 0%" });
      } else if (type === "retirement") {
        const g = Math.max(0, amount);
        const years = Math.max(1, Math.floor(safeNum(item.serviceYears || 10)));
        const retDed = years <= 20 ? Math.max(800000, 400000 * years) : 8000000 + 700000 * (years - 20);
        const taxable = floorTo(Math.max(0, (g - retDed) / 2), 1000);
        retirementGross += g;
        retirementDeductionTotal += Math.min(g, retDed);
        retirementTaxable += taxable;
        totalGrossRevenue += g;
        totalEconomicProfit += g;
        itemSummaries.push({ type, label: `退職金（勤続${years}年）`, amount: g, expense: 0, net: g, bucket: "退職所得・分離課税" });
      }
    }

    // --- 2. 各所得区分の所得金額計算＆損益通算 ---
    const totalSalaryGross = salaryMainGross + salaryTimeeGross + salaryPartGross;
    const salaryDeductionIncome = calcSalaryDeduction(totalSalaryGross, regime);
    const salaryDeductionResident = calcSalaryDeduction(totalSalaryGross, regime); // 2026年分(令和9年度住民税)も最低74万円
    const salaryIncome = Math.max(0, totalSalaryGross - salaryDeductionIncome);

    // 青色申告特別控除（控除前事業所得がプラスの範囲内まで適用）
    const blueDeductionApplied = businessRawNet > 0 ? Math.min(businessRawNet, businessBlueRequested) : 0;
    const businessIncome = businessRawNet - blueDeductionApplied;

    // 総合課税の雑所得（雑所得グループ内部でのみ通算、マイナスは0止まり）
    const miscGeneralRawSum = miscGeneralItems.reduce((acc, it) => acc + it.net, 0);
    const miscGeneralIncome = Math.max(0, miscGeneralRawSum);
    const miscGeneralUnusableLoss = miscGeneralRawSum < 0 ? Math.abs(miscGeneralRawSum) : 0;

    // 一時所得（特別控除50万円＋1/2課税）
    const tempAfterSpecial = Math.max(0, tempGrossNet - 500000);
    const tempTaxablePortion = Math.floor(tempAfterSpecial / 2);

    // 総合課税の損益通算（事業所得・不動産所得の赤字は他の総合課税所得と相殺可）
    const generalIncomeBeforeOffset = salaryIncome + businessIncome + realEstateNet + miscGeneralIncome + divGeneral + tempTaxablePortion;
    const generalTotalIncome = Math.max(0, generalIncomeBeforeOffset);

    // 上場株式・申告分離配当の損益通算
    // 特定口座（源泉あり）は原則申告不要だが、もしマイナスを入力したなら損失繰越ヒント用
    if (stockWithholdingNet < 0 || stockFilingNet < 0) {
      stockLossCarryNotice = true;
    }
    const stockWithholdingPositive = Math.max(0, stockWithholdingNet);
    let stockFilingAdjusted = stockFilingNet;
    let divSeparateAdjusted = divSeparate;
    if (stockFilingAdjusted < 0 && divSeparateAdjusted > 0) {
      const offset = Math.min(Math.abs(stockFilingAdjusted), divSeparateAdjusted);
      stockFilingAdjusted += offset;
      divSeparateAdjusted -= offset;
    }
    const separateStockFilingIncome = Math.max(0, stockFilingAdjusted) + Math.max(0, divSeparateAdjusted);

    // 先物取引に係る雑所得等（国内FX・日経225先物 ＋ 2028改正モード時は国内特定暗号資産デリバティブ）
    const futuresRawNet = fxDomesticNet + (isCryptoSeparateRegime ? cryptoFuturesDomesticNet : 0);
    const separateFuturesIncome = Math.max(0, futuresRawNet);
    const futuresLossCarryNotice = futuresRawNet < 0;

    // 2028改正モード時の国内特定暗号資産（現物）独立分離枠
    const separateCryptoSpotIncome = isCryptoSeparateRegime ? Math.max(0, cryptoSpotDomesticNet) : 0;
    const cryptoSpotLossCarryNotice = isCryptoSeparateRegime && cryptoSpotDomesticNet < 0;

    // 合計所得金額（基礎控除・扶養・住民税非課税の判定ベース）
    // ※特定口座（源泉徴収あり・申告不要）の株・配当は合計所得金額に含めない！
    const totalIncomeForBasicCheck =
      generalTotalIncome +
      separateStockFilingIncome +
      separateFuturesIncome +
      separateCryptoSpotIncome +
      retirementTaxable;

    // --- 3. 所得控除の計算 ---
    const basicDedIncome = calcBasicDeductionIncome(totalIncomeForBasicCheck, regime);
    const basicDedResident = calcBasicDeductionResident(totalIncomeForBasicCheck);

    // 社会保険料控除
    const salaryForShakai = salaryMainGross > 0 ? salaryMainGross : salaryPartGross;
    const nonSalaryIncomeForNhi = generalTotalIncome - salaryIncome + separateStockFilingIncome + separateFuturesIncome + separateCryptoSpotIncome;
    const socialInsurance = estimateSocialInsurance(
      ded.socialMode || "auto_employee",
      ded.socialManual || 0,
      salaryForShakai,
      Math.max(0, nonSalaryIncomeForNhi + salaryIncome)
    );

    // 配偶者・扶養控除
    const spouseIncomeDed = ded.hasSpouse ? (totalIncomeForBasicCheck <= 9000000 ? 380000 : totalIncomeForBasicCheck <= 9500000 ? 260000 : totalIncomeForBasicCheck <= 10000000 ? 130000 : 0) : 0;
    const spouseResidentDed = ded.hasSpouse ? (totalIncomeForBasicCheck <= 9000000 ? 330000 : totalIncomeForBasicCheck <= 9500000 ? 220000 : totalIncomeForBasicCheck <= 10000000 ? 110000 : 0) : 0;

    const depGeneral = Math.max(0, Math.floor(safeNum(ded.dependentsGeneral || 0)));
    const depSpecific = Math.max(0, Math.floor(safeNum(ded.dependentsSpecific || 0)));
    const depElderly = Math.max(0, Math.floor(safeNum(ded.dependentsElderly || 0)));
    const dependentsIncomeDed = depGeneral * 380000 + depSpecific * 630000 + depElderly * 480000;
    const dependentsResidentDed = depGeneral * 330000 + depSpecific * 450000 + depElderly * 380000;
    const totalDependentsCount = (ded.hasSpouse ? 1 : 0) + depGeneral + depSpecific + depElderly;

    const idecoDed = Math.max(0, Math.floor(safeNum(ded.ideco || 0)));
    const lifeInsIncomeDed = Math.min(120000, Math.max(0, Math.floor(safeNum(ded.lifeInsurance || 0))));
    const lifeInsResidentDed = Math.min(70000, Math.floor(lifeInsIncomeDed * 0.7));
    const medicalDed = Math.max(0, Math.floor(safeNum(ded.medical || 0)));
    const otherDed = Math.max(0, Math.floor(safeNum(ded.otherDeduction || 0)));

    // ふるさと納税（寄付金控除）
    const furusatoAmount = Math.max(0, Math.floor(safeNum(ded.furusato || 0)));
    const furusatoIncomeDed = furusatoAmount > 2000
      ? Math.max(0, Math.min(furusatoAmount, Math.floor(totalIncomeForBasicCheck * 0.40)) - 2000)
      : 0;

    const totalIncomeDeductions =
      basicDedIncome +
      socialInsurance +
      spouseIncomeDed +
      dependentsIncomeDed +
      idecoDed +
      lifeInsIncomeDed +
      medicalDed +
      otherDed +
      furusatoIncomeDed;

    const totalResidentDeductions =
      basicDedResident +
      socialInsurance +
      spouseResidentDed +
      dependentsResidentDed +
      idecoDed +
      lifeInsResidentDed +
      medicalDed +
      otherDed;

    // --- 4. 課税所得の算出（所得控除の余剰は申告分離課税にも適用！） ---
    const taxableGeneralIncomeRaw = Math.max(0, generalTotalIncome - totalIncomeDeductions);
    let excessIncomeDed = Math.max(0, totalIncomeDeductions - generalTotalIncome);

    // 申告分離課税枠から控除余剰を順に差し引く
    const separateFilingTotal = separateStockFilingIncome + separateFuturesIncome + separateCryptoSpotIncome;
    const separateFilingTaxableIncome = floorTo(Math.max(0, separateFilingTotal - excessIncomeDed), 1000);

    const taxableGeneralResidentRaw = Math.max(0, generalTotalIncome - totalResidentDeductions);
    const excessResidentDed = Math.max(0, totalResidentDeductions - generalTotalIncome);
    const separateFilingTaxableResident = floorTo(Math.max(0, separateFilingTotal - excessResidentDed), 1000);

    // --- 5. 所得税＋復興特別所得税の計算 ---
    const progResult = calcProgressiveIncomeTax(taxableGeneralIncomeRaw);

    // 配当控除（総合課税配当がある場合）
    let dividendCreditIncome = 0;
    let dividendCreditResident = 0;
    if (divGeneral > 0 && progResult.taxable > 0) {
      const divOver10M = Math.max(0, Math.min(divGeneral, progResult.taxable - 10000000));
      const divUnder10M = Math.max(0, divGeneral - divOver10M);
      dividendCreditIncome = Math.floor(divUnder10M * 0.10 + divOver10M * 0.05);
      dividendCreditResident = Math.floor(divUnder10M * 0.028 + divOver10M * 0.014);
    }

    const generalIncomeTaxBase = Math.max(0, progResult.tax - dividendCreditIncome);
    const separateFilingIncomeTaxBase = Math.floor(separateFilingTaxableIncome * SEPARATE_INCOME_RATE);

    // 退職所得の所得税（分離課税・速算表）
    const retirementProg = calcProgressiveIncomeTax(retirementTaxable);
    const retirementIncomeTaxBase = retirementProg.tax;

    // 申告分の基準所得税額 ＋ 復興特別所得税（2.1%）
    const filingBaseIncomeTax = generalIncomeTaxBase + separateFilingIncomeTaxBase + retirementIncomeTaxBase;
    const filingReconstructionTax = Math.floor((filingBaseIncomeTax * 21) / 1000);
    const filingIncomeTaxTotal = filingBaseIncomeTax + filingReconstructionTax;

    // 源泉徴収あり（特定口座株・申告不要配当）の所得税＋復興税（15.315%）と住民税（5%）
    const withholdingSeparateGross = stockWithholdingPositive + divWithholding;
    const withholdingSeparateIncomeTax = Math.floor((withholdingSeparateGross * 15315) / 100000);
    const withholdingSeparateResidentTax = Math.floor((withholdingSeparateGross * 5) / 100);

    const totalIncomeTaxAll = filingIncomeTaxTotal + withholdingSeparateIncomeTax;
    const totalReconstructionTaxAll =
      filingReconstructionTax + Math.floor((withholdingSeparateGross * 315) / 100000);

    // --- 6. 住民税の計算 ---
    // 非課税ライン目安（東京23区等1級地基準：単身45万円、扶養あり 35万×(1+扶養)+31万）
    const residentExemptThreshold = totalDependentsCount === 0
      ? 450000
      : 350000 * (1 + totalDependentsCount) + 310000;
    const isResidentExempt = totalIncomeForBasicCheck <= residentExemptThreshold;

    let residentTaxGeneral = 0;
    let residentTaxSeparateFiling = 0;
    let residentTaxPerCapita = 0;
    let furusatoResidentCredit = 0;

    if (!isResidentExempt && totalIncomeForBasicCheck > 0) {
      const taxableGenRes = floorTo(taxableGeneralResidentRaw, 1000);
      const rawGenResTax = Math.floor(taxableGenRes * 0.10);
      const rawSepResTax = Math.floor(separateFilingTaxableResident * SEPARATE_RESIDENT_RATE);
      const adjustmentCredit = taxableGenRes > 0 ? 2500 : 0; // 調整控除目安
      const resIncomePortionBeforeFurusato = Math.max(0, rawGenResTax + rawSepResTax - dividendCreditResident - adjustmentCredit);

      // ふるさと納税の住民税控除（基本控除10%＋特例控除）
      if (furusatoAmount > 2000 && resIncomePortionBeforeFurusato > 0) {
        const marginalForFurusato = progResult.marginalRate > 0 ? progResult.marginalRate : 0.05;
        const basicCredit = Math.floor((furusatoAmount - 2000) * 0.10);
        const specialMax = Math.floor(resIncomePortionBeforeFurusato * 0.20);
        const specialRaw = Math.floor((furusatoAmount - 2000) * Math.max(0, 0.90 - marginalForFurusato * (1 + RECONSTRUCTION_RATE)));
        furusatoResidentCredit = Math.min(resIncomePortionBeforeFurusato, basicCredit + Math.min(specialRaw, specialMax));
      }

      const netResIncomePortion = Math.max(0, resIncomePortionBeforeFurusato - furusatoResidentCredit);
      // 均等割（都道府県民税1,000円＋市区町村民税3,000円＋森林環境税1,000円＝標準5,000円）
      residentTaxPerCapita = 5000;
      // 分離・総合按分表示用
      residentTaxGeneral = Math.max(0, rawGenResTax - dividendCreditResident - adjustmentCredit - furusatoResidentCredit);
      residentTaxSeparateFiling = rawSepResTax;
      if (residentTaxGeneral < 0) {
        residentTaxSeparateFiling = Math.max(0, residentTaxSeparateFiling + residentTaxGeneral);
        residentTaxGeneral = 0;
      }
      // 整合性確保
      if (residentTaxGeneral + residentTaxSeparateFiling !== netResIncomePortion) {
        residentTaxGeneral = Math.max(0, netResIncomePortion - residentTaxSeparateFiling);
      }
    }

    // 退職所得の住民税（一律10%分離）
    const residentTaxRetirement = Math.floor(retirementTaxable * 0.10);

    const totalResidentTaxAll =
      residentTaxGeneral +
      residentTaxSeparateFiling +
      residentTaxPerCapita +
      residentTaxRetirement +
      withholdingSeparateResidentTax;

    // ふるさと納税上限目安（自己負担2,000円で収まる目安額）
    let furusatoLimitEstimate = 0;
    if (!isResidentExempt && totalIncomeForBasicCheck > 0) {
      const taxableGenRes = floorTo(taxableGeneralResidentRaw, 1000);
      const resIncomeBase = Math.max(
        0,
        Math.floor(taxableGenRes * 0.10) + Math.floor(separateFilingTaxableResident * SEPARATE_RESIDENT_RATE) - dividendCreditResident - (taxableGenRes > 0 ? 2500 : 0)
      );
      if (resIncomeBase > 0) {
        const mRate = progResult.marginalRate > 0 ? progResult.marginalRate : 0.05;
        const denom = Math.max(0.40, 0.90 - mRate * (1 + RECONSTRUCTION_RATE));
        furusatoLimitEstimate = floorTo((resIncomeBase * 0.20) / denom + 2000, 1000);
      }
    }

    // --- 7. 個人事業税の計算（青色申告特別控除は足し戻し、事業主控除290万円） ---
    const businessTaxRate = ded.businessTaxRate !== undefined ? safeNum(ded.businessTaxRate) : 0.05;
    // 事業所得（青色控除前）から290万円控除
    const businessTaxBase = Math.max(0, businessRawNet - 2900000);
    const personalBusinessTax = businessRawNet > 2900000 && businessTaxRate > 0
      ? floorTo(businessTaxBase * businessTaxRate, 100)
      : 0;

    // --- 8. 合計税額・実効税率・手取り ---
    const totalTax = totalIncomeTaxAll + totalResidentTaxAll + personalBusinessTax;
    const includeSocialInTakeHome = ded.includeSocialInTakeHome !== false;
    const totalBurden = totalTax + (includeSocialInTakeHome ? socialInsurance : 0);
    const takeHome = totalEconomicProfit - totalBurden;
    const takeHomeTaxOnly = totalEconomicProfit - totalTax;

    const effectiveTaxRate = totalEconomicProfit > 0 ? totalTax / totalEconomicProfit : 0;
    const effectiveTotalBurdenRate = totalEconomicProfit > 0 ? totalBurden / totalEconomicProfit : 0;

    // NISA節税メリット
    const nisaTaxSaved = Math.floor((stockNisaProfit * 20315) / 100000);

    // 申告時精算目安（源泉徴収済みを引いた残額：簡易表示）
    const alreadyWithheldSeparate = withholdingSeparateIncomeTax + withholdingSeparateResidentTax;
    const additionalAfterSubWithholding = Math.max(0, totalIncomeTaxAll - withholdingSeparateIncomeTax - salarySubWithholding);

    // --- 9. 確定申告・住民税申告の必要度判定＆実践アドバイス ---
    const diagnostics = buildDiagnostics({
      regime,
      isCryptoSeparateRegime,
      salaryMainGross,
      salaryTimeeGross,
      salaryPartGross,
      totalSalaryGross,
      salarySubWithholding,
      businessRawNet,
      businessIncome,
      blueDeductionApplied,
      realEstateNet,
      miscGeneralIncome,
      miscGeneralUnusableLoss,
      hasAnyCrypto,
      hasDomesticCrypto,
      hasOverseasCrypto,
      hasCryptoFutures,
      cryptoTotalNet,
      stockWithholdingPositive,
      stockFilingNet,
      stockNisaProfit,
      nisaTaxSaved,
      stockLossCarryNotice,
      fxDomesticNet,
      fxOverseasNet,
      futuresLossCarryNotice,
      cryptoSpotLossCarryNotice,
      tempGrossNet,
      tempTaxablePortion,
      lotteryTaxFree,
      fleaTaxFreeProfit,
      personalBusinessTax,
      basicDedIncome,
      totalIncomeForBasicCheck,
      progResult,
      totalResidentTaxAll,
      isResidentExempt,
      furusatoLimitEstimate
    });

    return {
      regime,
      summary: {
        totalGrossRevenue,
        totalExpenses,
        totalEconomicProfit,
        totalTax,
        totalIncomeTax: totalIncomeTaxAll,
        incomeTaxBase: filingBaseIncomeTax + Math.floor(withholdingSeparateGross * SEPARATE_INCOME_RATE),
        reconstructionTax: totalReconstructionTaxAll,
        totalResidentTax: totalResidentTaxAll,
        residentTaxPerCapita,
        personalBusinessTax,
        socialInsurance,
        includeSocialInTakeHome,
        totalBurden,
        takeHome,
        takeHomeTaxOnly,
        effectiveTaxRate,
        effectiveTotalBurdenRate,
        marginalIncomeTaxRate: progResult.marginalRate,
        marginalCombinedRate: progResult.marginalRate > 0 ? progResult.marginalRate * (1 + RECONSTRUCTION_RATE) + 0.10 : 0,
        alreadyWithheldSeparate,
        salarySubWithholding,
        additionalAfterSubWithholding,
        nisaTaxSaved,
        furusatoLimitEstimate
      },
      incomeBreakdown: {
        totalSalaryGross,
        salaryMainGross,
        salaryTimeeGross,
        salaryPartGross,
        salaryDeductionIncome,
        salaryDeductionResident,
        salaryIncome,
        businessRevenue,
        businessExpense,
        businessRawNet,
        blueDeductionApplied,
        businessIncome,
        realEstateRevenue,
        realEstateExpense,
        realEstateNet,
        miscGeneralRawSum,
        miscGeneralIncome,
        miscGeneralUnusableLoss,
        divGeneral,
        divSeparate,
        divWithholding,
        tempGrossNet,
        tempAfterSpecial,
        tempTaxablePortion,
        generalTotalIncome,
        stockWithholdingPositive,
        separateStockFilingIncome,
        separateFuturesIncome,
        separateCryptoSpotIncome,
        stockNisaProfit,
        lotteryTaxFree,
        fleaTaxFreeProfit,
        retirementGross,
        retirementDeductionTotal,
        retirementTaxable,
        totalIncomeForBasicCheck
      },
      deductionBreakdown: {
        basicDedIncome,
        basicDedResident,
        socialInsurance,
        spouseIncomeDed,
        spouseResidentDed,
        dependentsIncomeDed,
        dependentsResidentDed,
        idecoDed,
        lifeInsIncomeDed,
        medicalDed,
        otherDed,
        furusatoAmount,
        furusatoIncomeDed,
        furusatoResidentCredit,
        totalIncomeDeductions,
        totalResidentDeductions
      },
      taxableBreakdown: {
        taxableGeneralIncome: progResult.taxable,
        taxableGeneralResident: isResidentExempt ? 0 : floorTo(taxableGeneralResidentRaw, 1000),
        separateFilingTaxableIncome,
        separateFilingTaxableResident,
        withholdingSeparateGross,
        retirementTaxable,
        businessTaxBase
      },
      progressive: progResult,
      flags: {
        hasAnyCrypto,
        hasDomesticCrypto,
        hasOverseasCrypto,
        hasCryptoFutures,
        isResidentExempt
      },
      itemSummaries,
      diagnostics
    };
  }

  /**
   * 確定申告判定＆ケース別アドバイス生成
   */
  function buildDiagnostics(ctx) {
    const alerts = [];

    // 1. 確定申告・住民税申告の必要判定
    const hasMainSalary = ctx.salaryMainGross > 0;
    const sideSalaryGross = ctx.salaryTimeeGross + ctx.salaryPartGross;
    const sideNonSalaryIncome =
      ctx.miscGeneralIncome +
      ctx.businessIncome +
      Math.max(0, ctx.realEstateNet) +
      ctx.tempTaxablePortion +
      Math.max(0, ctx.fxDomesticNet) +
      Math.max(0, ctx.stockFilingNet);
    const sideTotalFor20ManRule = sideSalaryGross + sideNonSalaryIncome;

    if (ctx.totalIncomeForBasicCheck === 0 && ctx.stockWithholdingPositive === 0 && ctx.lotteryTaxFree === 0 && ctx.stockNisaProfit === 0) {
      alerts.push({
        level: "info",
        badge: "入力ガイド",
        title: "収入を追加すると自動で確定申告判定と税額内訳が表示されます",
        detail: "上のプリセットから選ぶか、「＋ 収入を追加」ボタンで給与・タイミー・仮想通貨・株などを自由に組み合わせてみてください。"
      });
      return alerts;
    }

    if (hasMainSalary) {
      if (ctx.totalSalaryGross > 20000000) {
        alerts.push({
          level: "danger",
          badge: "確定申告 必須",
          title: "給与収入が2,000万円超のため確定申告が必要です",
          detail: "年末調整の対象外となるため、ご自身で確定申告を行う必要があります。"
        });
      } else if (sideTotalFor20ManRule > 200000) {
        alerts.push({
          level: "danger",
          badge: "確定申告 必須",
          title: `本業以外の副収入（計 ${formatMan(sideTotalFor20ManRule)}）が20万円超のため確定申告が必要です`,
          detail: ctx.salaryTimeeGross > 0
            ? "タイミー等の副業給与や雑所得・FX等の合計が年20万円を超えています。本業の源泉徴収票とタイミーアプリ内の源泉徴収票を集めて確定申告しましょう。"
            : "本業の年末調整だけでは清算されない所得が20万円を超えているため、翌年2月16日〜3月15日に確定申告が必要です。"
        });
      } else if (sideTotalFor20ManRule > 0) {
        alerts.push({
          level: "warn",
          badge: "住民税申告に注意",
          title: `副収入は20万円以下（${formatMan(sideTotalFor20ManRule)}）ですが「住民税の申告」は原則必要です`,
          detail: "本業で年末調整を受けている場合、所得税の確定申告は原則不要ですが、住民税には20万円ルールがありません。お住まいの市区町村へ住民税申告を行いましょう（※医療費控除やふるさと納税で確定申告をする場合は20万円以下でもすべて含めて申告が必要です）。"
        });
      } else if (ctx.stockWithholdingPositive > 0) {
        alerts.push({
          level: "safe",
          badge: "原則 申告不要",
          title: "特定口座（源泉徴収あり）＆本業年末調整で原則確定申告は不要です",
          detail: "株式の税金（20.315%）は証券口座内で自動的に納税完結しています。"
        });
      } else {
        alerts.push({
          level: "safe",
          badge: "年末調整で完結",
          title: "本業給与のみのため勤務先の年末調整で完結します",
          detail: "医療費控除・初年度の住宅ローン控除・6自治体以上のふるさと納税などがある場合は確定申告で還付を受けられます。"
        });
      }
    } else {
      // 本業給与なし（フリーランス・専業トレーダー・学生バイト等）
      const needsFiling = ctx.progResult.tax > 0 || ctx.separateFilingTaxableIncome > 0 || ctx.businessRawNet !== 0 || ctx.salaryTimeeGross > 0 || ctx.salaryPartGross > 0;
      if (ctx.progResult.tax === 0 && ctx.separateFilingTaxableIncome === 0 && ctx.totalIncomeForBasicCheck <= ctx.basicDedIncome) {
        alerts.push({
          level: ctx.salarySubWithholding > 0 ? "info" : "safe",
          badge: ctx.salarySubWithholding > 0 ? "還付申告がお得" : "所得税 0円",
          title: ctx.salarySubWithholding > 0
            ? `所得税は0円です！天引きされた源泉所得税（${formatYen(ctx.salarySubWithholding)}）が確定申告で還付されます`
            : "合計所得が基礎控除等の範囲内のため所得税は0円です",
          detail: !ctx.isResidentExempt
            ? `ただし住民税の基礎控除は43万円据え置きのため、住民税（年約${formatYen(ctx.totalResidentTaxAll)}）が発生します。市区町村への申告を確認してください。`
            : "所得税・住民税ともに非課税水準です。"
        });
      } else if (needsFiling) {
        alerts.push({
          level: "danger",
          badge: "確定申告 必須",
          title: "本業の年末調整がないため確定申告が必要です",
          detail: "事業所得・仮想通貨・FX・複数バイト等の所得をまとめて翌年3月15日までに申告・納税しましょう。"
        });
      }
    }

    // 2. 仮想通貨先物・暗号資産の特別アドバイス
    if (ctx.hasAnyCrypto) {
      if (ctx.isCryptoSeparateRegime) {
        alerts.push({
          level: "info",
          badge: "2028年改正シミュ適用中",
          title: "国内登録業者の特定暗号資産に「分離課税 20.315%」を適用して試算中",
          detail: ctx.hasOverseasCrypto
            ? "海外取引所・DEX・ステーキング報酬は改正後も分離課税の対象外（総合課税のまま）として計算しています。"
            : "令和8年度税制改正（2028年1月開始見込み）では、国内登録業者の特定暗号資産現物とデリバティブが20.315%分離課税＋3年繰越控除になります（※現物とデリバティブ間の損益通算は不可）。"
        });
      } else {
        alerts.push({
          level: ctx.progResult.marginalRate >= 0.33 ? "danger" : "warn",
          badge: "仮想通貨・総合課税",
          title: ctx.hasCryptoFutures
            ? "仮想通貨の先物取引は「国内FX（20.315%）」ではなく雑所得・総合課税です"
            : "2026年現行では仮想通貨は雑所得・総合課税（累進課税）です",
          detail: `現在の総合課税の限界税率は所得税${Math.round(ctx.progResult.marginalRate * 100)}%＋住民税10%（計約${Math.round((ctx.progResult.marginalRate * 1.021 + 0.1) * 100)}%）。株や国内FXとは損益通算できず損失繰越も不可です。上の税制モードを「2028年見込み分離課税」に切り替えると改正後の劇的な税額差を比較できます。`
        });
      }
    }

    // 3. タイミー特有のアドバイス
    if (ctx.salaryTimeeGross > 0) {
      alerts.push({
        level: "info",
        badge: "タイミー（給与所得）",
        title: "タイミー収入は経費を引けない「給与所得」として本業給与と合算計算しています",
        detail: ctx.totalSalaryGross <= 1780000 && ctx.regime === "2026"
          ? "給与収入合計が178万円以下のため、令和8年（2026年）改正により所得税は0円になります（基礎控除104万＋給与所得控除74万）。ただし住民税は基礎控除43万円のため約119万円超で発生します。"
          : "タイミーは勤務先ごとに源泉徴収票が発行されます（アプリ内で確認可能）。日額1万円以上（丙欄）や継続勤務（乙欄）で源泉徴収された分は確定申告で精算されます。"
      });
    }

    // 4. 2026年「178万円の壁」と住民税のズレ
    if (ctx.regime === "2026" && ctx.totalSalaryGross > 1190000 && ctx.totalSalaryGross <= 1780000 && ctx.progResult.tax === 0 && !ctx.isResidentExempt) {
      alerts.push({
        level: "warn",
        badge: "178万円の壁の注意点",
        title: "所得税は0円ですが「住民税」は発生します",
        detail: "2026年改正で所得税の基礎控除は104万円に増えましたが、個人住民税の基礎控除は43万円のまま据え置きです。また勤務先規模により「106万円・130万円の社会保険の壁」は別基準で判定されます。"
      });
    }

    // 5. NISA節税メリット
    if (ctx.stockNisaProfit > 0) {
      alerts.push({
        level: "safe",
        badge: "NISA非課税メリット",
        title: `NISA口座により約 ${formatYen(ctx.nisaTaxSaved)} の税金が免除されています`,
        detail: `もし課税口座（20.315%）で ${formatMan(ctx.stockNisaProfit)} の利益を出していた場合と比べて、手取りがそのまま増えています。`
      });
    }

    // 6. 損失の扱い・損益通算ヒント
    if (ctx.miscGeneralUnusableLoss > 0) {
      alerts.push({
        level: "warn",
        badge: "雑所得の赤字注意",
        title: `総合雑所得の純損失（${formatYen(ctx.miscGeneralUnusableLoss)}）は給与・株・翌年へ相殺できません`,
        detail: "仮想通貨や海外FXの年間純損失は他の所得区分と通算できず、翌年繰越も不可です（同一年内の他の総合雑所得とだけ相殺可能）。"
      });
    }

    if (ctx.stockLossCarryNotice || ctx.futuresLossCarryNotice || ctx.cryptoSpotLossCarryNotice) {
      alerts.push({
        level: "info",
        badge: "損失の3年繰越控除",
        title: "株・国内FX等の損失は「確定申告」で翌年以降3年間繰り越せます",
        detail: "今年マイナスでも確定申告書（繰越控除用）を出しておくことで、来年以降の同じ区分の利益から差し引いて節税できます。"
      });
    }

    // 7. 個人事業税
    if (ctx.personalBusinessTax > 0) {
      alerts.push({
        level: "info",
        badge: "個人事業税",
        title: `事業所得（青色控除前）が290万円超のため個人事業税（${formatYen(ctx.personalBusinessTax)}）を計上しています`,
        detail: "個人事業税は青色申告特別控除を差し引く前の所得から290万円を引いて計算します。なお、支払った個人事業税は翌年の必要経費に算入できます。"
      });
    }

    // 8. 一時所得（競馬等）
    if (ctx.tempGrossNet > 0) {
      alerts.push({
        level: "info",
        badge: "一時所得（競馬等）",
        title: ctx.tempGrossNet <= 500000
          ? "一時所得の年間利益が50万円以下のため課税対象は0円です"
          : `特別控除50万円＋1/2課税により、課税対象は ${formatYen(ctx.tempTaxablePortion)} に圧縮されています`,
        detail: "公営ギャンブルで経費にできるのは原則「的中した馬券・舟券等の購入費のみ」で、ハズレ券の購入費は差し引けない点にご注意ください。"
      });
    }

    return alerts;
  }

  /**
   * 「もし別の課税方式・税制だったら？」比較シミュレーション
   */
  function buildComparisons(input, currentResult) {
    const econProfit = currentResult.summary.totalEconomicProfit;
    if (econProfit <= 0) return [];

    const list = [
      {
        id: "current",
        label: input.regime === "2028_crypto" ? "現在の構成（2028暗号資産分離）" : "現在の収入構成",
        tax: currentResult.summary.totalTax,
        takeHomeTaxOnly: currentResult.summary.takeHomeTaxOnly,
        effectiveRate: currentResult.summary.effectiveTaxRate,
        isCurrent: true,
        note: "入力された収入・控除そのままの計算結果"
      }
    ];

    // 仮想通貨がある場合：2028年改正（国内特定暗号資産分離課税）との比較
    if (currentResult.flags.hasAnyCrypto) {
      const altRegime = input.regime === "2028_crypto" ? "2026" : "2028_crypto";
      // もし海外取引所のみの場合も「仮に国内登録業者へ移して2028分離課税になった場合」も参考表示！
      const altItems = (input.items || []).map((it) => {
        if (altRegime === "2028_crypto" && (it.type === "crypto_spot" || it.type === "crypto_futures")) {
          return { ...it, cryptoVenue: "domestic" };
        }
        return { ...it };
      });
      const altRes = calculateTax({ ...input, regime: altRegime, items: altItems });
      list.push({
        id: "crypto_reform",
        label: altRegime === "2028_crypto" ? "国内特定暗号資産・分離20.315%化後（2028見込）" : "2026年現行（すべて総合課税）",
        tax: altRes.summary.totalTax,
        takeHomeTaxOnly: altRes.summary.takeHomeTaxOnly,
        effectiveRate: altRes.summary.effectiveTaxRate,
        isCurrent: false,
        note: altRegime === "2028_crypto"
          ? "現物・先物を国内登録業者の特定暗号資産として20.315%分離課税にした場合の比較"
          : "現行の雑所得・総合課税ルールで計算した場合"
      });
    }

    // 同じ純利益をすべて上場株（20.315%特定口座）で得た場合
    const stockTax = Math.floor((econProfit * 20315) / 100000);
    list.push({
      id: "all_stock",
      label: "同額の利益をすべて上場株（20.315%）で得た場合",
      tax: stockTax,
      takeHomeTaxOnly: econProfit - stockTax,
      effectiveRate: stockTax / econProfit,
      isCurrent: false,
      note: "特定口座（源泉徴収あり）一律20.315%の目安"
    });

    // 同じ純利益をすべて会社員給与1本で得た場合
    const salaryOnlyRes = calculateTax({
      regime: input.regime === "2028_crypto" ? "2026" : (input.regime || "2026"),
      items: [{ type: "salary_main", amount: econProfit, expense: 0 }],
      deductions: {
        ...input.deductions,
        socialMode: "auto_employee"
      }
    });
    list.push({
      id: "all_salary",
      label: "同額をすべて会社員給与1本で稼いだ場合（税のみ比較）",
      tax: salaryOnlyRes.summary.totalTax,
      takeHomeTaxOnly: econProfit - salaryOnlyRes.summary.totalTax,
      effectiveRate: salaryOnlyRes.summary.effectiveTaxRate,
      isCurrent: false,
      note: `給与所得控除＋社会保険料控除（約${formatMan(salaryOnlyRes.summary.socialInsurance)}）が効くため所得税・住民税は軽くなります`
    });

    return list;
  }

  function formatYen(n) {
    return `${Math.round(safeNum(n)).toLocaleString("ja-JP")}円`;
  }

  function formatMan(n) {
    const val = safeNum(n);
    const man = val / 10000;
    if (Math.abs(man) >= 10000) {
      return `${(man / 10000).toFixed(2).replace(/\.?0+$/, "")}億円`;
    }
    if (Math.abs(man) >= 1) {
      return `${(Math.round(man * 10) / 10).toLocaleString("ja-JP")}万円`;
    }
    return formatYen(val);
  }

  const API = {
    INCOME_TAX_BRACKETS,
    RECONSTRUCTION_RATE,
    SEPARATE_TOTAL_RATE,
    calcSalaryDeduction,
    calcBasicDeductionIncome,
    calcBasicDeductionResident,
    calcProgressiveIncomeTax,
    estimateSocialInsurance,
    calculateTax,
    buildComparisons,
    formatYen,
    formatMan
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  } else {
    global.TaxEngine = API;
  }
})(typeof window !== "undefined" ? window : globalThis);
