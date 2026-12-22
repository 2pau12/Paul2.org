"""All sides (Paul2, Dec 22: "make sure they are actually covering the same story"): stories whose headlines are built
the same way but are two events stay apart: two storms, two earthquakes, two road accidents, two fires, two central
banks and two elections on the same day, and the same person in two different stories. Made-up headlines in the style
of real ones, and at the end the real headlines of Dec 22 that the matcher had put together wrongly.
Run: python3 keryx-sides-hard.py <unpacked server>/ai"""
import sys,time,tempfile,itertools,random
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
 same=truth[a][0]==truth[b][0];j=G[a]==G[b];want+=same
 if j and not same:wrong+=1;print('WRONG  ',truth[a][0],'|',truth[a][2],'  <>  ',truth[b][0],'|',truth[b][2])
 if same and not j:missed+=1;print('missed ',truth[a][0],'|',truth[a][2],'  <>  ',truth[b][2])
print('same-event pairs',want,'missed',missed,'wrongly joined',wrong)
assert not wrong,('different events were shown as one story',wrong)
assert missed<=5,('too many reports of the same event were not found',missed,want)
print('keryx-sides-hard: ok')
