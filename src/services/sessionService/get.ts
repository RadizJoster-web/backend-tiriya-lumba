import { prisma } from '../../config/prisma';
import { getSessionFilterSchema } from './sessionSchema';

export const getSessionsService = async (query: unknown) => {
  const { locationId, areaId, dayOfWeek } = getSessionFilterSchema.parse(query);

  const whereClause: Record<string, unknown> = {};
  if (dayOfWeek) {
    whereClause.dayOfWeek = dayOfWeek;
  }

  if (locationId) {
    whereClause.OR = [{ locationId }, { locationId: null }];
  } else if (areaId) {
    const locs = await prisma.location.findMany({
      where: { areaId },
      select: { id: true },
    });
    const locIds = locs.map((l) => l.id);
    whereClause.OR = [{ locationId: { in: locIds } }, { locationId: null }];
  }

  const rows = await prisma.sessionTime.findMany({
    where: whereClause,
    orderBy: [{ startTime: 'asc' }],
  });

  if (areaId && !locationId) {
    const seen = new Set<string>();
    return rows.filter((r) => {
      if (seen.has(r.sessionName)) return false;
      seen.add(r.sessionName);
      return true;
    });
  }

  return rows;
};
