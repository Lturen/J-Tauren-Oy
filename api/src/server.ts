import { createApp } from './app.ts'
import { loadConfig } from './config.ts'
import { createPrisma, createRepository } from './db.ts'
import { createHallinta } from './hallinta.ts'
import { createMailer } from './mail.ts'

const config = loadConfig()
const prisma = createPrisma(config.databaseUrl)

const mailer = createMailer(config)

const app = createApp({
  repository: createRepository(prisma),
  mailer,
  allowedOrigins: config.allowedOrigins,
  trustProxy: config.trustProxy,
  hallinta: createHallinta({ prisma, mailer, allowedOrigins: config.allowedOrigins, secureCookies: config.production }),
})

const server = app.listen(config.port, () => console.log(`API kuuntelee portissa ${config.port}`))

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => prisma.$disconnect().finally(() => process.exit(0))))
}
