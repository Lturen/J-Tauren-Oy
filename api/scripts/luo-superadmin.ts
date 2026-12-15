// Luo superadminin ja tulostaa arvotun salasanan kerran. Vaihda salasana ensimmäisen kirjautumisen jälkeen.
// Käyttö: npm run luo:superadmin -- "Nimi" sahkoposti@example.com
import { randomBytes } from 'node:crypto'
import { hashPassword } from '../src/auth.ts'
import { createPrisma } from '../src/db.ts'
import { uusiKayttajaSchema } from '../src/validation.ts'

const { nimi, email, salasana } = uusiKayttajaSchema.parse({
  nimi: process.argv[2],
  email: process.argv[3],
  salasana: randomBytes(12).toString('base64url'),
})

const prisma = createPrisma(process.env.DATABASE_URL!)
try {
  await prisma.kayttaja.create({ data: { nimi, email, salasanaHash: await hashPassword(salasana), rooli: 'SUPERADMIN' } })
  console.log(`Superadmin luotu.\n  Sähköposti: ${email}\n  Salasana:   ${salasana}`)
} finally {
  await prisma.$disconnect()
}
