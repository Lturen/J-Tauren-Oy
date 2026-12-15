// Lähetystapa: SMTP (Zoner), jos se on määritetty, muuten Resendin HTTP-rajapinta.
// Jos kumpaakaan ei ole, viesti tulostetaan lokiin. Tuotannossa näin käy vain kirjautumiskoodeille.
import { createTransport } from 'nodemailer'

import { KOODI_MIN } from './auth.ts'
import type { Contact } from './db.ts'

export type Mailer = { send(contact: Contact): Promise<void> }
export type CodeMailer = { sendCode(email: string, koodi: string): Promise<void> }
type Mail = { to: string[]; subject: string; text: string; replyTo?: string }
type Smtp = { host: string; port: number; user: string; pass: string }
type MailConfig = { production?: boolean; smtp?: Smtp; resendApiKey?: string; mailFrom: string; mailTo: string }

export function buildEmail(c: Contact) {
  const rows = [
    ['Asiakastyyppi', c.asiakastyyppi],
    ['Nimi', c.nimi],
    ['Sähköposti', c.email],
    ['Puhelin', c.puhelin],
    ['Palvelu', c.palvelu],
    ['Ajoneuvo', c.ajoneuvo],
    ['Rekisterinumero', c.rekisterinumero],
  ]
  return {
    subject: `Yhteydenotto (${c.asiakastyyppi}) – ${c.nimi}`.replace(/[\r\n]+/g, ' '),
    text: `${rows.map(([k, v]) => `${k}: ${v || '-'}`).join('\n')}\n\nViesti:\n${c.viesti}\n`,
    replyTo: c.email,
  }
}

export function createMailer({ production, smtp, resendApiKey, mailFrom, mailTo }: MailConfig): Mailer & CodeMailer {
  const transport = smtp && createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    requireTLS: true, // salasanaa ei koskaan lähetetä salaamattomana
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  })

  async function deliver(mail: Mail) {
    if (transport) return void (await transport.sendMail({ from: mailFrom, ...mail }))

    if (!resendApiKey) {
      console.log(`--- Sähköposti (ei lähetetä) ---\nVastaanottaja: ${mail.to.join(', ')}\n${mail.subject}\n${mail.text}`)
      return
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: mailFrom, to: mail.to, reply_to: mail.replyTo, subject: mail.subject, text: mail.text }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) throw new Error(`Resend vastasi ${res.status}: ${await res.text()}`)
  }

  return {
    async send(contact) {
      // Asiakkaan viesti ei saa kadota lokiin niin, että lähetys näyttää onnistuneen
      if (production && !smtp && !resendApiKey) throw new Error('Sähköpostin asetukset puuttuvat')
      await deliver({ ...buildEmail(contact), to: mailTo.split(',').map((a) => a.trim()) })
    },
    sendCode: (email, koodi) =>
      deliver({
        to: [email],
        subject: 'Kirjautumiskoodi – J Taurén Oy',
        text: `Kirjautumiskoodisi on ${koodi}\n\nKoodi on voimassa ${KOODI_MIN} minuuttia. Älä anna sitä kenellekään.\n\nJos et yrittänyt kirjautua, joku tietää salasanasi: vaihda se heti.\n`,
      }),
  }
}
