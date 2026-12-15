-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "SahkopostiTila" AS ENUM ('ODOTTAA', 'LAHETETTY', 'EPAONNISTUI');

-- CreateTable
CREATE TABLE "Yhteydenotto" (
    "id" TEXT NOT NULL,
    "luotu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "asiakastyyppi" TEXT NOT NULL,
    "nimi" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "puhelin" TEXT,
    "palvelu" TEXT,
    "ajoneuvo" TEXT,
    "rekisterinumero" TEXT,
    "viesti" TEXT NOT NULL,
    "suostumusAika" TIMESTAMP(3) NOT NULL,
    "ipOsoite" TEXT,
    "sahkopostiTila" "SahkopostiTila" NOT NULL DEFAULT 'ODOTTAA',

    CONSTRAINT "Yhteydenotto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Yhteydenotto_luotu_idx" ON "Yhteydenotto"("luotu");
