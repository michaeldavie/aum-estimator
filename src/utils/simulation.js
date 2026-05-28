const TIER_BREAKPOINTS = [0, 500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000, Infinity];

function computeTieredFee(portfolio, tierRates) {
  let fee = 0;
  for (let i = 0; i < tierRates.length; i++) {
    if (portfolio <= TIER_BREAKPOINTS[i]) break;
    const slice = Math.min(portfolio, TIER_BREAKPOINTS[i + 1]) - TIER_BREAKPOINTS[i];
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
  } = params;

  const returnRate = realReturn / 100;

  const dataPoints = [];
  let portfolioNoFee = startingValue;
  let portfolioWithFee = startingValue;
  let totalFeesPaid = 0;

  for (let age = currentAge; age <= lifeExpectancy; age++) {
    const isRetired = age >= retirementAge;
    const feeThisYear = computeTieredFee(portfolioWithFee, feeTiers);
    totalFeesPaid += feeThisYear;

    dataPoints.push({
      age,
      withoutFee: Math.max(0, Math.round(portfolioNoFee)),
      withFee: Math.max(0, Math.round(portfolioWithFee)),
      annualFees: Math.round(feeThisYear),
      effectiveRate: portfolioWithFee > 0 ? (feeThisYear / portfolioWithFee) * 100 : 0,
      cumulativeFees: Math.round(totalFeesPaid),
    });

    const cashflow = isRetired ? -retirementSpending : annualContribution;
    portfolioNoFee = portfolioNoFee * (1 + returnRate) + cashflow;
    portfolioWithFee = (portfolioWithFee - feeThisYear) * (1 + returnRate) + cashflow;
  }

  return { dataPoints, totalFeesPaid: Math.round(totalFeesPaid) };
}
