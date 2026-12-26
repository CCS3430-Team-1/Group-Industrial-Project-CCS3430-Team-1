import type { Prisma, PrismaClient } from "@prisma/client";
import type { ContentBlockRow, ContentBlockUpdate, ContentRepository } from "./content.service.js";

export class PrismaContentRepository implements ContentRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findByLocales(locales: readonly string[]): Promise<ContentBlockRow[]> {
    return this.prisma.contentBlock.findMany({
      where: { locale: { in: [...locales] } },
      select: { key: true, locale: true, value: true, updatedAt: true },
    });
  }

  async save(locale: string, blocks: readonly ContentBlockUpdate[], updatedBy: string): Promise<void> {
    await this.prisma.$transaction(
      blocks.map(({ key, value }) => {
        const data = { value: value as Prisma.InputJsonValue, updatedBy };
        return this.prisma.contentBlock.upsert({
          where: { key_locale: { key, locale } },
          update: data,
          create: { key, locale, ...data },
        });
      }),
    );
  }
}
