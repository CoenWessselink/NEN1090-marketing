# Uitvoering export, verwijdering en bewaarbeoordeling

Interne procedure bij juridische set 2026-12-03.1. Dit document voert geen gegevenswijziging uit en is geen bewijs dat een concreet klantverzoek al is voltooid. Pas productiehandelingen uitsluitend toe voor de geverifieerde klant, volgens diens bevoegd gegeven instructie en de relevante autorisatie.

## Verantwoordelijkheid en registratie

De eigenaar/platformbeheerder van CWS Projectmanagement & Engineering is verantwoordelijk voor ontvangst, verificatie, planning, leveranciercoördinatie en bevestiging. Een tweede bevoegde beoordelaar controleert de gegevensscope en het bewijs vóór definitieve wis- of exportbevestiging, waar dit organisatorisch mogelijk is. Kan functiescheiding niet worden toegepast, leg vast wie handelde en wie het resultaat later controleert.

Maak een afgeschermd verzoekrecord met een uniek nummer, ontvangsttijd, verzoeksoort, betrokken organisatie/tenant, bekende contactpersoon, wettelijke of contractuele termijn en verantwoordelijke behandelaar. Leg geen wachtwoord, toegangstoken, volledige identiteitskopie of onnodige gegevens in het record vast. Gebruik geen openbare issue of algemeen chatkanaal voor klantgegevens.

## Bevoegdheid en aard van het verzoek

Controleer de identiteit via het bestaande account en een al bekende contactroute. Verifieer de rol van de bedrijfsbeheerder en de klantorganisatie; een nieuw opgegeven e-mailadres of het kennen van een bedrijfsnaam is onvoldoende. Vraag zo nodig gericht aanvullend bewijs zonder standaard een volledige identiteitskopie te verlangen. Betrokkenenverzoeken over projectdossiers worden bij de verantwoordelijke klant ondergebracht; eigen administratieverzoeken behandelt CWS zelf.

Leg vast of het gaat om inzage, correctie, een losse export, een wettelijke overstap, beperking, wissen, beëindiging of bezwaar tegen optionele meting. Opzegging stopt toekomstige verlenging, maar is niet automatisch een instructie om alle gegevens onmiddellijk te vernietigen. Controleer bij een overstap de bestemming, gemachtigde ontvanger en gewenste einddatum. Noteer welke contractversie en DPA gelden.

## Scope en inventaris

Maak vóór uitvoering een klantgebonden inventaris zonder gegevens van andere organisaties te mengen. Gebruik de tenant-ID uit de geverifieerde servercontext; vertrouw niet op alleen een browserquery of onbevestigde ID in een e-mail.

| Onderdeel | Wat controleren en behandelen |
| --- | --- |
| Actieve PostgreSQL-data | Bedrijf/account, memberships/rollen, projecten, inspecties, bewijsreferenties, revisies, rapportmetadata, klantgebonden events en eventuele gerelateerde tabellen/foreign keys. Classificeer eigen factuur-/bestelbewijs afzonderlijk. |
| Actieve blobs | Alle bijlagen, logo's, document- en rapportbestanden die door de klantinventaris worden aangewezen. Geen globaal containerverwijderverzoek. |
| Blobversies en verwijderde objecten | Vorige versies, snapshots en soft-deleted blobs/containers. Een huidige blob verwijderen is niet voldoende; gebruik de benodigde versiescope en bevestig elk resultaat. |
| Lokale rapportbestanden/exports | Bestanden onder de door de API gebruikte export-/rapportopslag, tijdelijke of voor download klaargezette klantbestanden en eventuele afzonderlijke kopieën daarvan. |
| Native PostgreSQL-backups |35 dagen beschermde bewaring; afzonderlijk wissen is tijdens de vergrendelde termijn niet mogelijk. Noteer het laatste mogelijk betrokken herstelpunt en de afloopdatum. Beperk toegang en voeg een herstelinstructie toe. |
| Blob-PITR/soft-delete/kluis | PITR35d, blob-soft-delete40d, container35d, changefeed40d, gekoppelde kluispolicy35d. Controleer welke kopieën daadwerkelijk getroffen zijn; behandel de maximale resterende termijn per soort. |
| Historische blobversies | Geen automatische vervalregel. Verwijdering moet expliciet worden gepland en uitgevoerd, met controle van versielijsten. |
| Logische database-exportbestanden | Afzonderlijke privécontainer met database.dump/manifest; geen purge in de backupjob en geen lifecyclebeleid. Maak een afzonderlijk veilig plan voor betrokken captures; wijzig of verwijder geen backup van alle klanten zonder beoordeling van herstelverplichtingen en andere klanten. |
| Mail en correspondentie | Ontvanger/bericht bij Resend en contact-/supportpostvak. Vraag noodzakelijke leveranciersmedewerking; gewone mailboxverwijdering bewijst niet dat alle providerkopieën weg zijn. |
| Logs en optionele meting | Bepaal daadwerkelijk betrokken request-/event-/diagnoseregistraties. Algemene logretentie is niet vastgesteld; wijs voor elk overblijvend record een doel en uiterste review-/wisdatum toe. |

