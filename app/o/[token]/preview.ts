import 'server-only'
import { prisma } from '@/lib/core/db'
import { orderPreview, type SharePreview } from '@/lib/share/share'
import { isSukiToken } from '@/lib/suki/suki-token'

/**
 * An order link's preview: the suki's name and the current week. A link that does not work,
 * or an archived suki's, gets the plain one, which says nothing about anyone.
 */
export async function orderLinkPreview(token: string): Promise<SharePreview> {
  const suki = isSukiToken(token)
    ? await prisma.suki.findUnique({ where: { token }, select: { name: true, active: true } })
    : null
  if (!suki?.active) return orderPreview(null, null)
  const week = await prisma.week.findFirst({ orderBy: { cutoffAt: 'desc' }, select: { cutoffAt: true } })
  return orderPreview(suki.name, week?.cutoffAt ?? null)
}
