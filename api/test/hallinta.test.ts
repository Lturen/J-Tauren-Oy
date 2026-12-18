// Ajetaan oikeaa PostgreSQL-testikantaa vasten: TEST_DATABASE_URL (kannan sisältö tyhjennetään!)
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import type { PrismaClient } from '@prisma/client'
import { createApp } from '../src/app.ts'
import { hashPassword } from '../src/auth.ts'
import { createPrisma } from '../src/db.ts'
import { createHallinta } from '../src/hallinta.ts'
import { createTapahtumat } from '../src/tapahtumat.ts'
import { rekisterinumeroMuoto } from '../src/validation.ts'

const url = process.env.TEST_DATABASE_URL
const opts = { skip: url ? false : 'TEST_DATABASE_URL puuttuu' }
const ORIGIN = 'https://jtauren.com'
const SALASANA = 'oikea-salasana-123'
const liiteKansio = mkdtempSync(path.join(tmpdir(), 'liitteet-'))
let prisma: PrismaClient
let koodi = '' // viimeksi "lähetetty" koodi

before(async () => {
  if (!url) return
  if (!new URL(url).pathname.endsWith('_test')) throw new Error('Testikannan nimen pitää päättyä _test')
  prisma = createPrisma(url)
  await prisma.huoltoaika.deleteMany()
  await prisma.auto.deleteMany()
  await prisma.muistiinpano.deleteMany()
  await prisma.kayttaja.deleteMany()
  const salasanaHash = await hashPassword(SALASANA)
  await prisma.kayttaja.create({ data: { nimi: 'Super', email: 'super@example.com', salasanaHash, rooli: 'SUPERADMIN' } })
})
beforeEach(async () => { if (url) await prisma.kirjautumiskoodi.deleteMany() }) // nollaa lähetysrajan
after(() => {
  rmSync(liiteKansio, { recursive: true, force: true })
  return prisma?.$disconnect()
})

