import type { PrismaClient } from "@prisma/client";
import type { ContentBlockRow, ContentRepository } from "./content.service.js";

export class PrismaContentRepository implements ContentRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findByLocales(locales: readonly string[]): Promise<ContentBlockRow[]> {
    return this.prisma.contentBlock.findMany({
      where: { locale: { in: [...locales] } },
      select: { key: true, locale: true, value: true, updatedAt: true },
    });
  }
}
