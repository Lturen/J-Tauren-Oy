const POLUT = {
  kalenteri: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  auto: 'M5 17H3v-5l2-6h14l2 6v5h-2M9 17h6M3 12h18M5 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0M15 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  kayttajat: 'M3 20c0-4 2.500-6 6-6s6 2 6 6M5.500 7.500a3.500 3.500 0 1 0 7 0 3.500 3.500 0 1 0-7 0M16 4.500a3.500 3.500 0 0 1 0 6.500M17.500 14.500c2.500.7 3.500 2.700 3.500 5.500',
  lukko: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  ulos: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
  plus: 'M12 5v14M5 12h14',
  vasen: 'M15 5l-7 7 7 7',
  oikea: 'M9 5l7 7-7 7',
  haku: 'M4 10.500a6.500 6.500 0 1 0 13 0 6.500 6.500 0 1 0-13 0M15.500 15.500L21 21',
  aurinko: 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M5 19l1.400-1.400M17.600 6.400L19 5',
  kuu: 'M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z',
  kello: 'M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0',
  'kello-pois': 'M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0M3 3l18 18',
  muistio: 'M4 4h16v11l-5 5H4zM20 15h-5v5M8 9h8M8 13h4',
}

export type IkoniNimi = keyof typeof POLUT

export default function Ikoni({ nimi, koko = 20 }: { nimi: IkoniNimi; koko?: number }) {
  return (
    <svg className="h-ikoni" viewBox="0 0 24 24" width={koko} height={koko} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={POLUT[nimi]} />
    </svg>
  )
}
