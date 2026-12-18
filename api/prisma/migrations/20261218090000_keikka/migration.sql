-- Keikka: työ ilman kellonaikaa, yksi tai useampi kokonainen päivä
ALTER TABLE "Huoltoaika" ADD COLUMN "kokoPaiva" BOOLEAN NOT NULL DEFAULT false;
