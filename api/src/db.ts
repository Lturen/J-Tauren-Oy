import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient, type Prisma, type SahkopostiTila } from '@prisma/client'

export type Contact = Prisma.YhteydenottoCreateInput
export type Repository = {
  create(data: Contact): Promise<{ id: string }>
  setEmailStatus(id: string, tila: SahkopostiTila): Promise<unknown>
}

export function createPrisma(databaseUrl: string) {
  const adapter = new PrismaPg({ connectionString: databaseUrl, connectionTimeoutMillis: 10_000 })
  return new PrismaClient({ adapter })
}

export function createRepository(prisma: PrismaClient): Repository {
  return {
    create: (data) => prisma.yhteydenotto.create({ data }),
    setEmailStatus: (id, sahkopostiTila) => prisma.yhteydenotto.update({ where: { id }, data: { sahkopostiTila } }),
  }
}
