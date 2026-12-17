// Deduct CA from the earliest DP installments, then loan takeout.
function deductCashAdvanceFromSchedule_(dpAmounts, loanAmount, cashAdvance) {
  let remaining = Math.max(
    0,
    Math.round((Number(cashAdvance) || 0) * 100)
  );

  const deduct = function(amount) {
    const cents = Math.max(
      0,
      Math.round((Number(amount) || 0) * 100)
    );
    const applied = Math.min(cents, remaining);
    remaining -= applied;
    return (cents - applied) / 100;
  };

  return {
    dpAmounts: dpAmounts.map(deduct),
    loanAmount: deduct(loanAmount),
    unrecoveredAdvance: remaining / 100
  };
}