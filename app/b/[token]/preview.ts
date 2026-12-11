import 'server-only'
import { isBillToken } from '@/lib/bills/bill-token'
import { prisma } from '@/lib/core/db'
import { billPreview, type SharePreview } from '@/lib/share/share'

/**
 * A bill link's preview: whose bill and for which week. Its amount and whether it is paid
 * are not even read. A link that does not work gets the plain preview.
 */
export async function billLinkPreview(token: string): Promise<SharePreview> {
  const bill = isBillToken(token)
    ? await prisma.bill.findUnique({
        where: { token },
        select: { order: { select: { suki: { select: { name: true } }, week: { select: { cutoffAt: true } } } } },
      })
    : null
  return bill ? billPreview(bill.order.suki.name, bill.order.week.cutoffAt) : billPreview(null, null)
}
