import { ApiError, api, type HuoltoData, type Paallekkainen, type Tila } from './api.ts'

export const TILAT: Record<Tila, string> = { VARATTU: 'Varattu', TYON_ALLA: 'Työn alla', VALMIS: 'Valmis', PERUTTU: 'Peruttu' }

const kaksi = (n: number) => String(n).padStart(2, '0')

// Paikallinen aika lomakekenttien muodossa (toISOString antaisi UTC-ajan)
export const paivaKentta = (d: Date) => `${d.getFullYear()}-${kaksi(d.getMonth() + 1)}-${kaksi(d.getDate())}`
export const aikaKentta = (d: Date) => `${kaksi(d.getHours())}:${kaksi(d.getMinutes())}`

const klo = (iso: string) => new Date(iso).toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' })

// Tallentaa huoltoajan; päällekkäisyydestä kysytään ensin. Palauttaa false, jos käyttäjä perui.
export async function tallennaHuolto(data: HuoltoData, id?: string) {
  const laheta = (salliPaallekkain: boolean) =>
    api(id ? 'PUT' : 'POST', id ? `/huoltoajat/${id}` : '/huoltoajat', { ...data, salliPaallekkain })
  try {
    await laheta(false)
  } catch (err) {
    if (!(err instanceof ApiError) || !err.paallekkaiset) throw err
    const rivi = (p: Paallekkainen) => `• ${klo(p.alku)}–${klo(p.loppu)} ${p.asiakas}: ${p.tyo}`
    if (!window.confirm(`Samaan aikaan on jo:\n${err.paallekkaiset.map(rivi).join('\n')}\n\nTallennetaanko silti?`)) return false
    await laheta(true)
  }
  return true
}
