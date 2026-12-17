-- CreateTable
CREATE TABLE "Auto" (
    "rekisterinumero" TEXT NOT NULL,
    "luotu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "muokattu" TIMESTAMP(3) NOT NULL,
    "tiedot" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Auto_pkey" PRIMARY KEY ("rekisterinumero")
);

-- CreateTable
CREATE TABLE "Liite" (
    "id" TEXT NOT NULL,
    "luotu" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rekisterinumero" TEXT NOT NULL,
    "nimi" TEXT NOT NULL,
    "tyyppi" TEXT NOT NULL,
    "koko" INTEGER NOT NULL,
    "luojaId" TEXT NOT NULL,

    CONSTRAINT "Liite_pkey" PRIMARY KEY ("id")
);

-- Nykyiset rekisterinumerot samaan muotoon kuin validation.ts: rekisterinumeroMuoto
UPDATE "Huoltoaika" SET "rekisterinumero" = NULLIF(
  regexp_replace(
    regexp_replace(
      regexp_replace(upper("rekisterinumero"), '[^[:alnum:]]', '', 'g'),
      '^([[:alpha:]]{1,3})([0-9]{1,3})$', '\1-\2'),
    '^([0-9]{1,3})([[:alpha:]]{1,3})$', '\1-\2'),
  '')
WHERE "rekisterinumero" IS NOT NULL;

-- Varauksissa olevista autoista luodaan autorekisterin rivit, ajoneuvotiedot mukaan
INSERT INTO "Auto" ("rekisterinumero", "muokattu", "tiedot")
SELECT "rekisterinumero", CURRENT_TIMESTAMP, COALESCE(string_agg(DISTINCT NULLIF("ajoneuvo", ''), E'\n'), '')
FROM "Huoltoaika" WHERE "rekisterinumero" IS NOT NULL
GROUP BY "rekisterinumero";

-- Ajoneuvotieto ilman rekisterinumeroa (esim. vene) säilyy varauksen lisätiedoissa
UPDATE "Huoltoaika" SET "lisatiedot" = concat_ws(E'\n', 'Ajoneuvo: ' || "ajoneuvo", "lisatiedot")
WHERE "rekisterinumero" IS NULL AND "ajoneuvo" <> '';

-- AlterTable
ALTER TABLE "Huoltoaika" DROP COLUMN "ajoneuvo";

-- CreateIndex
CREATE INDEX "Liite_rekisterinumero_idx" ON "Liite"("rekisterinumero");

-- CreateIndex
CREATE INDEX "Huoltoaika_rekisterinumero_idx" ON "Huoltoaika"("rekisterinumero");

-- AddForeignKey
ALTER TABLE "Huoltoaika" ADD CONSTRAINT "Huoltoaika_rekisterinumero_fkey" FOREIGN KEY ("rekisterinumero") REFERENCES "Auto"("rekisterinumero") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Liite" ADD CONSTRAINT "Liite_rekisterinumero_fkey" FOREIGN KEY ("rekisterinumero") REFERENCES "Auto"("rekisterinumero") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Liite" ADD CONSTRAINT "Liite_luojaId_fkey" FOREIGN KEY ("luojaId") REFERENCES "Kayttaja"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
