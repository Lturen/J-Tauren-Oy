// Kilahdus tehdään selaimen omalla äänellä ilman äänitiedostoa.
// Selain sallii äänen vasta, kun sivua on napautettu kerran.
let ctx: AudioContext | null = null

const AVAIN = 'hallinta-aani'
export const onPaalla = () => { try { return localStorage.getItem(AVAIN) !== 'pois' } catch { return true } }
export const aseta = (paalla: boolean) => { try { localStorage.setItem(AVAIN, paalla ? 'paalla' : 'pois') } catch { /* asetus ei säily */ } }

// Seuraa, saako sivu soittaa ääntä. Palauttaa lopetusfunktion.
export function valmistele(onTila: (sallittu: boolean) => void) {
  ctx ??= new AudioContext()
  const c = ctx
  const kerro = () => onTila(c.state === 'running')
  const herata = () => { if (c.state !== 'running') c.resume().catch(() => {}) }
  c.addEventListener('statechange', kerro)
  for (const t of ['click', 'keydown']) window.addEventListener(t, herata)
  herata()
  kerro()
  return () => {
    c.removeEventListener('statechange', kerro)
    for (const t of ['click', 'keydown']) window.removeEventListener(t, herata)
  }
}

export async function kilahda() {
  if (!ctx) return
  // Keskeytynyt ääni voi jäädä odottamaan napautusta. Vanhaa kilahdusta ei soiteta silloin jälkikäteen.
  if (ctx.state !== 'running') {
    await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 500))])
    if ((ctx.state as AudioContextState) !== 'running') return
  }
  for (const [hz, viive] of [[880, 0], [1318.5, 0.18]]) {
    const alku = ctx.currentTime + viive
    const aani = ctx.createOscillator()
    const voima = ctx.createGain()
    aani.frequency.value = hz
    voima.gain.setValueAtTime(0, alku)
    voima.gain.linearRampToValueAtTime(0.5, alku + 0.01)
    voima.gain.exponentialRampToValueAtTime(0.001, alku + 1.2)
    aani.connect(voima).connect(ctx.destination)
    aani.start(alku)
    aani.stop(alku + 1.2)
  }
}
