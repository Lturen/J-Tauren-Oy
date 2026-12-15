import cors from 'cors'
import express, { type NextFunction, type Request, type Response, type Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import multer from 'multer'
import type { Mailer } from './mail.ts'
import type { Repository } from './db.ts'
import { contactSchema } from './validation.ts'

type Options = {
  repository: Repository
  mailer: Mailer
  allowedOrigins: string[]
  trustProxy?: number
  rateLimitMax?: number
  hallinta?: Router
}

const viesti = (err: unknown) => (err instanceof Error ? err.message : err)

export function createApp({ repository, mailer, allowedOrigins, trustProxy = 0, rateLimitMax = 5, hallinta }: Options) {
  const app = express()
  app.set('trust proxy', trustProxy)
  app.use(helmet())
  app.use(cors({ origin: allowedOrigins, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], credentials: true }))

  // Ei koske tietokantaan, jotta herätyskutsu ei kuluta tietokannan laskenta-aikaa
  app.get('/health', (req, res) => res.json({ ok: true }))

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: rateLimitMax,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { ok: false, error: 'Liian monta lähetystä. Yritä hetken päästä uudelleen tai soita.' },
  })

  // CORS yksin ei estä lomakelähetystä muilta sivuilta, joten vieras Origin hylätään
  const checkOrigin = (req: Request, res: Response, next: NextFunction) => {
    const origin = req.get('origin')
    if (origin && !allowedOrigins.includes(origin)) return void res.status(403).json({ ok: false, error: 'Kielletty lähde.' })
    next()
  }

  const parsers = [
    express.json({ limit: '20kb' }),
    express.urlencoded({ extended: false, limit: '20kb' }),
    multer({ limits: { fields: 20, fieldSize: 20_000 } }).none(), // selaimen FormData
  ]

  app.post('/api/contact', checkOrigin, limiter, ...parsers, async (req, res) => {
    const body = req.body ?? {}

    // Honeypot: botti täyttää piilokentän. Vastataan onnistumisella, mutta ei tehdä mitään.
    if (body._gotcha) return res.json({ ok: true })

    const parsed = contactSchema.safeParse(body)
    if (!parsed.success) {
      const fields = [...new Set(parsed.error.issues.map((i) => i.path[0]))]
      return res.status(400).json({ ok: false, error: 'Tarkista lomakkeen kentät.', fields })
    }

    const { gdpr, ...data } = parsed.data
    // IPv4-osoite voi tulla muodossa ::ffff:1.2.3.4
    const ipOsoite = req.ip?.replace(/^::ffff:/, '') ?? null
    const contact = { ...data, suostumusAika: new Date(), ipOsoite }

    let saved = null
    try {
      saved = await repository.create(contact)
    } catch (err) {
      console.error('Tallennus tietokantaan epäonnistui:', viesti(err))
    }

    let sent = false
    try {
      await mailer.send(contact)
      sent = true
    } catch (err) {
      console.error('Sähköpostin lähetys epäonnistui:', viesti(err))
    }

    if (saved) {
      await repository
        .setEmailStatus(saved.id, sent ? 'LAHETETTY' : 'EPAONNISTUI')
        .catch((err) => console.error('Tilan päivitys epäonnistui:', viesti(err)))
    }

    // Onnistuminen = viesti meni perille sähköpostiin
    if (!sent) return res.status(502).json({ ok: false, error: 'Lähetys epäonnistui. Soita 040 140 0847.' })
    res.status(201).json({ ok: true })
  })

  if (hallinta) app.use('/api/hallinta', hallinta)

  app.use((req, res) => void res.status(404).json({ ok: false, error: 'Ei löydy.' }))

  app.use((err: Error & { status?: number }, req: Request, res: Response, next: NextFunction) => {
    const status = err.status || (err instanceof multer.MulterError ? 400 : 500)
    if (status >= 500) console.error(err)
    res.status(status).json({ ok: false, error: status >= 500 ? 'Palvelinvirhe.' : 'Virheellinen pyyntö.' })
  })

  return app
}
