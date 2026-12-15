import { useState, type FormEvent } from 'react'
import { api, virheteksti } from './api.ts'

export default function Oma() {
  const [virhe, setVirhe] = useState('')
  const [valmis, setValmis] = useState(false)

  const vaihda = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const lomake = e.currentTarget
    const { nykyinen, uusi, toisto } = Object.fromEntries(new FormData(lomake))
    setValmis(false)
    if (uusi !== toisto) return setVirhe('Uudet salasanat eivät täsmää.')
    setVirhe('')
    try {
      await api('POST', '/salasana', { nykyinen, uusi })
      lomake.reset()
      setValmis(true)
    } catch (err) {
      setVirhe(virheteksti(err))
    }
  }

  return (
    <section className="h-sivu">
      <form className="h-laatikko" onSubmit={vaihda}>
        <h1>Vaihda salasana</h1>
        <label>Nykyinen salasana<input name="nykyinen" type="password" autoComplete="current-password" required /></label>
        <label>Uusi salasana (väh. 12 merkkiä)<input name="uusi" type="password" autoComplete="new-password" minLength={12} maxLength={200} required /></label>
        <label>Uusi salasana uudelleen<input name="toisto" type="password" autoComplete="new-password" required /></label>
        {virhe && <p className="h-virhe" role="alert">{virhe}</p>}
        {valmis && <p className="h-onnistui" role="status">Salasana vaihdettu. Muut laitteet kirjattiin ulos.</p>}
        <button className="h-nappi">Vaihda salasana</button>
      </form>
    </section>
  )
}
