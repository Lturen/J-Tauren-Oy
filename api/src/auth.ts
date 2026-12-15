import { argon2, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { PrismaClient } from '@prisma/client'

const argon2Async = promisify(argon2)

// OWASP:n suositus Argon2id:lle: 19 MiB, 2 kierrosta, 1 säie
const PARAMS = { memory: 19456, passes: 2, parallelism: 1 }
const TAG_LENGTH = 32

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const { memory, passes, parallelism } = PARAMS
  const hash = await argon2Async('argon2id', { message: password, nonce: salt, memory, passes, parallelism, tagLength: TAG_LENGTH })
  return ['argon2id', memory, passes, parallelism, salt.toString('base64url'), hash.toString('base64url')].join('$')
}

export async function verifyPassword(password: string, stored: string) {
  const [, memory, passes, parallelism, salt, hash] = stored.split('$')
  const expected = Buffer.from(hash, 'base64url')
  const actual = await argon2Async('argon2id', {
    message: password,
    nonce: Buffer.from(salt, 'base64url'),
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    tagLength: expected.length,
  })
  return timingSafeEqual(actual, expected)
}

export const SESSION_COOKIE = 'jt_istunto'
export const SESSION_MS = 7 * 24 * 60 * 60 * 1000

const tokenId = (token: string) => createHash('sha256').update(token).digest('hex')

export async function createSession(prisma: PrismaClient, kayttajaId: string) {
  const token = randomBytes(32).toString('base64url')
  await prisma.istunto.deleteMany({ where: { vanhenee: { lt: new Date() } } })
  await prisma.istunto.create({ data: { id: tokenId(token), kayttajaId, vanhenee: new Date(Date.now() + SESSION_MS) } })
  return token
}

export async function findSession(prisma: PrismaClient, token: string | undefined) {
  if (!token) return null
  const istunto = await prisma.istunto.findUnique({ where: { id: tokenId(token) }, include: { kayttaja: true } })
  if (!istunto || istunto.vanhenee <= new Date() || !istunto.kayttaja.aktiivinen) return null
  return istunto
}

export const KOODI_MIN = 10
const KOODI_YRITYKSET = 5
const MINUUTTI = 60 * 1000

// Avaimena selaimen haaste, jota ei tallenneta: 6-numeroista koodia ei voi laskea kannan sisällöstä
const koodiHash = (haaste: string, koodi: string) => createHmac('sha256', haaste).update(koodi).digest('hex')

// Palauttaa null, jos käyttäjälle on lähetetty liian monta koodia
export async function createCode(prisma: PrismaClient, kayttajaId: string) {
  const ennen = (min: number) => new Date(Date.now() - min * MINUUTTI)
  await prisma.kirjautumiskoodi.deleteMany({ where: { luotu: { lt: ennen(24 * 60) } } })
  const [vartissa, paivassa] = await Promise.all([
    prisma.kirjautumiskoodi.count({ where: { kayttajaId, luotu: { gt: ennen(15) } } }),
    prisma.kirjautumiskoodi.count({ where: { kayttajaId } }),
  ])
  if (vartissa >= 5 || paivassa >= 20) return null
  const haaste = randomBytes(32).toString('base64url')
  const koodi = String(randomInt(1_000_000)).padStart(6, '0')
  await prisma.kirjautumiskoodi.create({
    data: { id: tokenId(haaste), kayttajaId, koodiHash: koodiHash(haaste, koodi), vanhenee: ennen(-KOODI_MIN) },
  })
  return { haaste, koodi }
}

// Palauttaa käyttäjän, jos koodi on oikein. Koodi kelpaa kerran, ja yritykset lasketaan atomisesti.
export async function useCode(prisma: PrismaClient, haaste: string, koodi: string) {
  const id = tokenId(haaste)
  const voimassa = { id, vanhenee: { gt: new Date() } }
  const yritys = await prisma.kirjautumiskoodi.updateMany({
    where: { ...voimassa, yritykset: { lt: KOODI_YRITYKSET } },
    data: { yritykset: { increment: 1 } },
  })
  if (!yritys.count) return null
  const rivi = await prisma.kirjautumiskoodi.findUnique({ where: { id }, include: { kayttaja: true } })
  if (!rivi || !rivi.kayttaja.aktiivinen) return null
  if (!timingSafeEqual(Buffer.from(rivi.koodiHash), Buffer.from(koodiHash(haaste, koodi)))) return null
  const kaytto = await prisma.kirjautumiskoodi.updateMany({ where: voimassa, data: { vanhenee: new Date(0) } })
  return kaytto.count ? rivi.kayttaja : null
}

export function readCookie(header: string | undefined, name: string) {
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim()
  }
}
