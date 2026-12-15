import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api, virheteksti, type Kayttaja } from './api.ts'

export default function Kayttajat() {
  const [lista, setLista] = useState<Kayttaja[] | null>(null)
  const [virhe, setVirhe] = useState('')
  const [viesti, setViesti] = useState('')
  const [vaihdettava, setVaihdettava] = useState<string | null>(null)

  const hae = useCallback(() => api<Kayttaja[]>('GET', '/kayttajat').then(setLista, (err) => setVirhe(virheteksti(err))), [])
  useEffect(() => { hae() }, [hae])

  const suorita = async (tyo: () => Promise<unknown>, onnistui: string) => {
    setVirhe('')
    setViesti('')
    try {
      await tyo()
      setViesti(onnistui)
      await hae()
      return true
    } catch (err) {
      setVirhe(virheteksti(err))
      return false
    }
  }

  const lisaa = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const lomake = e.currentTarget
    const data = Object.fromEntries(new FormData(lomake))
    if (await suorita(() => api('POST', '/kayttajat', data), `Admin ${data.nimi} lisätty. Kerro salasana hänelle turvallisesti.`)) lomake.reset()
  }

  const vaihda = async (e: FormEvent<HTMLFormElement>, k: Kayttaja) => {
    e.preventDefault()
    const { salasana } = Object.fromEntries(new FormData(e.currentTarget))
    if (await suorita(() => api('PATCH', `/kayttajat/${k.id}`, { salasana }), `Salasana vaihdettu: ${k.nimi}.`)) setVaihdettava(null)
  }

  const aktivoi = (k: Kayttaja) => {
    if (k.aktiivinen && !window.confirm(`Estetäänkö käyttäjän ${k.nimi} kirjautuminen? Hänet kirjataan heti ulos.`)) return
    suorita(() => api('PATCH', `/kayttajat/${k.id}`, { aktiivinen: !k.aktiivinen }), k.aktiivinen ? `${k.nimi} ei voi enää kirjautua.` : `${k.nimi} voi taas kirjautua.`)
  }

  return (
    <section className="h-sivu">
      <h1>Käyttäjät</h1>
      {virhe && <p className="h-virhe" role="alert">{virhe}</p>}
      {viesti && <p className="h-onnistui" role="status">{viesti}</p>}

      {!lista ? !virhe && <p>Ladataan…</p> : (
        <ul className="h-kayttajat">
          {lista.map((k) => (
            <li key={k.id} className={k.aktiivinen ? '' : 'h-pois'}>
              <div>
                <strong>{k.nimi}</strong>
                <span>{k.email}</span>
              </div>
              <span className="h-rooli">{k.rooli === 'SUPERADMIN' ? 'Superadmin' : k.aktiivinen ? 'Admin' : 'Admin, estetty'}</span>
              {k.rooli === 'ADMIN' && (
                <div className="h-rivinapit">
                  <button type="button" className="h-nappi h-kevyt" onClick={() => setVaihdettava(vaihdettava === k.id ? null : k.id)}>Vaihda salasana</button>
                  <button type="button" className="h-nappi h-kevyt" onClick={() => aktivoi(k)}>{k.aktiivinen ? 'Estä' : 'Salli'}</button>
                </div>
              )}
              {vaihdettava === k.id && (
                <form className="h-vaihto" onSubmit={(e) => vaihda(e, k)}>
                  <label>Uusi salasana (väh. 12 merkkiä)<input name="salasana" minLength={12} maxLength={200} required autoComplete="off" autoFocus /></label>
                  <button className="h-nappi">Tallenna</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      <form className="h-laatikko" onSubmit={lisaa}>
        <h2>Lisää admin</h2>
        <p>Admin voi käyttää kalenteria, mutta ei hallita käyttäjiä.</p>
        <label>Nimi<input name="nimi" required maxLength={100} autoComplete="off" /></label>
        <label>Sähköposti<input name="email" type="email" required maxLength={200} autoComplete="off" /></label>
        <label>Salasana (väh. 12 merkkiä)<input name="salasana" minLength={12} maxLength={200} required autoComplete="off" /></label>
        <button className="h-nappi">Lisää admin</button>
      </form>
    </section>
  )
}
