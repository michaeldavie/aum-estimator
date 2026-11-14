const DEFAULT_BREAKPOINTS = [0, 500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000, Infinity];

function computeTieredFee(portfolio, tierRates, breakpoints) {
  let fee = 0;
  for (let i = 0; i < tierRates.length; i++) {
    if (portfolio <= breakpoints[i]) break;
    const slice = Math.min(portfolio, breakpoints[i + 1]) - breakpoints[i];
    fee += slice * (tierRates[i] / 100);
  }
  return fee;
}

export function runSimulation(params) {
  const {
    currentAge,
    retirementAge,
    lifeExpectancy,
    startingValue,
    annualContribution,
    equityReturn,
    bondReturn,
    advisedEquity,
    unadvisedEquity,
    behaviourGap = 0,
    feeTiers,
    retirementSpending,
    feeOnlyAmount,
    feeOnlyPeriod,
    feeBreakpoints,
  } = params;

  const { advisedReturn, unadvisedReturn } = blendedReturns(params);
  const advisedRate = advisedReturn / 100;
  const unadvisedRate = unadvisedReturn / 100;
  const tierBreakpoints = feeBreakpoints ? [0, ...feeBreakpoints, Infinity] : DEFAULT_BREAKPOINTS;

  const dataPoints = [];
  let portfolioNoFee = startingValue;
  let portfolioWithFee = startingValue;
  let portfolioFeeOnly = startingValue;
  let totalFeesPaid = 0;
  let totalFeeOnlyPaid = 0;

  for (let age = currentAge; age <= lifeExpectancy; age++) {
    const isRetired = age >= retirementAge;
    const feeThisYear = computeTieredFee(portfolioWithFee, feeTiers, tierBreakpoints);
    totalFeesPaid += feeThisYear;
    const feeOnlyCharge = (age - currentAge) % feeOnlyPeriod === 0 ? feeOnlyAmount : 0;
    totalFeeOnlyPaid += feeOnlyCharge;

    dataPoints.push({
      age,
      withoutFee: Math.max(0, Math.round(portfolioNoFee)),
      withFee: Math.max(0, Math.round(portfolioWithFee)),
      withFeeOnly: Math.max(0, Math.round(portfolioFeeOnly)),
      annualFees: Math.round(feeThisYear),
      effectiveRate: portfolioWithFee > 0 ? (feeThisYear / portfolioWithFee) * 100 : 0,
      cumulativeFees: Math.round(totalFeesPaid),
      feeOnlyAnnualFee: Math.round(feeOnlyCharge),
      cumulativeFeeOnly: Math.round(totalFeeOnlyPaid),
    });

    const cashflow = isRetired ? -retirementSpending : annualContribution;
    portfolioNoFee = portfolioNoFee * (1 + unadvisedRate) + cashflow;
    portfolioWithFee = (portfolioWithFee - feeThisYear) * (1 + advisedRate) + cashflow;
    portfolioFeeOnly = (portfolioFeeOnly - feeOnlyCharge) * (1 + advisedRate) + cashflow;
  }

  return {
    dataPoints,
    totalFeesPaid: Math.round(totalFeesPaid),
    totalFeeOnlyPaid: Math.round(totalFeeOnlyPaid),
    advisedReturn,
    unadvisedReturn,
  };
}

// Real returns (%) for each investor. Both advisors put the client in the advised
// equity/bond mix; the unadvised investor holds their own mix and also loses
// `behaviourGap` per year to selling in downturns and buying back later.
export function blendedReturns({ equityReturn, bondReturn, advisedEquity, unadvisedEquity, behaviourGap = 0 }) {
  const mix = (equityPct) => (equityPct / 100) * equityReturn + (1 - equityPct / 100) * bondReturn;
  return {
    advisedReturn: mix(advisedEquity),
    unadvisedReturn: mix(unadvisedEquity) - behaviourGap,
  };
}

// How much worse the unadvised investor's behaviour must be for advice to pay for
// itself, i.e. for the unadvised ending portfolio to fall to the advised one.
//   mode 'equity': highest unadvised equity % at or below which the advisor wins
//                  (other inputs held fixed). Returns { value, status }.
//   mode 'gap':    smallest behaviour gap (%/yr) at or above which the advisor wins.
// status: 'ok' | 'always' (advisor wins across the whole range) | 'never'.
export function solveBreakEven(params, mode, advisor) {
  const key = advisor === 'feeOnly' ? 'withFeeOnly' : 'withFee';
  const target = runSimulation(params).dataPoints.at(-1)[key];
  if (target <= 0) return { value: null, status: 'depleted' };
  const diyEnd = (override) => runSimulation({ ...params, ...override }).dataPoints.at(-1).withoutFee;

  if (mode === 'equity') {
    if (params.equityReturn <= params.bondReturn) return { value: null, status: 'never' };
    // Unadvised ending value rises with equity share; find where it crosses target.
    if (diyEnd({ unadvisedEquity: 0 }) >= target) return { value: 0, status: 'never' };
    if (diyEnd({ unadvisedEquity: 100 }) < target) return { value: 100, status: 'always' };
    let lo = 0, hi = 100;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (diyEnd({ unadvisedEquity: mid }) < target) lo = mid;
      else hi = mid;
    }
    return { value: Math.floor(lo), status: 'ok' };
  }

  if (mode === 'gap') {
    if (diyEnd({ behaviourGap: 0 }) <= target) return { value: 0, status: 'always' };
    const MAX_GAP = 10;
    if (diyEnd({ behaviourGap: MAX_GAP }) > target) return { value: null, status: 'never' };
    let lo = 0, hi = MAX_GAP;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (diyEnd({ behaviourGap: mid }) > target) lo = mid;
      else hi = mid;
    }
    return { value: Math.ceil(hi * 100) / 100, status: 'ok' };
  }

  return null;
}

export function solveEquivalent(params, mode, targetFinalValue) {
  function diyEndValue(override) {
    return runSimulation({ ...params, ...override }).dataPoints.at(-1).withoutFee;
  }

  const baseline = diyEndValue({});
  if (baseline <= targetFinalValue) return null;

  if (mode === 'spending') {
    let lo = params.retirementSpending;
    let hi = Math.max(lo * 5, lo + 1_000_000);
    for (let i = 0; i < 10 && diyEndValue({ retirementSpending: hi }) > targetFinalValue; i++) hi *= 2;
    for (let i = 0; i < 52; i++) {
      const mid = (lo + hi) / 2;
      if (diyEndValue({ retirementSpending: mid }) > targetFinalValue) lo = mid;
      else hi = mid;
    }
    return Math.round((lo + hi) / 2 / 500) * 500;
  }

  if (mode === 'contribution') {
    if (params.annualContribution === 0) return null;
    if (diyEndValue({ annualContribution: 0 }) >= targetFinalValue) return 0;
    let lo = 0, hi = params.annualContribution;
    for (let i = 0; i < 52; i++) {
      const mid = (lo + hi) / 2;
      if (diyEndValue({ annualContribution: mid }) < targetFinalValue) lo = mid;
      else hi = mid;
    }
    return Math.round((lo + hi) / 2 / 500) * 500;
  }

  if (mode === 'retirementAge') {
    const earliest = params.currentAge + 1;
    if (earliest >= params.retirementAge) return null;
    if (diyEndValue({ retirementAge: earliest }) >= targetFinalValue) return earliest;
    let lo = earliest, hi = params.retirementAge;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (diyEndValue({ retirementAge: mid }) >= targetFinalValue) hi = mid;
      else lo = mid;
    }
    return hi === params.retirementAge ? null : hi;
  }

  return null;
}
