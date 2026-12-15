import { existsSync } from 'node:fs'
import { defineConfig } from 'prisma/config'

if (existsSync('.env')) process.loadEnvFile('.env')

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // Migraatiot ajetaan suoralla yhteydellä, jos sellainen on annettu (Neon: DIRECT_URL)
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || '',
  },
})
