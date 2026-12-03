# Dienstverlening, ondersteuning en veiligheidsinformatie

Versie 2026-12-03.1 · Inrichting per 3 december 2026.

## 1. Dienst en grenzen

WeldInspectPro ondersteunt de administratie van projecten, inspecties, bevindingen, bewijsstukken, materiaal- en kwalificatiegegevens en rapportages. Het systeem ondersteunt het werk van bevoegde personen en neemt hun inhoudelijke beslissing of wettelijke verantwoordelijkheid niet over. Een rapport, checklist, export of status is geen certificaat, constructieve berekening, verklaring van conformiteit of bevoegdheid om werk vrij te geven.

De klant controleert brongegevens, revisies, normen, projectafspraken, eenheden en uitkomsten voordat hij een rapport ondertekent of gebruikt. Laat kritieke inspectie- of constructiebeslissingen beoordelen door de daarvoor bevoegde persoon. Bij een mogelijk veiligheidsprobleem wordt het betrokken werkproces volgens de eigen veiligheidsprocedure stilgelegd; een bericht aan softwaresupport vervangt die procedure niet.

## 2. Ondersteuning en klachten

Voor accountvragen, storingen, factuurvragen, opzegging, export en klachten is het contactadres info@weldinspectpro.com. Support kan ook via support@weldinspectpro.com worden bereikt. Geef bedrijfsnaam, het bekende accountadres, de betrokken functie, het tijdstip en een beknopte omschrijving. Een schermafbeelding wordt vooraf ontdaan van niet-noodzakelijke persoonsgegevens en geheimen.

Wij beoordelen meldingen naar ernst, impact en benodigde informatie en houden de melder op de hoogte van de behandeling. Er is geen afzonderlijke 24/7-bemanning, gegarandeerde reactietijd of vaste hersteltermijn onderdeel van het standaardabonnement. Een contact- of opzegverzoek mag daarom niet afhankelijk worden gemaakt van het tijdstip waarop wij het administratief verwerken; de voorwaarden bepalen welke ontvangstdatum geldt.

Stuur geen wachtwoorden, betaalkaartgegevens, activeringslinks, complete personeelsdossiers of volledige projectexports via gewone e-mail. De contactadressen worden door Cloudflare doorgestuurd naar een Microsoft Outlook.com/Hotmail-postvak, waarvoor geen uitsluitend Europese verwerking wordt toegezegd. Voor ondersteuning waarvoor inhoudelijke klantgegevens nodig zijn, spreken we eerst een passende beveiligde werkwijze af.

Voor een nieuwe online abonnementsbestelling wordt na de bevestigde eerste betaling een bestel- en betaalbevestiging vastgelegd en via de transactionele maildienst verzonden. Daarin staan de eerstvolgende incassodatum, bedrag, vaste maand- of jaarplanning en opgeslagen voorwaardenversie. Het starten van terugkerende betaling wacht op acceptatie door de verzenddienst en ten minste veertien kalenderdagen aankondigingsmarge. Is verzending niet bevestigd of is die marge te kort, dan blijven de al betaalde toegang en factuur beschikbaar en behandelt beheer de vervolgafspraak. Acceptatie door de verzenddienst garandeert geen aflevering in een inbox. De vaste planning dekt ongewijzigde termijnen; daarvoor ontvangt u niet iedere keer een afzonderlijke mail. Meld een ontbrekende bevestiging; start niet zelf een tweede betaling voor dezelfde periode.

## 3. Beschikbaarheid en onderhoud

Wij onderhouden de dienst en verhelpen fouten met de zorg die van een professionele aanbieder mag worden verwacht. Gepland onderhoud en voorzienbare ingrijpende wijzigingen worden waar redelijkerwijs mogelijk vooraf gemeld. Bij urgente beveiligingsmaatregelen kan directe actie nodig zijn. De klant houdt een passend alternatief werkproces voor momenten waarop de online dienst of zijn eigen verbinding niet beschikbaar is.

Het standaardabonnement bevat geen gekwantificeerd beschikbaarheidspercentage, servicecreditregeling, gegarandeerde failover, RPO of RTO. RPO betreft mogelijk gegevensverlies in tijd; RTO betreft een beoogde hersteltijd. Ook met backups kan de dienst tijdelijk onbeschikbaar zijn en kunnen herstelwerkzaamheden tijd vragen. Contractuele rechten bij tekortkoming blijven gelden.

## 4. Technische inrichting

De applicatie-API draait in Microsoft Azure West Europe. De primaire PostgreSQL-database draait in Azure North Europe. De primaire bestandsopslag bevindt zich in Azure West Europe. Cloudflare levert de publiek bereikbare websites en proxyverbindingen. Dit overzicht beschrijft primaire voorzieningen; netwerkverwerking, leverancierssupport en e-mail kunnen andere locaties gebruiken.

