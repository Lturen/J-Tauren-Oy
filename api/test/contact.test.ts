import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { test, type TestContext } from 'node:test'
import { createApp } from '../src/app.ts'
import type { Contact } from '../src/db.ts'

const valid = { nimi: 'Testi Testaaja', email: 'testi@example.com', viesti: 'Hei', gdpr: 'on', asiakastyyppi: 'yksityinen' }

async function setup(t: TestContext, { dbFails = false, mailFails = false, rateLimitMax = 100 } = {}) {
  const log = { saved: [] as Contact[], sent: [] as Contact[], status: [] as string[] }
  const app = createApp({
    allowedOrigins: ['https://jtauren.com'],
    rateLimitMax,
    repository: {
      async create(data) {
        if (dbFails) throw new Error('db alhaalla')
        log.saved.push(data)
        return { id: '1' }
      },
      async setEmailStatus(id, status) {
        log.status.push(status)
      },
    },
    mailer: {
      async send(data) {
        if (mailFails) throw new Error('posti alhaalla')
        log.sent.push(data)
      },
    },
  })
  const server = app.listen(0)
  t.after(() => void server.close())
  await new Promise((resolve) => server.once('listening', resolve))
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/contact`
  const post = (body: unknown, headers = {}) =>
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })
  return { log, post, url }
}

test('kelvollinen lomake tallennetaan ja lähetetään', async (t) => {
  const { log, post } = await setup(t)
  assert.equal((await post(valid)).status, 201)
  assert.equal(log.saved.length, 1)
  assert.equal(log.sent.length, 1)
  assert.deepEqual(log.status, ['LAHETETTY'])
  assert.equal('gdpr' in log.saved[0], false)
  assert.equal(log.saved[0].ipOsoite, '127.0.0.1')
})

test('selaimen FormData (multipart) kelpaa', async (t) => {
  const { log, url } = await setup(t)
  const form = new FormData()
  for (const [k, v] of Object.entries({ ...valid, puhelin: '', _subject: 'x' })) form.set(k, v)
  assert.equal((await fetch(url, { method: 'POST', body: form })).status, 201)
  assert.equal(log.saved[0].puhelin, null)
})

test('virheelliset tiedot hylätään', async (t) => {
  const { log, post } = await setup(t)
  const res = await post({ ...valid, email: 'ei-osoite', gdpr: undefined })
  assert.equal(res.status, 400)
  assert.deepEqual((await res.json()).fields.sort(), ['email', 'gdpr'])
  assert.equal(log.saved.length, 0)
})

test('honeypot ei tallenna eikä lähetä', async (t) => {
  const { log, post } = await setup(t)
  assert.equal((await post({ ...valid, _gotcha: 'botti' })).status, 200)
  assert.equal(log.saved.length + log.sent.length, 0)
})

test('IP-osoitetta ei voi antaa lomakkeen kentässä', async (t) => {
  const { log, post } = await setup(t)
  await post({ ...valid, ipOsoite: '1.2.3.4' }, { 'X-Forwarded-For': '5.6.7.8' })
  assert.equal(log.saved[0].ipOsoite, '127.0.0.1')
})

test('vieras Origin hylätään', async (t) => {
  const { post } = await setup(t)
  assert.equal((await post(valid, { Origin: 'https://paha.example' })).status, 403)
})

test('sähköpostivirhe: 502 ja tila EPAONNISTUI', async (t) => {
  const { log, post } = await setup(t, { mailFails: true })
  assert.equal((await post(valid)).status, 502)
  assert.deepEqual(log.status, ['EPAONNISTUI'])
})

test('tietokantavirhe ei estä sähköpostia', async (t) => {
  const { log, post } = await setup(t, { dbFails: true })
  assert.equal((await post(valid)).status, 201)
  assert.equal(log.sent.length, 1)
})

test('lähetysmäärä on rajoitettu', async (t) => {
  const { post } = await setup(t, { rateLimitMax: 2 })
  await post(valid)
  await post(valid)
  assert.equal((await post(valid)).status, 429)
})

