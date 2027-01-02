import { PlatformCommission } from "../../models/payments.js";

export interface CommissionRule {
  percentageBps: number; // 1000 = 10%
  fixedFeePaise: number;
  minCommissionPaise: number;
  maxCommissionPaise: number | null;
}

export interface CommissionBreakdown {
  grossAmountPaise: number;
  commissionPaise: number;
  organizerPayablePaise: number;
  rule: CommissionRule;
}

const DEFAULT_FALLBACK_RULE: CommissionRule = {
  percentageBps: 1000, // 10% default if no DB rule configured yet
  fixedFeePaise: 0,
  minCommissionPaise: 0,
  maxCommissionPaise: null,
};

export function calculateCommission(
  grossAmountPaise: number,
  rule: CommissionRule,
): CommissionBreakdown {
  const safeGross = Math.max(0, Math.round(grossAmountPaise));
  let commission =
    Math.round((safeGross * rule.percentageBps) / 10000) + rule.fixedFeePaise;

  if (commission < rule.minCommissionPaise) {
    commission = rule.minCommissionPaise;
  }
  if (
    rule.maxCommissionPaise !== null &&
    rule.maxCommissionPaise >= 0 &&
    commission > rule.maxCommissionPaise
  ) {
    commission = rule.maxCommissionPaise;
  }
  if (commission > safeGross) {
    commission = safeGross;
  }

  return {
    grossAmountPaise: safeGross,
    commissionPaise: commission,
    organizerPayablePaise: safeGross - commission,
    rule,
  };
}

export async function resolveCommissionRule(
  organizationId: string,
  eventId: string,
): Promise<CommissionRule> {
  const [eventRule, orgRule, defaultRule] = await Promise.all([
    PlatformCommission.findOne({ scope: "EVENT", eventId, isActive: true }).lean(),
    PlatformCommission.findOne({
      scope: "ORGANIZATION",
      organizationId,
      isActive: true,
    }).lean(),
    PlatformCommission.findOne({ scope: "DEFAULT", isActive: true }).lean(),
  ]);

  const selected = eventRule || orgRule || defaultRule;
  if (!selected) return DEFAULT_FALLBACK_RULE;

  return {
    percentageBps: Number(selected.percentageBps) || 0,
    fixedFeePaise: Number(selected.fixedFeePaise) || 0,
    minCommissionPaise: Number(selected.minCommissionPaise) || 0,
    maxCommissionPaise:
      selected.maxCommissionPaise === null ||
      selected.maxCommissionPaise === undefined
        ? null
        : Number(selected.maxCommissionPaise),
  };
}
