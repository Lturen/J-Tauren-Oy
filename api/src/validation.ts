import { z } from 'zod'

const text = (max: number) => z.string().trim().max(max)
const required = (max: number) => text(max).min(1)
const optional = (max: number) => text(max).optional().transform((v) => v || null)

export const contactSchema = z.object({
  nimi: required(100),
  email: z.string().trim().max(200).pipe(z.email()),
  puhelin: optional(30).refine((v) => v === null || v.replace(/\s/g, '').length >= 5),
  palvelu: optional(50),
  ajoneuvo: optional(100),
  rekisterinumero: optional(15),
  viesti: required(5000),
  gdpr: z.union([z.literal('on'), z.literal('true'), z.literal(true)]),
  asiakastyyppi: z.enum(['yksityinen', 'yritys']).default('yritys'),
})

// --- Hallinta ---

const email = z.string().trim().toLowerCase().max(200).pipe(z.email('Tarkista sähköpostiosoite.'))
const uusiSalasana = z.string().min(12, 'Salasanassa pitää olla vähintään 12 merkkiä.').max(200)
const pakollinen = (max: number, nimi: string) => text(max).min(1, `${nimi} puuttuu.`)
const valinnainen = (max: number) => text(max).nullish().transform((v) => v || null)

export const kirjautuminenSchema = z.object({ email: z.string().trim().toLowerCase().max(200), salasana: z.string().min(1).max(200) })
export const koodiSchema = z.object({
  haaste: z.string().min(1).max(100),
  koodi: z.string().transform((v) => v.replace(/\s/g, '')).pipe(z.string().regex(/^\d{6}$/, 'Koodissa on 6 numeroa.')),
})
export const salasananVaihtoSchema = z.object({ nykyinen: z.string().min(1).max(200), uusi: uusiSalasana })
export const uusiKayttajaSchema = z.object({ nimi: pakollinen(100, 'Nimi'), email, salasana: uusiSalasana })
export const kayttajaMuutosSchema = z
  .object({ aktiivinen: z.boolean().optional(), salasana: uusiSalasana.optional() })
  .refine((v) => v.aktiivinen !== undefined || v.salasana !== undefined, 'Ei muutettavaa.')

export const valiSchema = z.object({ alku: z.coerce.date(), loppu: z.coerce.date() })

export const huoltoaikaSchema = z
  .object({
    alku: z.iso.datetime('Tarkista alkuaika.').transform((v) => new Date(v)),
    loppu: z.iso.datetime('Tarkista loppuaika.').transform((v) => new Date(v)),
    asiakas: pakollinen(100, 'Asiakas'),
    puhelin: valinnainen(30),
    ajoneuvo: valinnainen(100),
    rekisterinumero: valinnainen(15).transform((v) => v?.toUpperCase() ?? null),
    tyo: pakollinen(200, 'Työ'),
    lisatiedot: valinnainen(5000),
    tila: z.enum(['VARATTU', 'TYON_ALLA', 'VALMIS', 'PERUTTU']).default('VARATTU'),
    salliPaallekkain: z.boolean().default(false),
  })
  .refine((v) => v.loppu > v.alku, 'Loppuajan pitää olla alkuajan jälkeen.')

export const muistiinpanoSchema = z.object({
  paiva: z.iso.date('Tarkista päivä.').transform((v) => new Date(v)),
  otsikko: pakollinen(200, 'Otsikko'),
  teksti: valinnainen(5000),
})
