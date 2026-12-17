import { randomUUID } from 'node:crypto'
import { mkdir, rm, statfs, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Router, type NextFunction, type Request, type Response } from 'express'
import multer from 'multer'
import type { PrismaClient } from '@prisma/client'
import { HttpError, onKoodi, parse, type Res } from './http.ts'
import { autoSchema, rekisterinumeroSchema } from './validation.ts'

const MAX_KOKO = 10 * 1024 * 1024
// Levyä jätetään aina tietokannalle ja varmuuskopioille
const VAPAATA_VAHINTAAN = 2 * 1024 ** 3

// Tyyppi päätellään sisällöstä, ei tiedoston nimestä tai selaimen ilmoituksesta
function tunnistaTyyppi(b: Buffer) {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  if (b.toString('latin1', 0, 5) === '%PDF-') return 'application/pdf'
  return null
}

const vainSuperadmin = (req: Request, res: Res, next: NextFunction) => {
  if (res.locals.kayttaja.rooli !== 'SUPERADMIN') throw new HttpError(403, 'Vain superadmin voi poistaa auton.')
  next()
}

// Reitit vaativat kirjautumisen: ne liitetään hallinta.ts:ssä istunnon tarkistuksen jälkeen
export function createAutot({ prisma, liiteKansio }: { prisma: PrismaClient; liiteKansio: string }) {
  const router = Router()
  const kansio = path.resolve(liiteKansio)
  const tiedosto = (id: string) => path.join(kansio, id)
  const poistaTiedostot = (ids: string[]) =>
    Promise.all(ids.map((id) => rm(tiedosto(id), { force: true }).catch((err) => console.error('Liitteen poisto levyltä epäonnistui:', err.message))))
  const vapaana = async () => {
    await mkdir(kansio, { recursive: true })
    const { bavail, bsize } = await statfs(kansio)
    return bavail * bsize
  }
  const rek = (req: Request) => parse(rekisterinumeroSchema, req.params.rek)
  const varattu = (err: unknown) => {
    if (onKoodi(err, 'P2002')) throw new HttpError(409, 'Tällä rekisterinumerolla on jo auto.')
    throw err
  }

  router.get('/autot', async (req, res) => {
    const [autot, { _sum }, vapaa] = await Promise.all([
      prisma.auto.findMany({
        orderBy: { rekisterinumero: 'asc' },
        select: { rekisterinumero: true, tiedot: true, muokattu: true, _count: { select: { huoltoajat: true, liitteet: true } } },
      }),
      prisma.liite.aggregate({ _sum: { koko: true } }),
      vapaana(),
    ])
    res.json({ autot, tila: { kaytetty: _sum.koko ?? 0, vapaana: Math.max(0, vapaa - VAPAATA_VAHINTAAN) } })
  })

  router.get('/autot/:rek', async (req, res) => {
    const auto = await prisma.auto.findUnique({
      where: { rekisterinumero: rek(req) },
      include: {
        huoltoajat: { orderBy: { alku: 'desc' }, select: { id: true, alku: true, asiakas: true, tyo: true, lisatiedot: true, tila: true } },
        liitteet: { orderBy: { luotu: 'desc' }, include: { luoja: { select: { nimi: true } } } },
      },
    })
    if (!auto) throw new HttpError(404, 'Autoa ei löydy.')
    res.json(auto)
  })

  router.post('/autot', async (req, res) => {
    res.status(201).json(await prisma.auto.create({ data: parse(autoSchema, req.body) }).catch(varattu))
  })

  router.put('/autot/:rek', async (req, res) => {
    const data = parse(autoSchema, req.body)
    res.json(await prisma.auto.update({ where: { rekisterinumero: rek(req) }, data }).catch(varattu))
  })

  router.delete('/autot/:rek', vainSuperadmin, async (req, res) => {
    const rekisterinumero = rek(req)
    const liitteet = await prisma.liite.findMany({ where: { rekisterinumero }, select: { id: true } })
    try {
      await prisma.auto.delete({ where: { rekisterinumero } })
    } catch (err) {
      if (onKoodi(err, 'P2003') || onKoodi(err, 'P2011')) throw new HttpError(409, 'Autolla on huoltoaikoja, joten sitä ei voi poistaa.')
      throw err
    }
    await poistaTiedostot(liitteet.map((l) => l.id))
    res.json({ ok: true })
  })

  // --- Liitteet ---

  const lataus = multer({ limits: { fileSize: MAX_KOKO, files: 1, fields: 0 }, defParamCharset: 'utf8' }).single('tiedosto')

  router.post('/autot/:rek/liitteet', lataus, async (req: Request, res: Res) => {
    const rekisterinumero = rek(req)
    if (!req.file?.size) throw new HttpError(400, 'Valitse tiedosto.')
    const { buffer, size } = req.file
    const tyyppi = tunnistaTyyppi(buffer)
    if (!tyyppi) throw new HttpError(400, 'Vain kuvat (JPG, PNG, WebP) ja PDF-tiedostot käyvät.')
    if ((await vapaana()) - size < VAPAATA_VAHINTAAN) throw new HttpError(507, 'Palvelimen levytila on lopussa. Poista vanhoja liitteitä.')

    const id = randomUUID()
    const nimi = req.file.originalname.replace(/\p{C}/gu, '').trim().slice(-150) || 'liite'
    await writeFile(tiedosto(id), buffer, { flag: 'wx', mode: 0o600 })
    try {
      const liite = await prisma.liite.create({ data: { id, rekisterinumero, nimi, tyyppi, koko: size, luojaId: res.locals.kayttaja.id } })
      res.status(201).json(liite)
    } catch (err) {
      await poistaTiedostot([id])
      throw err
    }
  })

  router.get('/liitteet/:id', async (req, res) => {
    const liite = await prisma.liite.findUnique({ where: { id: req.params.id } })
    if (!liite) throw new HttpError(404, 'Liitettä ei löydy.')
    // Selain saa säilyttää tiedoston, mutta kysyy joka kerta luvan (304), joten uloskirjautunut ei näe sitä
    res.set({
      'Cache-Control': 'private, no-cache',
      'Content-Type': liite.tyyppi,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(liite.nimi).replace(/['()*]/g, (m) => `%${m.charCodeAt(0).toString(16)}`)}`,
      'Cross-Origin-Resource-Policy': 'same-site',
    })
    // Selaimen PDF-katselin ei toimi helmetin oletussäännöillä
    if (liite.tyyppi === 'application/pdf') res.removeHeader('Content-Security-Policy')
    await new Promise<void>((resolve, reject) =>
      res.sendFile(liite.id, { root: kansio, cacheControl: false }, (err) => {
        if (!err || res.headersSent) return resolve()
        for (const h of ['Content-Disposition', 'Content-Type']) res.removeHeader(h)
        reject(new HttpError(404, 'Tiedosto puuttuu palvelimelta.'))
      }),
    )
  })

  router.delete('/liitteet/:id', async (req, res: Res) => {
    const { kayttaja } = res.locals
    const liite = await prisma.liite.findUnique({ where: { id: req.params.id } })
    if (!liite) throw new HttpError(404, 'Liitettä ei löydy.')
    if (liite.luojaId !== kayttaja.id && kayttaja.rooli !== 'SUPERADMIN') throw new HttpError(403, 'Vain liitteen lisääjä tai superadmin voi poistaa sen.')
    await prisma.liite.delete({ where: { id: liite.id } })
    await poistaTiedostot([liite.id])
    res.json({ ok: true })
  })

  router.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!(err instanceof multer.MulterError)) return next(err)
    const iso = err.code === 'LIMIT_FILE_SIZE'
    next(new HttpError(iso ? 413 : 400, iso ? 'Tiedosto on liian iso. Suurin koko on 10 Mt.' : 'Tiedoston lähetys epäonnistui.'))
  })

  return router
}
