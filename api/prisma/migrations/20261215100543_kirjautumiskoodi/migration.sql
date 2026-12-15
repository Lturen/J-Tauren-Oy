-- CreateTable
CREATE TABLE "Kirjautumiskoodi" (
    "id" TEXT NOT NULL,
    "luotu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vanhenee" TIMESTAMP(3) NOT NULL,
    "koodiHash" TEXT NOT NULL,
    "yritykset" INTEGER NOT NULL DEFAULT 0,
    "kayttajaId" TEXT NOT NULL,

    CONSTRAINT "Kirjautumiskoodi_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Kirjautumiskoodi_kayttajaId_luotu_idx" ON "Kirjautumiskoodi"("kayttajaId", "luotu");

-- AddForeignKey
ALTER TABLE "Kirjautumiskoodi" ADD CONSTRAINT "Kirjautumiskoodi_kayttajaId_fkey" FOREIGN KEY ("kayttajaId") REFERENCES "Kayttaja"("id") ON DELETE CASCADE ON UPDATE CASCADE;
