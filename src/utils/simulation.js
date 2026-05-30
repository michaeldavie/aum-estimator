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
    realReturn,
    feeTiers,
    retirementSpending,
    feeOnlyAmount,
    feeOnlyPeriod,
    feeBreakpoints,
  } = params;

  const returnRate = realReturn / 100;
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
    portfolioNoFee = portfolioNoFee * (1 + returnRate) + cashflow;
    portfolioWithFee = (portfolioWithFee - feeThisYear) * (1 + returnRate) + cashflow;
    portfolioFeeOnly = (portfolioFeeOnly - feeOnlyCharge) * (1 + returnRate) + cashflow;
  }

  return { dataPoints, totalFeesPaid: Math.round(totalFeesPaid), totalFeeOnlyPaid: Math.round(totalFeeOnlyPaid) };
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
