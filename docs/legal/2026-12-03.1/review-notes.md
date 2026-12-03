# Inhoudreview en contractintegratie — 3 december 2026

## Bronnen en reikwijdte

Eigen concepten voor WeldInspectPro; geen voorwaarden of tarieven van CWS Planning overgenomen. De branch begon op actuele marketing-main `ff4b4741d6cf9d8d5549d396a80e22b114f76e16`, tree `7f732381ed42a0b780f36c1060135b390ad261e0`. Recente media, checkoutvormgeving en CSS-correctie blijven behouden.

De opdracht is eigen zakelijke SaaS-voorwaarden en een bijpassende privacy-/verwerkersset opstellen en technisch aanbieden. De documenten zijn geen certificaat van juridische foutloosheid, beveiligingscertificering of bewijs dat een providercontract is gesloten. Inhoudelijke publicatiereview gebeurt door de eigenaar van deze taak vóór merge/deploy. De betaalprovider blijft in test totdat contractpublicatie, echte acceptatieregistratie en operationele voorwaarden gereed zijn.

## Gecontroleerde primaire bronnen

- AVG: artikelen 5, 6, 12–22, 28, 32–36, 44–49 en 82, via [EUR-Lex](https://eur-lex.europa.eu/legal-content/NL/ALL/?uri=CELEX%3A32016R0679) en [Autoriteit Persoonsgegevens](https://autoriteitpersoonsgegevens.nl/algemene-verordening-gegevensbescherming-avg).
- [AP — verwerkersovereenkomst](https://autoriteitpersoonsgegevens.nl/themas/basis-avg/avg-algemeen/verwerkersovereenkomst): feitelijke rollen, instructies, beveiliging, bijstand, subverwerkers en audits.
- [AP — cookies](https://autoriteitpersoonsgegevens.nl/nl/onderwerpen/internet-telefoon-tv-en-post/cookies) en [heldere cookiebanners](https://autoriteitpersoonsgegevens.nl/themas/internet-slimme-apparaten/cookies/heldere-cookiebanners): noodzakelijke opslag, geen vooraf aangevinkte optionele toestemming, weigeren en intrekken.
- [KVK — algemene voorwaarden aanbieden](https://www.kvk.nl/wetten-en-regels/algemene-voorwaarden-delen-zo-pak-je-dat-aan/) en [Ondernemersplein — voorwaarden opstellen](https://ondernemersplein.overheid.nl/bedrijfsvoering/juridische-zaken/algemene-voorwaarden-opstellen/): aanbieden vóór contract, zelfstandig kunnen bewaren en teruglezen. De officiële wetten.overheid.nl-tekst kon via de gebruikte browserfetch niet worden geopend; geen niet-officiële kopie als primaire bron opgevoerd.
- [Belastingdienst — facturen bewaren](https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/zakelijk/btw/administratie_bijhouden/facturen_maken/uw_facturen_bewaren): standaard zeven jaar en bijzondere langere fiscale categorieën.
- [ILT — toepasselijkheid EN 1090-1](https://www.ilent.nl/documenten/veilige-en-duurzame-producten/ce-markering/publicaties/standpunt-over-onduidelijke-toepasbaarheid-geharmoniseerde-norm-voor-stalen-en-aluminium-constructieve-onderdelen-nen-en-1090-1): eigen verantwoordelijkheid economische operator; software is geen CE-certificering.
- [Data Act 2023/2854, hoofdstuk VI](https://eur-lex.europa.eu/eli/reg/2023/2854/oj/eng) en [toelichting Europese Commissie](https://digital-strategy.ec.europa.eu/en/factpages/data-act-explained): schriftelijke overstapregeling, exporteerbare data, normale overgang van maximaal dertig dagen, eventuele wettelijke verlenging en minimaal dertig dagen ophalen.
- [Mollie privacy](https://www.mollie.com/legal/privacy): zelfstandige verwerkingsverantwoordelijke voor betalingsdiensten en eigen wettelijke taken, onderscheiden van projectsubverwerkers.
- [Microsoft DPA](https://www.microsoft.com/licensing/docs/view/Microsoft-Products-and-Services-Data-Protection-Addendum-DPA), [Cloudflare DPA](https://www.cloudflare.com/cloudflare-customer-dpa/) en [subverwerkers](https://www.cloudflare.com/gdpr/subprocessors/cloudflare-services/), [Resend DPA](https://resend.com/legal/dpa), [subverwerkers](https://resend.com/legal/subprocessors) en [security-uitleg](https://resend.com/security): leveranciersverklaringen zijn onderscheiden van bewijs over dit specifieke account.
- SEPA-vooraankondiging sluit aan op het [EPC 2025 SDD Core Rulebook](https://www.europeanpaymentscouncil.eu/sites/default/files/kb/file/2024-11/EPC016-06%202025%20SDD%20Core%20Rulebook%20version%201.0.pdf). De API-eigenaar heeft het duurzame bestel-/betaalbericht na geverifieerde eerste betaling toegevoegd: exacte bedragen, betaalde periode, eerste vervolgdatum en vaste maand-/jaarplanning, met alle zes HTML/TXT-documentlinks. Terugkerende betaling start pas na acceptatie door Resend en met minstens veertien kalenderdagen aankondigingsmarge. Bij een probleem blijven betaalde toegang en factuur bestaan en wacht de vervolgopdracht op beheer. Geen mailboxbezorgclaim, historische backfill of verkorte termijn; gewijzigde bedragen, gebruikersaantallen en intervallen worden tegengehouden zolang een nieuwe gecontroleerde aankondiging ontbreekt.

## Bedrijfskeuzes voor de inhoudreview

- B2B en bevoegdheid van de besteller expliciet; geen verborgen afstand van dwingende rechten.
- Maandprijs €59 en jaarprijs €592,90 per gebruiker inclusief 21% btw volgens eigenaar en actuele prijsbron. Jaar vooruitbetaald, geen gelijkstelling aan maandbetaling.
- Opzeggen via het werkelijke supportkanaal vóór de volgende verlenging. Ontvangst bepaalt de tijdigheid; geen fictieve selfservice-Molliestop.
- Normale opzegging tegen eind betaalde periode. Correctie/refund bij dubbele of foutieve betaling, tekortkoming en betrokken beëindigingsrechten. Geen absolute non-refundable-clausule of eigen transactiekostenaftrek bij eigen fout.
- Aansprakelijkheidslimiet over de afgelopen twaalf maanden met ondergrens van de **limiet** €1.000; geen minimum schadevergoeding. Twee maal die limiet bij eigen vertrouwelijkheids-/gegevensbeschermingstekortkoming. Opzet/bewuste roekeloosheid leiding, letsel en dwingend recht uitgezonderd; AVG-rechten van betrokkenen onaangetast. Inzet van subverwerkers heft artikel 28-verantwoordelijkheid niet op.
- Geen omzetting van normale ontwikkel-/providerconfiguratie in een uptime-, herstel-, verzekerings- of veiligheidsclaim.
- Wettelijke overstapondersteuning via een daadwerkelijk af te handelen verzoek. Geen switchfee/exitboete; normale fees tot afgesproken einddatum en pro-rata terugbetaling van vooruitbetaalde ongebruikte periode. Geen claim dat een universele automatische export bestaat.

## Operationele feiten en open bewijs

De interne read-only audit is vastgelegd buiten het publieke artifact. Vastgesteld: Azure API/blob West Europe, PostgreSQL North Europe; native databasebackup35d, blob-PITR35d, soft-delete40d, kluisbeleid35d. Historische blobversies en aparte logische database-exportbestanden hebben geen automatisch vervalbeleid. Geen vaste RTO/RPO en geen algemene ‘alle data verwijderd na35d’-claim.

Cloudflare Email Routing stuurt info@/support@ naar een geverifieerd Hotmail-postvak. Geen ontvangsttest verstuurd. De zakelijke DPA-status en regio van dit postvak zijn niet vastgesteld. De exacte Microsoft-contractspartij en accountspecifieke opname/aanvaarding van Azure-, Cloudflare- en Resend-DPA's zijn evenmin bewezen uit operationele accountschermen. Geen van deze ontbrekende feiten wordt ingevuld met een verzonnen garantie. De eigenaar moet de contractketen en veilige supportwerkwijze daadwerkelijk borgen; alleen teksten publiceren vervangt die handeling niet.

Echte authcookies: Secure/HttpOnly/SameSite=None, wip_access15min en wip_refresh14d. Historische wip_visitor- en Google Analytics-cookies zijn gezien; geen actieve GA-loader in actuele marketingbron. Sentry was niet voor de huidige productieapp geconfigureerd. Productaanmelding is eigen e-mail/wachtwoord, geen bewezen externe Google/Microsoft-login.

## Technische binding

`legal/versions/2026-12-03.1/manifest.json` bevat versie, datum, taal, zes document-ID's, exacte SHA256-digests van HTML/TXT en de gecombineerde contractbundel. `manifest.sha256` is de SHA256 van de exacte UTF8-JSON-bytes inclusief afsluitende newline. De API neemt die bytes over na inhoudreview; er is geen zelfreferentiële manifesthash.

ID's: `terms`, `dpa`, `privacy`, `cookies`, `service`, `subprocessors`. Alle document-URLs zijn vaste HTTPS-URLs op weldinspectpro.com onder `/legal/versions/2026-12-03.1/`. De losse documenten en bundel gebruiken ingebedde afdrukstijl zonder scripts, externe fonts of stijlen. Build en SEO mogen hun gepinde inhoud niet herschrijven. Het releaseproces neemt TXT/JSON/SHA256-bewijs expliciet mee.

De publieke checkout bindt bevestigingen aan `legal.version` en `legal.manifest_sha256` uit de quote. Verzoekvelden: `accepted_business_order`, `accepted_terms`, `accepted_direct_debit`, `accepted_legal_version`, `accepted_legal_digest`. Versiewijziging laat alle vinkjes vervallen en vraagt een nieuwe quote. Een herhaalde onzekere aanvraag behoudt exact zijn oorspronkelijke idempotentiesleutel en payload. Retry gebruikt `retry_legal ?? legal` uit de geverifieerde betaalstatus; oude ontvangstbewijzen worden niet herschreven.

Privacykeuze: `wip_privacy_choice=v1.accept|v1.reject`, maximaal180d, Secure/SameSite=Lax, gedeeld Domain=weldinspectpro.com alleen op het echte domein. Zonder geldige keuze geen optionele opslag of verzoek. Keuze wordt vlak vóór elk gepland verzoek herlezen; de API ontvangt cookie en `x-wip-analytics-consent:v1`. Weigering wint bij de server. Oude bereikbare wip_visitor- en _ga-identificaties worden bij ontbreken/afwijzen van toestemming gewist. De cookiepagina biedt intrekking; de applicatie gebruikt dezelfde voorkeur zonder extra banner.

## Publicatiegrens

Deze set wordt pas vastgepind en gepubliceerd na volledige inhoudreview. Daarna worden de versie-URLs niet in-place bijgewerkt; een inhoudelijke verandering krijgt een nieuwe versie en manifest. Een geslaagde build/fixturetest is geen bewijs van een verstuurde klantmail, een echte betaling, een geldige bankmachtiging of succesvol terugkerend incasseren.
