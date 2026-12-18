import { Router, json, type CookieOptions, type NextFunction, type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { Kayttaja, PrismaClient } from '@prisma/client'
import { SESSION_COOKIE, SESSION_MS, createCode, createSession, findSession, hashPassword, readCookie, useCode, verifyPassword } from './auth.ts'
import { createAutot } from './autot.ts'
import { HttpError, onKoodi, parse, type Res } from './http.ts'
import type { CodeMailer } from './mail.ts'
import type { Tapahtumat } from './tapahtumat.ts'
import {
  huoltoaikaSchema, kayttajaMuutosSchema, kirjautuminenSchema, koodiSchema, muistiinpanoSchema, salasananVaihtoSchema, uusiKayttajaSchema, valiSchema,
} from './validation.ts'

type Options = { prisma: PrismaClient; mailer: CodeMailer; tapahtumat: Tapahtumat; liiteKansio: string; allowedOrigins: string[]; secureCookies: boolean; loginLimitMax?: number }

const julkinen = ({ id, nimi, email, rooli, aktiivinen }: Kayttaja) => ({ id, nimi, email, rooli, aktiivinen })
const paivaTekstina = <T extends { paiva: Date }>(m: T) => ({ ...m, paiva: m.paiva.toISOString().slice(0, 10) })

export function createHallinta({ prisma, mailer, tapahtumat, liiteKansio, allowedOrigins, secureCookies, loginLimitMax = 10 }: Options) {
  const router = Router()
  const cookie: CookieOptions = { httpOnly: true, secure: secureCookies, sameSite: 'strict', path: '/api/hallinta' }

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    // CSRF-suoja SameSite-evästeen lisäksi: muutokset vain omilta sivuilta
    const origin = req.get('origin')
    if (req.method !== 'GET' && (!origin || !allowedOrigins.includes(origin))) throw new HttpError(403, 'Kielletty lähde.')
    next()
  })
  router.use(json({ limit: '100kb' }))

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: loginLimitMax,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { ok: false, error: 'Liian monta yritystä. Yritä uudelleen 15 minuutin päästä.' },
  })

  // Tuntemattomallekin tunnukselle lasketaan tiiviste, ettei vastausaika paljasta olemassa olevia tunnuksia
  const tyhjaHash = hashPassword('ei-kaytossa')

  router.post('/kirjaudu', loginLimiter, async (req, res) => {
    const { email, salasana } = parse(kirjautuminenSchema, req.body)
    const kayttaja = await prisma.kayttaja.findUnique({ where: { email } })
    const oikein = await verifyPassword(salasana, kayttaja?.salasanaHash ?? (await tyhjaHash))
    if (!kayttaja || !oikein || !kayttaja.aktiivinen) throw new HttpError(401, 'Väärä sähköposti tai salasana.')
    const uusi = await createCode(prisma, kayttaja.id)
    if (!uusi) throw new HttpError(429, 'Koodeja on pyydetty liian monta. Yritä myöhemmin uudelleen.')
    try {
      await mailer.sendCode(kayttaja.email, uusi.koodi)
    } catch (err) {
      console.error('Kirjautumiskoodin lähetys epäonnistui:', err instanceof Error ? err.message : err)
      throw new HttpError(502, 'Koodin lähetys sähköpostiin epäonnistui. Yritä hetken päästä uudelleen.')
    }
    res.json({ haaste: uusi.haaste })
  })

  // Istunto syntyy vasta, kun myös sähköpostiin lähetetty koodi on oikein
  router.post('/vahvista', loginLimiter, async (req, res) => {
    const { haaste, koodi } = parse(koodiSchema, req.body)
    const kayttaja = await useCode(prisma, haaste, koodi)
    if (!kayttaja) throw new HttpError(401, 'Koodi on väärä tai vanhentunut.')
    const token = await createSession(prisma, kayttaja.id)
    res.cookie(SESSION_COOKIE, token, { ...cookie, maxAge: SESSION_MS }).json(julkinen(kayttaja))
  })

  // Kaikki tästä eteenpäin vaatii kirjautumisen
  router.use(async (req: Request, res: Res, next: NextFunction) => {
    const istunto = await findSession(prisma, readCookie(req.get('cookie'), SESSION_COOKIE))
    if (!istunto) throw new HttpError(401, 'Kirjaudu sisään.')
    res.locals.kayttaja = istunto.kayttaja
    res.locals.istuntoId = istunto.id
    next()
  })

  router.get('/mina', (req, res: Res) => {
    res.json(julkinen(res.locals.kayttaja))
  })

  router.post('/ulos', async (req, res: Res) => {
    await prisma.istunto.deleteMany({ where: { id: res.locals.istuntoId } })
    res.clearCookie(SESSION_COOKIE, cookie).json({ ok: true })
  })

  router.post('/salasana', loginLimiter, async (req, res: Res) => {
    const { nykyinen, uusi } = parse(salasananVaihtoSchema, req.body)
    const { kayttaja, istuntoId } = res.locals
    if (!(await verifyPassword(nykyinen, kayttaja.salasanaHash))) throw new HttpError(400, 'Nykyinen salasana on väärä.')
    const salasanaHash = await hashPassword(uusi)
    await prisma.$transaction([
      prisma.kayttaja.update({ where: { id: kayttaja.id }, data: { salasanaHash } }),
      prisma.istunto.deleteMany({ where: { kayttajaId: kayttaja.id, id: { not: istuntoId } } }),
    ])
    res.json({ ok: true })
  })

  // --- Reaaliaikaiset päivitykset ---

  router.get('/tapahtumat', (req, res: Res) => tapahtumat.avaa(res))

  // Onnistuneesta muutoksesta kerrotaan kaikille, joilla hallinta on auki
  router.use(['/huoltoajat', '/muistiinpanot', '/autot', '/liitteet'], (req: Request, res: Res, next: NextFunction) => {
    if (req.method !== 'GET') {
      res.on('finish', () => {
        if (res.statusCode < 300) tapahtumat.laheta({ uusiHuolto: res.locals.uusiHuolto }, res.locals.istuntoId)
      })
    }
    next()
  })

  // --- Kalenteri ---

  router.get('/kalenteri', async (req, res) => {
    const { alku, loppu } = parse(valiSchema, req.query)
    const luoja = { select: { nimi: true } }
    const [huoltoajat, muistiinpanot] = await Promise.all([
      prisma.huoltoaika.findMany({ where: { alku: { lt: loppu }, loppu: { gt: alku } }, orderBy: { alku: 'asc' }, include: { luoja } }),
      prisma.muistiinpano.findMany({ where: { paiva: { gte: alku, lte: loppu } }, orderBy: { luotu: 'asc' }, include: { luoja } }),
    ])
    res.json({ huoltoajat, muistiinpanot: muistiinpanot.map(paivaTekstina) })
  })

  // Palauttaa true ja vastaa 409, jos aika menee päällekkäin eikä käyttäjä ole hyväksynyt sitä
  async function paallekkain(res: Response, aika: { alku: Date; loppu: Date; kokoPaiva: boolean; tila: string }, salli: boolean, omaId?: string) {
    // Keikalla ei ole kellonaikaa, joten se ei mene minkään kanssa päällekkäin
    if (salli || aika.kokoPaiva || aika.tila === 'PERUTTU') return false
    const muut = await prisma.huoltoaika.findMany({
      where: { alku: { lt: aika.loppu }, loppu: { gt: aika.alku }, kokoPaiva: false, tila: { not: 'PERUTTU' }, id: { not: omaId } },
      select: { id: true, alku: true, loppu: true, asiakas: true, tyo: true },
      orderBy: { alku: 'asc' },
    })
    if (!muut.length) return false
    res.status(409).json({ ok: false, error: 'Aika menee päällekkäin toisen huollon kanssa.', paallekkaiset: muut })
    return true
  }

  router.post('/huoltoajat', async (req, res: Res) => {
    const { salliPaallekkain, ...data } = parse(huoltoaikaSchema, req.body)
    if (await paallekkain(res, data, salliPaallekkain)) return
    const huolto = await prisma.huoltoaika.create({ data: { ...data, luojaId: res.locals.kayttaja.id } })
    res.locals.uusiHuolto = { nimi: res.locals.kayttaja.nimi, alku: huolto.alku, kokoPaiva: huolto.kokoPaiva }
    res.status(201).json(huolto)
  })

  router.put('/huoltoajat/:id', async (req, res) => {
    const { salliPaallekkain, ...data } = parse(huoltoaikaSchema, req.body)
    if (await paallekkain(res, data, salliPaallekkain, req.params.id)) return
    res.json(await prisma.huoltoaika.update({ where: { id: req.params.id }, data }))
  })

  router.delete('/huoltoajat/:id', async (req, res) => {
    await prisma.huoltoaika.delete({ where: { id: req.params.id } })
    res.json({ ok: true })
  })

  router.post('/muistiinpanot', async (req, res: Res) => {
    const data = parse(muistiinpanoSchema, req.body)
    res.status(201).json(paivaTekstina(await prisma.muistiinpano.create({ data: { ...data, luojaId: res.locals.kayttaja.id } })))
  })

  router.put('/muistiinpanot/:id', async (req, res) => {
    const data = parse(muistiinpanoSchema, req.body)
    res.json(paivaTekstina(await prisma.muistiinpano.update({ where: { id: req.params.id }, data })))
  })

  router.delete('/muistiinpanot/:id', async (req, res) => {
    await prisma.muistiinpano.delete({ where: { id: req.params.id } })
    res.json({ ok: true })
  })

  router.use(createAutot({ prisma, liiteKansio }))

  // --- Käyttäjät: vain superadmin ---

  router.use('/kayttajat', (req: Request, res: Res, next: NextFunction) => {
    if (res.locals.kayttaja.rooli !== 'SUPERADMIN') throw new HttpError(403, 'Vain superadmin voi hallita käyttäjiä.')
    next()
  })

  router.get('/kayttajat', async (req, res) => {
    res.json((await prisma.kayttaja.findMany({ orderBy: [{ rooli: 'asc' }, { nimi: 'asc' }] })).map(julkinen))
  })

  router.post('/kayttajat', async (req, res) => {
    const { salasana, ...data } = parse(uusiKayttajaSchema, req.body)
    const salasanaHash = await hashPassword(salasana)
    try {
      // Rajapinnasta syntyy vain admineja; superadmin luodaan komennolla luo:superadmin
      res.status(201).json(julkinen(await prisma.kayttaja.create({ data: { ...data, salasanaHash, rooli: 'ADMIN' } })))
    } catch (err) {
      if (onKoodi(err, 'P2002')) throw new HttpError(409, 'Sähköposti on jo käytössä.')
      throw err
    }
  })

  router.patch('/kayttajat/:id', async (req, res) => {
    const { salasana, aktiivinen } = parse(kayttajaMuutosSchema, req.body)
    const { id } = req.params
    const data = { aktiivinen, ...(salasana && { salasanaHash: await hashPassword(salasana) }) }
    // Superadminin tunnusta ei voi muuttaa täältä, joten hallintaan pääsy ei voi kadota vahingossa
    const [{ count }] = await prisma.$transaction([
      prisma.kayttaja.updateMany({ where: { id, rooli: 'ADMIN' }, data }),
      prisma.istunto.deleteMany({ where: { kayttajaId: id, kayttaja: { rooli: 'ADMIN' } } }),
      prisma.kirjautumiskoodi.updateMany({ where: { kayttajaId: id, kayttaja: { rooli: 'ADMIN' } }, data: { vanhenee: new Date(0) } }),
    ])
    if (!count) throw new HttpError(404, 'Adminia ei löydy.')
    res.json({ ok: true })
  })

  router.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof HttpError) return void res.status(err.status).json({ ok: false, error: err.message })
    if (onKoodi(err, 'P2003')) return void res.status(400).json({ ok: false, error: 'Autoa ei löydy autorekisteristä.' })
    if (onKoodi(err, 'P2025')) return void res.status(404).json({ ok: false, error: 'Merkintää ei löydy. Se on ehkä jo poistettu.' })
    next(err)
  })

  return router
}
