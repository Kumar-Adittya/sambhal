/**
 * Budget helpers — Meta Marketing API expects integer amounts in the Ad Account
 * currency's minor units (typically *100). Sambhal stores major units (e.g. INR rupees).
 * Never silently increase budgets; never invent FX conversions.
 */

export type BudgetInput = {
  dailyBudget?: number | null;
  lifetimeBudget?: number | null;
  currency?: string | null;
};

export type BudgetValidation = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  currency: string;
  dailyBudget: number | null;
  lifetimeBudget: number | null;
  maxConfiguredSpend: number | null;
  periodLabel: string;
};

export function normalizeCurrency(raw?: string | null) {
  const c = String(raw || "INR").trim().toUpperCase();
  return c || "INR";
}

/** Minor units for Meta API. Standard ISO currencies use 100. */
export function toMetaBudgetUnits(major: number, currency: string) {
  if (!Number.isFinite(major) || major < 0) {
    throw new Error("invalid_budget_amount");
  }
  // Standard ISO currencies use 100 minor units. currency retained for future odd-scale currencies.
  void currency;
  return Math.round(major * 100);
}

export function fromMetaBudgetUnits(minor: number | string | null | undefined) {
  if (minor == null || minor === "") return null;
  const n = Number(minor);
  if (!Number.isFinite(n)) return null;
  return n / 100;
}

export function validateBudget(input: BudgetInput): BudgetValidation {
  const currency = normalizeCurrency(input.currency);
  const errors: string[] = [];
  const warnings: string[] = [];
  const daily =
    input.dailyBudget == null || input.dailyBudget === ("" as unknown)
      ? null
      : Number(input.dailyBudget);
  const lifetime =
    input.lifetimeBudget == null || input.lifetimeBudget === ("" as unknown)
      ? null
      : Number(input.lifetimeBudget);

  if (daily != null && (!Number.isFinite(daily) || daily <= 0)) {
    errors.push("Daily budget must be a positive number in account currency major units.");
  }
  if (lifetime != null && (!Number.isFinite(lifetime) || lifetime <= 0)) {
    errors.push("Lifetime budget must be a positive number in account currency major units.");
  }
  if (daily != null && lifetime != null) {
    errors.push("Set either daily_budget or lifetime_budget, not both.");
  }
  if (daily == null && lifetime == null) {
    errors.push("A daily or lifetime budget is required before publish.");
  }
  if (daily != null && daily < 50 && currency === "INR") {
    warnings.push("Daily budget is below ₹50 — Meta may reject very low budgets.");
  }

  let maxConfiguredSpend: number | null = null;
  let periodLabel = "unset";
  if (daily != null && Number.isFinite(daily)) {
    maxConfiguredSpend = daily;
    periodLabel = `daily ${currency} ${daily}`;
  } else if (lifetime != null && Number.isFinite(lifetime)) {
    maxConfiguredSpend = lifetime;
    periodLabel = `lifetime ${currency} ${lifetime}`;
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    currency,
    dailyBudget: daily != null && Number.isFinite(daily) ? daily : null,
    lifetimeBudget: lifetime != null && Number.isFinite(lifetime) ? lifetime : null,
    maxConfiguredSpend,
    periodLabel,
  };
}

export function budgetIncreaseRequiresConfirm(
  previous: BudgetInput,
  next: BudgetInput,
): boolean {
  const prevDaily = previous.dailyBudget != null ? Number(previous.dailyBudget) : null;
  const nextDaily = next.dailyBudget != null ? Number(next.dailyBudget) : null;
  const prevLife = previous.lifetimeBudget != null ? Number(previous.lifetimeBudget) : null;
  const nextLife = next.lifetimeBudget != null ? Number(next.lifetimeBudget) : null;
  if (nextDaily != null && prevDaily != null && nextDaily > prevDaily) return true;
  if (nextLife != null && prevLife != null && nextLife > prevLife) return true;
  if (prevDaily != null && nextLife != null && nextLife > prevDaily) return true;
  return false;
}
