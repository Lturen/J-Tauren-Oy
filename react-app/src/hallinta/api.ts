import { API_URL } from '../data.js'

export type Kayttaja = { id: string; nimi: string; email: string; rooli: 'SUPERADMIN' | 'ADMIN'; aktiivinen: boolean }
export type Tila = 'VARATTU' | 'TYON_ALLA' | 'VALMIS' | 'PERUTTU'

export type HuoltoData = {
  alku: string
  loppu: string
  asiakas: string
  puhelin: string | null
  ajoneuvo: string | null
  rekisterinumero: string | null
  tyo: string
  lisatiedot: string | null
  tila: Tila
}
export type Huoltoaika = HuoltoData & { id: string; luoja?: { nimi: string } }

export type MuistiinpanoData = { paiva: string; otsikko: string; teksti: string | null }
export type Muistiinpano = MuistiinpanoData & { id: string; luoja?: { nimi: string } }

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
  let res: Response
  try {
    res = await fetch(`${API_URL}/api/hallinta${path}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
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

export const virheteksti = (err: unknown) => (err instanceof Error ? err.message : 'Jokin meni vikaan.')
