import type { PrismaClient } from "@prisma/client";

/**
 * Stops all further charges of a subscription. Used by the donor's cancel link
 * and by the staff site. Cancelling again changes nothing. Returns the time of
 * the first cancellation, or null if there is no such subscription.
 */
export async function cancelSubscriptionById(prisma: PrismaClient, id: string, now: Date): Promise<Date | null> {
  // Conditional, so cancelling twice keeps the first time.
  await prisma.subscription.updateMany({
    where: { id, status: { not: "cancelled" } },
    data: { status: "cancelled", cancelledAt: now, nextChargeOn: null },
  });
  const after = await prisma.subscription.findUnique({ where: { id }, select: { cancelledAt: true } });
  return after && (after.cancelledAt ?? now);
}