## Teruggave en overstap

Gebruik bestaande project- en bestandsdownloads waar compleet voor het verzoek. Voor volledige tenantgegevens is een gecontroleerde beheerdersbewerking nodig; er is geen bewezen universele selfservice-export. Exporteer in CSV/JSON met beschrijving van velden/relaties, oorspronkelijke bestanden en beschikbare PDF/ZIP/Excel-rapporten. Neem klantgebonden uitvoer en benodigde metadata mee, maar geen wachtwoordhashes, geheimen, andere tenants of interne beveiligingsdetails.

Controleer volledigheid met aantallen/relaties en steekproeven, niet door alle persoonsgegevens naar een log te schrijven. Leg datasetversie/tijd en SHA256-checksums van de exportbestanden vast. Beveilig de overdracht, verifieer de ontvanger via een bekende route en beperk toegang tot de bedoelde ontvanger. Mail geen compleet klantdossier naar het algemene Hotmail-postvak. De klant krijgt begrijpelijke instructies voor ophalen en vastgestelde technische beperkingen.

Voor wettelijke overstap gelden de afspraken in artikel9: geen startopzegtermijn langer dan2maanden, normaal30dagen overgang; een technisch gemotiveerde afwijking moet tijdig volgens de wettelijke procedure worden meegedeeld. Zorg voor minimaal30dagen ophalen na de overgang. Leg afstemming en werkelijke overdracht vast. De terugbetaling/eindafrekening is een afzonderlijk gecontroleerde handeling; een exporttest is geen refund.

## Wissen en uitzonderingen

Beoordeel vóór wissen per categorie of de klant instructiebevoegd is, of nog een afgesproken ophaalperiode geldt, en of een concrete wettelijke bewaarplicht of afgebakend eigen rechtsvorderingsbelang bewaring vereist. Leg de grond, gegevenscategorie, minimale omvang, toegang en uiterste termijn vast. ‘Misschien later handig’, ontbreken van een lifecycle of een algemene fiscale plicht voor alle dossierinhoud zijn geen geldige zelfstandige redenen.

Voer actieve verwijderingen in de juiste afhankelijkheidsvolgorde en binnen de geverifieerde tenant uit. Wijzig geen andere klanten, globale instellingen of backupretentie als omweg. Wis oude blobversies en klantgerichte rapportexports afzonderlijk. Het verwijderen van gedeelde database-backups kan andere rechten en herstelvermogen raken; bepaal een gecontroleerde uitfasering of een veilig passend alternatief, documenteer de wettelijke grond en informeer de klant over het werkelijke resultaat.

Beschermde herstelkopieën worden afgeschermd en niet voor gewone dienstverlening geraadpleegd. Noteer noodzakelijke wisinstructies in een apart herstelregister zodat een restore niet leidt tot opnieuw actief gebruiken van eerder gewiste data. Voer die instructies opnieuw uit vóór vrijgave van een restore. Verwar een35/40dagenbeschermingsvenster niet met automatische expiratie van onbegrensde blobversies of logische exports.

## Controle en bevestiging

Controleer serverdata, bloblijsten inclusief versies, rapportpaden en relevante provider-/backupresultaten. Bewaar alleen noodzakelijke metadata van het verzoek en de controle; voeg geen onnodige inhoudelijke klantdata toe. Leg scope, uitvoeringsmoment, behandelaar, resultaat, fouten en resterende categorieën vast. Geef geen ‘alles gewist’-bevestiging zolang gedeelde/vergrendelde/onbegrensde kopieën nog bestaan of niet zijn onderzocht.

Bevestig aan de geverifieerde klant wat is geleverd of verwijderd, wat nog beperkt wordt bewaard, waarom, wie erbij kan, welke uiterste datum geldt en welke opvolging is gepland. Voor eigen AVG-verzoeken bewaak de wettelijke eerste reactietermijn van één maand en eventuele gemotiveerde verlenging. Voor overige verzoeken communiceer concrete planning. Sluit het verzoek pas wanneer de afgesproken acties zijn gecontroleerd of de resterende acties aantoonbaar zijn overgedragen met eigenaar en datum.

## Periodieke bewaarbeoordeling

De eigenaar houdt een register van categorie, doel, grond, eigenaar, bewaartermijn of besliscriterium en de feitelijke uitvoering. Prioriteit voor de actuele inrichting: oude blobversies, logische databasecaptures, rapportexports, logs en supportcorrespondentie. Voer een afzonderlijke beoordeelde retentiewijziging uit wanneer automatische lifecycle nodig is; dit protocol autoriseert geen brede productiepurge. Elke wijziging wordt eerst op scope/herstelrisico gecontroleerd en krijgt bewijs van de ingestelde én uitgevoerde werking.
