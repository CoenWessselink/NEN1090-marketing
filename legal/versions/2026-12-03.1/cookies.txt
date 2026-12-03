# Cookies en browseropslag WeldInspectPro

Versie 2026-12-03.1 · 3 december 2026.

## 1. Uw keuze

De website en applicatie gebruiken noodzakelijke opslag voor toegang, beveiliging, het onthouden van uw privacykeuze en het veilig hervatten van een betaling of werkinvoer. Optionele gebruiksmeting staat uit zolang u niet instemt. Weigeren heeft geen gevolgen voor uw mogelijkheid om informatie te lezen, contact op te nemen, een abonnement af te sluiten of de normale dienst te gebruiken.

U kunt op de actuele cookiepagina optionele analyse toestaan, weigeren of uw eerdere keuze intrekken. Toestaan en weigeren zijn gelijkwaardige keuzes; instemming is niet vooraf aangevinkt. De keuze wordt op de echte domeinen gedeeld tussen weldinspectpro.com en app.weldinspectpro.com. Een preview- of testdomein houdt een afzonderlijke keuze. Waar de browser opslag weigert of de keuze niet geldig is, blijft optionele meting uit.

Een wijziging stopt toekomstige optionele verzoeken. De website wist daarbij de bereikbare oude bezoekidentificatie uit cookies en lokale opslag. Opslag op een ander domein of in een eerder geopend tabblad kan pas worden opgeschoond zodra dat onderdeel opnieuw wordt gebruikt of u de sitegegevens in de browser wist. Intrekken wist geen noodzakelijke factuuradministratie en niet vanzelf al rechtmatig ontvangen gegevens op een server; de privacyverklaring legt uw rechten daarop uit.

## 2. Noodzakelijke opslag

- `wip_privacy_choice` is een eigen cookie met de keuze `v1.accept` of `v1.reject`. De maximale looptijd is 180 dagen. De cookie onthoudt uitsluitend de keuze voor optionele analyse. Hij wordt op beveiligde verbindingen geplaatst en gebruikt SameSite=Lax. U kunt de keuze eerder aanpassen of de cookie wissen.
- `wip:checkout:<betaalreferentie>` is sessionStorage op de website. Deze bewaart het geheime hervattingsbewijs waarmee uitsluitend de bijbehorende betaalstatus kan worden opgevraagd of een onzekere poging veilig kan worden hervat. Het bewijs wordt niet in de URL gezet. De opslag hoort bij de browsersessie; een browser kan een herstelde tabsessie opnieuw openen. Het wissen ervan kan zelfstandig hervatten onmogelijk maken. De tijdelijke sleutel `wip:checkout:storage-check` controleert opslag en wordt meteen weer verwijderd.
- De applicatie gebruikt beveiligde, HttpOnly-authenticatiecookies voor toegang en vernieuwing van een sessie: `wip_access` met een looptijd van 15 minuten en `wip_refresh` met een looptijd van 14 dagen na uitgifte. JavaScript kan hun inhoud niet uitlezen. Zij worden bij uitloggen verwijderd. Vernieuwing kan een nieuw toegangsbewijs uitgeven; de in de browser vermelde vervaldatum van de daadwerkelijk uitgegeven cookie is bepalend. De accountcookies gebruiken Secure, HttpOnly en SameSite=None.
- De applicatie kan in localStorage een gekozen project, een lokale werkconceptversie of wachtende upload bijhouden wanneer u de betreffende werkfunctie gebruikt. Dit is ondersteuning van uw handeling, geen advertentieprofiel. De gegevens blijven totdat de betreffende functie ze verwijdert of u de siteopslag wist. Niet-verzonden lokale invoer kan bij wissen verloren gaan; controleer eerst of het werk op de server is opgeslagen.

Cloudflare kan daarnaast noodzakelijke beveiligings- of verbindingsinformatie verwerken wanneer dat voor de betreffende aanvraag nodig is. Er wordt niet beweerd dat ieder bezoek dezelfde Cloudflare-cookie krijgt. Voor de beveiligde betaalpagina van Mollie gelden ook diens eigen cookie- en privacyinformatie; onze keuze bedient niet de onafhankelijke website van de betaalprovider.

## 3. Optionele analyse

Na toestemming kan een willekeurige bezoekidentificatie `wip_visitor` worden gebruikt om eigen gebruiksmetingen te herkennen. De identificatie kan in een eigen cookie en lokale opslag staan. De cookie heeft een maximale looptijd van 180 dagen; de lokale identificatie wordt gewist bij weigeren of intrekken wanneer de betrokken website of app bereikbaar is. Oude browsers kunnen nog een eerder aangemaakte identificatie bevatten totdat die is opgeruimd of u sitegegevens wist.

Metingen kunnen een bezochte pagina, het openen van een productvoorbeeld of het resultaat van een formulierhandeling bevatten, samen met noodzakelijke technische gegevens. Wij sturen daarvoor geen wachtwoorden, volledige berichtinhoud, betaalkaartgegevens of projectdossiers mee. De eigen analyse-API verwerkt de toegestane meting. Er wordt geen externe advertentiemeting geladen enkel omdat u de website bezoekt.

Een noodzakelijke technische melding over een mislukte aanmelding of betaling is niet hetzelfde als optionele bezoekersanalyse. Dergelijke beveiligings- en transactieverwerking blijft mogelijk wanneer zij nodig is voor de gevraagde dienst en een geldige grondslag heeft. Zie de privacyverklaring voor doelen, ontvangers, bewaring en rechten.

Wij gebruiken in deze versie geen Google Analytics. In browsers die de website eerder hebben bezocht, kunnen nog oude cookies met namen als `_ga` en `_ga_*` aanwezig zijn. Bij weigeren of intrekken worden de bereikbare oude identificatiecookies verwijderd; u kunt ook zelf de sitegegevens wissen.

## 4. Browserinstellingen en contact

U kunt cookies en overige sitegegevens in uw browser bekijken, blokkeren en wissen. Het blokkeren van noodzakelijke cookies kan inloggen of het onthouden van uw keuze verhinderen. Het wissen van sessionStorage of lokale concepten kan het hervatten van een betaling of niet-verzonden werk verstoren. Wacht niet met de beveiliging van een kwijtgeraakt apparaat: trek zo nodig de toegang in via uw beheerder of support.

Vragen of een privacyverzoek kunnen naar info@weldinspectpro.com. Deze verklaring hoort bij de privacyverklaring van dezelfde versie. Nieuwe optionele verwerkingen die niet onder de getoonde keuze vallen, worden niet stilzwijgend aan deze toestemming toegevoegd.
