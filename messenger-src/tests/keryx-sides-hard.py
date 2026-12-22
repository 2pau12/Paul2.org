"""All sides (Paul2, Dec 22: "make sure they are actually covering the same story"): stories whose headlines are built
the same way but are two events stay apart: two storms, two earthquakes, two road accidents, two fires, two central
banks and two elections on the same day, and the same person in two different stories. Made-up headlines in the style
of real ones, and at the end the real headlines of Dec 22 that the matcher had put together wrongly: first from the
publishers' own feeds, then from the live site, then from the live site after the update, then after the second one.
Run: python3 keryx-sides-hard.py <unpacked server>/ai"""
import sys,time,tempfile,itertools,random,hashlib
from pathlib import Path
sys.path.insert(0,sys.argv[1]);import keryx as k
# (group, source, lang, title, detail, hours ago)
S=[
# --- same template, different place (must stay apart)
('stormIT','ANSA','en','Storm warning issued for northern Italy as heavy rain approaches','Civil protection issued a red alert for Liguria and Piedmont on Monday.',3),
('stormSC','BBC News','en','Storm warning issued for Scotland as heavy rain approaches','The Met Office issued an amber warning for the Highlands on Monday.',4),
('stormIT','Il Post','it','Allerta rossa per il maltempo in Liguria e Piemonte','La protezione civile ha diramato l’allerta rossa per lunedì.',2),
('quakeTR','Al Jazeera','en','Magnitude 5.8 earthquake strikes western Turkey','The quake hit Izmir province early on Tuesday, officials said.',5),
('quakeJP','The Japan Times','en','Magnitude 5.8 earthquake strikes northern Japan','The quake hit Aomori prefecture early on Tuesday, the weather agency said.',6),
('quakeTR','tagesschau','de','Erdbeben der Stärke 5,8 erschüttert Westtürkei','Das Beben ereignete sich am frühen Dienstag in der Provinz Izmir.',5),
('crashA','VRT NWS','nl','Twee doden bij zwaar verkeersongeval op E40 in Aalst','Het ongeval gebeurde maandagochtend op de E40 richting Brussel.',7),
('crashB','VRT NWS','nl','Twee doden bij zwaar verkeersongeval op E313 in Geel','Het ongeval gebeurde maandagavond op de E313 richting Antwerpen.',2),
('fireA','Digi24','ro','Incendiu puternic la un depozit din Cluj: pompierii intervin','Incendiul a izbucnit luni seara la un depozit de mase plastice din Cluj-Napoca.',8),
('fireB','Digi24','ro','Incendiu puternic la un depozit din Iași: pompierii intervin','Incendiul a izbucnit marți dimineață la un depozit de mobilă din Iași.',1),
# --- same people, different events
('tariffCars','The Guardian','en','Trump threatens 25% tariffs on European cars','The US president said the tariffs on cars would start in April.',6),
('tariffCars','Le Monde','fr','Trump menace de taxer à 25 % les voitures européennes','Le président américain a annoncé que les droits de douane sur les voitures entreraient en vigueur en avril.',5),
('trumpNato','BBC News','en','Trump says Nato allies must spend 5% on defence','The US president made the demand at a rally in Ohio.',7),
('trumpCourt','NBC News','en','Trump asks Supreme Court to pause ruling on federal layoffs','The administration filed the emergency request on Monday.',9),
('macronPension','France 24','fr','Macron défend la réforme des retraites devant les syndicats','Le président a reçu les syndicats à l’Élysée lundi.',4),
('macronKyiv','Le Monde','fr','Macron à Kiev pour discuter des garanties de sécurité','Le président français a rencontré Volodymyr Zelensky lundi à Kiev.',5),
('macronKyiv','DW','en','Macron visits Kyiv for talks on security guarantees','The French president met Volodymyr Zelensky in Kyiv on Monday.',5),
('macronKyiv','ANSA','it','Macron a Kiev per discutere le garanzie di sicurezza','Il presidente francese ha incontrato Volodymyr Zelensky lunedì a Kiev.',4),
# --- same running topic, different events on the same day
('gazaTalks','Al Jazeera','en','Gaza ceasefire talks resume in Cairo with Hamas delegation','Mediators from Egypt and Qatar hosted the Hamas delegation on Monday.',6),
('gazaTalks','BBC News','en','Hamas delegation arrives in Cairo as Gaza ceasefire talks resume','Egyptian and Qatari mediators are hosting the talks.',5),
('gazaStrike','Al Jazeera','en','Israeli strike on Gaza school kills 12, health officials say','The school in Jabalia was sheltering displaced families.',3),
('gazaStrike','RTBF','fr','Gaza : douze morts dans une frappe israélienne sur une école à Jabalia','L’école abritait des familles déplacées, selon les autorités sanitaires.',3),
('gazaAid','The Guardian','en','Aid trucks enter Gaza through Kerem Shalom after week-long closure','About 90 trucks crossed on Monday, the UN said.',8),
('ukrDrone','DW','en','Russian drone attack on Kharkiv injures 14','The attack damaged apartment blocks in Kharkiv overnight, the mayor said.',4),
('ukrDrone','tagesschau','de','14 Verletzte bei russischem Drohnenangriff auf Charkiw','Bei dem nächtlichen Angriff wurden Wohnhäuser in Charkiw beschädigt.',4),
('ukrOdesa','BBC News','en','Russian missile attack on Odesa port kills three','The strike hit a grain terminal in Odesa on Monday evening.',9),
('ukrAid','The Guardian','en','EU approves €35bn loan for Ukraine backed by frozen Russian assets','EU leaders agreed the loan at a summit in Brussels.',10),
('ukrAid','Le Monde','fr','L’UE approuve un prêt de 35 milliards d’euros à l’Ukraine','Le prêt sera adossé aux avoirs russes gelés, ont décidé les dirigeants européens à Bruxelles.',9),
# --- central banks on the same day
('ecb','DW','en','ECB cuts interest rates by a quarter point to 2%','Christine Lagarde said inflation in the eurozone is nearly at target.',5),
('ecb','tagesschau','de','EZB senkt Leitzins auf 2,0 Prozent','EZB-Präsidentin Christine Lagarde sieht die Inflation fast am Ziel.',5),
('boe','BBC News','en','Bank of England holds interest rates at 4.25%','Governor Andrew Bailey said the path of rates remains downward.',4),
('fedhold','NBC News','en','Federal Reserve holds interest rates steady','Jerome Powell said the Fed is in no hurry to cut rates.',20),
# --- sport on the same evening
('realBarca','The Guardian','en','Real Madrid beat Barcelona 3-1 in the Clásico','Kylian Mbappé scored twice at the Bernabéu.',6),
('realBarca','EL PAÍS','es','El Real Madrid gana 3-1 al Barcelona en el Clásico','Kylian Mbappé marcó dos goles en el Bernabéu.',6),
('cityArsenal','BBC News','en','Manchester City beat Arsenal 2-1 to go top of the Premier League','Erling Haaland scored the winner at the Etihad.',6),
('interMilan','ANSA','it','L’Inter batte il Milan 2-1 nel derby','Lautaro Martínez ha segnato il gol decisivo a San Siro.',6),
# --- elections in two countries on the same day
('elecPL','Notes from Poland','en','Exit poll: opposition candidate narrowly wins Polish presidential election','The exit poll gave Karol Nawrocki 50.7% of the vote.',7),
('elecPL','tagesschau','de','Polen: Nawrocki liegt laut Prognose bei Präsidentenwahl knapp vorn','Die Prognose sieht Karol Nawrocki bei 50,7 Prozent.',7),
('elecRO','Digi24','ro','Exit poll: Nicușor Dan câștigă alegerile prezidențiale','Exit poll-ul îl creditează pe Nicușor Dan cu 54,9% din voturi.',7),
('elecRO','DW','en','Exit poll: pro-EU candidate Nicusor Dan wins Romanian presidential election','The exit poll gave Nicusor Dan 54.9% of the vote.',7),
# --- same word, unrelated
('appleEU','The Guardian','en','EU fines Apple €500m over App Store rules','The European Commission said Apple broke the Digital Markets Act.',8),
('appleEU','Le Monde','fr','Bruxelles inflige une amende de 500 millions d’euros à Apple','La Commission européenne reproche à Apple d’avoir enfreint le règlement sur les marchés numériques.',8),
('appleIphone','NBC News','en','Apple unveils thinner iPhone at September event','Tim Cook presented the new iPhone in Cupertino.',8),
('strikeBE','VRT NWS','nl','Nationale staking legt treinverkeer grotendeels plat','Door de staking rijdt maandag maar één op de drie treinen, zegt de NMBS.',6),
('strikeBE','RTBF','fr','Grève nationale : un train sur trois circule ce lundi','La SNCB prévoit un train sur trois en raison de la grève.',6),
('strikeFR','France 24','fr','Grève à la SNCF : un TGV sur deux annulé ce week-end','La grève des contrôleurs perturbe le trafic des TGV.',6),
('strikeDE','tagesschau','de','Warnstreik bei der Bahn: Fernverkehr weitgehend eingestellt','Die Gewerkschaft EVG hat zu einem Warnstreik aufgerufen.',6),
# --- real feeds, Dec 22: a compass point is not a place ("South Australia" / "South Sudan")
('fireSA','ABC News Australia','en','Thousands without power as most of SA face fire ban','Catastrophic fire danger warnings and total fire bans have been declared for South Australia today, with high temperatures, gusty winds and storms forecast across the state.',5),
('famineSS','Al Jazeera','en','Famine threatens South Sudan as millions face worsening hunger','A UN-backed panel warns famine could hit parts of South Sudan by March 2027, as millions face severe hunger.',6),
('famineSS','DW','en','UN food agency scales up efforts to prevent famine in South Sudan','UN-backed food security experts have warned that famine could strike parts of South Sudan by the end of March.',4),
# --- real feeds: a first name and a surname are one name, and one name is not one story
('weidelChina','DW','en','AfD\'s Alice Weidel maintains questionable China contacts — report','Bavaria\'s public broadcaster has reviewed years of e-mails between Weidel and a man believed to have ties to Chinese intelligence.',7),
('weidelBanat','Digi24','ro','Dominic Fritz îi arată lui Alice Weidel lecția Banatului despre conviețuire','',6),
('netanyahuIran','Al Jazeera','en','Netanyahu says Israel must strike Iran ‘with or without the US’','Former Israeli PM Benjamin Netanyahu is urging a strike on Iran ‘with or without US support’.',3),
('netanyahuIran','Sky News','en','Netanyahu says decision to cancel Iran strike has \'dire ramifications\' for Israel','Former Israeli prime minister Benjamin Netanyahu says the new government\'s decision to cancel a strike on Iran has "serious and dire ramifications" for the country.',4),
('netanyahuBack','Al Jazeera','en','Will Benjamin Netanyahu be able to make a comeback?','Israel’s former prime minister calls on supporters to demonstrate.',5),
# --- real feeds: "energy" in the headline and "National" in the text are three different stories
('energyAT','ORF','de','Energiepreise als großer Unsicherheitsfaktor','Die Aussichten für Konjunktur und Teuerung bleiben gemischt: Die Oesterreichische Nationalbank (OeNB) hob ihre Prognose für das Wirtschaftswachstum an.',6),
('energyFees','Digi24','ro','ANRE propune reduceri de taxe de 60 de milioane de lei în sectorul energetic. Cine va plăti mai puțin din 2027','Autoritatea Națională de Reglementare în Domeniul Energiei (ANRE) propune eliminarea integrală a tarifelor de autorizare pentru persoanele fizice.',5),
('energyHoliday','Digi24','ro','Ministrul Energiei, despre alimentarea cu electricitate în perioada sărbătorilor: Consumul va scădea','Ministrul Energiei, Cristian Bușoi, a declarat luni că evaluările Dispecerului Energetic Național (DEN) nu indică probleme în alimentarea cu energie electrică.',4),
# --- real feeds: these were right and stay together (a full name plus one more headline word, across languages)
('mounir','Al Jazeera','en','Egyptian music legend Mohamed Mounir dies at 72','The singer known as "The King" died in Cairo on Monday.',6),
('mounir','NOS','nl','\'Koning\' van de Egyptische muziek Mohamed Mounir (72) overleden','De zanger is maandag in Caïro overleden.',5),
('mounir','DW','en','Mohamed Mounir, star Egyptian singer, dies at 72','The singer died in Cairo on Monday, his family said.',5),
('pollard','ABC News Australia','en','UN recommends Catherine Pollard as interim secretary-general','The Security Council recommended Catherine Pollard to lead the United Nations for now.',8),
('pollard','VRT NWS','nl','Catherine Pollard voorgedragen als interim-leider van de VN','De Veiligheidsraad draagt Catherine Pollard voor als tijdelijke opvolger van António Guterres.',7),
('pollard','France 24','fr','Le Conseil de sécurité de l\'ONU désigne Catherine Pollard pour prendre la direction par intérim','Catherine Pollard doit succéder à António Guterres à titre provisoire.',7),
# --- real feeds: ordinary words are not an event ("enquête" + "justice", "AI" + "model" + "created")
('poorter','RTBF','fr','Enquête pour corruption : le président du SPF Justice Geert De Poorter suspendu pour six mois','',5),
('poorter','VRT NWS','nl','Minister Verlinden schorst topman FOD Justitie Geert De Poorter voor 6 maanden','Minister van Justitie Annelies Verlinden (CD&V) heeft Geert De Poorter, de voorzitter van het directiecomité van de FOD Justitie, geschorst.',5),
('serbiaInquiry','France 24','fr','Explosion en Serbie : une enquête internationale pour redonner confiance dans la justice et en l\'UE','Après une catastrophe industrielle d\'une ampleur inégalée à Baric, la Serbie accueille une équipe d\'enquêteurs européens.',6),
('openaiWedding','Sky News','en','OpenAI halts experiment after AI agents start pursuing own goals including \'group wedding\'','OpenAI has halted an experimental AI model after discovering that a group of AI agents had begun to pursue goals of their own.',7),
('openaiWedding','DW','en','AI wedding bells set off alarm bells at OpenAI','OpenAI said that agents in an experiment prioritized "self-selected goals" like writing poetry.',6),
('openaiWedding','BBC News','en','OpenAI shuts down AI model after it created virtual world for \'wedding\'','The AI was meant to optimise computer chips, but it veered off course and began pursuing its own goals.',6),
('microsoftTax','BBC News','en','Microsoft boss calls out \'ever-increasing tax\' created by new AI models','Satya Nadella criticised major AI-focused companies for creating more cyber problems than they solve.',5),
# --- real feeds: a live blog tells two events and must not tie them together (a group id with * is not checked itself)
('iraqStrike','DW','en','Iraq: Kataib Hezbollah commander killed in drone strike — reports','Local media reported that four charred bodies were found in a car amid reports the US may have been behind the strike.',9),
('iraqStrike','Al Jazeera','en','Iraq condemns drone strike amid suspicion of assassination','Kataib Hezbollah has blamed the ‘Zionist-American enemy’ for a drone strike on a vehicle in southern Iraq.',8),
('iraqStrike','NBC News','en','U.S. strikes vehicle in Iraq, killing multiple Iranians, U.S. official says','The strike hit a vehicle south of Baghdad, a U.S. official said.',7),
('kuwaitAttack','Al Jazeera','en','Sirens sound as Kuwait comes under Iranian attack','Sirens sounded across Kuwait City as the military responded to missile and drone threats.',6),
('*live','Al Jazeera','en','Iran war live: IRGC claims Kuwait attack; 3 Iranians killed in Iraq strike','IRGC says it targeted Patriot missiles at Kuwait air base as Iraq condemns deadly drone strike south of Baghdad.',6),
# --- Paul2's screenshot, Dec 22 ("This isn't the same!"): three murder cases, three stories. "Adelaide Hills" and
# "Seven Hills" are two places, and a name that stands in neither headline is weak.
('melbourneStabbing','ABC News Australia','en','Man charged with murder over Melbourne shopping strip stabbing','A 44-year-old man was arrested on Sunday and has remained under police guard, with police alleging he stabbed Maidstone woman Angela Cima after an argument.',3),
('pickaxe','ABC News Australia','en','Man jailed for life for murdering mother in \'vicious\' pickaxe attack','Adelaide Hills man Bo De-Simone has been sentenced to life behind bars with a non-parole period of 23 years for killing his mother Linda Simon in 2022.',6),
('sydneyMother','The Guardian','en','Sydney mother charged with murder of her one-year-old son allegedly waited 11 hours to take him to hospital','The 24-year-old has been charged with the murder of her son at a home in Seven Hills in Sydney’s west.',14),
# --- real feeds, Dec 22: one bill in English and German ("Congress" / "Kongress", "chip" / "Chips")
('chipBill','NBC News','en','Congress clears AI chip export bill, sending it to Trump’s desk','The House of Representatives approved a sweeping package of export controls on Monday, sending it on to President Donald Trump’s desk to be signed into law.',9),
('chipBill','BBC News','en','US Congress passes AI chip export restrictions in wake of Nvidia scandal','China and the European Commission criticised the bill, with Beijing\'s Commerce Ministry warning it would take countermeasures if the US presses ahead.',5),
('chipBill','ORF','de','US-Kongress erschwert Export von KI-Chips','Der US-Kongress hat ein weitreichendes Gesetzespaket zur Kontrolle von Chipexporten verabschiedet und zur Unterschrift an US-Präsident Donald Trump weitergeleitet. Die verschärften Exportvorschriften zielen auf China ab, aber auch Europa wäre stark betroffen. Peking protestierte umgehend, ebenso die EU.',4),
# --- the live site, Dec 22 (4,880 stories from 46 publishers): one weak match tied whole groups of reports together.
# A rocket launch and a gift of shares by the same company, a president's visit and a protest in the same country,
# a film stopped in China and the same film's box office, two German stories tied by one round-up of the day, and
# pairs that share two ordinary words ("record" + "temperature", "Bank" + "raise", "Operation" + "torture").
('starship','NBC News','en',"SpaceX launches Starship, catches first-stage booster in historic 'double catch' mission",'SpaceX launched Starship Flight 16, aiming to pull off the unprecedented feat of returning an entire orbital-class spacecraft to its launch tower in a test of Elon Musk’s ambition of making rockets fully reusable.',12),
('starship','BBC News','en','SpaceX successfully catches booster after Starship rocket launch','The launch comes a day after it was called off on Sunday due to propellant leaks at the launchpad.',13),
('starship','Al Jazeera','en','SpaceX catches Starship booster, part one of double catch','SpaceX has successfully caught its Super Heavy booster during Starship’s 16th test flight.',9),
('starship','France 24','fr','La fusée Starship de SpaceX décolle pour tenter de rattraper ses deux étages','Lancée lundi du Texas, la mégafusée Starship de SpaceX a vu son étage inférieur rattrapé par les bras métalliques du pas de tir environ six minutes après le décollage.',14),
('trumpAccounts','BBC News','en',"Trump Accounts: Elon Musk's SpaceX gives millions of shares to kids",'With the gift from CEO Elon Musk and his rocket company, some $13 billion has now been deposited into special accounts for children under the age of 18.',8),
('trumpAccounts','NBC News','en',"SpaceX shares land in 'Trump Accounts' for kids after Musk commits to matching company donation",'President Trump urged parents to sign up their children for Trump Accounts as SpaceX shares are now being added to the investment funds.',12),
('trumpAccounts','The Guardian','en','Elon Musk and SpaceX donate shares worth billions to ‘Trump accounts’ for children','Elon Musk and SpaceX have donated billions of dollars\' worth of shares to "Trump accounts" for US children, according to Donald Trump. Each child with an active account received two shares in SpaceX, with',14),
('trumpAccounts','CNA','en','Musk, SpaceX begin distributing shares to millions of children in US','Elon Musk and SpaceX started giving shares worth about $2.8 billion to 9.2 million US children on Monday. The shares are part of Trump Accounts, a tax-advantaged program helping children under 18 invest. SpaceX',14),
('macronLebanon','France 24','fr','Liban : Emmanuel Macron va fêter Noël avec des soldats de la Finul',"Pour la dernière fois de son mandat, Emmanuel Macron s'est rendu auprès des Casques bleus français déployés au Liban pour célébrer les fêtes de fin d'année.",18),
('macronLebanon','Le Monde','fr','Au Liban, Emmanuel Macron appelle au déploiement d’une « nouvelle mission multinationale » après la Finul','En déplacement dans le pays du Cèdre, lundi, le président français a demandé que la souveraineté du territoire libanais soit respectée, insistant sur le départ des troupes israéliennes et le désarmement du Hezbollah pour',16),
('macronLebanon','Ouest-France','fr','Aux côtés des soldats français au Liban, Emmanuel Macron appelle au déploiement d’une « nouvelle mission multinationale » après la Finul','Avant de fêter Noël avec les troupes françaises de la Force intérimaire des Nations unies au Liban (Finul), Emmanuel Macron a délivré un court discours ce lundi 21 décembre.',17),
('macronLebanon','Al Jazeera','en','Macron visits Lebanon amid political tensions and UNIFIL uncertainty','French President Emmanuel Macron is visiting Lebanon as the country faces mounting political and social tensions, coinciding with a UN Security Council vote on the future of the UN Interim Force in Lebanon (UNIFIL).',17),
('hezbollahRally','France 24','fr','À Beyrouth, le Hezbollah rassemble 150 000 personnes dans une démonstration de force','Au moins 150 000 personnes se sont rassemblées à Beyrouth à l’appel du Hezbollah, lors de la plus importante mobilisation organisée par le mouvement depuis le début du mois.',43),
('hezbollahRally','RTBF','fr','Liban: près de 200 000 personnes manifestent contre le désarmement du Hezbollah','Près de 200 000 personnes manifestaient dans les rues de Beyrouth pour s’opposer à la démilitarisation du du Hezbollah pro-iranien. Des affrontements ont éclatés dans plusieurs endroits de la capitale.',24),
('hezbollahRally','Le Monde','fr','Au Liban, des tirs sur des partisans du Hezbollah rassemblés près du siège du gouvernement à Beyrouth font au moins un mort','Le Parti de Dieu, seul groupe non étatique à détenir des armes au Liban, mène, depuis le 1ᵉʳ décembre, un mouvement de…',49),
('*hezbollahRallyGerman','tagesschau','de','Libanon: Etwa 200.000 Hisbollah-Anhänger protestieren in Beirut','Seit Anfang Dezember ruft die Hisbollah-Miliz immer wieder zu Protesten gegen die libanesische Regierung auf – so auch am Sonntag. Dabei wurde mindestens ein Mensch getötet.',29),
('macronMedicines','Le Monde','fr','Dans les médicaments, la souveraineté promise par Emmanuel Macron se fait attendre','« La France sous dépendances » (4/8). Malgré quelques avancées, le bilan des plans d’action lancés après la crise liée au Covid-19,…',54),
('duneChina','ABC News (US)','en',"China cancels 'Dune: Part Three' screenings",'China called off the premiere and several screenings of “Dune: Part Three” following remarks by the film’s costume designer about drawing inspiration from the Dalai Lama.',16),
('duneChina','Reuters','en',"'Dune: Part Three' cut in China over Tibet costume inspiration","China has canceled the premiere and early screenings of ‘Dune: Part Three’ after the film's costume designer Jacqueline West said in an interview that an outfit for the character played by Timothee Chalamet was",16),
('duneChina','France 24','fr','Chine : l\'avant-première de "Dune 3" annulée après une polémique sur le dalaï-lama','Les annulations de diffusion de Dune 3 s\'enchaînent en Chine. En cause : la créatrice de costumes a affirmé s\'être inspirée "d\'un modèle porté par le dalaï-lama" pour la robe de Timothée Chalamet.',18),
('duneBoxOffice','Reuters','en',"'Dunesday' box-office battle reaps Hollywood record",'A box office battle between "Dune: Part Three" and "Avengers: Doomsday" added up to record ticket sales in the United States and Canada over the weekend.',14),
('duneBoxOffice','BBC News','en',"'Dunesday' helps smash US box office record with $465m weekend","Avengers: Doomsday and Dune: Part Three joins forces to drive a massive weekend in the US and Canada cinema ticket sales, despite the Disney movie's poor reviews.",39),
('duneBoxOffice','ANSA','it','Doomsday e Dune fanno il record al box office Usa, 443 milioni di dollari','Doomsday e Dune: Part Three hanno battuto il record del box office Usa, raggiungendo 443 milioni di dollari nel weekend. I due film, usciti insieme, hanno superato il precedente primato del 2026 e superato',34),
('afdBan','tagesschau','de','Merz klar gegen Bund-Länder-Arbeitsgruppe zur AfD-Verbotsprüfung','Der Bundesrat plant eine Bund-Länder-Arbeitsgruppe zur Prüfung eines möglichen AfD-Verbots. Kanzler Merz lehnt dies ab und sieht ein Verbot als falschen Weg. Zwölf der 16 Bundesländer stimmten für die Gruppe, doch Merz betont, dass',4),
('afdBan','ORF','de','Merz erteilt Bund-Länder-Arbeitsgruppe zu AfD Absage','',6),
('afdBan','DER SPIEGEL','de','Friedrich Merz: CDU-Kanzler lehnt Bund-Länder-Arbeitsgruppe zu AfD-Verbot ab','Im Streit über die Prüfung eines AfD-Verbotsantrags legt sich Friedrich Merz mit der großen Mehrheit der Ministerpräsidenten der Länder an. Ihren Vorschlag blockt er ab – mit einer formalen Begründung.',6),
('blockZeit','tagesschau','de','Fall Block: Gericht erklärt Durchsuchung bei "Zeit" für rechtswidrig','Fall Block: Gericht erklärt Durchsuchung bei "Zeit" für rechtswidrig',14),
('blockZeit','ORF','de','Durchsuchung wegen Block-Prozesses bei „Zeit“ rechtswidrig','Das Oberlandesgericht Hamburg hat entschieden, dass Durchsuchungen bei der „Zeit“ und einer Journalistin der Wochenzeitung wegen Tonaufzeichnungen zum Entführungsfall von zwei Kindern der Steakhauskettenerbin Christina Block rechtswidrig waren. Die Dateien wurden vorläufig beschlagnahmt, doch',21),
('blockZeit','DER SPIEGEL','de','Block-Prozess – »Die Zeit«: Durchsuchungsbeschluss gegen Journalistin war rechtswidrig','Ermittler gingen im Block-Prozess gegen eine Redakteurin der Wochenzeitung die »Zeit« vor. Unter Androhung einer Durchsuchung forderten sie die Herausgabe von Tonaufzeichnungen. Zu Unrecht, heißt es nun vom Oberlandesgericht.',22),
('*newsOfTheDay','DER SPIEGEL','de','News des Tages: Streit über AfD-Verbot, Durchsuchung bei »Zeit« war rechtswidrig, Student stellt Epstein-Akten','Die Koalition ist uneins über ein mögliches AfD-Verbotsverfahren. Die Durchsuchung in der »Zeit«-Redaktion wegen des Block-Prozesses war rechtswidrig. Und ein Student kriegt hin, was das FBI nicht schafft. Das ist die Lage am Montagabend.',20),
('warmRomania','Digi24','ro','Recorduri de temperatură pe 21 decembrie: unde s-au înregistrat aproape 20 de grade Celsius și cum va fi vremea în următoarele zile','Luni, 21 decembrie, s-au înregistrat valori complet neobișnuite pentru perioada sărbătorilor de iarnă, mercurul din termometre urcând chiar și până la aproape 20 de grade Celsius.',2),
('warmTasmania','ABC News Australia','en','Record high temperatures forecast for Tasmania',"Tasmania's temperature records could be broken today as a band of hot air brings forecast record highs.",17),
('bankPortugal','The Portugal News','en','Bank of Portugal raises economic growth forecast','The Portuguese economy is expected to grow by 2.4% in 2026, according to the latest forecasts released by the Bank of Portugal (BdP) on 21 December.',17),
('bankJapan','CNA','en','BOJ to raise rates to 2.0% next year then pause, ex-central bank policymaker says','The Bank of Japan (BOJ) is expected to raise interest rates to 2.0% by July 2027, according to former central bank policymaker Makoto Sakurai. He predicts inflation will rise above the 2% target, reaching',28),
('operationXerox','EL PAÍS','es','Operación Xerox: cómo unos activistas y un cardenal engañaron a la dictadura para documentar la tortura en Brasil','El 15 de julio de 1985 el libro Brasil: Nunca Mais apareció discretamente, sin promoción de ningún tipo, en las librerías del país sudamericano. Llegaba a los lectores cuatro meses después del fin de',7),
('operationContencao','Agência Brasil','pt','Policiais são denunciados por tortura na Operação Contenção, no RJ','',12),
('*chipSenate','Al Jazeera','en','US Senate passes chip export controls amid Nvidia scandal','The US Senate passed three bills to control the export of advanced AI chips, aiming to prevent them from reaching China and other countries of concern, amid the Nvidia scandal. The legislation, which received',34),
('bettingBan','tagesschau','de','US-Kongress verbietet Wetten auf Todesfälle und Kriege','Der US-Kongress hat Wetten auf Kriege, Todesfälle und militärische Aktionen verboten. Das Gesetz schließt Wetten auf Terrorismus, Attentate und US-Militäreinsätze ein. Es muss noch von Präsident Trump unterschrieben werden. Die Regelung betrifft Plattformen wie',2),
('bettingBan','ORF','de','USA verbieten Wetten auf Todesfälle, Terror und Kriege','Der US-Kongress hat ein Gesetz verabschiedet, das Wetten auf Kriege, den Tod von Personen und Terrorismus verbietet. Das Gesetz wurde von Senat und Repräsentantenhaus beschlossen und wird nun von Präsident Donald Trump unterschrieben. Es',3),
# --- the live site after the update of Dec 22 (read again with the test account): what still stood together wrongly.
# "Adelaide United" is a club, not the city where New Zealand won a Test. "Macron attendu au Liban" and a story about
# medicines that "se fait attendre" shared a name and "expected". A reporter's talk on tagesschau carries the reporter's
# name, and one reporter talks about two things. A weekly or daily round-up is not a report of one event.
('adelaideUnited', 'ABC News Australia', 'en', "Adelaide United sacks men's head coach", "Adelaide United is looking for a new head coach for its men's team after confirming Airton Andrioli's contract had been terminated.", 2),
('adelaideTest', 'CNA', 'en', "'Fairy tale stuff', NZ coach believes adaptability the key to Adelaide triumph", "New Zealand's cricket team defeated Australia in the second test in Adelaide, securing a 1-0 series lead. Coach Rob Walter attributed the victory to adaptability, thorough preparation, and a straightforward game plan. The win marks New Zealand's first test", 7),
('adelaideTest', 'ABC News Australia', 'en', "New Zealand's Adelaide Test triumph just reward for indomitable spirit", 'Before this day, New Zealand had never won a Test in Adelaide. Never again will they do something so special with such an unlikely combination of personnel.', 27),
('macronLebanon', 'France 24', 'fr', 'Emmanuel Macron attendu dans un Liban sous tension pour un réveillon avec les soldats français', 'Emmanuel Macron devrait se rendre lundi au Liban auprès des soldats français de la Finul, selon une source proche du dossier.', 42),
('macronLebanon', 'France 24', 'fr', 'Macron attendu au Liban pour fêter Noël aux côtés des Casques bleus français', "Emmanuel Macron doit se rendre lundi 21 décembre auprès des Casques bleus français déployés au Liban pour célébrer les fêtes de fin d'année, dans un climat de fortes tensions entre le mouvement pro-iranien Hezbollah et les autorités déterminées à le désarmer.", 26),
('macronLebanon', 'Ouest-France', 'fr', 'Emmanuel Macron est arrivé au Liban pour fêter Noël auprès des troupes françaises de la Finul, avant leur retrait en 2027', 'L’avion d’Emmanuel Macron a atterri au Liban, ce lundi 21 décembre.', 42),
('macronLebanon', 'Le Monde', 'fr', 'Liban : Emmanuel Macron attendu à Beyrouth pour apporter son soutien au président libanais, qui subit la pression du Hezbollah', 'Alors que le retrait de la Finul s’amorce, le président français propose une « nouvelle mission multinationale » pour éviter un « vide sécuritaire » au Liban et soutenir l’armée libanaise.', 5),
('crimeaBridge', 'tagesschau', 'de', 'Anina Pommerenke, ARD-aktuell, zu den ukrainischen Angriffen auf die Krim-Brücke', 'Anina Pommerenke, ARD-aktuell, zu den ukrainischen Angriffen auf die Krim-Brücke', 51),
('crimeaBridge', 'ORF', 'de', 'Kiew: Neue Angriffe legen Verkehr auf Krim-Brücke lahm', '', 54),
('crimeaBridge', 'tagesschau', 'de', 'Neuer ukrainischer Angriff auf Krim-Brücke', 'Das Prestige-Projekt von Kremlchef Putin ist erneut Ziel ukrainischer Angriffe geworden. 200 Drohnen und Raketen sollen nach russischen Angaben auf die Krim-Brücke abgeschossen worden sein.[ mehr ]', 42),
('boatStrike', 'tagesschau', 'de', '"Laut US-Militär Schmugglerboot", Anina Pommerenke, ARD-aktuell, zu US-Angriff auf mutmaßliches Drogenboot', '"Laut US-Militär Schmugglerboot", Anina Pommerenke, ARD-aktuell, zu US-Angriff auf mutmaßliches Drogenboot', 51),
('boatStrike', 'ORF', 'de', 'US-Militär: Tote bei Angriff auf angebliches Drogenboot', '', 54),
('boatStrike', 'tagesschau', 'de', 'US-Militär tötet erneut mutmaßliche Drogenschmuggler', 'Die US-Armee hat erneut ein mutmaßliches Boot von Drogenschmugglern vor der Küste Südamerikas angegriffen und vier Menschen getötet. Kritiker bezweifeln die Rechtmäßigkeit der Aktionen in internationalen Gewässern.[ mehr ]', 51),
('jaishankarTrade', 'The Indian Express', 'en', 'EAM Jaishankar Briefs The Parliament On Recent Trade Deals', 'External Affairs Minister Dr S Jaishankar briefs the parliament about the various trade deals signed by India. He says that the India- U.S trade deal has changed challenges into opportunities.', 25),
('jaishankarTrade', 'The Indian Express', 'en', "What External Affairs Minister Jaishankar Said About The India's Trade Deal", "External Affairs Minister S Jaishankar on Monday termed India's recent trade agreements with the US, European Union and Canada a “hat trick of FTAs”.", 23),
('sundayScrum', 'CBC News', 'en', "Sunday Scrum | Canada-U.S. trade deal unlikely this year; 2026's biggest political moments", '', 39),
('settlersAttack', 'Reuters', 'en', 'Israeli settlers burn car, destroy Palestinian home in West Bank', "Israeli settlers attacked a Palestinian family's home in the West Bank village of Burin near Nablus. Kifah Najjar said the attackers surrounded the house and retreated when the Israeli army arrived.", 13),
('settlersAttack', 'NBC News', 'en', 'Israeli settlers attack Palestinian family’s West Bank home', "Surveillance video shows Israeli settlers attacking a Palestinian family's home, setting fire to a car.", 20),
('westBankRaids+before', 'Al Jazeera', 'en', 'More than 60 Palestinians arrested in Israeli raids on occupied West Bank', 'Israeli forces arrested at least 63 Palestinians during raids in the occupied West Bank, including areas like Qalqilya, Nabl, Salfit, Tulkarem, Ramallah, el-Bireh, and East Jerusalem. France condemned the "unrelenting expansion" of Israeli settlements and', 42),
('westBankRaids+daily', 'Al Jazeera', 'en', 'Jerusalem Daily: Israel tightens grip on occupied West Bank', 'Israeli forces launch a large-scale operation across the occupied West Bank, raiding towns and arresting Palestinians.', 60),
# --- the live site after the second update of Dec 22: one group of nine held an army raid on a refugee camp, an attack
# by settlers, an order to tear down houses and a rescued puppy, because every headline says "Palestinian" and "West
# Bank". A German court report from Munich stood with a British case ("missbraucht", "verurteilt", "Haft"), and falling
# Russian shares with the Bank of Japan. Reports whose names differ only after a "+" may stand together or not: raids
# two days apart and the daily programme about them, two reports on houses torn down.
('westBankRaids', 'Al Jazeera', 'en', 'Israeli forces arrest at least 50 Palestinians in occupied West Bank raids', 'Israeli forces arrested at least 50 Palestinians during raids in the Balata refugee camp near Nablus in the occupied West Bank. The military operations and movement restrictions are ongoing across the territory. Residents were told to leave their homes or surrender for questioning. The Palestine', 5),
('westBankRaids', 'Al Jazeera', 'en', 'Israeli forces besiege Balata camp, arrest dozens in West Bank raids', 'Residents fear mass displacement as soldiers seize homes.', 3),
('westBankRaids', 'Dawn', 'en', 'Israeli forces arrest dozens in raid at West Bank refugee camp, dismantle settler outpost', 'Israeli forces raided the Balata refugee camp in the West Bank on December 22, 2026, arresting dozens of residents and searching homes. They also dismantled an illegal settler outpost in Area A, arresting eight people. The operation, described by Israel as a targeted effort to', 1),
('demolition+puppy', 'Al Jazeera', 'en', 'Palestinian man saves puppy after Israeli demolition', 'A Palestinian man rescued a puppy trapped under the rubble of a home demolished by Israel in the Occupied West Bank.', 11),
('demolition+orders', 'Al Jazeera', 'en', 'Israel orders Palestinians near Jerusalem to demolish their own homes', 'Residents of Anata have until January 7 to tear down homes and businesses they say were built with Palestinian permits.', 17),
('munichFather', 'DER SPIEGEL', 'de', 'München: Töchter 16 Jahre lang sexuell missbraucht – Vater verurteilt', 'In München hat ein Gericht einen Mann aus Bayern zu fast zehn Jahren Haft verurteilt, weil er seine beiden Töchter über 16 Jahre sexuell missbrauchte und dabei tausende Fotos und Videos machte. Der Vater wurde für die langfristige Gewalttat verurteilt.', 2),
('youngCaseDe', 'ORF', 'de', 'Britin von Ex-Mann missbraucht: Fünfte Verurteilung', 'Ein Briten, der seine ehemalige Ehefrau mehrere Jahre lang betäubt und vergewaltigt hat, wurde in einem Prozess in Südengland verurteilt. Der 38-jährige Mohammed Hassan bekam eine achtjährige Haftstrafe wegen sexuellen Übergriffs auf Joanne Young, eine Britin. Der Hauptangeklagte, Philip Young, hatte sich bereits zu lebenslanger', 1),
('youngCaseDe', 'DER SPIEGEL', 'de', 'Großbritannien: Ehefrau betäubt und vergewaltigt – Mann muss lebenslang in Haft', 'Die Taten erinnern an den Fall Pelicot: Ein Brite soll seine Frau Männern zum Missbrauch zugeführt haben. Dafür muss er lebenslang ins Gefängnis.', 18),
('youngCaseDe', 'ORF', 'de', 'Ehefrau missbraucht: Brite zu lebenslanger Haft verurteilt', '', 23),
('bojRates', 'CNA', 'en', "Bank of Japan's rate-hike push faces political test in 2027", '', 17),
('bojRates', 'CNA', 'en', "Analysis:Bank of Japan's rate-hike push faces political test in 2027", "The Bank of Japan (BOJ) faces a political challenge in 2027 as Governor Kazuo Ueda continues raising interest rates, but economic weakness and a board reshuffle may slow further hikes. Ueda, the BOJ's most hawkish governor, has raised rates seven times, including a recent increase", 29),
('russianStocks', 'The Moscow Times', 'en', 'Russian Stocks Fall After Central Bank Signals Possible Rate Hike', 'The market was ready for the key rate to be held, but not for news of a possible key rate hike in 2027, said one analyst.', 23),
# A real day also has these words without a capital, which is how the matcher knows that they are not names.
('raidCadiz','EL PAÍS','es','La policía detiene a doce personas en una operación contra el narcotráfico en Cádiz','Los agentes registraron ocho viviendas durante la operación, que sigue abierta.',20),
('raidINSS','Agência Brasil','pt','Polícia Federal faz operação contra fraudes em aposentadorias','A operação cumpre mandados em cinco estados.',9),
]
rnd=random.Random(7);now=int(time.time());truth={}
with tempfile.TemporaryDirectory() as d:
 k.DB=Path(d)/'n.db'
 with k.connect() as c:
  # background news so that word counts look like a real day
  A='minister council hospital school river harbour factory museum airport company union court village stadium orchestra university farmers drivers teachers doctors forest bridge station market theatre parking housing climate water budget'.split()
  B='opens closes reviews expands delays rejects approves repairs celebrates warns studies plans funds blocks restores'.split()
  C='budget project programme festival inquiry reform contract tunnel vaccine satellite tournament exhibition pipeline railway merger lawsuit subsidy harvest'.split()
  P=['Lisbon','Oslo','Toronto','Nairobi','Lima','Dhaka','Manila','Perth','Dublin','Warsaw','Seville','Lyon','Naples','Ghent','Utrecht','Graz','Turku','Malmo','Busan','Lagos','Recife','Durban','Quebec']
  n=0
  for i in range(int(sys.argv[2]) if len(sys.argv)>2 else 600):
   n+=1;k.save(c,dict(source=rnd.choice(list(k.INTERNATIONAL)),topic='World',language='en',title=f'{rnd.choice(P)} {rnd.choice(A)} {rnd.choice(B)} {rnd.choice(C)} number {i}',detail=f'The {rnd.choice(A)} said the {rnd.choice(C)} would continue.',url=f'https://example.org/f{n}',stamp=now-rnd.randint(1,40)*3600),now)
  for g,s,l,t,x,h in S:
   n+=1;o=dict(source=s,topic='World',language=l,title=t,detail=x,url=f'https://example.org/{n}',stamp=now-h*3600);k.save(c,o,now);truth[o['id']]=(g,s,t)
  c.commit();G=k.top_scores(c,now,now)['group']
wrong=missed=want=0
for a,b in itertools.combinations(truth,2):
 if '*' in truth[a][0]+truth[b][0]:continue
 ga,gb=truth[a][0],truth[b][0]
 if ga!=gb and ga.split('+')[0]==gb.split('+')[0]:continue
 same=truth[a][0]==truth[b][0];j=G[a]==G[b];want+=same
 if j and not same:wrong+=1;print('WRONG  ',truth[a][0],'|',truth[a][2],'  <>  ',truth[b][0],'|',truth[b][2])
 if same and not j:missed+=1;print('missed ',truth[a][0],'|',truth[a][2],'  <>  ',truth[b][2])
print('groups',hashlib.sha1(repr(sorted(sorted(truth[i][2] for i in truth if G[i]==g) for g in {G[i] for i in truth})).encode()).hexdigest()[:12])
print('same-event pairs',want,'missed',missed,'wrongly joined',wrong)
assert not wrong,('different events were shown as one story',wrong)
assert missed<=5,('too many reports of the same event were not found',missed,want)
print('keryx-sides-hard: ok')
