// Lähettää testiviestin samoilla asetuksilla kuin kirjautumiskoodit. Käyttö: npm run testaa:posti -- oma@osoite.fi
import { loadConfig } from '../src/config.ts'
import { createMailer } from '../src/mail.ts'

const email = process.argv[2]
if (!email) throw new Error('Anna vastaanottajan osoite.')
const config = loadConfig()
if (!config.smtp && !config.resendApiKey) throw new Error('Sähköpostin asetukset puuttuvat (SMTP_HOST).')
try {
  await createMailer(config).sendCode(email, '000000')
  console.log(`Testiviesti lähetetty: ${email} (koodi 000000 on vain esimerkki).`)
} catch (err) {
  console.error('Lähetys epäonnistui:', err instanceof Error ? err.message : err)
  process.exitCode = 1
}
