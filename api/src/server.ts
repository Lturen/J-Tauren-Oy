import { createApp } from './app.ts'
import { loadConfig } from './config.ts'
import { createPrisma, createRepository } from './db.ts'
import { createHallinta } from './hallinta.ts'
import { createMailer } from './mail.ts'
import { createTapahtumat } from './tapahtumat.ts'

const config = loadConfig()
const prisma = createPrisma(config.databaseUrl)

const mailer = createMailer(config)
const tapahtumat = createTapahtumat(prisma)

if (config.production && !config.smtp && !config.resendApiKey) {
  console.warn('Sähköpostin asetukset puuttuvat: kirjautumiskoodit tulostetaan tähän lokiin.')
}

const app = createApp({
  repository: createRepository(prisma),
  mailer,
  allowedOrigins: config.allowedOrigins,
  trustProxy: config.trustProxy,
  hallinta: createHallinta({ prisma, mailer, tapahtumat, liiteKansio: config.liiteKansio, allowedOrigins: config.allowedOrigins, secureCookies: config.production }),
})

const server = app.listen(config.port, () => console.log(`API kuuntelee portissa ${config.port}`))

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => prisma.$disconnect().finally(() => process.exit(0)))
    tapahtumat.sulje() // muuten avoimet yhteydet estäisivät sammumisen
  })
}
