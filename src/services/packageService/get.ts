import { prisma } from '../../config/prisma';

export const getPackagesService = async () => {
  return prisma.package.findMany({
    select: {
      id: true,
      price: true,
      registrationFee: true,
      type: true,
      ageCategory: true,
      sessionCount: true,
      description: true,
      locationId: true,
      location: {
        select: {
          id: true,
          name: true,
          category: true,
          mapUrl: true,
          imageUrl: true,
          ticketInfo: true,
          area: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  });
};
