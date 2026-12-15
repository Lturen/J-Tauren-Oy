-- CreateEnum
CREATE TYPE "Rooli" AS ENUM ('SUPERADMIN', 'ADMIN');

-- CreateEnum
CREATE TYPE "HuoltoTila" AS ENUM ('VARATTU', 'TYON_ALLA', 'VALMIS', 'PERUTTU');

-- CreateTable
CREATE TABLE "Kayttaja" (
    "id" TEXT NOT NULL,
    "luotu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "email" TEXT NOT NULL,
    "nimi" TEXT NOT NULL,
    "salasanaHash" TEXT NOT NULL,
    "rooli" "Rooli" NOT NULL DEFAULT 'ADMIN',
    "aktiivinen" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Kayttaja_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Istunto" (
    "id" TEXT NOT NULL,
    "luotu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vanhenee" TIMESTAMP(3) NOT NULL,
    "kayttajaId" TEXT NOT NULL,

    CONSTRAINT "Istunto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Huoltoaika" (
    "id" TEXT NOT NULL,
    "luotu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "muokattu" TIMESTAMP(3) NOT NULL,
    "alku" TIMESTAMP(3) NOT NULL,
    "loppu" TIMESTAMP(3) NOT NULL,
    "asiakas" TEXT NOT NULL,
    "puhelin" TEXT,
    "ajoneuvo" TEXT,
    "rekisterinumero" TEXT,
    "tyo" TEXT NOT NULL,
    "lisatiedot" TEXT,
    "tila" "HuoltoTila" NOT NULL DEFAULT 'VARATTU',
    "luojaId" TEXT NOT NULL,

    CONSTRAINT "Huoltoaika_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Muistiinpano" (
    "id" TEXT NOT NULL,
    "luotu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "muokattu" TIMESTAMP(3) NOT NULL,
    "paiva" DATE NOT NULL,
    "otsikko" TEXT NOT NULL,
    "teksti" TEXT,
    "luojaId" TEXT NOT NULL,

    CONSTRAINT "Muistiinpano_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Kayttaja_email_key" ON "Kayttaja"("email");

-- CreateIndex
CREATE INDEX "Istunto_kayttajaId_idx" ON "Istunto"("kayttajaId");

-- CreateIndex
CREATE INDEX "Huoltoaika_alku_idx" ON "Huoltoaika"("alku");

-- CreateIndex
CREATE INDEX "Muistiinpano_paiva_idx" ON "Muistiinpano"("paiva");

-- AddForeignKey
ALTER TABLE "Istunto" ADD CONSTRAINT "Istunto_kayttajaId_fkey" FOREIGN KEY ("kayttajaId") REFERENCES "Kayttaja"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Huoltoaika" ADD CONSTRAINT "Huoltoaika_luojaId_fkey" FOREIGN KEY ("luojaId") REFERENCES "Kayttaja"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Muistiinpano" ADD CONSTRAINT "Muistiinpano_luojaId_fkey" FOREIGN KEY ("luojaId") REFERENCES "Kayttaja"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