async function setup(t: { after(fn: () => void): void }, loginLimitMax = 100) {
  const tapahtumat = createTapahtumat(prisma, 100)
  const app = createApp({
    allowedOrigins: [ORIGIN],
    repository: { create: async () => ({ id: '1' }), setEmailStatus: async () => {} },
    mailer: { send: async () => {} },
    hallinta: createHallinta({ prisma, tapahtumat, liiteKansio, mailer: { sendCode: async (_, k) => void (koodi = k) }, allowedOrigins: [ORIGIN], secureCookies: true, loginLimitMax }),
  })
  const server = app.listen(0)
  t.after(() => { server.close(); tapahtumat.sulje() })
  await new Promise((resolve) => server.once('listening', resolve))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/hallinta`

  const client = () => {
    let cookie = ''
    // Avaa tapahtumayhteyden ja kerää muutosviestit
    const kuuntele = async () => {
      const res = await fetch(`${base}/tapahtumat`, { headers: { Cookie: cookie } })
      assert.equal(res.status, 200)
      assert.match(res.headers.get('content-type')!, /text\/event-stream/)
      const viestit: any[] = []
      const loppui = (async () => {
        let puskuri = ''
        for await (const pala of res.body!.pipeThrough(new TextDecoderStream())) {
          const osat = (puskuri + pala).split('\n\n')
          puskuri = osat.pop()!
          for (const osa of osat) if (osa.startsWith('event: muutos')) viestit.push(JSON.parse(osa.split('data: ')[1]))
        }
      })().catch(() => {})
      return { viestit, loppui }
    }
    const kutsu = async (method: string, path: string, body?: unknown, origin = ORIGIN) => {
      const res = await fetch(base + path, {
        method,
        headers: { ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), Origin: origin, Cookie: cookie },
        body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
      })
      const set = res.headers.get('set-cookie')
      if (set) cookie = set.split(';')[0]
      const data = Buffer.from(await res.arrayBuffer())
      const json = res.headers.get('content-type')?.includes('json')
      return { status: res.status, set, headers: res.headers, data, body: (json ? JSON.parse(data.toString()) : null) as any }
    }
    return Object.assign(kutsu, { kuuntele })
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
  assert.equal((await call('POST', '/huoltoajat', huolto)).status, 400) // auto puuttuu rekisteristä
  assert.equal((await call('POST', '/autot', { rekisterinumero: 'ABC123' })).status, 201)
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

test('rekisterinumeron muoto on yhtenäinen', () => {
  for (const v of ['abc-123', 'ABC 123', ' abc123 ']) assert.equal(rekisterinumeroMuoto(v), 'ABC-123')
  assert.equal(rekisterinumeroMuoto('123-abc'), '123-ABC')
  assert.equal(rekisterinumeroMuoto('ab 123 cd'), 'AB123CD')
  assert.equal(rekisterinumeroMuoto('A 12345'), 'A12345')
  assert.equal(rekisterinumeroMuoto(' - '), '')
})

const lomake = (sisalto: string | Uint8Array<ArrayBuffer>, nimi: string) => {
  const f = new FormData()
  f.set('tiedosto', new Blob([sisalto]), nimi)
  return f
}
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const admin = { nimi: 'Asentaja', email: 'asentaja@example.com', salasana: 'asentajan-salasana' }

test('auto: ainutlaatuisuus, muokkaus, rekisterinumeron vaihto ja poisto', opts, async (t) => {
  const { login } = await setup(t)
  const sup = await login(tunnus.email, tunnus.salasana)
  await sup('POST', '/kayttajat', admin)
  const a = await login(admin.email, admin.salasana)

  const pitka = 'ä'.repeat(20_000)
  assert.equal((await a('POST', '/autot', { rekisterinumero: 'xyz 1', tiedot: pitka })).body.rekisterinumero, 'XYZ-1')
  assert.equal((await a('POST', '/autot', { rekisterinumero: 'XYZ1' })).status, 409)
  assert.equal((await a('POST', '/autot', { rekisterinumero: '--' })).status, 400)
  assert.equal((await a('POST', '/autot', { rekisterinumero: 'XYZ-2', tiedot: pitka + 'ä' })).status, 400)

  const varaus = { ...huolto, rekisterinumero: 'xyz1', alku: '2031-01-10T08:00:00.000Z', loppu: '2031-01-10T09:00:00.000Z' }
  const { id } = (await a('POST', '/huoltoajat', varaus)).body
  // Varaus seuraa mukana, kun rekisterinumero vaihtuu
  assert.equal((await a('PUT', '/autot/XYZ-1', { rekisterinumero: 'XYZ-9', tiedot: 'Transit' })).status, 200)
  const auto = (await a('GET', '/autot/xyz9')).body
  assert.equal(auto.huoltoajat[0].id, id)
  assert.equal((await a('GET', '/autot/XYZ-1')).status, 404)

  assert.equal((await a('DELETE', '/autot/XYZ-9')).status, 403)
  assert.equal((await sup('DELETE', '/autot/XYZ-9')).status, 409)
  await a('DELETE', `/huoltoajat/${id}`)
  assert.equal((await sup('DELETE', '/autot/XYZ-9')).status, 200)
})

test('liitteet: kuva ja PDF, oikeudet, tyypit ja poisto', opts, async (t) => {
  const { login, client } = await setup(t)
  const sup = await login(tunnus.email, tunnus.salasana)
  const a = await login(admin.email, admin.salasana)
  await sup('POST', '/autot', { rekisterinumero: 'LII-1' })

  const pdf = await sup('POST', '/autot/LII-1/liitteet', lomake('%PDF-1.7 testi', 'kuitti ä (1).pdf'))
  assert.equal(pdf.status, 201)
  assert.equal(pdf.body.nimi, 'kuitti ä (1).pdf')
  const kuva = await a('POST', '/autot/LII-1/liitteet', lomake(JPG, 'huolto.jpg'))
  assert.equal(kuva.body.tyyppi, 'image/jpeg')

  // Sisältö ratkaisee, ei tiedostopääte
  assert.equal((await a('POST', '/autot/LII-1/liitteet', lomake('<script>alert(1)</script>', 'kuva.jpg'))).status, 400)
  assert.equal((await a('POST', '/autot/LII-1/liitteet', lomake(new Uint8Array(10 * 1024 * 1024 + 1), 'iso.jpg'))).status, 413)
  assert.equal((await a('POST', '/autot/EI-1/liitteet', lomake(JPG, 'x.jpg'))).status, 400)
  assert.equal(readdirSync(liiteKansio).length, 2)

  const haettu = await a('GET', `/liitteet/${pdf.body.id}`)
  assert.equal(haettu.data.toString(), '%PDF-1.7 testi')
  assert.equal(haettu.headers.get('content-type'), 'application/pdf')
  assert.equal(haettu.headers.get('x-content-type-options'), 'nosniff')
  assert.match(haettu.headers.get('content-disposition')!, /^inline; filename\*=UTF-8''kuitti%20%C3%A4%20%281%29\.pdf$/)
  assert.equal((await client()('GET', `/liitteet/${pdf.body.id}`)).status, 401)

  // Admin poistaa vain omansa
  assert.equal((await a('DELETE', `/liitteet/${pdf.body.id}`)).status, 403)
  assert.equal((await a('DELETE', `/liitteet/${kuva.body.id}`)).status, 200)
  assert.equal((await a('GET', `/liitteet/${kuva.body.id}`)).status, 404)
  // Auton poisto vie liitteet myös levyltä
  assert.equal((await sup('DELETE', '/autot/LII-1')).status, 200)
  assert.equal(readdirSync(liiteKansio).length, 0)
})

test('keikka ilman kellonaikaa ei aiheuta päällekkäisyyttä', opts, async (t) => {
  const { login } = await setup(t)
  const call = await login(tunnus.email, tunnus.salasana)
  const keikka = { ...huolto, rekisterinumero: null, kokoPaiva: true, alku: '2032-03-01T22:00:00.000Z', loppu: '2032-03-03T22:00:00.000Z' }
  const aika = { ...keikka, kokoPaiva: false, alku: '2032-03-02T08:00:00.000Z', loppu: '2032-03-02T09:00:00.000Z' }

  assert.equal((await call('POST', '/huoltoajat', aika)).status, 201)
  const uusi = await call('POST', '/huoltoajat', keikka)
  assert.equal(uusi.status, 201)
  assert.equal(uusi.body.kokoPaiva, true)
  assert.equal((await call('POST', '/huoltoajat', { ...keikka, asiakas: ' ' })).status, 400) // nimi on aina pakollinen

  // Keikka ei estä kellonajallista varausta, mutta toinen kellonajallinen varoittaa vain toisesta
  assert.equal((await call('POST', '/huoltoajat', { ...aika, alku: '2032-03-02T10:00:00.000Z', loppu: '2032-03-02T11:00:00.000Z' })).status, 201)
  assert.equal((await call('POST', '/huoltoajat', aika)).body.paallekkaiset.length, 1)
  // Kun keikalle annetaan kellonaika, päällekkäisyys tarkistetaan
  assert.equal((await call('PUT', `/huoltoajat/${uusi.body.id}`, aika)).status, 409)
})

test('uudesta huoltoajasta kerrotaan heti muille laitteille', opts, async (t) => {
  const { client, login } = await setup(t)
  assert.equal((await client()('GET', '/tapahtumat')).status, 401)
  const [tekija, muu] = [await login(tunnus.email, tunnus.salasana), await login(tunnus.email, tunnus.salasana)]
  const [oma, toinen] = [await tekija.kuuntele(), await muu.kuuntele()]
  const odota = () => new Promise((r) => setTimeout(r, 50))
  const aika = { ...huolto, rekisterinumero: null, alku: '2031-03-01T08:00:00.000Z', loppu: '2031-03-01T09:00:00.000Z' }

  const uusi = await tekija('POST', '/huoltoajat', aika)
  assert.equal(uusi.status, 201)
  await odota()
  const uusiHuolto = { nimi: 'Super', alku: aika.alku, kokoPaiva: false } // ei asiakkaan tietoja
  assert.deepEqual(toinen.viestit, [{ uusiHuolto, oma: false }])
  assert.deepEqual(oma.viestit, [{ uusiHuolto, oma: true }])

  // Hylätystä tallennuksesta ei kerrota, muokkaus ja poisto kerrotaan ilman uutta huoltoa
  assert.equal((await tekija('POST', '/huoltoajat', aika)).status, 409)
  assert.equal((await tekija('PUT', `/huoltoajat/${uusi.body.id}`, { ...aika, tyo: 'Jarrut' })).status, 200)
  assert.equal((await tekija('DELETE', `/huoltoajat/${uusi.body.id}`)).status, 200)
  await odota()
  assert.deepEqual(toinen.viestit.slice(1), [{ oma: false }, { oma: false }])

  // Uloskirjautuminen katkaisee yhteyden
  await muu('POST', '/ulos')
  await toinen.loppui
})
