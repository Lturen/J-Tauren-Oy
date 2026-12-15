// Ajetaan oikeaa PostgreSQL-testikantaa vasten: TEST_DATABASE_URL (kannan sisältö tyhjennetään!)
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, before, beforeEach, test } from 'node:test'
import type { PrismaClient } from '@prisma/client'
import { createApp } from '../src/app.ts'
import { hashPassword } from '../src/auth.ts'
import { createPrisma } from '../src/db.ts'
import { createHallinta } from '../src/hallinta.ts'

const url = process.env.TEST_DATABASE_URL
const opts = { skip: url ? false : 'TEST_DATABASE_URL puuttuu' }
const ORIGIN = 'https://jtauren.com'
const SALASANA = 'oikea-salasana-123'
let prisma: PrismaClient
let koodi = '' // viimeksi "lähetetty" koodi

before(async () => {
  if (!url) return
  if (!new URL(url).pathname.endsWith('_test')) throw new Error('Testikannan nimen pitää päättyä _test')
  prisma = createPrisma(url)
  await prisma.huoltoaika.deleteMany()
  await prisma.muistiinpano.deleteMany()
  await prisma.kayttaja.deleteMany()
  const salasanaHash = await hashPassword(SALASANA)
  await prisma.kayttaja.create({ data: { nimi: 'Super', email: 'super@example.com', salasanaHash, rooli: 'SUPERADMIN' } })
})
beforeEach(async () => { if (url) await prisma.kirjautumiskoodi.deleteMany() }) // nollaa lähetysrajan
after(() => prisma?.$disconnect())

