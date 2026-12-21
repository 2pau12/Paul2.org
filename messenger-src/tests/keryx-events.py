"""All sides (Paul2, Dec 21): the same event is found across publishers and languages, and stories that only share a
name, a place or "three killed" stay apart. Made-up headlines. Run: python3 keryx-events.py <unpacked server>/ai"""
import sys,time,tempfile,itertools,random
from pathlib import Path
sys.path.insert(0,sys.argv[1]);import keryx as k
E={
'mounir':[('DW','en','Mohamed Mounir, star Egyptian singer, dies at 72','The singer known as the King died in Cairo on Sunday.'),('Al Jazeera','en','Egyptian music legend Mohamed Mounir dies aged 72','Mounir blended Nubian music with jazz.'),('France 24','fr','Mort du chanteur égyptien Mohamed Mounir à 72 ans','Le « King » de la chanson égyptienne est décédé au Caire.'),('EL PAÍS','es','Muere Mohamed Mounir, la voz de Egipto, a los 72 años','El cantante nubio falleció en El Cairo.')],
'telaviv':[('The Guardian','en','Twenty-nine police injured during Tel Aviv protests against new Israeli government','Clashes broke out in Tel Aviv on Saturday night.'),('BBC News','en','Dozens of officers hurt as protesters clash with police in Tel Aviv','Thousands marched against the new Israeli government.'),('Le Monde','fr','A Tel-Aviv, une manifestation contre le nouveau gouvernement israélien dégénère','Vingt-neuf policiers ont été blessés samedi soir.'),('tagesschau','de','Proteste in Tel Aviv: 29 Polizisten verletzt','Tausende demonstrierten gegen die neue israelische Regierung.'),('NOS','nl','Agenten gewond bij protest tegen nieuwe regering in Tel Aviv','Bij de betoging raakten 29 agenten gewond.')],
'gaza':[('Dawn','en','Israeli shells hit UN aid centre sheltering displaced people in Gaza, killing 3','The UNRWA centre in Khan Younis was hit on Monday.'),('Al Jazeera','en','Three killed as Israeli tank fire strikes UNRWA centre in Khan Younis','Displaced families were sheltering in the aid centre.'),('ANSA','it','Gaza, colpito un centro Unrwa a Khan Younis: tre morti','Nel centro erano rifugiati gli sfollati.'),('RTBF','fr','Gaza : trois morts dans un tir israélien sur un centre de l’Unrwa','Le centre de Khan Younès abritait des déplacés.')],
'bears':[('CNA','en','Two polar bears shot in Iceland after major operation: Reports','The bears came ashore in the Westfjords.'),('The Reykjavik Grapevine','en','Polar Bears Killed In Westfjords','Police shot two polar bears on Monday.'),('NRK','no','To isbjørner skutt på Island','Isbjørnene kom i land på Vestfjordene.'),('DER SPIEGEL','de','Island: Polizei erschießt zwei Eisbären','Die Tiere waren in den Westfjorden an Land gekommen.')],
'serbia':[('DW','en','EU investigators visit Serbia to review blasts at explosives factory','The team travelled to Kruševac.'),('Digi24','ro','Anchetatorii UE merg în Serbia după exploziile de la fabrica de muniție din Kruševac','Mai multe explozii au avut loc la fabrică.'),('ORF','de','Serbien: EU-Ermittler nach Explosionen in Fabrik in Kruševac','Mehrere Menschen waren verletzt worden.')],
'fed':[('Reuters','en','Federal Reserve cuts interest rates by a quarter point','Powell said inflation is easing.'),('The Guardian','en','US Fed cuts rates as inflation cools','The central bank lowered borrowing costs.'),('Le Monde','fr','La Fed baisse ses taux d’un quart de point','La banque centrale américaine, présidée par Jerome Powell, assouplit sa politique.'),('ANSA','it','La Fed taglia i tassi di un quarto di punto','Powell: l’inflazione rallenta.')],
'haren':[('VRT NWS','nl','Twee gedetineerden ontsnapt uit gevangenis van Haren','De politie zoekt de mannen.'),('RTBF','fr','Évasion à la prison de Haren : deux détenus en fuite','La police recherche les fugitifs.'),('The Brussels Times','en','Two inmates escape from Haren prison overnight','Police are searching for the men.')],
'quake':[('The Japan Times','en','Magnitude 6.8 earthquake strikes off Hokkaido, tsunami advisory issued','No immediate reports of damage.'),('Yonhap','en','6.8-magnitude quake hits near Japan’s Hokkaido','A tsunami advisory was issued.'),('NOS','nl','Aardbeving met kracht van 6,8 bij Japans eiland Hokkaido','Er is een tsunamiwaarschuwing.'),('Il Post','it','C’è stato un terremoto di magnitudo 6.8 al largo di Hokkaido, in Giappone','È stata diramata un’allerta tsunami.')],
'merz':[('tagesschau','de','Merz trifft Macron in Paris zu Gesprächen über Verteidigung','Es ging um gemeinsame Rüstungsprojekte.'),('Le Monde','fr','Macron et Merz affichent leur entente sur la défense européenne','Les deux dirigeants se sont vus à Paris.'),('The Guardian','en','Macron and Merz pledge joint defence projects at Paris meeting','The leaders met on Monday.')],
}
# Different stories that share names or places with the events, plus unrelated ones: none may join an event.
D=[('Sky News','en','Israeli parliament passes budget after marathon session','Lawmakers voted late on Sunday.'),('CBC News','en','Canada resumes funding for UNRWA schools in Lebanon','Ottawa announced the decision.'),('BBC News','en','Haren football club wins the regional cup','Fans celebrated.'),('The Brussels Times','en','Prison staff strike across Belgium on Friday','Unions want more staff.'),('France 24','fr','Macron en visite au Maroc pour trois jours','Le président français rencontrera le roi à Rabat.'),('DER SPIEGEL','de','Merz verteidigt Rentenpaket im Bundestag','Die Opposition kritisiert den Kanzler.'),('Digi24','ro','Protest la Belgrad împotriva guvernului din Serbia','Mii de oameni au ieșit în stradă.'),('The Japan Times','en','Hokkaido ski resorts report record bookings','Foreign visitors are driving demand.'),('Dawn','en','Egypt opens new museum wing near Cairo pyramids','Officials expect more tourists.'),('NBC News','en','Powell to testify before Congress in January','The Fed chair will answer questions.'),('The Reykjavik Grapevine','en','New Swimming Pool Opens In Westfjords','Locals celebrated.'),('Al Jazeera','en','Israeli forces raid homes in occupied West Bank town','Several people were arrested.'),('EL PAÍS','es','Netanyahu viaja a Washington para reunirse con Trump','La visita durará dos días.'),('Il Post','it','Le elezioni in Egitto, spiegate','Si vota a gennaio.'),('ANSA','it','Parigi, riapre una sala del Louvre','I lavori sono durati un anno.'),('Le Monde','fr','A Paris, la circulation alternée reconduite mardi','La pollution persiste.')]
rnd=random.Random(4)
A='minister council hospital school river harbour factory museum airport company union court village stadium orchestra university farmers drivers teachers doctors forest bridge station market theatre energy housing climate water police'.split()
B='opens closes reviews expands delays rejects approves repairs celebrates warns studies plans funds blocks restores'.split()
C='budget project strike programme festival inquiry reform contract tunnel vaccine satellite election tournament exhibition pipeline railway merger lawsuit subsidy harvest'.split()
P=['Lisbon','Oslo','Toronto','Nairobi','Lima','Dhaka','Manila','Perth','Dublin','Warsaw','Seville','Lyon','Naples','Cluj','Ghent','Utrecht','Graz','Turku','Malmo','Busan','Lagos','Recife','Durban','Quebec']
F=[(rnd.choice(list(k.INTERNATIONAL)),'en',f'{rnd.choice(P)} {rnd.choice(A)} {rnd.choice(B)} {rnd.choice(C)}',f'The {rnd.choice(A)} said the {rnd.choice(C)} in {rnd.choice(P)} would continue.') for _ in range(500)]
now=int(time.time());truth={}
with tempfile.TemporaryDirectory() as d:
 k.DB=Path(d)/'n.db'
 with k.connect() as c:
  n=0
  for ev,rows in list(E.items())+[(None,D),('filler',F)]:
   for s,l,t,x in rows:
    n+=1;o=dict(source=s,topic='World',language=l,title=t,detail=x,url=f'https://example.org/{n}',stamp=now-rnd.randint(1,20)*3600);k.save(c,o,now);truth[o['id']]=(ev,t,s)
  c.commit();T=time.time();g=k.top_scores(c,now,now)['group'];T=time.time()-T
 good=want=bad=0
 for a,b in itertools.combinations(truth,2):
  same=truth[a][0]==truth[b][0] and truth[a][0] not in(None,'filler');j=g[a]==g[b]
  want+=same;good+=same and j
  if j and not same and not(truth[a][0]==truth[b][0]=='filler'):bad+=1;print('WRONG',truth[a],truth[b])
 for ev in E:
  ids=[i for i in truth if truth[i][0]==ev];print(ev,len(ids),'sizes',sorted([sum(g[i]==x for i in ids) for x in {g[i] for i in ids}],reverse=True))
 ff=sum(g[a]==g[b] for a,b in itertools.combinations([i for i in truth if truth[i][0]=='filler'],2))
 print('pairs found',good,'/',want,'wrong',bad,'filler pairs',ff,'time %.2f'%T)
 assert good>=.85*want and not bad,(good,want,bad)
print('keryx-events: ok')
