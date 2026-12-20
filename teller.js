/* Kalorienzähler – „Teller schätzen“: aus „Kartoffeln, Roulade, Gemüse“ werden Lebensmittel mit üblichen Tellermengen. Ohne Internet, ohne KI.
   Mengen: DGE-Orientierungswerte (Kartoffeln/Nudeln 200–250 g, Reis 150–180 g gegart), Fleisch 125–150 g, Beilagengemüse 150–200 g, Soße 50–80 g.
   Gerichte mit eigenen Werten: mittlere Werte vergleichbarer Produkte bei Open Food Facts (ODbL), Roulade nach Rezept gerechnet. Alles Schätzwerte. */
window.TELLER = (function () {
  'use strict';

  /* Suchwörter | Lebensmittel aus GRUND oder 'Name' + [kcal, Fett, KH, Zucker, Eiweiß, Salz] | Art | Gramm | Gramm je Stück (freiwillig)
     Arten: st Sättigungsbeilage, fl Fleisch/Fisch/Ersatz, ge Gemüse, sa Salat, so Soße, ha ganzes Gericht, ex Kleinigkeit, na Nachtisch, tr Getränk
     Suchwort mit „=“: nur als ganzes Wort, mit „^“: nur am Wortanfang, sonst auch in zusammengesetzten Wörtern. Das längste passende gewinnt. */
  const T = [
    /* Beilagen */
    ['kartoffel,salzkartoffel,pellkartoffel,petersilienkartoffel,kartoffeln', 'Kartoffel, gekocht (Salzkartoffel, gedämpft)', 'st', 200, 70],
    ['ofenkartoffel,backkartoffel,rosmarinkartoffel,folienkartoffel', 'Kartoffel, im Ofen gebacken, ohne Fettzugabe', 'st', 200, 150],
    ['bratkartoffel', 'Bratkartoffeln', [115, 5, 15, .9, 2.4, .9], 'st', 200],
    ['kartoffelpüree,kartoffelbrei,kartoffelstampf,stampfkartoffel,kartoffelpüre,püree', 'Kartoffelpüree (mit Vollmilch und Butter)', 'st', 200],
    ['kartoffelgratin,gratin,rahmkartoffel,gratinkartoffel', 'Kartoffelgratin mit Milch und Sahne', 'st', 200],
    ['kartoffelsalat', 'Kartoffelsalat mit Mayonnaise-Joghurt-Sauce', 'st', 200],
    ['kloß,klöße,klöse,knödel,kartoffelkloß,kartoffelklöße,kartoffelknödel', 'Kartoffelklöße', [108, .5, 22.3, .8, 1.7, 1], 'st', 200, 100],
    ['semmelknödel,serviettenknödel,brezenknödel,semmelkloß,semmelklöße', 'Semmelknödel', [157, 2.9, 26, 1.5, 6, 1.3], 'st', 180, 90],
    ['pommes,fritten,wedges,kartoffelecke,twister', 'Pommes Frites (in HO Sonnenblumenöl frittiert), ungesalzen', 'st', 150],
    ['krokette', 'Kroketten', [184, 7.1, 25, 1, 2.7, 1], 'st', 150, 25],
    ['rösti', 'Rösti, gebraten', [174, 8, 20.7, 1.4, 3, 1.2], 'st', 150, 75],
    ['reibekuchen,kartoffelpuffer', 'Reibekuchen', [174, 8, 20.7, 1.4, 3, 1.2], 'st', 200, 65],
    ['süßkartoffel', 'Süßkartoffel, im Ofen gebacken, ohne Fettzugabe', 'st', 200],
    ['nudel,pasta,spaghetti,penne,tagliatelle,makkaroni,bandnudel,fusilli,spirelli,farfalle,rigatoni,linguine', 'Nudeln ohne Ei, gekocht', 'st', 200],
    ['vollkornnudel,vollkornspaghetti,vollkornpasta,vollkornpenne,vollkorntagliatelle,vollkornmakkaroni,vollkornbandnudel,vollkornfusilli,vollkornspirelli,vollkornfarfalle,vollkornrigatoni,vollkornlinguine', 'Nudeln ohne Ei, Vollkorn, gekocht', 'st', 200],
    ['eiernudel,eierspätzle', 'Nudeln mit Ei, gekocht', 'st', 200],
    ['spätzle,knöpfle', 'Spätzle, gekocht, abgetropft', 'st', 200],
    ['schupfnudel', 'Schupfnudeln', [159, 1.2, 31, 2.5, 3.9, 1.1], 'st', 200],
    ['gnocchi', 'Kartoffelgnocchi, gekocht', 'st', 200],
    ['reis', 'Reis poliert, gekocht', 'st', 170],
    ['vollkornreis,naturreis', 'Reis unpoliert, gekocht', 'st', 170],
    ['couscous,bulgur', 'Couscous-Körner (vorgekochtes Hartweizengrieß), gekocht, ohne Fettzugabe', 'st', 170],
    ['quinoa', 'Quinoa, gekocht, ohne Fettzugabe', 'st', 170],
    ['polenta', 'Polenta (Maisgrieß), gekocht', 'st', 200],
    ['=brot,schwarzbrot,graubrot,mischbrot,bauernbrot,=brotscheibe,weißbrot', 'Brot (Durchschnitt)', 'ex', 50, 50],
    ['vollkornbrot,vollkornbrotscheibe,roggenvollkornbrot', 'Weizenvollkornbrot', 'ex', 50, 50],
    ['vollkornbrötchen,vollkornsemmel,vollkornbaguette', 'Weizenvollkornbrot', 'ex', 60, 60],
    ['toast,toastbrot', 'Toastbrot mit Pflanzenölen', 'ex', 50, 25],
    ['vollkorntoast', 'Toastbrot, Vollkorn', 'ex', 50, 25],
    ['croissant', 'Croissant (Durchschnitt)', 'ex', 60, 60],
    ['laugenbrötchen,laugenstange,brezel,breze,brezn', 'Laugenbrötchen', 'ex', 80, 80],
    ['brötchen,semmel,schrippe', 'Brötchen', 'ex', 60, 60],
    ['baguette,ciabatta', 'Baguette', 'ex', 50, 25],

    /* Fleisch, Fisch, Ersatz */
    ['roulade,rollade,rolladen,rouladen,rolade,rinderroulade', 'Rinderroulade', [160, 8, 2, 1, 20, 1.3], 'fl', 180, 180],
    ['kohlroulade,krautwickel,kohlwickel,wirsingroulade', 'Kohlroulade', [100, 6, 5, 2.3, 6.5, 1], 'fl', 250, 250],
    ['rinderbraten,=fleisch,=braten,sonntagsbraten', 'Rinderbraten', [170, 4.2, 0, 0, 33.1, .2], 'fl', 150, 75],
    ['sauerbraten', 'Sauerbraten mit Soße', [98, 2.7, 6.5, 2.2, 11.9, 1.4], 'fl', 200],
    ['schweinebraten,krustenbraten,spießbraten,schweinsbraten', 'Schweinebraten', [221, 10.2, 0, 0, 32.5, .2], 'fl', 150, 75],
    ['hackbraten,falscher hase', 'Hackbraten, im Ofen gebacken', 'fl', 150, 75],
    ['kassler,kasseler', 'Kasseler', [119, 3.4, 1, .6, 20, 2], 'fl', 150, 100],
    ['gulasch,ragout,rindergulasch', 'Gulasch mit Soße', [104, 3.4, 4.8, 1.5, 10.4, 1.2], 'fl', 250],
    ['geschnetzeltes,geschnetzelte,züricher', 'Kalbsragout mit Sauce', 'fl', 220],
    ['frikassee', 'Hühnerfrikassee', [100, 3.8, 5.2, 1.3, 7.8, 1], 'fl', 250],
    ['schnitzel,wiener schnitzel,schweineschnitzel,kalbsschnitzel,jägerschnitzel,rahmschnitzel,zigeunerschnitzel', 'Schnitzel (Durchschnitt aus Rind, Kalb, Schwein, Geflügel), paniert, gebraten', 'fl', 150, 150],
    ['naturschnitzel,schnitzel natur', 'Schnitzel (Durchschnitt aus Geflügel, Kalb, Rind, Schwein), gebraten, ohne Fettzugabe', 'fl', 150, 150],
    ['cordon bleu', 'Cordon bleu aus Schweineschnitzel, gebraten', 'fl', 180, 180],
    ['steak,rindersteak,rumpsteak,hüftsteak,entrecote,roastbeef,rinderfilet,filetsteak', 'Rindersteak, gebraten', [170, 7, 0, 0, 27, .2], 'fl', 180, 180],
    ['schweinefilet,schweinelende,schweinemedaillon,medaillon,filet', 'Schwein, Filet, gebraten, ohne Fettzugabe', 'fl', 150, 75],
    ['nackensteak,schweinesteak,schweinenacken,holzfällersteak,grillfleisch', 'Schwein, Hals, Steak, gebraten, ohne Fettzugabe', 'fl', 150, 150],
    ['kotelett', 'Schwein, Kotelett, gebraten, ohne Fettzugabe', 'fl', 150, 150],
    ['haxe,schweinshaxe,eisbein', 'Schwein, Haxe, geschmort', [240, 15, 0, 0, 26, .3], 'fl', 250, 250],
    ['frikadelle,bulette,fleischpflanzerl,fleischküchle,hackbällchen,fleischbällchen,köttbullar', 'Frikadelle', [234, 15, 8, 1.3, 14, 1.6], 'fl', 150, 100],
    ['hackfleisch,hacksoße,=hack', 'Hackfleisch (Durchschnitt aus Rind, Kalb, Schwein, Hähnchen), gebraten, ohne Fettzugabe', 'fl', 125],
    ['bratwurst,grillwurst,rostbratwurst,bratwürstchen,thüringer', 'Schweinebratwurst, gebraten, ohne Fettzugabe', 'fl', 120, 120],
    ['currywurst', 'Currywurst', [186, 10, 13, 9.4, 6.5, 1.9], 'fl', 200, 200],
    ['bockwurst,würstchen,wiener,würstle,=wurst,=würste,frankfurter,knackwurst', 'Wiener Würstchen, gekocht', 'fl', 120, 60],
    ['weißwurst,weißwürste', 'Weißwurst', 'fl', 140, 70],
    ['leberkäse,fleischkäse', 'Leberkäse (Fleischkäse)', 'fl', 150, 150],
    ['königsberger,klops', 'Königsberger Klopse mit Soße', [124, 8.1, 6.4, 1.1, 5.7, 1.2], 'fl', 250],
    ['=leber,kalbsleber,rinderleber,schweineleber,geflügelleber', 'Leber (Durchschnitt aus Rind, Kalb, Schwein), gebraten, ohne Fettzugabe', 'fl', 130],
    ['hähnchen,hähnchenbrust,hühnchen,hühnerbrust,hähnchenfilet,geflügel,=huhn,chicken', 'Hähnchen, Brust, Schnitzel oder Geschnetzeltes, gebraten, ohne Fettzugabe', 'fl', 150, 150],
    ['hähnchenschenkel,hähnchenkeule,hühnerkeule,hähnchenflügel,wings,brathähnchen,grillhähnchen,broiler,brathendl,hendl,backhendl', 'Hähnchen, Schenkel, mit Haut, gebraten, ohne Fettzugabe', 'fl', 170, 130],
    ['nuggets,nugget', 'Hähnchen-Nuggets', [208, 10.5, 16.5, 1.4, 14, 1.1], 'fl', 150, 20],
    ['^pute,putenschnitzel,putenbrust,truthahn', 'Pute, Brust, Schnitzel oder Geschnetzeltes, gebraten, ohne Fettzugabe', 'fl', 150, 150],
    ['^ente,entenbrust,entenkeule', 'Entenbrust', [192, 12.5, .5, .5, 19, 1.1], 'fl', 170, 170],
    ['^gans,gänsebraten,gänsekeule,gänsebrust', 'Gänsebraten mit Haut', [300, 22, 0, 0, 25, .2], 'fl', 170, 250],
    ['lammkeule,lammbraten,lammfilet,^lamm', 'Lamm, Keule, gebraten, ohne Fettzugabe', 'fl', 150, 75],
    ['^wild,rehrücken,rehbraten,hirsch,rehkeule,wildschwein', 'Wildfleisch (Durchschnitt), gekocht, ohne Fettzugabe', 'fl', 150],
    ['gyros,döner,dönerfleisch', 'Gyros', [145, 7, 3.1, 1.2, 17, 1.3], 'fl', 150],
    ['cevapcici', 'Cevapcici', [216, 13, 5.2, 1.5, 15.7, 1.5], 'fl', 150, 25],
    ['schaschlik,fleischspieß,grillspieß', 'Schaschlik', [165, 9, 5, 4, 16, 1.4], 'fl', 170, 170],
    ['pulled pork', 'Pulled Pork', [150, 6, 10, 3.5, 13.7, 1.3], 'fl', 150],
    ['fisch,fischfilet,seelachs,kabeljau,dorsch,zander,scholle,rotbarsch,schollenfilet,seezunge', 'Fisch (Durchschnitt), Filet, gedämpft, ohne Fettzugabe', 'fl', 150, 150],
    ['backfisch,fischstäbchen', 'Fischstäbchen (paniert und vorfrittiert), gebraten in Rapsöl', 'fl', 150, 30],
    ['lachs,lachsfilet', 'Lachs, Zucht, Filet, gedämpft, ohne Fettzugabe', 'fl', 150, 150],
    ['räucherlachs', 'Lachs, geräuchert', 'fl', 75, 25],
    ['forelle', 'Forelle, ganz, gekocht, ohne Fettzugabe', 'fl', 180, 180],
    ['garnele,shrimp,scampi,krabbe,gambas', 'Garnele, geschält, gekocht', 'fl', 120, 12],
    ['rührei', 'Rührei', 'fl', 150],
    ['spiegelei,=ei,=eier,frühstücksei', 'Hühnerei, ganz, festgekocht', 'fl', 110, 55],
    ['omelett,omelette', 'Omelett', 'fl', 160, 160],
    ['tofu', 'Tofu, fest, natur (Durchschnitt), gebraten, ohne Fettzugabe', 'fl', 150],
    ['falafel', 'Falafel, frittiert (in HOLL Rapsöl frittiert)', 'fl', 120, 20],
    ['bratling,gemüsefrikadelle,veggieburger', 'Gemüsebratling', [200, 8, 22, 4, 9, 1.4], 'fl', 120, 75],

    /* Gemüse */
    ['gemüse,mischgemüse,beilagengemüse,gemüsebeilage,ofengemüse,grillgemüse,pfannengemüse', 'Gemüse (Durchschnitt), gekocht, ohne Fettzugabe', 'ge', 150],
    ['buttergemüse', 'Buttergemüse', [92, 5.4, 6.8, 3.4, 2.6, .8], 'ge', 150],
    ['rahmgemüse', 'Rahmgemüse', [70, 3.5, 7, 1.9, 2.2, .6], 'ge', 150],
    ['brokkoli,broccoli,brokoli', 'Broccoli, gedämpft', 'ge', 150],
    ['blumenkohl', 'Blumenkohl, gedämpft', 'ge', 150],
    ['karotte,möhre,mohrrübe,möhrengemüse', 'Karotte, gedämpft', 'ge', 150],
    ['bohne,grüne bohne,speckbohne,prinzessbohne,bohnengemüse', 'Bohne, grün, gedämpft', 'ge', 150],
    ['weiße bohne,kidneybohne,baked beans', 'Bohne (alle Arten), gekocht, ohne Fettzugabe', 'ge', 150],
    ['erbse', 'Erbse, grün, gedämpft', 'ge', 120],
    ['erbsen und möhren,erbsen und karotten,erbsen möhren', 'Erbsen und Karotten (Konserve), aufgewärmt', 'ge', 150],
    ['spargel', 'Spargel (weiß und grün), gedämpft', 'ge', 250, 60],
    ['spinat', 'Spinat, gedämpft', 'ge', 150],
    ['rahmspinat', 'Rahmspinat, gekocht', 'ge', 150],
    ['rotkohl,blaukraut,rotkraut,apfelrotkohl', 'Apfelrotkohl', [60, .5, 11, 9.5, 1.1, .9], 'ge', 150],
    ['sauerkraut', 'Sauerkraut, in Essig eingelegt', 'ge', 150],
    ['weißkohl,kohlgemüse,=kohl', 'Weißkohl, gedämpft', 'ge', 150],
    ['rosenkohl', 'Rosenkohl, gedämpft', 'ge', 150],
    ['grünkohl', 'Grünkohl, gedünstet, ohne Fettzugabe', 'ge', 200],
    ['wirsing', 'Wirsing, gedämpft', 'ge', 150],
    ['kohlrabi', 'Kohlrabi, gedämpft', 'ge', 150],
    ['=lauch,porree', 'Lauch, gedünstet, ohne Fettzugabe', 'ge', 150],
    ['kürbis', 'Kürbis, gedämpft', 'ge', 150],
    ['zucchini', 'Zucchini, gedünstet, ohne Fettzugabe', 'ge', 150],
    ['aubergine', 'Aubergine, gedünstet, ohne Fettzugabe', 'ge', 150],
    ['=paprika,paprikagemüse,paprikaschote', 'Paprikaschote, rot, gedünstet, ohne Fettzugabe', 'ge', 120],
    ['mangold', 'Mangold, gedämpft', 'ge', 150],
    ['fenchel', 'Fenchel, gedämpft', 'ge', 150],
    ['pastinake', 'Pastinake, gekocht', 'ge', 150],
    ['schwarzwurzel', 'Schwarzwurzel, gedämpft', 'ge', 150],
    ['chinakohl,pak choi', 'Chinakohl, gedünstet, ohne Fettzugabe', 'ge', 150],
    ['ratatouille', 'Ratatouille', 'ge', 200],
    ['pilz,champignon,pfifferling,steinpilz', 'Pilz (Durchschnitt), gedünstet, ohne Fettzugabe', 'ge', 100],
    ['^mais,maiskolben', 'Mais, gedämpft', 'ge', 100, 150],
    ['^linse,linsengemüse', 'Linse, ganz, gekocht, ohne Fettzugabe', 'ge', 150],
    ['kichererbse', 'Kichererbse, gekocht, ohne Fettzugabe', 'ge', 120],
    ['rote bete,rote beete', 'Rote Bete, gedämpft', 'ge', 120],
    ['=tomate,=tomaten,kirschtomate', 'Tomate, roh', 'ge', 100, 80],
    ['=gurke,=gurken,salatgurke', 'Gurke, roh', 'ge', 100],
    ['gewürzgurke,essiggurke,gurkerl', 'Gurke, in Essig eingelegt', 'ex', 40, 40],
    ['zwiebel,röstzwiebel,schmorzwiebel', 'Zwiebel, gedünstet, ohne Fettzugabe', 'ex', 40],

    /* Salat */
    ['salat,beilagensalat,grüner salat,blattsalat,feldsalat,kopfsalat,gemischter salat,rucola', 'Salat mit Dressing', [65, 5, 3, 2.5, 1.2, .4], 'sa', 100],
    ['gurkensalat', 'Gurkensalat', [45, 3, 3.5, 3, .7, .7], 'sa', 120],
    ['tomatensalat', 'Tomatensalat', [60, 4.5, 3.5, 3, .9, .6], 'sa', 120],
    ['krautsalat,coleslaw', 'Krautsalat', [107, 4.8, 12.1, 11, 1, 1.3], 'sa', 120],
    ['nudelsalat', 'Nudelsalat', [217, 15, 16.3, 5, 3.5, 1.5], 'st', 200],
    ['hähnchensalat,putensalat,thunfischsalat,caesar salad,caesarsalat,salatteller,großer salat', 'Salatteller mit Dressing', [90, 6, 4, 2.5, 5, .6], 'ha', 350],

    /* Soße, Kleinigkeiten */
    ['soße,bratensoße,bratensauce,sauce,=sose,bratensose,jus', 'Bratensauce, gebunden', 'so', 60],
    ['rahmsoße,sahnesoße,pfefferrahm,pfeffersoße,käsesoße,rahmsauce,sahnesauce,carbonara', 'Rahmsoße', [130, 11, 5.5, 2, 2, 1], 'so', 70],
    ['jägersoße,jägersauce,pilzsoße,pilzsauce,pilzrahmsoße,champignonrahmsoße,champignonsoße', 'Pilzsauce, gebunden', 'so', 70],
    ['hollandaise', 'Hollandaisesauce', 'so', 50],
    ['tomatensoße,tomatensauce,napoli,arrabbiata', 'Tomatensauce', 'so', 120],
    ['bolognese,bolognesesoße,hackfleischsoße', 'Bolognaisesauce', 'so', 180],
    ['=pesto', 'Pestosauce, grün', 'so', 35],
    ['=ketchup,=ketschup', 'Ketchup', 'ex', 20],
    ['mayo,mayonnaise,majo', 'Mayonnaise', 'ex', 20],
    ['remoulade', 'Remoulade', [594, 63.9, 5, 3.7, .8, 1.2], 'ex', 25],
    ['=senf', 'Senf', 'ex', 10],
    ['=butter', 'Butter', 'ex', 10],
    ['kräuterbutter', 'Kräuterbutter', [572, 62, 3.3, 1.6, 1.2, 1.7], 'ex', 15],
    ['olivenöl,=öl', 'Olivenöl', 'ex', 10],
    ['tzatziki,zaziki,tsatsiki', 'Tzatziki', 'ex', 50],
    ['kräuterquark,=quark,sour cream', 'Kräuterquark', [131, 9.2, 3.9, 3.8, 8.4, .8], 'ex', 80],
    ['parmesan', 'Parmesan', 'ex', 15],
    ['=käse,reibekäse,gouda', 'Hart- und Halbhartkäse, vollfett (Durchschnitt)', 'ex', 30, 30],
    ['mozzarella', 'Mozzarella', 'ex', 60, 125],
    ['feta,schafskäse,hirtenkäse', 'Käse in Salzlake (Schaf- und Ziegenmilch)', 'ex', 60],
    ['=speck,=bacon', 'Kochspeck', 'ex', 30],
    ['preiselbeer,preiselbeere', 'Konfitüre', 'ex', 25],
    ['apfelmus', 'Apfelmus, gezuckert (Konserve)', 'ex', 100],

    /* ganze Gerichte */
    ['lasagne', 'Fleischlasagne', 'ha', 350],
    ['gemüselasagne', 'Gemüselasagne', 'ha', 350],
    ['spaghetti bolognese,nudeln bolognese,pasta bolognese', 'Spaghetti Bolognese', [130, 3.8, 17, 2.2, 6.2, .7], 'ha', 400],
    ['spaghetti carbonara,nudeln carbonara,pasta carbonara', 'Spaghetti Carbonara', [190, 9, 20, 1.2, 7, .9], 'ha', 350],
    ['pizza', 'Pizza Margherita, gebacken', 'ha', 350, 350],
    ['pizza schinken,schinkenpizza,pizza prosciutto', 'Pizza Prosciutto, gebacken', 'ha', 350, 350],
    ['pizza hawaii,hawaiipizza', 'Pizza Hawaii, gebacken', 'ha', 350, 350],
    ['pizza thunfisch,thunfischpizza,pizza tonno', 'Pizza al tonno, gebacken', 'ha', 350, 350],
    ['pizza gemüse,gemüsepizza,pizza vegetaria', 'Pizza mit Gemüse, gebacken', 'ha', 350, 350],
    ['pizza vier käse,quattro formaggi', 'Pizza Quattro Formaggi, gebacken', 'ha', 350, 350],
    ['salamipizza,pizza salami', 'Pizza Salami', [245, 10, 28, 3, 10.5, 1.4], 'ha', 350, 350],
    ['flammkuchen', 'Flammkuchen, gebacken', 'ha', 300, 300],
    ['zwiebelkuchen', 'Zwiebelkuchen, gebacken (mit Kuchenteig)', 'ha', 200, 200],
    ['cremesuppe,rahmsuppe', 'Cremesuppe', [62, 3, 7, 1, 1.5, 1], 'ha', 300],
    ['quiche', 'Quiche Lorraine, gebacken (mit Kuchenteig)', 'ha', 200, 200],
    ['risotto', 'Risotto mit Käse', 'ha', 350],
    ['chili con carne,=chili', 'Chili con carne', 'ha', 350],
    ['käsespätzle,kässpatzen', 'Käsespätzle', [171, 6.6, 19, .9, 6.8, 1], 'ha', 350],
    ['maultasche', 'Maultaschen', [192, 6.1, 25, 2.1, 8.2, 1.4], 'ha', 250, 85],
    ['tortellini,ravioli', 'Tortellini oder Ravioli mit Fleisch, gekocht, ohne Fettzugabe', 'ha', 250],
    ['auflauf,nudelauflauf', 'Nudelauflauf mit Schinken', 'ha', 350],
    ['gefüllte paprika', 'Gefüllte Paprika', [120, 7, 7, 2, 7, 1], 'ha', 300, 300],
    ['döner kebab,dönerteller,kebab,dürüm', 'Kebab im Fladenbrot', 'ha', 350, 350],
    ['burger,hamburger,cheeseburger', 'Cheeseburger', 'ha', 220, 220],
    ['hot dog,hotdog', 'Hot Dog in Weißbrot mit Ketchup und Senf', 'ha', 150, 150],
    ['curry,hähnchencurry,butter chicken', 'Hähnchencurry', [130, 6, 9, 2.7, 9, 1], 'fl', 280],
    ['nasi goreng,gebratener reis', 'Nasi Goreng', 'ha', 350],
    ['bami goreng,gebratene nudeln', 'Bami Goreng', 'ha', 350],
    ['sushi', 'Sushi', [157, 2, 27, 5.4, 5.1, 1.8], 'ha', 250, 30],
    ['paella', 'Paella', [133, 4, 17, 1.4, 6.5, .8], 'ha', 350],
    ['pfannkuchen,eierkuchen,palatschinken', 'Pfannkuchen', 'ha', 200, 100],
    ['kaiserschmarrn', 'Kaiserschmarrn', [219, 7, 32, 14, 6.1, .7], 'ha', 300],
    ['milchreis', 'Milchreis (mit Vollmilch, ohne Zugabe von Zucker)', 'ha', 300],
    ['suppe,gemüsesuppe', 'Gemüsesuppe', [43, 1.7, 5.2, 1.4, 1.5, 1], 'ha', 300],
    ['nudelsuppe,hühnersuppe,hochzeitssuppe', 'Nudelsuppe', [46, 1.3, 6.5, .9, 1.9, 1], 'ha', 300],
    ['brühe,bouillon', 'Bouillon, Fleisch', 'ha', 250],
    ['tomatensuppe', 'Tomatensuppe', 'ha', 300],
    ['kartoffelsuppe', 'Kartoffelsuppe', [62, 3, 7, 1, 1.5, 1], 'ha', 350],
    ['gulaschsuppe', 'Gulaschsuppe', 'ha', 350],
    ['linsensuppe,linseneintopf', 'Linseneintopf', [75, 2, 8.6, 1.1, 4.5, 1], 'ha', 400],
    ['erbsensuppe,erbseneintopf', 'Erbseneintopf', [76, 2, 8.8, 1.1, 4.5, .9], 'ha', 400],
    ['eintopf', 'Kartoffeleintopf', [89, 5, 7.9, 1.3, 3.4, 1], 'ha', 400],

    /* Frühstück und kalter Teller */
    ['schinken,kochschinken', 'Hinterschinken', 'ex', 40, 20],
    ['rohschinken,parmaschinken,serrano,katenschinken,schwarzwälder schinken,geräucherter schinken', 'Rohschinken', 'ex', 30, 10],
    ['salami', 'Salami', 'ex', 30, 10],
    ['aufschnitt,lyoner,mortadella,fleischwurst', 'Aufschnitt (Durchschnitt)', 'ex', 40],
    ['leberwurst,teewurst,streichwurst', 'Leberwurst', 'ex', 25],
    ['frischkäse', 'Frischkäsezubereitung zum Streichen (rund 20% Fett), natur', 'ex', 30],
    ['hüttenkäse,körniger frischkäse', 'Hüttenkäse, natur', 'ex', 100],
    ['camembert,=brie,weichkäse', 'Camembert, vollfett', 'ex', 40],
    ['marmelade,konfitüre', 'Konfitüre', 'ex', 20],
    ['honig', 'Honig (Blütenhonig)', 'ex', 15],
    ['nutella,nougatcreme,nussnougat', 'Nuss-Nougat-Creme', 'ex', 20],
    ['erdnussbutter', 'Erdnussbutter', 'ex', 20],
    ['haferflocke', 'Haferflocken', 'ex', 50],
    ['haferbrei,porridge', 'Haferbrei (mit Vollmilch, ohne Zugabe von Zucker)', 'ha', 300],
    ['müsli', 'Müsli, Getreideflocken mit Früchten und Nüssen, ungesüßt', 'ex', 60],
    ['cornflakes', 'Cornflakes', 'ex', 40],
    ['joghurt,jogurt,naturjoghurt', 'Joghurt, natur', 'ex', 150],
    ['joghurt mager,magerjoghurt', 'Joghurt, natur, mager', 'ex', 150],
    ['=magerquark,quark mager', 'Quark, natur, mager', 'ex', 150],
    ['avocado', 'Avocado, roh', 'ex', 80],
    ['guacamole', 'Guacamole', 'ex', 50],
    ['hummus,humus', 'Hummus', 'ex', 50],
    ['olive', 'Olive, grün, in Salzlake, abgetropft', 'ex', 30],
    ['thunfisch', 'Thunfisch im Wasser, abgetropft', 'fl', 120],
    ['rollmops,=hering,matjes,bismarckhering', 'Rollmops', 'fl', 120],
    ['=apfel,=äpfel', 'Apfel, roh', 'ex', 150, 150],
    ['banane', 'Banane, roh', 'ex', 120, 120],
    ['=birne,=birnen', 'Birne, roh', 'ex', 150, 150],
    ['=orange,=orangen', 'Orange, roh', 'ex', 150, 150],
    ['ananas', 'Ananas, roh', 'ex', 100],
    ['erdbeere', 'Erdbeere, roh', 'ex', 150],
    ['weintraube,=traube,=trauben', 'Traube, weiß, roh', 'ex', 125],
    ['honigmelone,zuckermelone,galiamelone', 'Zuckermelone (Honigmelone), roh', 'ex', 150],
    ['wassermelone,=melone', 'Wassermelone, roh', 'ex', 200],
    ['=nuss,=nüsse,walnuss,walnüsse', 'Walnuss', 'ex', 25],
    ['mandel,mandeln', 'Mandel', 'ex', 25],
    ['erdnuss,erdnüsse', 'Erdnuss, geröstet, gesalzen', 'ex', 30],
    ['chips,kartoffelchips', 'Kartoffelchips', 'ex', 50],
    ['schokolade', 'Milchschokolade', 'na', 25],

    /* Nachtisch */
    ['=eis,vanilleeis,schokoeis,sahneeis,speiseeis,eiskugel', 'Sahneeis, Aroma', 'na', 100, 50],
    ['tiramisu', 'Tiramisu', 'na', 130],
    ['pudding', 'Pudding, Vanille', 'na', 150],
    ['mousse', 'Schokoladenmousse', 'na', 100],
    ['rote grütze', 'Rote Grütze', [98, .2, 22, 17, .6, 0], 'na', 150],
    ['apfelstrudel', 'Apfelstrudel', [227, 9.8, 30, 13.1, 3.1, .2], 'na', 150, 150],
    ['vanillesoße,vanillesauce', 'Vanillesoße', [104, 3, 16, 10, 3, .1], 'na', 60],
    ['=sahne,schlagsahne', 'Schlagsahne, frisch', 'na', 30],
    ['obstsalat,=obst', 'Früchte (Durchschnitt), roh', 'na', 150],
    ['käsekuchen', 'Käsekuchen, süß', [271, 12.9, 32.7, 20.4, 6.8, .3], 'na', 130, 130],
    ['apfelkuchen', 'Apfelkuchen (mit Kuchenteig)', 'na', 120, 120],
    ['schokoladenkuchen,schokokuchen', 'Schokoladenkuchen, feucht', 'na', 90, 90],
    ['kuchen,=torte,rührkuchen', 'Rührkuchen', [380, 19, 46, 27, 6, .5], 'na', 90, 90],
    ['schwarzwälder', 'Schwarzwälder Kirschtorte', 'na', 130, 130],

    /* Getränke */
    ['=bier,pils,weizenbier,=weizen', 'Bier, Lager', 'tr', 330, 330],
    ['alkoholfreies bier', 'Bier, alkoholfrei', 'tr', 330, 330],
    ['radler', 'Radler (Panaché) (Durchschnitt)', 'tr', 330, 330],
    ['=wein,rotwein', 'Wein rot, 12 vol%', 'tr', 200, 200],
    ['weißwein', 'Wein weiß, 12.5 vol%', 'tr', 200, 200],
    ['=sekt,prosecco', 'Schaumwein', 'tr', 100, 100],
    ['=cola', 'Cola, gezuckert', 'tr', 300, 300],
    ['cola zero,cola light', 'Cola, mit Süßstoffen', 'tr', 300, 300],
    ['=fanta,=sprite,limo,limonade', 'Limonade, mit Aroma, gezuckert', 'tr', 300, 300],
    ['schorle,apfelschorle', 'Fruchtsaftschorle (Durchschnitt, 60% Saft - 40% Wasser), ungezuckert', 'tr', 300, 300],
    ['=saft,apfelsaft', 'Apfelsaft', 'tr', 200, 200],
    ['orangensaft,=osaft', 'Orangensaft', 'tr', 200, 200],
    ['=wasser,mineralwasser,sprudel', 'Trinkwasser (Mittelwert Schweiz)', 'tr', 250, 250],
    ['kaffee', 'Kaffee, schwarz, ungezuckert', 'tr', 150, 150],
    ['espresso', 'Espresso crème, ungezuckert', 'tr', 40, 40],
    ['=tee', 'Tee, ungezuckert', 'tr', 200, 200]
  ];

  const falt = s => String(s).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/sauce/g, 'sosse').replace(/[^\p{L}\p{N},.]+/gu, ' ').trim();

  /* kurze Namen für den Teller */
  const kurz = n => n.replace(/ \([^)]*\)/g, '').replace(/, (ohne Fettzugabe|aufgewärmt|abgetropft)/g, '').replace(', Brust, Schnitzel oder Geschnetzeltes', '').replace(', Aroma', '').replace('Hart- und Halbhartkäse, vollfett', 'Käse').replace(', 12 vol%', '').replace(', 12.5 vol%', '');
  /* Sorten zum Antippen: [Beschriftung, Suchwort aus T]; das Lebensmittel gehört zur ersten Familie, in der es vorkommt */
  const SORTEN = [
    'Normal=nudel|Vollkorn=vollkornnudel|Mit Ei=eiernudel|Spätzle=spätzle|Gnocchi=gnocchi|Schupfnudeln=schupfnudel|Tortellini=tortellini|Lasagne=lasagne|Käsespätzle=käsespätzle|Nudelsalat=nudelsalat',
    'Gekocht=kartoffel|Bratkartoffeln=bratkartoffel|Püree=kartoffelpüree|Pommes=pommes|Ofenkartoffel=ofenkartoffel|Kroketten=krokette|Gratin=kartoffelgratin|Kartoffelsalat=kartoffelsalat|Rösti=rösti|Reibekuchen=reibekuchen|Süßkartoffel=süßkartoffel',
    'Kartoffelklöße=kloß|Semmelknödel=semmelknödel',
    'Weiß=reis|Vollkorn=vollkornreis|Risotto=risotto|Gebraten=nasi goreng|Milchreis=milchreis|Couscous=couscous',
    'Mischbrot=brot|Vollkornbrot=vollkornbrot|Brötchen=brötchen|Vollkornbrötchen=vollkornbrötchen|Toast=toast|Vollkorntoast=vollkorntoast|Baguette=baguette|Laugengebäck=laugenbrötchen|Croissant=croissant',
    'Paniert=schnitzel|Natur=naturschnitzel|Pute=putenschnitzel|Cordon bleu=cordon bleu',
    'Brust=hähnchen|Schenkel=hähnchenschenkel|Pute=putenbrust|Nuggets=nuggets|Frikassee=frikassee|Curry=hähnchencurry',
    'Rinderbraten=rinderbraten|Schweinebraten=schweinebraten|Sauerbraten=sauerbraten|Roulade=roulade|Gulasch=gulasch|Steak=steak|Schnitzel=schnitzel|Frikadelle=frikadelle|Filet=schweinefilet|Kotelett=kotelett|Kasseler=kasseler|Hackbraten=hackbraten|Lamm=lammkeule|Wild=rehbraten|Ente=entenbrust',
    'Schweinesteak=nackensteak|Rindersteak=steak|Filet=schweinefilet|Kotelett=kotelett',
    'Wiener=würstchen|Bratwurst=bratwurst|Currywurst=currywurst|Weißwurst=weißwurst|Leberkäse=leberkäse|Aufschnitt=aufschnitt|Salami=salami|Leberwurst=leberwurst',
    'Gedünstet=fisch|Lachs=lachs|Fischstäbchen=fischstäbchen|Forelle=forelle|Garnelen=garnele|Thunfisch=thunfisch|Räucherlachs=räucherlachs|Rollmops=rollmops',
    'Gekocht=ei|Rührei=rührei|Omelett=omelett',
    'Gemischt=gemüse|Buttergemüse=buttergemüse|Rahmgemüse=rahmgemüse|Brokkoli=brokkoli|Blumenkohl=blumenkohl|Karotten=karotte|Erbsen=erbse|Bohnen=grüne bohne|Spinat=spinat|Spargel=spargel|Zucchini=zucchini|Paprika=paprikagemüse|Pilze=pilz|Mais=mais',
    'Weißkohl=weißkohl|Rotkohl=rotkohl|Sauerkraut=sauerkraut|Grünkohl=grünkohl|Rosenkohl=rosenkohl|Wirsing=wirsing|Kohlrabi=kohlrabi',
    'Grüne Bohnen=grüne bohne|Weiße/Kidneybohnen=kidneybohne|Linsen=linsengemüse|Kichererbsen=kichererbse',
    'Blattsalat=salat|Gurkensalat=gurkensalat|Tomatensalat=tomatensalat|Krautsalat=krautsalat|Kartoffelsalat=kartoffelsalat|Nudelsalat=nudelsalat|Großer Salatteller=salatteller',
    'Bratensoße=soße|Rahmsoße=rahmsoße|Pilzsoße=pilzsoße|Tomatensoße=tomatensoße|Bolognese=bolognese|Hollandaise=hollandaise|Pesto=pesto',
    'Margherita=pizza|Salami=pizza salami|Schinken=pizza schinken|Hawaii=pizza hawaii|Thunfisch=pizza thunfisch|Gemüse=pizza gemüse|Vier Käse=pizza vier käse|Flammkuchen=flammkuchen',
    'Gemüsesuppe=suppe|Nudelsuppe=nudelsuppe|Tomatensuppe=tomatensuppe|Kartoffelsuppe=kartoffelsuppe|Cremesuppe=cremesuppe|Gulaschsuppe=gulaschsuppe|Linseneintopf=linseneintopf|Erbseneintopf=erbseneintopf|Brühe=brühe',
    'Schnittkäse=käse|Frischkäse=frischkäse|Camembert=camembert|Mozzarella=mozzarella|Feta=feta|Hüttenkäse=hüttenkäse|Parmesan=parmesan',
    'Gekocht=schinken|Roh/geräuchert=rohschinken|Salami=salami|Aufschnitt=aufschnitt',
    'Rührkuchen=kuchen|Käsekuchen=käsekuchen|Apfelkuchen=apfelkuchen|Schokokuchen=schokoladenkuchen|Apfelstrudel=apfelstrudel|Schwarzwälder=schwarzwälder|Tiramisu=tiramisu',
    'Natur=joghurt|Mager=magerjoghurt|Magerquark=magerquark|Kräuterquark=kräuterquark',
    'Gemischt=obst|Apfel=apfel|Banane=banane|Birne=birne|Orange=orange|Trauben=traube|Erdbeeren=erdbeere|Ananas=ananas|Melone=wassermelone',
    'Walnüsse=nuss|Mandeln=mandel|Erdnüsse=erdnuss',
    'Normal=bier|Alkoholfrei=alkoholfreies bier|Radler=radler',
    'Rotwein=wein|Weißwein=weißwein|Sekt=sekt',
    'Cola=cola|Cola Zero=cola zero|Limonade=limo|Schorle=schorle|Apfelsaft=saft|Orangensaft=orangensaft|Wasser=wasser',
    'Burger=burger|Döner=kebab|Hot Dog=hot dog|Pizza=pizza|Currywurst=currywurst'
  ].map(z => z.split('|').map(x => x.split('=')));
  let fam = null;
  /* Familien mit aufgelösten Lebensmitteln */
  function familien() {
    if (fam) return fam;
    const l = lexikon();
    return fam = SORTEN.map(f => f.map(([text, wort]) => ({ text, e: (l.find(x => x.k === falt(wort)) || {}).e, wort })));
  }
  const sortenVon = e => { const f = familien(); return f.find(x => x[0].e === e) || f.find(x => x.some(s => s.e === e)) || []; };

  /* Vorschläge, solange das letzte Wort noch nicht erkannt ist: „nud“ → Nudeln, Nudelsalat … */
  function vorschlaege(txt) {
    const m = /([\p{L}]{2,})$/u.exec(String(txt)); if (!m) return [];
    const w = falt(m[1]), da = new Set(), l = [];
    if (finde([w])) return [];
    for (const z of T) for (const k of z[0].split(',')) {
      const s = k.replace(/^[=^]/, '');
      if (!falt(s).startsWith(w) || da.has(z)) continue;
      da.add(z); l.push(s.replace(/(^|\s)(\p{L})/gu, (g, a, b) => a + b.toUpperCase()).replace(/(nudel|kartoffel|flocke|ecke|zwiebel|karotte|möhre|erbse|bohne|linse|krokette|olive|garnele|tomate|bällchen)$/i, x => /chen$/.test(x) ? x : x + 'n'));
    }
    const genau = s => s.toLowerCase().startsWith(m[1].toLowerCase()) ? 0 : 1;      /* „hä“: Hähnchen vor Haxe */
    return l.sort((a, b) => genau(a) - genau(b) || a.length - b.length).slice(0, 8);
  }

  let lex = null, fehlt = [];
  function lexikon() {
    if (lex) return lex;
    const g = new Map((window.GRUND || []).map(x => [x[0], x]));
    lex = []; fehlt = [];
    for (const z of T) {
      const eigen = Array.isArray(z[2]), [art, gramm, stueck] = z.slice(eigen ? 3 : 2), x = eigen ? null : g.get(z[1]);
      if (!eigen && !x) { fehlt.push(z[1]); continue; }
      const v = eigen ? z[2] : x.slice(2, 8);
      const e = { name: kurz(z[1]), kcal100: v[0], nw: { fett: v[1], kh: v[2], zucker: v[3], eiweiss: v[4], salz: v[5] }, einheit: x && x[8] ? 'ml' : 'g', art, gramm, stueck: stueck || null };
      for (const k of z[0].split(',')) {
        const wie = k[0] === '=' || k[0] === '^' ? k[0] : '';
        lex.push({ k: falt(wie ? k.slice(1) : k), wie, e });
      }
    }
    return lex.sort((a, b) => b.k.length - a.k.length);      /* längstes zuerst */
  }

  /* Beiwörter, die nichts Essbares bedeuten */
  const FUELL = new Set(('mit und oder dazu plus auch noch sowie in an auf aus vom von zu zum der die das den dem ein eine einen einem einer eines etwas bisschen wenig viel viele paar ganz sehr gross grosse grosser grosses grossen klein kleine kleiner kleines kleinen halb halbe halber halbes ' +
    'stuck stucke scheibe scheiben portion portionen teller schale schussel glas glaser tasse loffel el tl kugel kugeln gramm g ml liter l kilo kg frisch frische frischer frisches gekocht gekochte gekochter gekochtes gebraten gebratene gebratener gebratenes gegrillt gegrillte gegrilltes gebacken gebackene gedunstet gedampft uberbacken ' +
    'paniert panierte paniertes hausgemacht hausgemachte selbstgemacht selbstgemachte gemischt gemischte gemischter gemischtes grun grune gruner grunes bunt bunte bunter buntes warm warme kalt kalte lecker leckere leckeres oma mama omas mamas art gab es ich hatte habe gegessen war essen mittagessen abendessen vorspeise nachtisch hauptgang beilage beilagen als dann danach saftig saftige ' +
    'bio natur natura mariniert mariniertes marinierte gewurzt gewurzte gesalzen ungesalzen knusprig knusprige knuspriges scharf scharfe frittiert frittierte geschmort geschmorte geschmortes hart weich weichgekocht hartgekocht dinkel tiefgekuhlt tk aus dose daheim restaurant heute gestern mittag abend ' +
    'rinder rind rinds schwein schweine schweins kalb kalbs dunkel dunkle dunkler helle heller hell weisse weisser rote roter rot gefullt gefullte').split(' '));
  const ZAHL = { ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, halbe: .5, halbes: .5, halber: .5, halb: .5 };

  /* Tippfehler: höchstens n Änderungen (auch vertauschte Nachbarn) */
  function abstand(a, b, n) {
    if (Math.abs(a.length - b.length) > n) return n + 1;
    let v2 = null, v = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const z = [i];
      for (let j = 1; j <= b.length; j++) {
        z[j] = Math.min(v[j] + 1, z[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (v2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) z[j] = Math.min(z[j], v2[j - 2] + 1);
      }
      v2 = v; v = z;
    }
    return v[b.length];
  }
  /* Bei zusammengesetzten Wörtern zählt das letzte: „Schokoladenpudding“ ist Pudding, keine Schokolade */
  function ende(w, l) {
    const rest = w.slice(w.indexOf(l.k) + l.k.length);
    if (rest.length < 3) return l.e;
    const r = rest.replace(/^(en|n|s)/, ''), da = lexikon().find(x => [rest, r].some(q => q.startsWith(x.k) && q.length - x.k.length <= 2));
    return da ? da.e : l.e;
  }
  /* belegte Brote und Nudeln mit Zutat: „Käsebrot“ → Käse + Brot */
  const BELEG = /^(schinken|salami|kase|wurst|honig|marmeladen?|nutella|butter|avocado|thunfisch|leberwurst|frischkase|speck|lachs|hahnchen|mett)(vollkornbrot|brot|brotchen|toast|nudeln?|baguette)(en|e|s)?$/;
  function finde(woerter) {
    const s = woerter.join(' ');
    for (const l of lexikon()) {
      let p = -1;
      while ((p = s.indexOf(l.k, p + 1)) >= 0) {
        const vorn = p === 0 || s[p - 1] === ' ', hinten = p + l.k.length === s.length || s[p + l.k.length] === ' ';
        if (l.wie === '=' ? !(vorn && hinten) : l.wie === '^' || l.k.includes(' ') ? !vorn : false) continue;
        const von = s.slice(0, p).split(' ').length - 1, bis = s.slice(0, p + l.k.length).split(' ').length - 1;
        return { e: von === bis ? ende(woerter[von], l) : l.e, von, bis };
      }
    }
    return null;
  }
  function fastFinde(w) {
    const n = w.length >= 9 ? 2 : w.length >= 6 ? 1 : 0;
    if (!n) return null;
    let best = null, d0 = n + 1;
    for (const l of lexikon()) if (l.k.length > 4 && !l.k.includes(' ')) for (const x of [l.k, l.k + 'n', l.k + 'en']) {
      const d = abstand(w, x, n);
      if (d < d0) { d0 = d; best = l.e; }
    }
    return best;
  }

  /* getrennt oder verdreht geschrieben: „Kartoffel Püree“ → Kartoffelpüree, „Nudeln Vollkorn“ → Vollkornnudeln.
     Verdreht nur bei Sortenwörtern, sonst würde aus „Salat Gurken“ ein Gurkensalat. */
  const SORTE = /^(vollkorn|suss|rahm|butter|natur)$/;
  function fuegen(w) {
    const l = lexikon(), kennt = s => l.find(x => x.k.length > 5 && !x.k.includes(' ') && x.wie !== '=' && s.startsWith(x.k) && s.length - x.k.length <= 3);
    for (let i = 0; i < w.length; i++) {
      const a = w[i].replace(/^vollkorn(ige?[rsnm]?|es)$/, 'vollkorn');
      for (let j = i + 1; j < w.length && j <= i + 2; j++) {
        if (j === i + 2 && !FUELL.has(w[i + 1])) break;
        const b = w[j].replace(/^vollkorn(ige?[rsnm]?|es)$/, 'vollkorn');
        if (a.length < 3 || b.length < 3 || a === 'salat') continue;
        const vor = !/^(und|mit|oder|dazu)$/.test(w[i + 1]) || j === i + 1;
        if (!vor) continue;
        const s = [a + b].concat(SORTE.test(b) ? [b + a] : []).find(x => { const k = kennt(x); return k && k.k.length > Math.max(x === a + b ? a.length : b.length, 0) + 1; });
        if (s) { w.splice(i, j - i + 1, s); break; }
      }
    }
    return w;
  }
  /* Freitext → {teile: [{e, anzahl, gramm, faktor}], unbekannt: [Wörter]} */
  function zerlegen(txt) {
    const teile = [], unbekannt = [];
    const roh = String(txt).slice(0, 400).replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s*[x×]\s/gi, '$1 ');
    for (const stueck of roh.split(/[,;\n+&]|\.(?!\d)/)) {
      let w = falt(stueck).replace(/(\d)(g|gr|ml)\b/g, '$1 $2').split(/[ ,]+/).filter(Boolean);
      w = fuegen(w).flatMap((x, i, l) => {
        const m = BELEG.exec(x); if (!m) return [x];
        const z = m[1] === 'wurst' ? 'aufschnitt' : m[1], n = i ? ZAHL[l[i - 1]] || parseFloat(l[i - 1]) || 1 : 1, b = lexikon().find(q => q.k === z);
        return [m[2]].concat(n > 1 && n <= 20 && b ? [String(n * b.e.gramm), 'g', z] : [z]);      /* „2 Käsebrote“: auch doppelt Käse */
      });

      for (let runde = 0; w.length && runde < 12; runde++) {
        let t = finde(w), i;
        if (!t) for (i = 0; i < w.length && !t; i++) if (!FUELL.has(w[i])) { const e = fastFinde(w[i]); if (e) t = { e, von: i, bis: i }; }
        if (!t) { unbekannt.push(...w.filter(x => !FUELL.has(x) && !(x in ZAHL) && !/^[\d.]+$/.test(x) && x.length > 1)); break; }
        /* Menge steht direkt davor: „2 Rouladen“, „200 g Kartoffeln“, „wenig Soße“ */
        let anzahl = null, gramm = null, faktor = 1, v = t.von;
        while (v > 0) {
          const x = w[v - 1], n = /^\d+(\.\d+)?$/.test(x) ? parseFloat(x) : x in ZAHL ? ZAHL[x] : null;
          if (n !== null) { const eh = w[v]; if (v < t.von && /^(g|gr|gramm|ml)$/.test(eh)) gramm = n; else anzahl = n; v--; break; }
          if (!FUELL.has(x) || /^(mit|und|dazu|oder|plus)$/.test(x)) break;
          if (/^(wenig|etwas|bisschen|klein)/.test(x)) faktor = .6; else if (/^(viel|gross)/.test(x)) faktor = 1.4;
          v--;
        }
        let nach = t.bis + 1;      /* oder dahinter: „Roulade 200 g“ */
        if (gramm === null && anzahl === null && /^\d+(\.\d+)?$/.test(w[nach] || '') && /^(g|gr|gramm|ml)$/.test(w[nach + 1] || '')) { gramm = parseFloat(w[nach]); nach += 2; }
        /* „ein Rest Kartoffeln“: „ein/eine“ zählt nur bei Dingen mit Stückgewicht */
        if (anzahl !== null && (!t.e.stueck || !(anzahl > 0 && anzahl <= 20))) anzahl = null;
        if (gramm !== null && !(gramm > 0 && gramm <= 3000)) gramm = null;
        teile.push({ e: t.e, anzahl, gramm, faktor, pos: v });
        const rest = w.slice(0, v).concat(['|'], w.slice(nach));
        /* links und rechts getrennt weiter, damit keine Wörter über die Lücke hinweg zusammenwachsen */
        const k = rest.indexOf('|'), li = rest.slice(0, k), re = rest.slice(k + 1);
        if (li.some(x => !FUELL.has(x))) { const a = zerlegen(li.join(' ')); teile.splice(teile.length - 1, 0, ...a.teile); unbekannt.push(...a.unbekannt); }
        w = re;
      }
    }
    return { teile, unbekannt };
  }

  const rund = (x, s) => Math.max(s, Math.round(x / s) * s);
  const schritt = art => art === 'so' || art === 'ex' ? 10 : art === 'tr' ? 50 : 25;

  /* → {teile: [{name, code:null, kcal100, nw, einheit, art, menge, schritt, stueck (Gramm je Stück oder null)}], unbekannt: [string]}; groesse: .75 | 1 | 1.3;
     wahl: Map(erkannter Name → Suchwort der angetippten Sorte). Jeder Teil hat ur (erkannter Name) und sorten [{text, wort, an}]. */
  function schaetzen(txt, groesse, wahl) {
    const z = zerlegen(txt), teile = [];
    for (const t of z.teile) {      /* angetippte Sorte statt der erkannten */
      t.ur = t.e; const s = wahl && wahl.get(t.e.name) && lexikon().find(x => x.k === falt(wahl.get(t.ur.name)));
      if (s) { if (t.anzahl !== null && !s.e.stueck) t.anzahl = null; t.e = s.e; }
    }
    for (const t of z.teile) {      /* dasselbe zweimal genannt: einmal auf dem Teller */
      const da = teile.find(x => x.e === t.e);
      if (!da) teile.push(t); else if (t.anzahl !== null || t.gramm !== null) Object.assign(da, t);
    }
    const n = art => teile.filter(t => t.e.art === art).length;
    const mehr = { 1: 1, 2: 1.3, 3: 1.5 };      /* zwei Gemüse teilen sich den Platz, zusammen etwas mehr als eins */
    const haupt = n('fl') + n('ha'), gr = groesse || 1;
    return {
      unbekannt: [...new Set(z.unbekannt)],
      teile: teile.map(t => {
        const { e } = t, s = schritt(e.art);
        let m;
        if (t.gramm !== null) m = t.gramm;
        else if (t.anzahl !== null) m = t.anzahl * e.stueck;
        else {
          m = e.gramm * t.faktor;
          if (['st', 'fl', 'ge', 'so', 'sa'].includes(e.art)) m *= (mehr[n(e.art)] || 1.7) / n(e.art);
          if (e.art === 'st' && !haupt) m *= 1.25;                       /* Nudeln mit Soße: die Beilage ist das Hauptgericht */
          if (e.art === 'ge' && !n('st') && !n('ha')) m *= 1.3;           /* keine Beilage: mehr Gemüse */
          if (n('ha') && (e.art === 'st' || e.art === 'fl')) m *= .6;     /* neben einem ganzen Gericht */
          if (e.art !== 'tr' && e.art !== 'na') m *= gr;
          m = rund(m, e.art === 'ex' || e.art === 'so' ? 5 : 10);
        }
        return { name: e.name, code: null, kcal100: e.kcal100, nw: e.nw, einheit: e.einheit, art: e.art, menge: Math.round(m), schritt: e.stueck ? (e.stueck <= 100 ? e.stueck : e.stueck / 2) : s, stueck: e.stueck,
          ur: t.ur.name, sorten: sortenVon(t.ur).map(x => ({ text: x.text, wort: x.wort, an: x.e === e })) };
      })
    };
  }

  return { schaetzen, vorschlaege, pruefen: () => { lexikon(); return fehlt.concat(familien().flat().filter(s => !s.e).map(s => 'Sorte ' + s.wort)); } };
})();
