export type DiscoveryPageSlot = "primary" | "noWork";

export interface DiscoveryPageSlotPlan {
  primarySkip: number;
  noWorkSkip: number;
  primaryTake: number;
  noWorkTake: number;
  slots: DiscoveryPageSlot[];
}

/** Interleave a fair no-work rotation without dropping or repeating paginated results. */
export function planDiscoveryPageSlots(input: {
  page: number;
  limit: number;
  total: number;
  primaryTotal: number;
  noWorkTotal: number;
}): DiscoveryPageSlotPlan {
  const { page, limit, total, primaryTotal, noWorkTotal } = input;
  const skip = (page - 1) * limit;
  const noWorkRotationSlotsBeforePage = Math.min(Math.floor(skip / 12), noWorkTotal);
  const primarySkip = Math.min(primaryTotal, skip - noWorkRotationSlotsBeforePage);
  const noWorkSkip = skip - primarySkip;
  const slots: DiscoveryPageSlot[] = [];
  let primaryTake = 0;
  let noWorkTake = 0;

  for (let pageOffset = 0; pageOffset < limit && skip + pageOffset < total; pageOffset += 1) {
    const isRotationSlot = (skip + pageOffset + 1) % 12 === 0;
    if (isRotationSlot && noWorkSkip + noWorkTake < noWorkTotal) {
      noWorkTake += 1;
      slots.push("noWork");
    } else if (primarySkip + primaryTake < primaryTotal) {
      primaryTake += 1;
      slots.push("primary");
    } else if (noWorkSkip + noWorkTake < noWorkTotal) {
      noWorkTake += 1;
      slots.push("noWork");
    } else {
      break;
    }
  }

  return { primarySkip, noWorkSkip, primaryTake, noWorkTake, slots };
}
