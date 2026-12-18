import type { PrismaClient } from '@prisma/client'
import type { Res } from './http.ts'

// Asiakastietoja ei lähetetä: selain hakee ne itse, kun saa tiedon muutoksesta
type Muutos = { uusiHuolto?: { nimi: string; alku: Date; kokoPaiva: boolean } }

export type Tapahtumat = ReturnType<typeof createTapahtumat>

// Avoimet yhteydet hallinnan selaimiin (Server-Sent Events). Muistissa, koska API:a ajetaan yhtenä prosessina.
export function createTapahtumat(prisma: PrismaClient, sykeMs = 25_000) {
  const yhteydet = new Map<Res, string>() // vastaus -> istunnon id
  const kirjoita = (res: Res, tyyppi: string, data: unknown) => res.write(`event: ${tyyppi}\ndata: ${JSON.stringify(data)}\n\n`)

  // Syke pitää yhteyden auki. Samalla suljetaan ne, joiden istunto on päättynyt tai tunnus poistettu käytöstä.
  const syke = async () => {
    if (!yhteydet.size) return
    try {
      const voimassa = await prisma.istunto.findMany({
        where: { id: { in: [...new Set(yhteydet.values())] }, vanhenee: { gt: new Date() }, kayttaja: { aktiivinen: true } },
        select: { id: true },
      })
      const idt = new Set(voimassa.map((i) => i.id))
      for (const [res, id] of yhteydet) {
        if (idt.has(id)) kirjoita(res, 'syke', {})
        else res.end()
      }
    } catch (err) {
      console.error('Yhteyksien tarkistus epäonnistui:', err instanceof Error ? err.message : err)
    }
  }
  const ajastin = setInterval(syke, sykeMs)
  ajastin.unref()

  return {
    avaa(res: Res) {
      res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform' })
      res.on('close', () => yhteydet.delete(res))
      yhteydet.set(res, res.locals.istuntoId)
      kirjoita(res, 'syke', {})
    },
    // oma = muutos tehtiin samalla laitteella, joten siitä ei kilahda
    laheta(muutos: Muutos, istuntoId: string) {
      for (const [res, id] of yhteydet) kirjoita(res, 'muutos', { ...muutos, oma: id === istuntoId })
    },
    sulje() {
      clearInterval(ajastin)
      for (const res of yhteydet.keys()) res.destroy()
    },
  }
}
