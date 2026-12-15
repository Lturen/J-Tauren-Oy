// Poistaa säilytysajan ylittäneet yhteydenotot (GDPR: tietoja ei säilytetä tarpeettomasti)
import { createPrisma } from '../src/db.ts'

const months = Number(process.env.RETENTION_MONTHS ?? 24)
if (!Number.isInteger(months) || months < 1) throw new Error('RETENTION_MONTHS täytyy olla positiivinen kokonaisluku')

const limit = new Date()
limit.setMonth(limit.getMonth() - months)

const prisma = createPrisma(process.env.DATABASE_URL!)
const { count } = await prisma.yhteydenotto.deleteMany({ where: { luotu: { lt: limit } } })
console.log(`Poistettu ${count} yli ${months} kk vanhaa yhteydenottoa.`)
await prisma.$disconnect()
