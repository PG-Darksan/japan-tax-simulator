/* ==========================================================================
   日本の税金シミュレーター — 収入タイプ定義・プリセット・ケース別税制ガイド
   2026年（令和8年）最新税制（基礎控除最大104万円・給与所得控除74万円等）準拠
   ========================================================================== */

(function (global) {
  "use strict";

  const INCOME_CATEGORIES = [
    { id: "salary", label: "給与・タイミー・バイト", short: "給与・バイト" },
    { id: "crypto", label: "仮想通貨（現物・先物・DeFi）", short: "仮想通貨" },
    { id: "invest", label: "株・NISA・配当・FX・先物", short: "株・FX・投資" },
    { id: "business", label: "フリーランス・副業・フリマ・不動産", short: "事業・副業" },
    { id: "other", label: "競馬・宝くじ・退職金など", short: "一時・その他" }
  ];

  const INCOME_TYPES = {
    salary_main: {
      id: "salary_main",
      category: "salary",
      name: "本業の給与（会社員・パート）",
      shortName: "本業給与",
      taxTag: "給与所得・総合課税",
      taxBadgeTone: "indigo",
      description: "勤務先から受け取る額面の年収（賞与込み・社会保険料天引き前）。複数の給与がある場合は全額合算して給与所得控除を計算します。",
      amountLabel: "年間額面給与（賞与込み）",
      hasExpense: false,
      allowNegative: false,
      defaultAmount: 5000000,
      quickSteps: [500000, 1000000, 2000000],
      tip: "令和8年（2026年）分より給与所得控除の最低保障額が74万円・基礎控除が最大104万円（合計178万円の壁）へ引き上げられました。"
    },
    salary_timee: {
      id: "salary_timee",
      category: "salary",
      name: "タイミー・スキマバイト（単発バイト）",
      shortName: "タイミー等",
      taxTag: "給与所得・合算対象",
      taxBadgeTone: "indigo",
      description: "タイミー・シェアフル・メルカリハロ等のスポットワーク収入。雑所得ではなく「給与所得」扱いとなり、本業給与と合算されます。",
      amountLabel: "年間収入（交通費除く）",
      hasExpense: false,
      allowNegative: false,
      hasWithholding: true,
      withholdingLabel: "天引きされた源泉所得税（任意）",
      defaultAmount: 350000,
      quickSteps: [50000, 100000, 300000],
      tip: "本業で年末調整を受ける場合、タイミー等の副業給与が年20万円超で確定申告が必要。20万円以下でも原則「住民税の申告」が必要です。日額1万円以上や乙欄適用で天引きされた所得税は確定申告で還付されることがあります。"
    },
    salary_part: {
      id: "salary_part",
      category: "salary",
      name: "掛け持ちアルバイト・サブ給与",
      shortName: "サブ給与",
      taxTag: "給与所得・合算対象",
      taxBadgeTone: "indigo",
      description: "2社目以降のアルバイト・パート・役員報酬など。年末調整をしていない給与は本業と合算して所得税を再計算します。",
      amountLabel: "年間額面給与",
      hasExpense: false,
      allowNegative: false,
      hasWithholding: true,
      withholdingLabel: "天引きされた源泉所得税（任意）",
      defaultAmount: 600000,
      quickSteps: [100000, 300000, 500000],
      tip: "2箇所以上から給与を受けている場合、合算して1つの給与所得控除を適用します。乙欄で高めに入金時に引かれていた場合、確定申告で還付になるケースが多くあります。"
    },
    crypto_futures: {
      id: "crypto_futures",
      category: "crypto",
      name: "仮想通貨の先物・レバレッジ取引",
      shortName: "仮想通貨先物",
      taxTag: "雑所得・総合課税（最大55%）",
      taxBadgeTone: "vermilion",
      description: "暗号資産の無期限先物・レバレッジ・証拠金取引（Bybit / Hyperliquid / Bitget / 国内暗号資産FX等）の実現損益。",
      amountLabel: "年間実現損益（損失はマイナス可）",
      hasExpense: true,
      expenseLabel: "経費（計算ツール代・通信費等）",
      allowNegative: true,
      hasCryptoVenue: true,
      defaultCryptoVenue: "overseas",
      defaultAmount: 5000000,
      quickSteps: [500000, 1000000, 5000000],
      tip: "2026年現行では「国内FXや日経225先物」と異なり、仮想通貨先物は申告分離課税（20.315%）の対象外＝総合課税の雑所得です。給与等と合算され最大約55%課税されます。令和8年度改正で国内登録業者の特定暗号資産デリバティブは2028年見込みで分離課税化が決まりましたが、海外取引所・DEXは引き続き総合課税です。"
    },
    crypto_spot: {
      id: "crypto_spot",
      category: "crypto",
      name: "仮想通貨の現物売買（BTC・ETH・アルト等）",
      shortName: "仮想通貨現物",
      taxTag: "雑所得・総合課税（最大55%）",
      taxBadgeTone: "vermilion",
      description: "仮想通貨の日本円換金、他の仮想通貨への交換、仮想通貨決済で確定した実現損益（含み益は課税対象外）。",
      amountLabel: "年間実現損益（損失はマイナス可）",
      hasExpense: true,
      expenseLabel: "経費（手数料・損益計算ソフト等）",
      allowNegative: true,
      hasCryptoVenue: true,
      defaultCryptoVenue: "domestic",
      defaultAmount: 2000000,
      quickSteps: [500000, 1000000, 3000000],
      tip: "仮想通貨同士の交換（例：BTC→ETHやUSDT）も利確とみなされ課税対象になります。同じ総合課税の雑所得（仮想通貨先物や副業雑所得）とは同年内で損益通算可能ですが、株・国内FX・給与とは通算できません。"
    },
    crypto_defi: {
      id: "crypto_defi",
      category: "crypto",
      name: "ステーキング・エアドロ・DeFi・マイニング",
      shortName: "DeFi・報酬",
      taxTag: "雑所得・総合課税",
      taxBadgeTone: "vermilion",
      description: "ステーキング報酬、レンディング利息、エアドロップ、流動性提供報酬、NFT売却益など。",
      amountLabel: "受領時時価ベース年間報酬",
      hasExpense: true,
      expenseLabel: "ガス代・電気代・機材費等",
      allowNegative: true,
      defaultAmount: 500000,
      quickSteps: [100000, 500000, 1000000],
      tip: "報酬を受け取った時点の時価で所得が発生します。令和8年度改正の暗号資産分離課税（2028年開始見込み）でも、ステーキング報酬やDEXでの取引は原則「総合課税のまま」とされています。"
    },
    stock_gain: {
      id: "stock_gain",
      category: "invest",
      name: "国内株・米国株・投資信託の売却益",
      shortName: "株・投信譲渡益",
      taxTag: "申告分離課税 20.315%",
      taxBadgeTone: "pine",
      description: "上場株式・ETF・投資信託の売却益（NISA以外）。他の所得がいくら高くても税率は一律20.315%（所得税15%＋復興税0.315%＋住民税5%）。",
      amountLabel: "年間譲渡損益（損失はマイナス可）",
      hasExpense: false,
      allowNegative: true,
      hasStockAccount: true,
      defaultStockAccount: "tokutei_withholding",
      defaultAmount: 1500000,
      quickSteps: [300000, 1000000, 3000000],
      tip: "「特定口座（源泉徴収あり）」は証券会社が20.315%を自動天引きするため原則確定申告不要で、配偶者控除・基礎控除の合計所得金額にも算入されません。損失が出た場合は確定申告で3年間繰越控除できます。"
    },
    stock_nisa: {
      id: "stock_nisa",
      category: "invest",
      name: "NISA口座の運用益・配当（成長／つみたて）",
      shortName: "NISA（非課税）",
      taxTag: "非課税 0%",
      taxBadgeTone: "pine",
      description: "新NISA（つみたて投資枠・成長投資枠）で得た売却益や配当金。税金は0円で、扶養や基礎控除の所得判定にも影響しません。",
      amountLabel: "NISA口座での年間利益・配当",
      hasExpense: false,
      allowNegative: false,
      defaultAmount: 800000,
      quickSteps: [200000, 500000, 1000000],
      tip: "NISA口座の利益は完全非課税ですが、損失が出ても特定口座などの利益と損益通算することはできません。"
    },
    stock_dividend: {
      id: "stock_dividend",
      category: "invest",
      name: "上場株式の配当金・投資信託分配金",
      shortName: "株式配当金",
      taxTag: "申告不要 / 分離 / 総合 選択可",
      taxBadgeTone: "pine",
      description: "国内株・米国株等の配当金（NISA外）。源泉徴収で完結（20.315%）のほか、株の損失と通算する「申告分離課税」、低所得層に有利な「総合課税（配当控除あり）」を選べます。",
      amountLabel: "年間配当金（税引前）",
      hasExpense: false,
      allowNegative: false,
      hasDividendMode: true,
      defaultDividendMode: "withholding",
      defaultAmount: 200000,
      quickSteps: [50000, 100000, 300000],
      tip: "課税所得695万円以下なら国内株配当を「総合課税（配当控除10%）」で確定申告すると、所得税率が20.315%より下がる場合があります（※国民健康保険料への影響に注意）。"
    },
    fx_domestic: {
      id: "fx_domestic",
      category: "invest",
      name: "国内FX・日経225先物・CFD・商品先物",
      shortName: "国内FX・先物",
      taxTag: "申告分離課税 20.315%",
      taxBadgeTone: "pine",
      description: "金融庁登録の国内業者で行うFX、株価指数先物（日経225mini等）、オプション、CFD、商品先物取引の損益。",
      amountLabel: "年間利益（損失はマイナス可）",
      hasExpense: true,
      expenseLabel: "取引関連経費（書籍・VPS等）",
      allowNegative: true,
      defaultAmount: 1000000,
      quickSteps: [300000, 1000000, 3000000],
      tip: "国内FX・日経225先物・CFD同士は同じ「先物取引に係る雑所得等」の枠内で損益通算でき、損失は確定申告で3年間繰越可能。ただし株式や現行の仮想通貨とは通算できません。"
    },
    fx_overseas: {
      id: "fx_overseas",
      category: "invest",
      name: "海外FX（XM・Exness・TitanFX等）",
      shortName: "海外FX",
      taxTag: "雑所得・総合課税（最大55%）",
      taxBadgeTone: "vermilion",
      description: "海外FX業者の為替・ゴールド・株価指数CFD等の取引損益。国内FXとは異なり分離課税20.315%は使えず、累進課税となります。",
      amountLabel: "年間利益（損失はマイナス可）",
      hasExpense: true,
      expenseLabel: "経費（VPS・セミナー費等）",
      allowNegative: true,
      defaultAmount: 2000000,
      quickSteps: [500000, 1000000, 3000000],
      tip: "海外FXは総合課税の雑所得のため、国内FXと損益通算できず損失の3年繰越も不可。一方で、同じ総合雑所得である仮想通貨や副業雑所得とは同年内で通算できます。"
    },
    business_freelance: {
      id: "business_freelance",
      category: "business",
      name: "フリーランス・個人事業主（事業所得）",
      shortName: "個人事業",
      taxTag: "事業所得・青色控除・事業税",
      taxBadgeTone: "ochre",
      description: "フリーランスエンジニア・デザイナー・個人開発・商店・動画制作・継続的なせどり等。売上から経費と青色申告特別控除を差し引けます。",
      amountLabel: "年間売上高",
      hasExpense: true,
      expenseLabel: "年間必要経費",
      allowNegative: false,
      hasBlueReturn: true,
      defaultBlueReturn: 650000,
      defaultAmount: 8000000,
      defaultExpense: 2000000,
      quickSteps: [500000, 1000000, 3000000],
      tip: "e-Taxで複式簿記の青色申告をすると最大65万円控除。赤字が出た場合は給与所得等と損益通算可能です。青色控除前の事業所得が290万円を超えると法定業種には個人事業税（標準5%）がかかります。"
    },
    side_misc: {
      id: "side_misc",
      category: "business",
      name: "副業の業務委託・Uber Eats・YouTube・同人等",
      shortName: "副業（雑所得）",
      taxTag: "雑所得・総合課税",
      taxBadgeTone: "ochre",
      description: "クラウドソーシング、配達員（Uber Eats等）、ブログ広告収入、動画収益、せどり副業、同人誌販売などの業務に係る雑所得。",
      amountLabel: "年間売上・報酬",
      hasExpense: true,
      expenseLabel: "必要経費（仕入・機材・通信等）",
      allowNegative: false,
      defaultAmount: 600000,
      defaultExpense: 150000,
      quickSteps: [100000, 300000, 500000],
      tip: "会社員の場合、売上から経費を引いた「所得」が年20万円超で確定申告が必要（20万円以下でも住民税申告が必要）。雑所得の赤字は給与所得と相殺できません。"
    },
    flea_market: {
      id: "flea_market",
      category: "business",
      name: "メルカリ・ヤフオク等のフリマ販売",
      shortName: "フリマ・転売",
      taxTag: "不用品は非課税 / 転売は課税",
      taxBadgeTone: "ochre",
      description: "自宅の古着・家具・日用品の処分は「生活用動産の譲渡」で原則非課税。営利目的の転売・せどり・ハンドメイド販売は課税対象です。",
      amountLabel: "年間売上合計",
      hasExpense: true,
      expenseLabel: "仕入原価・送料・手数料",
      allowNegative: false,
      hasFleaMode: true,
      defaultFleaMode: "profit",
      defaultAmount: 400000,
      defaultExpense: 150000,
      quickSteps: [50000, 100000, 300000],
      tip: "生活用動産でも貴金属・宝石・美術品等で1個（1組）30万円超の売却益は譲渡所得として課税対象になります。転売・せどり目的は金額にかかわらず所得計算が必要です。"
    },
    real_estate: {
      id: "real_estate",
      category: "business",
      name: "不動産所得（家賃収入・駐車場経営）",
      shortName: "不動産所得",
      taxTag: "不動産所得・損益通算可",
      taxBadgeTone: "ochre",
      description: "アパート・マンション・戸建賃貸・駐車場などの家賃収入から、管理費・修繕費・減価償却費・ローン金利等の必要経費を差し引いた所得。",
      amountLabel: "年間家賃収入等",
      hasExpense: true,
      expenseLabel: "管理費・減価償却・修繕費等",
      allowNegative: false,
      defaultAmount: 2400000,
      defaultExpense: 1400000,
      quickSteps: [300000, 600000, 1200000],
      tip: "減価償却等で不動産所得が赤字になった場合、給与所得等と損益通算して節税できます（※土地取得に係る借入金利子相当額の赤字は通算対象外）。"
    },
    gambling_temp: {
      id: "gambling_temp",
      category: "other",
      name: "競馬・競輪・競艇・懸賞・満期保険金",
      shortName: "一時所得（競馬等）",
      taxTag: "一時所得（50万控除＋1/2課税）",
      taxBadgeTone: "teal",
      description: "公営ギャンブルの払戻金、福引・懸賞金、生命保険の満期一時金など。(収入 − 直接支出 − 50万円) × 1/2 のみが課税対象です。",
      amountLabel: "年間払戻金・受領額",
      hasExpense: true,
      expenseLabel: "的中券の購入費・払込保険料等",
      allowNegative: false,
      defaultAmount: 1500000,
      defaultExpense: 200000,
      quickSteps: [200000, 500000, 1000000],
      tip: "重要：競馬等の「ハズレ馬券」は原則として経費にできません（的中した馬券の購入額のみ控除可能）。年間利益が50万円以下なら一時所得は0円です。"
    },
    lottery_taxfree: {
      id: "lottery_taxfree",
      category: "other",
      name: "宝くじ・ロト・toto・BIG 当せん金",
      shortName: "宝くじ（非課税）",
      taxTag: "非課税 0%",
      taxBadgeTone: "pine",
      description: "ジャンボ宝くじ・ロト6/7・ナンバーズ・スポーツ振興くじ（toto/BIG/WINNER）の当せん金は法律上「非課税」です。",
      amountLabel: "当せん金額",
      hasExpense: false,
      allowNegative: false,
      defaultAmount: 1000000,
      quickSteps: [100000, 1000000, 10000000],
      tip: "当せん金自体に所得税・住民税は一切かかりません。ただし、家族や友人へ分配すると受け取った側に「贈与税」がかかる点にはご注意ください。"
    },
    retirement: {
      id: "retirement",
      category: "other",
      name: "退職金・iDeCo一時金",
      shortName: "退職所得",
      taxTag: "退職所得・分離課税（優遇）",
      taxBadgeTone: "teal",
      description: "勤続年数に応じた大きな「退職所得控除」と「1/2課税」が適用される、日本で最も税優遇の厚い分離課税所得です。",
      amountLabel: "退職金支給額（税引前）",
      hasExpense: false,
      allowNegative: false,
      hasServiceYears: true,
      defaultServiceYears: 15,
      defaultAmount: 12000000,
      quickSteps: [1000000, 5000000, 10000000],
      tip: "勤続20年までは1年40万円（最低80万円）、20年超は1年70万円の控除枠があり、控除後の金額をさらに1/2にして分離課税します（※勤続5年以下の役員・300万円超の短期退職手当には一部特例あり）。"
    }
  };

  const PRESETS = [
    {
      id: "crypto_futures_worker",
      label: "仮想通貨先物 × 会社員",
      badge: "話題のケース",
      summary: "年収500万＋仮想通貨先物で500万利確",
      description: "本業の給与と海外取引所の仮想通貨先物利益が合算される典型ケース。総合課税の累進税率ジャンプを体感できます。",
      regime: "2026",
      items: [
        { type: "salary_main", amount: 5000000, expense: 0 },
        { type: "crypto_futures", amount: 5000000, expense: 50000, cryptoVenue: "overseas" }
      ],
      deductions: {
        socialMode: "auto_employee",
        includeSocialInTakeHome: true
      }
    },
    {
      id: "timee_sidejob",
      label: "タイミー副業 × 会社員",
      badge: "スキマバイト",
      summary: "本業450万＋タイミー年間35万",
      description: "タイミーは雑所得ではなく「給与所得」。本業と合算された時の追加税額・20万円ルール・源泉徴収還付の仕組みを確認できます。",
      regime: "2026",
      items: [
        { type: "salary_main", amount: 4500000, expense: 0 },
        { type: "salary_timee", amount: 350000, expense: 0, withholding: 12000 }
      ],
      deductions: {
        socialMode: "auto_employee",
        includeSocialInTakeHome: true
      }
    },
    {
      id: "student_timee_178",
      label: "学生・バイトのタイミー（178万の壁）",
      badge: "2026年改正",
      summary: "通常バイト100万＋タイミー65万＝165万",
      description: "2026年改正で所得税の壁は178万円へ拡大！所得税0円でも住民税（基礎控除43万据え置き）がかかる違いが一目でわかります。",
      regime: "2026",
      items: [
        { type: "salary_main", amount: 1000000, expense: 0 },
        { type: "salary_timee", amount: 650000, expense: 0, withholding: 18000 }
      ],
      deductions: {
        socialMode: "manual",
        socialManual: 0,
        includeSocialInTakeHome: false
      }
    },
    {
      id: "stock_nisa_div",
      label: "株・NISA・配当の資産運用",
      badge: "20.315% / 非課税",
      summary: "給与600万＋株150万＋NISA80万＋配当20万",
      description: "特定口座（源泉あり）の20.315%分離課税とNISAの非課税メリットを同時試算。仮想通貨との税負担差も一目瞭然です。",
      regime: "2026",
      items: [
        { type: "salary_main", amount: 6000000, expense: 0 },
        { type: "stock_gain", amount: 1500000, expense: 0, stockAccount: "tokutei_withholding" },
        { type: "stock_nisa", amount: 800000, expense: 0 },
        { type: "stock_dividend", amount: 200000, expense: 0, dividendMode: "withholding" }
      ],
      deductions: {
        socialMode: "auto_employee",
        includeSocialInTakeHome: true
      }
    },
    {
      id: "crypto_fulltime_big",
      label: "専業仮想通貨トレーダー（5,000万）",
      badge: "現行 vs 2028比較",
      summary: "国内現物2,000万＋先物3,000万",
      description: "大きな利益が出た時の最大55%課税と、令和8年度改正（2028年開始見込み）の国内特定暗号資産20.315%分離課税との差額を即比較！",
      regime: "2026",
      items: [
        { type: "crypto_spot", amount: 20000000, expense: 100000, cryptoVenue: "domestic" },
        { type: "crypto_futures", amount: 30000000, expense: 200000, cryptoVenue: "domestic" }
      ],
      deductions: {
        socialMode: "auto_self",
        includeSocialInTakeHome: true
      }
    },
    {
      id: "freelance_multi",
      label: "フリーランス＋FX＋競馬マルチ型",
      badge: "複合所得",
      summary: "青色事業600万＋国内FX100万＋競馬120万",
      description: "青色65万控除・個人事業税（290万控除）・国内FX20.315%・競馬の一時所得（50万控除＋1/2課税）をまとめて一括計算します。",
      regime: "2026",
      items: [
        { type: "business_freelance", amount: 8000000, expense: 2000000, blueReturn: 650000 },
        { type: "fx_domestic", amount: 1000000, expense: 50000 },
        { type: "gambling_temp", amount: 1200000, expense: 200000 }
      ],
      deductions: {
        socialMode: "auto_self",
        ideco: 240000,
        includeSocialInTakeHome: true
      }
    },
    {
      id: "salary_simple",
      label: "会社員シンプル試算",
      badge: "基本",
      summary: "給与年収500万円のみ",
      description: "給与収入1本だけの基本パターン。ここから「収入を追加」ボタンでタイミーや株・仮想通貨を自由に足せます。",
      regime: "2026",
      items: [
        { type: "salary_main", amount: 5000000, expense: 0 }
      ],
      deductions: {
        socialMode: "auto_employee",
        includeSocialInTakeHome: true
      }
    }
  ];

  const TAX_GUIDE_CASES = [
    {
      id: "crypto",
      tab: "仮想通貨（先物・現物）",
      kicker: "CRYPTO & DERIVATIVES",
      title: "なぜ仮想通貨の先物取引は税金が高い？ 2026年現行ルールと2028年分離課税の境界線",
      lead: "国内FXや日経225先物は一律20.315%の申告分離課税ですが、2026年（令和8年）時点では仮想通貨の現物も先物・レバレッジ取引も「雑所得（総合課税）」です。",
      points: [
        {
          heading: "最大約55%の累進課税（給与と合算）",
          body: "仮想通貨の利益は給与所得や事業所得と合算され、課税所得に応じて所得税5%〜45%（＋復興特別所得税2.1%）＋住民税10%が課されます。たとえば年収500万円の会社員が仮想通貨先物で1,000万円勝つと、追加利益の多くに33%＋10%＝約43%超の税率がかかります。"
        },
        {
          heading: "損益通算のルール（できること・できないこと）",
          body: "同じ年内の「総合課税の雑所得」同士（仮想通貨現物・仮想通貨先物・海外FX・副業の雑所得）は内部で相殺できます。しかし、給与所得・株式・国内FXとは一切通算できず、年間の純損失を翌年へ繰り越すこともできません。"
        },
        {
          heading: "令和8年度税制改正：特定暗号資産の分離課税（2028年1月開始見込み）",
          body: "2026年成立の改正法により、改正金商法施行日の翌年1月1日（2028年1月見込み）から、国内登録業者を通じた「特定暗号資産」の現物売買やデリバティブ取引は一律20.315%の申告分離課税＋3年繰越控除へ移行します。ただし、海外取引所・DEX・個人間売買・ステーキング報酬は原則対象外（総合課税のまま）となる点に要注意です。"
        },
        {
          heading: "課税タイミングの落とし穴（含み益 vs 交換）",
          body: "持っているだけの含み益には課税されませんが、利確（円転）、USDTなど他通貨へのスワップ、先物の決済・資金調達率（ファンディングフィー）受取、決済利用の瞬間に所得が確定します。"
        }
      ]
    },
    {
      id: "timee",
      tab: "タイミー・スキマバイト",
      kicker: "SPOT WORK & SIDE SALARY",
      title: "タイミーは「雑所得」ではなく「給与所得」！ 20万円ルール・乙欄・住民税の注意点",
      lead: "副業アプリのため「雑所得（経費を引ける）」と誤解されがちですが、タイミー等のスポットワークは雇用契約に基づく「給与所得」です。",
      points: [
        {
          heading: "本業給与と合算して1つの給与所得控除を計算",
          body: "本業で450万円、タイミーで35万円稼いだ場合、合算の485万円に対して1回だけ給与所得控除を計算します。本業側で年末調整をしていても、タイミー分は本業の会社では調整されないため追加で税金計算が必要です。"
        },
        {
          heading: "20万円以下でも「住民税申告」は原則必要",
          body: "本業で年末調整を受ける会社員は、タイミー等の副業給与収入とその他雑所得の合計が年20万円以下なら「所得税の確定申告」は不要です。しかし住民税には20万円ルールがないため、1円でも稼いだら市区町村への住民税申告が原則必要になります。"
        },
        {
          heading: "日額1万円以上（丙欄）や乙欄で引かれた源泉税は戻ることも",
          body: "タイミーでは1日の給与が一定額以上（丙欄）や、同一企業での継続勤務等（乙欄）で源泉所得税が天引きされることがあります。年収が低い学生・パートで引きすぎになっている場合、確定申告をすると還付されます。"
        },
        {
          heading: "2026年改正「178万円の壁」と住民税のギャップ",
          body: "2026年（令和8年）分は給与所得控除74万円＋所得税基礎控除104万円＝178万円まで所得税0円になりました。一方、住民税の基礎控除は43万円据え置きのため、単身でも給与収入が約119万円（自治体により異なる）を超えると住民税が発生します。"
        }
      ]
    },
    {
      id: "stocks",
      tab: "株・NISA・配当・FX",
      kicker: "EQUITIES, NISA & FX",
      title: "株・NISA・国内FX・海外FXの違い — 同じ「投資」でも税率がここまで変わる",
      lead: "投資所得は「どの口座・どの商品・国内か海外か」によって、非課税（0%）・一律20.315%・最大55%の3ルートに分かれます。",
      points: [
        {
          heading: "上場株・投信（特定口座・源泉徴収あり）：20.315%で完結",
          body: "どれだけ稼いでも一律20.315%（所得税15%＋復興税0.315%＋住民税5%）。源泉徴収ありの特定口座なら申告不要で完結し、基礎控除や扶養判定の「合計所得金額」にも含まれません。"
        },
        {
          heading: "NISA口座：完全非課税 0%",
          body: "成長投資枠・つみたて投資枠の運用益・配当金は税金ゼロ。ただし、NISA口座で損失が出ても課税口座（特定口座）の利益と損益通算はできない点に注意が必要です。"
        },
        {
          heading: "国内FX・日経225先物（20.315%）vs 海外FX（総合課税）",
          body: "国内の登録業者で行うFX・日経225先物・CFDは一律20.315%＋3年繰越控除。対して海外FX業者の利益は雑所得（総合課税）となり、利益が大きいほど税率が跳ね上がり、損失の翌年繰越もできません。"
        },
        {
          heading: "株式の損失と配当の損益通算・3年繰越",
          body: "上場株式の譲渡損は、申告分離課税を選んだ上場株配当と通算でき、引ききれない損失は確定申告を継続することで翌年以降3年間繰り越せます。"
        }
      ]
    },
    {
      id: "business",
      tab: "フリーランス・副業・メルカリ",
      kicker: "FREELANCE & SIDE HUSTLES",
      title: "個人事業・副業・フリマ転売 — 経費・青色65万・個人事業税290万の壁",
      lead: "個人で稼いだお金は「事業所得」「雑所得」「非課税（生活用動産）」のどれに当たるかで手取りが大きく変わります。",
      points: [
        {
          heading: "青色申告特別控除（最大65万円）と損益通算",
          body: "開業届と青色申告承認申請書を出し、複式簿記＋e-Tax申告を行うと最大65万円が所得から控除されます。さらに事業所得が赤字の場合は給与所得と相殺して所得税還付を受けられます。"
        },
        {
          heading: "個人事業税の「290万円の壁」（青色控除は引けない！）",
          body: "法定業種（コンサル・デザイン・小売・請負業など大半の職種、税率標準5%）では、青色申告特別控除を足し戻した事業所得が290万円を超えた部分に個人事業税がかかります（文筆業・画家・音楽家など一部非課税業種あり）。"
        },
        {
          heading: "メルカリ・フリマ販売の課税ライン",
          body: "自宅で使っていた服・本・家電などの不用品処分は「生活用動産の譲渡」として原則非課税です。一方、仕入れて利益を出す「せどり・転売」や継続的なハンドメイド販売は雑所得または事業所得として課税されます。"
        },
        {
          heading: "Uber Eats・ブログ・YouTube・同人誌",
          body: "売上から直接かかった経費（自転車・通信費・サーバー代・印刷費・仕入原価など）を差し引いた「所得」で計算します。本業が会社員なら年20万円超で確定申告、20万円以下でも住民税申告が必要です。"
        }
      ]
    },
    {
      id: "gambling",
      tab: "競馬・宝くじ・退職金・2026改正",
      kicker: "WINDFALLS & 2026 TAX REFORM",
      title: "競馬の一時所得・宝くじの非課税・退職金優遇、そして令和8年「178万円の壁」",
      lead: "臨時収入や退職金には特別な控除枠が用意されており、さらに2026年12月施行の令和8年度税制改正で所得税の基礎控除が大きく変わりました。",
      points: [
        {
          heading: "競馬・競輪・競艇・懸賞（一時所得）：50万円控除＋1/2課税",
          body: "一時所得は「(収入 − 直接かかった費用 − 50万円) × 1/2」だけが総合課税に合算されます。ただし公営ギャンブルで経費にできるのは「的中した投票券の購入費のみ」で、ハズレ馬券は原則対象外です。"
        },
        {
          heading: "宝くじ・ロト・toto/BIGは完全非課税",
          body: "当せん金付証票法により所得税・住民税は0円です。ただし複数人で共同購入した場合や家族に分ける場合は、分配方法によって贈与税が問題になるため当せん証明書等の管理が大切です。"
        },
        {
          heading: "2026年（令和8年）所得税改正まとめ（178万円の壁）",
          body: "令和8年分・令和9年分は、所得税の基礎控除が合計所得489万円以下で104万円（489万超655万以下67万円、655万超2,350万以下62万円）に引き上げられ、給与所得控除の最低保障額も74万円になりました。一方、住民税の基礎控除は43万円のまま据え置かれています。"
        },
        {
          heading: "退職金の圧倒的な税制優遇（退職所得）",
          body: "勤続20年以下は「40万円×年数（最低80万円）」、20年超は「800万円＋70万円×(年数−20)」の控除があり、残額を1/2にして他の所得と分けて（分離課税）計算します。"
        }
      ]
    }
  ];

  const TAX_FAQS = [
    {
      q: "仮想通貨の先物取引（海外取引所）で利益が出ました。国内FXと同じ20.315%で計算していいですか？",
      a: "いいえ。2026年（令和8年）分において、暗号資産の現物取引および先物・レバレッジ取引（国内・海外問わず）はすべて「雑所得（総合課税）」となり、国内FXの20.315%分離課税は適用されません。給与などの他の所得と合算されて最大約55%（所得税45%＋復興税＋住民税10%）の累進税率がかかります。なお、令和8年度税制改正で国内登録業者を通じた特定暗号資産の分離課税（2028年1月開始見込み）が成立しましたが、海外取引所やDEXでの取引は改正後も対象外（総合課税）です。"
    },
    {
      q: "タイミーで年間18万円稼ぎました。20万円以下だから完全に申告不要ですか？",
      a: "本業の会社で年末調整を受けており、他の副業・仮想通貨などの所得と合わせて20万円以下であれば「所得税の確定申告」は原則不要です（※医療費控除やふるさと納税の確定申告を行う場合は、20万円以下のタイミー給与も含めてすべて申告する必要があります）。ただし、住民税には20万円以下免除のルールがないため、お住まいの市区町村へ「住民税の申告」を行うのが原則です。"
    },
    {
      q: "特定口座（源泉徴収あり）で株を売却して100万円儲かりました。確定申告すると損しますか？",
      a: "すでに20.315%が天引きされて完結しているため、通常は確定申告不要です。あえて確定申告すると「合計所得金額」に算入され、国民健康保険料が上がったり、配偶者控除・基礎控除の判定に影響する場合があります。確定申告が有利になるのは「別口座の株の損失と損益通算したい」「過去の繰越損失と相殺したい」「所得が非常に少なく基礎控除が余っている」などのケースです。"
    },
    {
      q: "2026年の「178万円の壁」で、バイト年収175万円なら税金は完全にゼロですか？",
      a: "所得税は0円になりますが、住民税はかかります！ 2026年（令和8年）分は給与所得控除74万円＋所得税の基礎控除104万円＝178万円まで所得税がかかりません。しかし、個人住民税の基礎控除は43万円に据え置かれているため（給与所得控除は74万円）、給与175万円なら住民税の課税所得が発生し、約6万円前後の住民税が翌年6月頃から課税されます。また社会保険（106万円・130万円の壁）とも別基準なのでご注意ください。"
    },
    {
      q: "仮想通貨で損をした年、株の利益や会社の給与から税金を取り戻せますか？",
      a: "2026年現行ではできません。総合課税の雑所得の損失は、同じ年の「総合課税の雑所得（海外FXや副業雑所得など）」の利益としか相殺できず、給与所得・事業所得・上場株式・国内FXとは損益通算不可です。また翌年への繰越控除も認められていません。"
    },
    {
      q: "このシミュレーターの計算結果はそのまま確定申告に使えますか？",
      a: "本ツールは国税庁公表の令和8年（2026年）税制・速算表にもとづく高精度な概算シミュレーターです。実際の税額は、給与所得控除の別表第五（4,000円刻み表）、自治体ごとの住民税非課税基準・超過課税、ふるさと納税のワンストップ特例、社会保険の標準報酬月額、住宅ローン控除等の個別要件により前後します。正確な申告は国税庁「確定申告書等作成コーナー」または税理士にご確認ください。"
    }
  ];

  const EXPORT_DATA = {
    INCOME_CATEGORIES,
    INCOME_TYPES,
    PRESETS,
    TAX_GUIDE_CASES,
    TAX_FAQS
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = EXPORT_DATA;
  } else {
    global.TAX_DATA = EXPORT_DATA;
  }
})(typeof window !== "undefined" ? window : globalThis);
