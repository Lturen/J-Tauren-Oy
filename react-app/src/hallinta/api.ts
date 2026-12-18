import { API_URL } from '../data.js'

export type Kayttaja = { id: string; nimi: string; email: string; rooli: 'SUPERADMIN' | 'ADMIN'; aktiivinen: boolean }
export type Tila = 'VARATTU' | 'TYON_ALLA' | 'VALMIS' | 'PERUTTU'

export type HuoltoData = {
  alku: string
  loppu: string
  kokoPaiva: boolean // keikka ilman kellonaikaa, loppu on viimeistä seuraavan päivän keskiyö
  asiakas: string
  puhelin: string | null
  rekisterinumero: string | null
  tyo: string
  lisatiedot: string | null
  tila: Tila
}
export type Huoltoaika = HuoltoData & { id: string; luoja?: { nimi: string } }

export type Auto = { rekisterinumero: string; tiedot: string }
export type AutoRivi = Auto & { muokattu: string; _count: { huoltoajat: number; liitteet: number } }
export type Levytila = { kaytetty: number; vapaana: number }
export type Liite = { id: string; luotu: string; nimi: string; tyyppi: string; koko: number; luojaId: string; luoja?: { nimi: string } }
export type AutoTiedot = Auto & { huoltoajat: Pick<Huoltoaika, 'id' | 'alku' | 'asiakas' | 'tyo' | 'lisatiedot' | 'tila'>[]; liitteet: Liite[] }

export const liiteUrl = (id: string) => `${API_URL}/api/hallinta/liitteet/${id}`
export const autoPolku = (rekisterinumero: string) => `/autot/${encodeURIComponent(rekisterinumero)}`

export type MuistiinpanoData = { paiva: string; otsikko: string; teksti: string | null }
export type Muistiinpano = MuistiinpanoData & { id: string; luoja?: { nimi: string } }

export type KalenteriVastaus = { huoltoajat: Huoltoaika[]; muistiinpanot: Muistiinpano[] }

export type Paallekkainen = Pick<Huoltoaika, 'id' | 'alku' | 'loppu' | 'asiakas' | 'tyo'>

export class ApiError extends Error {
  status: number
  paallekkaiset?: Paallekkainen[]
  constructor(status: number, message: string, paallekkaiset?: Paallekkainen[]) {
    super(message)
    this.status = status
    this.paallekkaiset = paallekkaiset
  }
}

export const ISTUNTO_PAATTYI = 'hallinta:istunto-paattyi'

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const json = body !== undefined && !(body instanceof FormData)
  let res: Response
  try {
    res = await fetch(`${API_URL}/api/hallinta${path}`, {
      method,
      credentials: 'include',
      headers: json ? { 'Content-Type': 'application/json' } : undefined,
      body: json ? JSON.stringify(body) : (body as FormData | undefined),
    })
  } catch {
    throw new ApiError(0, 'Palvelimeen ei saada yhteyttä. Yritä hetken päästä uudelleen.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 && path !== '/kirjaudu' && path !== '/vahvista') window.dispatchEvent(new Event(ISTUNTO_PAATTYI))
    throw new ApiError(res.status, data.error ?? 'Jokin meni vikaan. Yritä uudelleen.', data.paallekkaiset)
  }
  return data
}

export const haeKalenteri = (alku: Date, loppu: Date) =>
  api<KalenteriVastaus>('GET', `/kalenteri?${new URLSearchParams({ alku: alku.toISOString(), loppu: loppu.toISOString() })}`)

export const virheteksti = (err: unknown) => (err instanceof Error ? err.message : 'Jokin meni vikaan.')
