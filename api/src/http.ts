import type { Kayttaja } from '@prisma/client'
import type { Response } from 'express'
import type { ZodType } from 'zod'

export type Res = Response<unknown, { kayttaja: Kayttaja; istuntoId: string; uusiHuolto?: { nimi: string; alku: Date; kokoPaiva: boolean } }>

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function parse<T>(schema: ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data)
  if (!result.success) throw new HttpError(400, result.error.issues[0]?.message ?? 'Tarkista kentät.')
  return result.data
}

export const onKoodi = (err: unknown, code: string) => err instanceof Error && 'code' in err && err.code === code
