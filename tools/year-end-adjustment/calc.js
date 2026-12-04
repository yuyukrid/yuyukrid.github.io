/*!
 * 年末調整シミュレーター 計算コア
 * 令和8年分（2026年分）所得税・2026年12月1日施行の税制改正対応
 *
 * 根拠（国税庁）
 *  - No.1410 給与所得控除（令和8年分・令和9年分）
 *  - No.1199 基礎控除（令和8年分・令和9年分）
 *  - No.1800 パート収入はいくらまで所得税がかからないか
 *  - No.1180 扶養控除 / No.1177 特定親族特別控除
 *  - No.1191 配偶者控除 / No.1195 配偶者特別控除
 *  - No.1140 生命保険料控除 / No.1145 地震保険料控除 / No.1135 小規模企業共済等掛金控除
 *  - No.1160 障害者控除 / No.1170 寡婦控除 / No.1171 ひとり親控除 / No.1175 勤労学生控除
 *  - No.2260 所得税の税率 / No.2662 年末調整のしかた
 *  - 令和8年分 年末調整のしかた（令和8年7月1日現在法令等）
 */
(function (global) {
  'use strict';

  var LIFE_TOTAL_CAP = 120000;
  var QUAKE_CAP = 50000;
  var AUTO_SOCIAL_CAP = 1700000;
  var ZERO_LINE_R8 = 1780000; // 740,000 + 1,040,000
  var ZERO_LINE_R7 = 1600000; // 650,000 + 950,000

  function floorTo(n, unit) {
    return Math.floor(n / unit) * unit;
  }

  /* 給与所得控除額（令和8年分／令和7年分） */
  function salaryDeduction(income, regime) {
    if (regime === 'r8') {
      if (income <= 2200000) return 740000;
      if (income <= 3600000) return Math.floor(income * 0.3 + 80000);
      if (income <= 6600000) return Math.floor(income * 0.2 + 440000);
      if (income <= 8500000) return Math.floor(income * 0.1 + 1100000);
      return 1950000;
    }
    if (income <= 1900000) return 650000;
    if (income <= 3600000) return Math.floor(income * 0.3 + 80000);
    if (income <= 6600000) return Math.floor(income * 0.2 + 440000);
    if (income <= 8500000) return Math.floor(income * 0.1 + 1100000);
    return 1950000;
  }

  /* 給与所得控除後の金額（年末調整等のための給与所得控除後の給与等の金額の表に準拠）
     ・給与収入 741,000円未満（令和7年分は651,000円未満）は 0円
     ・6,600,000円未満は1,000円未満切捨て、6,600,000円以上は1円未満切捨て */
  function salaryIncome(income, regime) {
    var ded = salaryDeduction(income, regime);
    var zero = regime === 'r8' ? 741000 : 651000;
    var after = income - ded;
    if (income < zero) after = 0;
    else if (income < 6600000) after = floorTo(after, 1000);
    else after = Math.floor(after);
    if (after < 0) after = 0;
    return { deduction: ded, after: after };
  }

  /* 所得金額調整控除（給与収入850万円超かつ23歳未満の扶養親族がいる場合。最高15万円） */
  function incomeAdjustment(income, hasChildUnder23) {
    if (!hasChildUnder23) return 0;
    if (income <= 8500000) return 0;
    var base = Math.min(income, 10000000);
    var amount = Math.ceil((base - 8500000) * 0.1);
    return Math.min(amount, 150000);
  }

  /* 基礎控除（令和8年分／令和7年分） */
  function basicDeduction(totalIncome, regime) {
    if (regime === 'r8') {
      if (totalIncome <= 4890000) return 1040000;
      if (totalIncome <= 6550000) return 670000;
      if (totalIncome <= 23500000) return 620000;
      if (totalIncome <= 24000000) return 480000;
      if (totalIncome <= 24500000) return 320000;
      if (totalIncome <= 25000000) return 160000;
      return 0;
    }
    if (totalIncome <= 1320000) return 950000;
    if (totalIncome <= 3360000) return 880000;
    if (totalIncome <= 4890000) return 680000;
    if (totalIncome <= 6550000) return 630000;
    if (totalIncome <= 23500000) return 580000;
    if (totalIncome <= 24000000) return 480000;
    if (totalIncome <= 24500000) return 320000;
    if (totalIncome <= 25000000) return 160000;
    return 0;
  }

  /* 生命保険料控除（新制度。23歳未満の扶養親族がいる令和8・9年分は一般が最高6万円） */
  function lifeGeneral(amount, under23, regime) {
    if (regime === 'r8' && under23) {
      if (amount <= 30000) return amount;
      if (amount <= 60000) return Math.floor(amount / 2 + 15000);
      if (amount <= 120000) return Math.floor(amount / 4 + 30000);
      return 60000;
    }
    return lifeStandard(amount);
  }

  function lifeStandard(amount) {
    if (amount <= 20000) return amount;
    if (amount <= 40000) return Math.floor(amount / 2 + 10000);
    if (amount <= 80000) return Math.floor(amount / 4 + 20000);
    return 40000;
  }

  /* 扶養控除・特定親族特別控除 */
  var SPECIFIC_RELATIVE_BANDS = [
    [850000, 630000],
    [900000, 610000],
    [950000, 510000],
    [1000000, 410000],
    [1050000, 310000],
    [1100000, 210000],
    [1150000, 110000],
    [1200000, 60000],
    [1230000, 30000]
  ];

  function specificRelativeDeduction(incomeAmount) {
    for (var i = 0; i < SPECIFIC_RELATIVE_BANDS.length; i++) {
      if (incomeAmount <= SPECIFIC_RELATIVE_BANDS[i][0]) return SPECIFIC_RELATIVE_BANDS[i][1];
    }
    return 0;
  }

  /* 配偶者控除・配偶者特別控除 */
  var SPOUSE_SPECIAL_BANDS = [
    [950000, 380000, 260000, 130000],
    [1000000, 360000, 240000, 120000],
    [1050000, 310000, 210000, 110000],
    [1100000, 260000, 180000, 90000],
    [1150000, 210000, 140000, 70000],
    [1200000, 160000, 110000, 60000],
    [1250000, 110000, 80000, 40000],
    [1300000, 60000, 40000, 20000],
    [1330000, 30000, 20000, 10000]
  ];

  function spouseDeduction(input, selfIncome, regime) {
    if (!input.spouse) return { amount: 0, label: '—', detail: '' };
    var spouseIncome = salaryIncome(Math.max(0, input.spouseIncome || 0), regime).after;
    var threshold = regime === 'r8' ? 620000 : 580000;

    if (selfIncome <= 10000000) {
      if (spouseIncome <= threshold) {
        var table = input.spouseOld ? [480000, 320000, 160000] : [380000, 260000, 130000];
        var idx = selfIncome <= 9000000 ? 0 : selfIncome <= 9500000 ? 1 : 2;
        return {
          amount: table[idx],
          label: input.spouseOld ? '配偶者控除（老人控除対象配偶者）' : '配偶者控除',
          detail: '配偶者の合計所得 ' + formatMan(spouseIncome) + '（' + (regime === 'r8' ? '62' : '58') + '万円以下）'
        };
      }
      if (spouseIncome <= 1330000) {
        var idx2 = selfIncome <= 9000000 ? 1 : selfIncome <= 9500000 ? 2 : 3;
        for (var i = 0; i < SPOUSE_SPECIAL_BANDS.length; i++) {
          if (spouseIncome <= SPOUSE_SPECIAL_BANDS[i][0]) {
            return {
              amount: SPOUSE_SPECIAL_BANDS[i][idx2],
              label: '配偶者特別控除',
              detail: '配偶者の合計所得 ' + formatMan(spouseIncome) + '（' + formatMan(SPOUSE_SPECIAL_BANDS[i][0]) + '以下）'
            };
          }
        }
      }
    }
    return {
      amount: 0,
      label: '—',
      detail: '配偶者の合計所得 ' + formatMan(spouseIncome) + ' は控除の対象外'
    };
  }

  function formatMan(n) {
    return Math.round(n / 10000).toLocaleString('ja-JP') + '万円';
  }

  /* 所得税の速算表 */
  var BRACKETS = [
    [1950000, 0.05, 0],
    [3300000, 0.10, 97500],
    [6950000, 0.20, 427500],
    [9000000, 0.23, 636000],
    [18000000, 0.33, 1536000],
    [40000000, 0.40, 2796000],
    [Infinity, 0.45, 4796000]
  ];

  function taxBracket(taxable) {
    for (var i = 0; i < BRACKETS.length; i++) {
      if (taxable <= BRACKETS[i][0]) {
        return { rate: BRACKETS[i][1], subtract: BRACKETS[i][2] };
      }
    }
    return { rate: 0.45, subtract: 4796000 };
  }

  /* 1つの制度（令和8年分 or 令和7年分）で最後まで計算する */
  function compute(input, regime) {
    var income = Math.max(0, input.income || 0);
    var salary = salaryIncome(income, regime);
    var hasChildUnder23 = (input.child1922 || 0) > 0 || (input.child1618 || 0) > 0;
    var adjustment = incomeAdjustment(income, hasChildUnder23);
    var totalIncome = Math.max(0, salary.after - adjustment);

    var basic = basicDeduction(totalIncome, regime);

    var social = input.socialAuto ? Math.min(Math.round(income * 0.15), AUTO_SOCIAL_CAP) : Math.max(0, input.social || 0);
    social = Math.min(social, income);

    var life;
    if (input.lifeDirect) {
      life = Math.min(Math.max(0, input.lifeDirectAmount || 0), LIFE_TOTAL_CAP);
    } else {
      var general = lifeGeneral(Math.max(0, input.lifeGeneral || 0), hasChildUnder23, regime);
      var nursing = lifeStandard(Math.max(0, input.lifeNursing || 0));
      var pension = lifeStandard(Math.max(0, input.lifePension || 0));
      life = Math.min(general + nursing + pension, LIFE_TOTAL_CAP);
    }

    var quake = Math.min(Math.max(0, input.quake || 0), QUAKE_CAP);
    var ideco = Math.max(0, input.ideco || 0);

    var spouse = spouseDeduction(input, totalIncome, regime);

    var dependentItems = [];
    var dependentTotal = 0;

    if ((input.child1618 || 0) > 0) {
      var c1618 = 380000 * input.child1618;
      dependentItems.push({ label: '扶養控除（16〜18歳）', count: input.child1618, amount: c1618 });
      dependentTotal += c1618;
    }
    if ((input.child23 || 0) > 0) {
      var c23 = 380000 * input.child23;
      dependentItems.push({ label: '扶養控除（23歳以上70歳未満）', count: input.child23, amount: c23 });
      dependentTotal += c23;
    }
    if ((input.child1922 || 0) > 0) {
      var childIncome = salaryIncome(Math.max(0, input.child1922Income || 0), regime).after;
      var threshold = regime === 'r8' ? 620000 : 580000;
      if (childIncome <= threshold) {
        var amount = 630000 * input.child1922;
        dependentItems.push({ label: '特定扶養控除（19〜22歳）', count: input.child1922, amount: amount, note: '合計所得62万円以下' });
        dependentTotal += amount;
      } else if (childIncome <= 1230000) {
        var per = specificRelativeDeduction(childIncome);
        var amount2 = per * input.child1922;
        dependentItems.push({ label: '特定親族特別控除（19〜22歳）', count: input.child1922, amount: amount2, note: '合計所得' + formatMan(childIncome) });
        dependentTotal += amount2;
      } else {
        dependentItems.push({ label: '19〜22歳の扶養（対象外）', count: input.child1922, amount: 0, note: '合計所得123万円超' });
      }
    }
    if ((input.child70 || 0) > 0) {
      var cohabit = Math.min(input.oldCohabit || 0, input.child70);
      var other = input.child70 - cohabit;
      if (other > 0) {
        var oldAmount = 480000 * other;
        dependentItems.push({ label: '扶養控除（70歳以上）', count: other, amount: oldAmount });
        dependentTotal += oldAmount;
      }
      if (cohabit > 0) {
        var cohabitAmount = 580000 * cohabit;
        dependentItems.push({ label: '扶養控除（同居老親等）', count: cohabit, amount: cohabitAmount });
        dependentTotal += cohabitAmount;
      }
    }

    var statusAmount = 0;
    var statusLabels = [];
    if (input.statusSingleParent) {
      statusAmount += 350000;
      statusLabels.push('ひとり親控除 35万円');
    } else if (input.statusWidow) {
      statusAmount += 270000;
      statusLabels.push('寡婦控除 27万円');
    }
    if (input.statusStudent) {
      statusAmount += 270000;
      statusLabels.push('勤労学生控除 27万円');
    }

    var deductionTotal = basic + social + life + quake + ideco + spouse.amount + dependentTotal + statusAmount;
    var taxable = Math.max(0, totalIncome - deductionTotal);
    taxable = floorTo(taxable, 1000);

    var bracket = taxBracket(taxable);
    var calculatedTax = Math.floor(taxable * bracket.rate - bracket.subtract);
    if (calculatedTax < 0) calculatedTax = 0;

    var housingLoanInput = Math.max(0, input.housingLoan || 0);
    var housingLoanApplied = Math.min(housingLoanInput, calculatedTax);
    var incomeTaxAfterLoan = calculatedTax - housingLoanApplied;
    var finalTax = floorTo(incomeTaxAfterLoan * 1.021, 100);

    return {
      regime: regime,
      income: income,
      salaryDeduction: salary.deduction,
      salaryIncome: salary.after,
      incomeAdjustment: adjustment,
      totalIncome: totalIncome,
      basic: basic,
      social: social,
      life: life,
      quake: quake,
      ideco: ideco,
      spouse: spouse,
      dependentItems: dependentItems,
      dependentTotal: dependentTotal,
      statusAmount: statusAmount,
      statusLabels: statusLabels,
      deductionTotal: deductionTotal,
      taxable: taxable,
      rate: bracket.rate,
      bracketSubtract: bracket.subtract,
      calculatedTax: calculatedTax,
      housingLoanInput: housingLoanInput,
      housingLoanApplied: housingLoanApplied,
      housingLoanExcess: housingLoanInput - housingLoanApplied,
      incomeTaxAfterLoan: incomeTaxAfterLoan,
      finalTax: finalTax
    };
  }

  function buildBadges(input, current) {
    var income = current.income;
    var badges = [];

    badges.push({
      label: '所得税',
      value: current.finalTax === 0 ? '0円' : current.finalTax.toLocaleString('ja-JP') + '円',
      status: current.finalTax === 0 ? 'ok' : 'warn',
      note: '年調年税額（復興特別所得税込み）'
    });

    badges.push({
      label: '178万円の壁',
      value: income <= ZERO_LINE_R8 ? '178万円以下' : '178万円超',
      status: income <= ZERO_LINE_R8 ? 'ok' : 'warn',
      note: income <= ZERO_LINE_R8
        ? '単身・基礎控除のみなら所得税0円のライン内'
        : '給与収入178万円を' + Math.round((income - ZERO_LINE_R8) / 10000) + '万円超え'
    });

    if (input.spouse) {
      var spouseIncome = salaryIncome(Math.max(0, input.spouseIncome || 0), 'r8').after;
      var status, note, value;
      if (current.spouse.amount > 0) {
        status = 'ok';
        value = (input.spouseIncome || 0) <= 1360000 ? '136万円以下' : formatMan(input.spouseIncome || 0);
        note = current.spouse.label + ' ' + formatMan(current.spouse.amount) + 'を控除（合計所得' + formatMan(spouseIncome) + '）';
      } else if (spouseIncome <= 1330000) {
        status = 'off';
        value = formatMan(input.spouseIncome || 0);
        note = '本人の合計所得が1,000万円を超えるため対象外';
      } else {
        status = 'off';
        value = formatMan(input.spouseIncome || 0);
        note = '配偶者控除の対象外（合計所得133万円超）';
      }
      badges.push({
        label: '配偶者の扶養ライン',
        value: value,
        status: status,
        note: note
      });
    } else {
      badges.push({
        label: '配偶者の扶養ライン',
        value: '配偶者なし',
        status: 'off',
        note: '136万円（所得62万円）が扶養に入れる目安'
      });
    }

    if ((input.child1922 || 0) > 0) {
      var childIncome = salaryIncome(Math.max(0, input.child1922Income || 0), 'r8').after;
      var cStatus, cNote, cValue;
      if (childIncome <= 620000) {
        cStatus = 'ok'; cValue = '特定扶養'; cNote = '所得62万円以下・控除63万円';
      } else if (childIncome <= 1230000) {
        cStatus = 'warn'; cValue = '特定親族'; cNote = '所得62万円超123万円以下・控除最大63万円';
      } else {
        cStatus = 'off'; cValue = '対象外'; cNote = '所得123万円超（給与収入197万円超）';
      }
      badges.push({
        label: '19〜22歳の扶養ライン',
        value: cValue,
        status: cStatus,
        note: cNote
      });
    }

    return badges;
  }

  function calculate(input) {
    var current = compute(input, 'r8');
    var previous = compute(input, 'r7');
    var withheld = input.withheld;
    var hasWithheld = withheld !== null && withheld !== undefined && withheld !== '';
    var refund = hasWithheld ? Number(withheld) - current.finalTax : null;

    return {
      current: current,
      previous: previous,
      saved: previous.finalTax - current.finalTax,
      withheld: hasWithheld ? Number(withheld) : null,
      refund: refund,
      socialAuto: !!input.socialAuto,
      zeroLine: ZERO_LINE_R8,
      zeroLinePrev: ZERO_LINE_R7,
      badges: buildBadges(input, current),
      warnings: buildWarnings(input, current)
    };
  }

  function buildWarnings(input, current) {
    var warnings = [];
    if (current.income > 20000000) {
      warnings.push('給与収入が2,000万円を超える場合、年末調整の対象外です（確定申告が必要）。');
    }
    if (current.taxable > 18050000) {
      warnings.push('課税給与所得金額が18,050,000円を超えるため、年末調整の速算表の範囲外です。');
    }
    if (current.housingLoanExcess > 0) {
      warnings.push('住宅ローン控除は算出所得税額までしか引けません。引ききれない ' + current.housingLoanExcess.toLocaleString('ja-JP') + '円は、年末調整では還付されません（確定申告で別途）。');
    }
    return warnings;
  }

  var api = {
    calculate: calculate,
    salaryDeduction: salaryDeduction,
    salaryIncome: salaryIncome,
    basicDeduction: basicDeduction,
    lifeStandard: lifeStandard,
    specificRelativeDeduction: specificRelativeDeduction,
    ZERO_LINE_R8: ZERO_LINE_R8,
    ZERO_LINE_R7: ZERO_LINE_R7
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.YEA = api;
})(typeof window !== 'undefined' ? window : globalThis);
