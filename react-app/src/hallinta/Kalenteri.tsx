import { useCallback, useRef, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import listPlugin from '@fullcalendar/list'
import interactionPlugin from '@fullcalendar/interaction'
import fiLocale from '@fullcalendar/core/locales/fi'
import type { EventDropArg, EventInput, EventSourceFuncArg } from '@fullcalendar/core'
import type { EventResizeDoneArg } from '@fullcalendar/interaction'
import { api, haeKalenteri, virheteksti, type Huoltoaika, type Muistiinpano } from './api.ts'
import { TILAT, paivaKentta, siirraPaivia, tallennaHuolto } from './apu.ts'
import AutoPaneeli from './AutoPaneeli.tsx'
import Ikoni from './Ikoni.tsx'
import Merkinta, { type Muokattava } from './Merkinta.tsx'
import Paivalista from './Paivalista.tsx'
import { useMuuttui } from './tapahtumat.ts'
import { useKapea } from './teema.ts'

export default function Kalenteri({ onAvaaAuto }: { onAvaaAuto: (rekisterinumero: string) => void }) {
  const ref = useRef<FullCalendar>(null)
  const [muokattava, setMuokattava] = useState<Muokattava | null>(null)
  const [virhe, setVirhe] = useState('')
  // Puhelimessa avautuu päivän työlista, ja koko kalenterin saa painikkeesta
  const kapea = useKapea()
  const [lista, setLista] = useState(true)
  const [paiva, setPaiva] = useState(() => new Date(new Date().setHours(0, 0, 0, 0)))
  const [versio, setVersio] = useState(0)
  const paivalista = kapea && lista

  const hae = useCallback(async ({ start, end }: EventSourceFuncArg): Promise<EventInput[]> => {
    const { huoltoajat, muistiinpanot } = await haeKalenteri(start, end)
    setVirhe('')
    return [
      ...muistiinpanot.map((m) => ({
        id: `m-${m.id}`, title: m.otsikko, start: m.paiva, allDay: true, durationEditable: false,
        classNames: ['h-muistiinpano'], extendedProps: { muistiinpano: m },
      })),
      ...huoltoajat.map((h) => ({
        allDay: h.kokoPaiva,
        id: `h-${h.id}`, title: [h.rekisterinumero, h.asiakas, h.tyo].filter(Boolean).join(' · '),
        // Keikalle pelkät päivät, jolloin FullCalendar ei muunna niitä
        start: h.kokoPaiva ? paivaKentta(new Date(h.alku)) : h.alku, end: h.kokoPaiva ? paivaKentta(new Date(h.loppu)) : h.loppu,
        classNames: ['h-huolto', `h-tila-${h.tila}`], extendedProps: { huolto: h },
      })),
    ]
  }, [])

  const haeUudelleen = () => ref.current?.getApi().refetchEvents()
  useMuuttui(haeUudelleen)
  const paivita = () => { haeUudelleen(); setVersio((v) => v + 1) }

  const siirretty = async ({ event, revert }: EventDropArg | EventResizeDoneArg) => {
    const { huolto, muistiinpano } = event.extendedProps as { huolto?: Huoltoaika; muistiinpano?: Muistiinpano }
    try {
      if (huolto) {
        // Kellonajallista huoltoa ei voi raahata koko päivän riville, mutta keikka saa kellonajan, kun sen raahaa tunneille
        if (!event.start || (event.allDay && !huolto.kokoPaiva)) return revert()
        const loppu = event.end ?? (event.allDay ? siirraPaivia(event.start, 1) : new Date(event.start.getTime() + 60 * 60 * 1000))
        const { id, luoja: _, ...data } = huolto
        if (!(await tallennaHuolto({ ...data, kokoPaiva: event.allDay, alku: event.start.toISOString(), loppu: loppu.toISOString() }, id))) return revert()
      } else if (muistiinpano) {
        if (!event.allDay) return revert()
        await api('PUT', `/muistiinpanot/${muistiinpano.id}`, { ...muistiinpano, paiva: event.startStr })
      }
      paivita()
    } catch (err) {
      revert()
      setVirhe(virheteksti(err))
    }
  }

  // Kuukausinäkymässä napautus ehdottaa aamun ensimmäistä aikaa
  const uusi = (alku: Date, loppu?: Date, kokoPaiva = false) => setMuokattava({ tyyppi: 'uusi', alku, loppu: loppu ?? new Date(alku.getTime() + 60 * 60 * 1000), kokoPaiva })
  const klo8 = (pvm: Date) => { const d = new Date(pvm); d.setHours(8, 0, 0, 0); return d }

  return (
    <div className="h-tyotila">
      <section className="h-kalenteri" aria-label="Työkalenteri">
        <div className="h-ylarivi h-kalenteri-yla">
          <ul className="h-selite" aria-label="Värien selitykset">
            {Object.entries(TILAT).map(([tila, nimi]) => <li key={tila} className={`h-tila-${tila}`}><i />{nimi}</li>)}
            <li className="h-muistiinpano"><i />Muistiinpano</li>
          </ul>
          <button type="button" className="h-nappi" onClick={() => uusi(klo8(paivalista ? paiva : new Date()))}><Ikoni nimi="plus" koko={18} />Lisää merkintä</button>
        </div>
        {kapea && (
          <div className="h-valinta" role="group" aria-label="Näkymä">
            <button type="button" aria-pressed={lista} onClick={() => setLista(true)}>Päivän työt</button>
            <button type="button" aria-pressed={!lista} onClick={() => setLista(false)}>Koko kalenteri</button>
          </div>
        )}
        {virhe && <p className="h-virhe" role="alert">{virhe}</p>}
        {paivalista ? <Paivalista paiva={paiva} versio={versio} onPaiva={setPaiva} onAvaa={setMuokattava} /> : <FullCalendar
          ref={ref}
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          locale={fiLocale}
          initialView="dayGridMonth"
          headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek' }}
          buttonText={{ list: 'Lista' }}
          height="auto"
          nowIndicator
          navLinks
          dayMaxEvents={4}
          slotMinTime="06:00:00"
          slotMaxTime="22:00:00"
          allDayText="Koko päivä"
          eventTimeFormat={{ hour: 'numeric', minute: '2-digit' }}
          eventDisplay="block"
          selectable
          editable
          longPressDelay={300}
          events={hae}
          eventSourceFailure={(err) => setVirhe(virheteksti(err))}
          // Viikon ja päivän ylärivin napautus ehdottaa keikkaa ilman kellonaikaa
          dateClick={(i) => uusi(i.allDay ? klo8(i.date) : i.date, undefined, i.allDay && i.view.type.startsWith('timeGrid'))}
          select={(i) => {
            // Yhden ruudun valinta tulee jo dateClickinä
            if (!i.allDay && i.end.getTime() - i.start.getTime() > 30 * 60 * 1000) uusi(i.start, i.end)
          }}
          eventClick={({ event }) => {
            const { huolto, muistiinpano } = event.extendedProps as { huolto?: Huoltoaika; muistiinpano?: Muistiinpano }
            if (huolto) setMuokattava({ tyyppi: 'huolto', huolto })
            else if (muistiinpano) setMuokattava({ tyyppi: 'muistiinpano', muistiinpano })
          }}
          eventDrop={siirretty}
          eventResize={siirretty}
          eventContent={({ event, view, timeText }) => {
            const { huolto } = event.extendedProps as { huolto?: Huoltoaika }
            if (!huolto || event.allDay || !view.type.startsWith('timeGrid')) return true
            return (
              <div className="h-tapahtuma">
                <span>{timeText}</span>
                <strong>{[huolto.rekisterinumero, huolto.asiakas].filter(Boolean).join(' · ')}</strong>
                <span>{huolto.tyo}</span>
              </div>
            )
          }}
        />}
        {muokattava && (
          <Merkinta
            kohde={muokattava}
            onSulje={() => setMuokattava(null)}
            onValmis={(pvm) => {
              setMuokattava(null)
              if (pvm && muokattava.tyyppi === 'uusi') {
                setPaiva(new Date(pvm.getFullYear(), pvm.getMonth(), pvm.getDate()))
                ref.current?.getApi().gotoDate(paivaKentta(pvm))
              }
              paivita()
            }}
          />
        )}
      </section>
      <AutoPaneeli onAvaa={onAvaaAuto} />
    </div>
  )
}