async function setup(t: { after(fn: () => void): void }, loginLimitMax = 100) {
  const app = createApp({
    allowedOrigins: [ORIGIN],
    repository: { create: async () => ({ id: '1' }), setEmailStatus: async () => {} },
    mailer: { send: async () => {} },
    hallinta: createHallinta({ prisma, mailer: { sendCode: async (_, k) => void (koodi = k) }, allowedOrigins: [ORIGIN], secureCookies: true, loginLimitMax }),
  })
  const server = app.listen(0)
  t.after(() => void server.close())
  await new Promise((resolve) => server.once('listening', resolve))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/hallinta`

  const client = () => {
    let cookie = ''
    return async (method: string, path: string, body?: unknown, origin = ORIGIN) => {
      const res = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const set = res.headers.get('set-cookie')
      if (set) cookie = set.split(';')[0]
      return { status: res.status, set, body: (await res.json()) as any }
    }
  }
  const login = async (email = 'super@example.com', salasana = SALASANA) => {
    const call = client()
    const { haaste } = (await call('POST', '/kirjaudu', { email, salasana })).body
    const res = await call('POST', '/vahvista', { haaste, koodi })
    assert.equal(res.status, 200)
    return call
  }
  return { client, login }
}

const huolto = { alku: '2030-01-10T08:00:00.000Z', loppu: '2030-01-10T10:00:00.000Z', asiakas: 'Matti', tyo: 'Öljynvaihto', rekisterinumero: 'abc-123' }

test('ilman kirjautumista ei pääse mihinkään', opts, async (t) => {
  const call = (await setup(t)).client()
  for (const p of ['/mina', '/kalenteri?alku=2030-01-01&loppu=2030-02-01', '/kayttajat']) assert.equal((await call('GET', p)).status, 401)
  assert.equal((await call('POST', '/huoltoajat', huolto)).status, 401)
})

test('kirjautuminen: evästeen suojaukset, väärä salasana ja uloskirjaus', opts, async (t) => {
  const { client } = await setup(t)
  const call = client()
  assert.equal((await call('POST', '/kirjaudu', { email: 'super@example.com', salasana: 'väärä' })).status, 401)
  assert.equal((await call('POST', '/kirjaudu', { email: 'ei@example.com', salasana: 'väärä' })).status, 401)
  const vaihe1 = await call('POST', '/kirjaudu', { email: 'SUPER@example.com ', salasana: SALASANA })
  assert.equal(vaihe1.set, null)
  assert.equal((await call('GET', '/mina')).status, 401) // pelkkä salasana ei riitä
  assert.equal(JSON.stringify(vaihe1.body).includes(koodi), false)
  const ok = await call('POST', '/vahvista', { haaste: vaihe1.body.haaste, koodi })
  assert.match(ok.set!, /HttpOnly; Secure; SameSite=Strict/)
  assert.equal('salasanaHash' in ok.body, false)
  assert.equal((await call('GET', '/mina')).body.rooli, 'SUPERADMIN')

  // Uloskirjaus mitätöi istunnon palvelimella, ei vain poista evästettä
  const vanha = ok.set!.split(';')[0]
  await call('POST', '/ulos')
  const istunnot = await prisma.istunto.count()
  assert.equal(istunnot, 0, vanha)
})

test('kirjautumisyritykset on rajoitettu', opts, async (t) => {
  const call = (await setup(t, 2)).client()
  const vaara = { email: 'super@example.com', salasana: 'väärä' }
  await call('POST', '/kirjaudu', vaara)
  await call('POST', '/kirjaudu', vaara)
  assert.equal((await call('POST', '/kirjaudu', { ...vaara, salasana: SALASANA })).status, 429)
})

test('vieras Origin hylätään myös kirjautuneena', opts, async (t) => {
  const call = await (await setup(t)).login()
  assert.equal((await call('POST', '/huoltoajat', huolto, 'https://paha.example')).status, 403)
})

test('huoltoaika: lisäys, päällekkäisyys, muokkaus ja poisto', opts, async (t) => {
  const call = await (await setup(t)).login()
  const uusi = await call('POST', '/huoltoajat', huolto)
  assert.equal(uusi.status, 201)
  assert.equal(uusi.body.rekisterinumero, 'ABC-123')

  const samaan = { ...huolto, alku: '2030-01-10T09:00:00.000Z', loppu: '2030-01-10T11:00:00.000Z' }
  const esto = await call('POST', '/huoltoajat', samaan)
  assert.equal(esto.status, 409)
  assert.equal(esto.body.paallekkaiset.length, 1)
  assert.equal((await call('POST', '/huoltoajat', { ...samaan, salliPaallekkain: true })).status, 201)
  // Peräkkäiset ajat eivät ole päällekkäin
  assert.equal((await call('POST', '/huoltoajat', { ...huolto, alku: '2030-01-10T06:00:00.000Z', loppu: huolto.alku })).status, 201)
  assert.equal((await call('POST', '/huoltoajat', { ...huolto, loppu: huolto.alku })).status, 400)

  const id = uusi.body.id
  assert.equal((await call('PUT', `/huoltoajat/${id}`, { ...huolto, tila: 'VALMIS', salliPaallekkain: true })).body.tila, 'VALMIS')
  const lista = await call('GET', '/kalenteri?alku=2030-01-10&loppu=2030-01-11')
  assert.equal(lista.body.huoltoajat.length, 3)
  assert.equal((await call('DELETE', `/huoltoajat/${id}`)).status, 200)
  assert.equal((await call('DELETE', `/huoltoajat/${id}`)).status, 404)
})

test('muistiinpano säilyttää päivän', opts, async (t) => {
  const call = await (await setup(t)).login()
  const uusi = await call('POST', '/muistiinpanot', { paiva: '2030-03-05', otsikko: 'Tilaa osat' })
  assert.equal(uusi.status, 201)
  const lista = await call('GET', '/kalenteri?alku=2030-03-05&loppu=2030-03-06')
  assert.equal(lista.body.muistiinpanot[0].paiva, '2030-03-05')
})

test('superadmin lisää adminin, admin ei pääse käyttäjähallintaan', opts, async (t) => {
  const { login, client } = await setup(t)
  const sup = await login()
  const admin = { nimi: 'Aada', email: 'admin@example.com', salasana: 'adminin-salasana-1' }
  assert.equal((await sup('POST', '/kayttajat', { ...admin, salasana: 'lyhyt' })).status, 400)
  const luotu = await sup('POST', '/kayttajat', { ...admin, rooli: 'SUPERADMIN' })
  assert.equal(luotu.body.rooli, 'ADMIN')
  assert.equal((await sup('POST', '/kayttajat', admin)).status, 409)

  const a = await login(admin.email, admin.salasana)
  assert.equal((await a('GET', '/kalenteri?alku=2030-01-01&loppu=2030-02-01')).status, 200)
  assert.equal((await a('GET', '/kayttajat')).status, 403)
  assert.equal((await a('POST', '/kayttajat', { ...admin, email: 'x@example.com' })).status, 403)

  // Käytöstä poisto katkaisee istunnon heti ja estää kirjautumisen
  assert.equal((await sup('PATCH', `/kayttajat/${luotu.body.id}`, { aktiivinen: false })).status, 200)
  assert.equal((await a('GET', '/mina')).status, 401)
  assert.equal((await client()('POST', '/kirjaudu', admin)).status, 401)

  const superId = (await sup('GET', '/mina')).body.id
  assert.equal((await sup('PATCH', `/kayttajat/${superId}`, { aktiivinen: false })).status, 404)
  assert.equal((await sup('GET', '/mina')).status, 200)
})

test('salasanan vaihto vaatii nykyisen salasanan', opts, async (t) => {
  const { login } = await setup(t)
  const call = await login()
  assert.equal((await call('POST', '/salasana', { nykyinen: 'väärä', uusi: 'uusi-salasana-123' })).status, 400)
  assert.equal((await call('POST', '/salasana', { nykyinen: SALASANA, uusi: 'uusi-salasana-123' })).status, 200)
  await login('super@example.com', 'uusi-salasana-123')
})

const tunnus = { email: 'super@example.com', salasana: 'uusi-salasana-123' }
const vaara = () => (koodi === '000000' ? '111111' : '000000')

test('koodi kelpaa vain kerran ja vain omalle haasteelle', opts, async (t) => {
  const call = (await setup(t)).client()
  const { haaste } = (await call('POST', '/kirjaudu', tunnus)).body
  assert.equal((await call('POST', '/vahvista', { haaste: 'muu', koodi })).status, 401)
  assert.equal((await call('POST', '/vahvista', { haaste, koodi })).status, 200)
  assert.equal((await call('POST', '/vahvista', { haaste, koodi })).status, 401)
})

test('viiden väärän koodin jälkeen oikeakaan ei kelpaa', opts, async (t) => {
  const call = (await setup(t)).client()
  const { haaste } = (await call('POST', '/kirjaudu', tunnus)).body
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/vahvista', { haaste, koodi: vaara() })).status, 401)
  assert.equal((await call('POST', '/vahvista', { haaste, koodi })).status, 401)
})

test('vanhentunut koodi ei kelpaa', opts, async (t) => {
  const call = (await setup(t)).client()
  const { haaste } = (await call('POST', '/kirjaudu', tunnus)).body
  await prisma.kirjautumiskoodi.updateMany({ data: { vanhenee: new Date(Date.now() - 1000) } })
  assert.equal((await call('POST', '/vahvista', { haaste, koodi })).status, 401)
})

test('koodien lähetys on rajoitettu käyttäjää kohti', opts, async (t) => {
  const call = (await setup(t)).client()
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/kirjaudu', tunnus)).status, 200)
  assert.equal((await call('POST', '/kirjaudu', tunnus)).status, 429)
})
