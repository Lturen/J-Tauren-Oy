import { ApiError, api, type Auto, type HuoltoData, type Paallekkainen, type Tila } from './api.ts'

export const TILAT: Record<Tila, string> = { VARATTU: 'Varattu', TYON_ALLA: 'Työn alla', VALMIS: 'Valmis', PERUTTU: 'Peruttu' }

const kaksi = (n: number) => String(n).padStart(2, '0')

// Paikallinen aika lomakekenttien muodossa (toISOString antaisi UTC-ajan)
export const paivaKentta = (d: Date) => `${d.getFullYear()}-${kaksi(d.getMonth() + 1)}-${kaksi(d.getDate())}`
export const siirraPaivia = (d: Date, paivia: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + paivia)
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

// Haku auton rekisterinumerosta (välimerkeistä välittämättä) ja tiedoista
export function suodataAutot<T extends Auto>(autot: T[], haku: string) {
  const sana = haku.trim().toLowerCase()
  if (!sana) return autot
  const tiivis = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  const rek = tiivis(sana)
  return autot.filter((a) => (rek && tiivis(a.rekisterinumero).includes(rek)) || a.tiedot.toLowerCase().includes(sana))
}

export const koko = (tavua: number) =>
  tavua >= 1024 ** 3 ? `${(tavua / 1024 ** 3).toFixed(1).replace('.', ',')} Gt` : tavua >= 1024 ** 2 ? `${(tavua / 1024 ** 2).toFixed(1).replace('.', ',')} Mt` : `${Math.ceil(tavua / 1024)} kt`

const MAX_SIVU = 2000

// Pienentää kuvan ennen lähetystä. Samalla katoavat kuvan piilotiedot, kuten kuvauspaikka.
export async function valmisteleLiite(tiedosto: File): Promise<File> {
  if (tiedosto.type === 'application/pdf' || /\.pdf$/i.test(tiedosto.name)) return tiedosto
  let kuva: ImageBitmap
  try {
    kuva = await createImageBitmap(tiedosto, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(`tiedostoa ei voi avata. Vain kuvat ja PDF-tiedostot käyvät.`)
  }
  const suhde = Math.min(1, MAX_SIVU / Math.max(kuva.width, kuva.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(kuva.width * suhde)
  canvas.height = Math.round(kuva.height * suhde)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // läpinäkyvä tausta muuttuisi JPG:ssä mustaksi
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(kuva, 0, 0, canvas.width, canvas.height)
  kuva.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
  if (!blob) throw new Error(`Kuvan ${tiedosto.name} käsittely ei onnistunut.`)
  return new File([blob], `${tiedosto.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' })
}