De primaire bestandsopslag vereist beveiligde overdracht, heeft TLS 1.2 als minimum en staat geen anonieme blobtoegang toe. Toegang tot bedrijfsfuncties en gegevens is afhankelijk van accounts en serverrechten. De klant richt zijn eigen gebruikers- en roltoekenning zorgvuldig in.

De database heeft geen ingeschakelde high-availabilityconfiguratie. De primaire bestandsopslag is lokaal redundant; de aparte backupkluis gebruikt geografisch redundante opslag. Wij bieden geen keuze voor één vast land voor alle backupkopieën en geen gegarandeerde automatische failover.

Onafhankelijke certificering, specifieke polisdekking of gegarandeerde herstelprestaties maken geen deel uit van het standaardabonnement. Wij blijven verplicht passende maatregelen te onderhouden en de dienst behoorlijk uit te voeren.

## 5. Herstelkopieën en verwijdering

Voor PostgreSQL gebruiken wij automatische databasebackups met een beschermde bewaartermijn van 35 dagen. Tijdens die termijn zijn de betrokken backups vergrendeld tegen wijziging of verwijdering. Deze instelling betreft databaseherstel en niet automatisch alle documenten, lokale exports of mailboxinhoud.

Voor de primaire bestandsopslag zijn een point-in-time-herstelvenster van 35 dagen, bescherming van verwijderde blobs van 40 dagen, bescherming van verwijderde containers van 35 dagen en een changefeed van 40 dagen ingesteld. De gekoppelde blobbackuppolicy bevat operationele en kluisbewaring van 35 dagen, met een dagelijks schema. Wij gebruiken deze voorzieningen voor backup en herstel, zonder een vaste hersteltijd te garanderen.

Eerdere blobversies hebben in deze inrichting geen automatische vervalregel. Het verwijderen van een huidig bestand verwijdert daarom niet vanzelf iedere historische kopie. Ook lokaal gegenereerde rapportbestanden en exports worden bij een gegevensverzoek afzonderlijk betrokken. Bij een verzoek tot wissen identificeren wij de gegevens en versies, voeren wij uitvoerbare verwijderingen uit, schermen wij beschermde kopieën af en leggen wij resterende termijnen vast. Wij bevestigen welke gegevens zijn verwijderd en welke afgeschermde kopieën nog tijdelijk moeten blijven bestaan.

Daarnaast bestaat een afzonderlijke taak voor logische database-exports naar een privéopslagcontainer. Deze exporttaak is dagelijks gepland; uitvoeringen kunnen mislukken. Voor deze exportbestanden geldt momenteel geen automatisch verwijder- of vervalbeleid. Zij vallen dus niet vanzelf onder de native databasebackuptermijn van 35 dagen en worden expliciet in bewaarbeoordeling en verwijderverzoeken betrokken.

Klanten blijven verantwoordelijk voor hun eigen wettelijke bewaring van constructie- en inspectiedossiers en gebruiken exports waar nodig. Wij onthouden export of gegevensrechten niet enkel om een betaling af te dwingen. De voorwaarden en verwerkersovereenkomst beschrijven overdracht, ophalen, beëindiging en wissen.

## 6. Exports en overstappen

De applicatie biedt voor ondersteunde projecten en rapportages downloads in onder meer PDF, ZIP of Excel en het downloaden van projectbijlagen. Voor een volledige bedrijfsgerichte export of overstap vraagt de bevoegde klantbeheerder ondersteuning via info@weldinspectpro.com. De beschikbare projectdownloads vormen niet op zichzelf een volledige export van iedere gegevenstabel of een automatische migratie naar iedere andere toepassing.

Wij bepalen dan samen scope, formaat, veilige ontvanger, planning en eventuele technische afhankelijkheden. Wij leveren de eigen invoer, uitvoer en benodigde klantmetadata in de in de voorwaarden omschreven gangbare formaten. De wettelijke en contractuele overstaprechten gelden ook als uitvoering door een beheerder nodig is. Het is geen afzonderlijke betaalde verplichting om uitsluitend voor het uitoefenen van die rechten een maatwerkproject af te nemen.

## 7. Verantwoord melden

Een vermoedelijke kwetsbaarheid kunt u melden via info@weldinspectpro.com met ‘Beveiligingsmelding’ in het onderwerp. Beschrijf het onderdeel, de waargenomen gevolgen en veilige reproductiestappen. Benader geen gegevens van anderen, wis of wijzig geen bewijs, voer geen verstorende belastingstest uit en publiceer geen bruikbare aanvalsinformatie voordat een verantwoorde oplossing is afgestemd. Wij behandelen een zorgvuldig gedane melding inhoudelijk; daarmee wordt geen toestemming verleend voor onbevoegde toegang.

Bij een datalek volgen wij de meld- en bijstandsafspraken in de verwerkersovereenkomst en de toepasselijke wet. Een contractuele melding aan ons vervangt niet de eigen plicht van de klant om een bevoegde toezichthouder of betrokkene tijdig te informeren.
