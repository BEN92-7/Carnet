// Contenu du carnet : programmes, phases de l'année, étirements, phrases du jour, sources scientifiques.
// Rien ici ne dépend du réseau : tout est chargé avec la page.
window.CARNET = (function () {
  var R60 = 60;

  // ----- Hôtel : la fiche de reprise, avec les photos des machines -----
  var HOTEL = {
    nom: 'Hôtel',
    ordre: ['full', 'cardio'],
    // Le séjour : dix jours à partir du 24 décembre 2026, footing léger aux jours 2, 4, 6 et 9, séance complète les autres jours
    plan: { debut: '2026-12-24', jours: 10, cardio: [2, 4, 6, 9] },
    seances: {
      full: {
        nom: 'Séance complète', court: 'Complète', duree: '60 min',
        blocs: [
          { titre: 'Échauffement', min: 10, ex: [
            { id: 'tapis', nom: 'Tapis de course', dose: '10 min', sub: 'footing facile', img: 'tapis', sets: 1, fixe: true,
              cue: '2 min de marche rapide, puis 8 min à une allure où tu peux parler. Pente à 1 %.' } ] },
          { titre: 'Renforcement', min: 37, regle: '3 séries par exercice, 60 s de repos. Prends une charge qui te laisse 3 répétitions en réserve.', ex: [
            { id: 'legext', nom: 'Leg extension', reps: '12', sub: 'quadriceps', img: 'legext', sets: 3, fixe: true, repos: R60, unit: 'kg', pas: 5,
              cue: 'Dos plaqué au dossier, boudin en bas des tibias. Monte en 1 s, redescends en 3 s.' },
            { id: 'fentes', nom: 'Fentes marchées, haltères', reps: '10', sub: 'par jambe', img: 'halteres', sets: 3, fixe: true, repos: R60, unit: 'kg par main', pas: 1,
              cue: 'Un haltère dans chaque main, grand pas, genou arrière près du sol, buste droit.' },
            { id: 'chest', nom: 'Presse pectoraux', reps: '12', sub: 'pectoraux, triceps', img: 'chest', sets: 3, fixe: true, repos: R60, unit: 'kg', pas: 5,
              cue: 'Siège réglé pour avoir les poignées à hauteur de poitrine. Pousse devant toi, épaules collées au dossier.' },
            { id: 'lat', nom: 'Tirage vertical', reps: '12', sub: 'dos, biceps', img: 'lat', sets: 3, fixe: true, repos: R60, unit: 'kg', pas: 5,
              cue: 'Cuisses calées sous les boudins, prise un peu plus large que les épaules. Tire la barre vers le haut de la poitrine.' },
            { id: 'shoulder', nom: 'Presse épaules', reps: '10', sub: 'épaules', img: 'shoulder', sets: 3, fixe: true, repos: R60, unit: 'kg', pas: 5,
              cue: 'Poignées à hauteur d\'oreilles au départ. Pousse vers le haut sans cambrer le bas du dos.' },
            { id: 'sdt', nom: 'Soulevé de terre jambes tendues', reps: '12', sub: 'ischios, fessiers', img: 'halteres', sets: 3, fixe: true, repos: R60, unit: 'kg par main', pas: 1,
              cue: 'Haltères le long des cuisses, genoux à peine fléchis. Recule les fesses, dos plat, descends jusqu\'à mi-tibia.' },
            { id: 'banc', nom: 'Crunchs sur le banc', reps: '15', sub: 'abdos', img: 'banc', sets: 3, fixe: true, repos: R60,
              cue: 'Pieds calés sous les boudins, mains aux tempes. Enroule le buste sans tirer sur la nuque.' } ] },
          { titre: 'Cardio final', min: 8, ex: [
            { id: 'ellip', nom: 'Elliptique', dose: '8 min', sub: 'souffle régulier', img: 'ellip', sets: 1, fixe: true,
              cue: 'Résistance moyenne, sans te mettre dans le rouge. Le stepper fait le même travail si tu préfères.' } ] },
          { titre: 'Retour au calme', min: 5, ex: [
            { id: 'etir', nom: 'Étirements', dose: '5 min', sub: '5 positions, sans à-coups', sets: 1, fixe: true,
              stretch: ['quadriceps', 'ischios', 'fessiers', 'pectoraux', 'dos'] } ] }
        ]
      },
      cardio: {
        nom: 'Footing léger', court: 'Footing', duree: '25 min',
        blocs: [
          { titre: 'Footing léger', min: 20, regle: 'Jambes lourdes, choisis une option sans impact : marche rapide à 6 km/h avec 6 à 8 % de pente, vélo ou elliptique. Même durée, même plafond de 147 bpm.', ex: [
            { id: 'c-tapis', nom: 'Tapis de course', dose: '20 min', pill: 'FC sous 147 bpm', img: 'tapis', sets: 1, fixe: true,
              cue: '3 min de marche rapide, puis 15 min en alternant 3 min de course et 1 min de marche, puis 2 min de marche. Dès que ta montre dépasse 147, tu marches jusqu\'à redescendre.' } ] },
          { titre: 'Retour au calme', min: 5, ex: [
            { id: 'c-etir', nom: 'Étirements', dose: '5 min', sub: '4 positions, sans à-coups', sets: 1, fixe: true,
              stretch: ['mollets', 'quadriceps', 'ischios', 'fessiers'] } ] }
        ]
      }
    }
  };

  // ----- Salle On Air : trois séances corps entier aux poids libres -----
  function warm(first) {
    return { titre: 'Échauffement', min: 6, ex: [
      { id: 'warm', nom: 'Mise en route', dose: '6 min', sub: 'rameur ou vélo', sets: 1, fixe: true,
        cue: '4 min de rameur ou de vélo, puis 2 séries légères de ' + first + ' en montant la charge.' } ] };
  }
  function calm(list) {
    return { titre: 'Retour au calme', min: 4, ex: [
      { id: 'etir', nom: 'Étirements', dose: '4 min', sub: list.length + ' positions, sans à-coups', sets: 1, fixe: true, stretch: list } ] };
  }
  var SALLE = {
    nom: 'Salle On Air',
    ordre: ['A', 'B', 'C'],
    jours: { 1: 'A', 3: 'B', 5: 'C' },
    seances: {
      A: {
        nom: 'Séance A', court: 'Séance A', jour: 'lundi', duree: '60 min', resume: 'Squat, développé couché, rowing',
        blocs: [
          warm('squat'),
          { titre: 'Force', min: 44, ex: [
            { id: 'squat', nom: 'Squat barre', reps: '6 à 8', sub: 'quadriceps, fessiers', sets: 3, main: true, repos: 150, unit: 'kg', pas: 5,
              cue: 'Barre sur les trapèzes, pieds largeur d\'épaules. Descends cuisses parallèles au sol, dos gainé, genoux dans l\'axe des pieds.',
              alt: 'Rack occupé : presse à cuisses, mêmes séries.' },
            { id: 'bench', nom: 'Développé couché barre', reps: '6 à 8', sub: 'pectoraux, triceps', sets: 3, main: true, repos: 150, unit: 'kg', pas: 2.5,
              cue: 'Omoplates serrées, pieds au sol. Descends la barre au milieu de la poitrine, coudes à 45°, puis pousse.',
              alt: 'Sans pareur, prends les haltères.' },
            { id: 'row', nom: 'Rowing barre buste penché', reps: '8 à 10', sub: 'dos, biceps', sets: 3, repos: 120, unit: 'kg', pas: 2.5,
              cue: 'Buste à 45°, dos plat. Tire la barre vers le nombril, coudes le long du corps.' },
            { id: 'rdl', nom: 'Soulevé de terre roumain', reps: '8 à 10', sub: 'ischios, fessiers', sets: 3, repos: 120, unit: 'kg', pas: 5,
              cue: 'Barre le long des cuisses, genoux à peine fléchis. Recule les fesses jusqu\'à mi-tibia, dos plat, puis remonte.' },
            { id: 'latr', nom: 'Élévations latérales', reps: '12 à 15', sub: 'épaules', sets: 3, repos: 75, unit: 'kg par main', pas: 1,
              cue: 'Haltères le long du corps, monte les bras à l\'horizontale, coudes légèrement fléchis, sans élan.',
              v2: { id: 'latc', nom: 'Élévations latérales à la poulie', unit: 'kg', pas: 1.25,
                cue: 'Poulie basse, un bras à la fois, la poignée passe devant toi. Monte le bras à l\'horizontale sans élan, redescends en 2 secondes.' } } ] },
          { titre: 'Muscles profonds', min: 6, ex: [
            { id: 'plank', nom: 'Gainage planche', reps: '40 s', sub: 'abdos profonds', sets: 3, fixe: true, repos: 45,
              cue: 'Sur les avant-bras, corps aligné, ventre rentré, fessiers serrés. Respire sans relâcher.',
              v2: { id: 'kraise', nom: 'Relevés de genoux suspendu', reps: '10 à 12', sub: 'abdos, fléchisseurs de hanche', repos: 60,
                cue: 'Suspendu à la barre, monte les genoux vers la poitrine sans élan, redescends lentement.',
                alt: 'Prise qui lâche : fais-les sur la chaise romaine, avant-bras posés.' } } ] },
          calm(['quadriceps', 'ischios', 'pectoraux', 'dos'])
        ]
      },
      B: {
        nom: 'Séance B', court: 'Séance B', jour: 'mercredi', duree: '60 min', resume: 'Soulevé de terre, développé militaire, tirage',
        blocs: [
          warm('soulevé de terre'),
          { titre: 'Force', min: 44, ex: [
            { id: 'dl', nom: 'Soulevé de terre', reps: '5 à 6', sub: 'dos, fessiers, ischios', sets: 3, main: true, repos: 180, unit: 'kg', pas: 5,
              cue: 'Barre au-dessus du milieu du pied, dos plat, épaules au-dessus de la barre. Pousse le sol et verrouille les hanches.',
              alt: 'Avec une trap bar si la salle en a une, le dos travaille plus droit.' },
            { id: 'ohp', nom: 'Développé militaire haltères', reps: '6 à 8', sub: 'épaules, triceps', sets: 3, main: true, repos: 120, unit: 'kg par main', pas: 2,
              cue: 'Assis dos calé ou debout gainé. Pousse au-dessus de la tête sans cambrer le bas du dos.' },
            { id: 'pull', nom: 'Tirage vertical', reps: '8 à 10', sub: 'dos, biceps', sets: 3, repos: 120, unit: 'kg', pas: 5,
              cue: 'Prise un peu plus large que les épaules. Tire la barre vers le haut de la poitrine, coudes vers le bas.',
              alt: 'Passe aux tractions dès que tu en tiens 8 propres.' },
            { id: 'bulg', nom: 'Fentes bulgares', reps: '8 à 10', sub: 'par jambe · quadriceps, fessiers', sets: 3, repos: 90, unit: 'kg par main', pas: 2,
              cue: 'Pied arrière posé sur un banc. Descends à la verticale, genou avant dans l\'axe du pied.',
              v2: { id: 'legp', nom: 'Presse à cuisses', reps: '10 à 12', sub: 'quadriceps, fessiers', repos: 120, unit: 'kg', pas: 10,
                cue: 'Pieds largeur d\'épaules au milieu du plateau. Descends jusqu\'à avoir les genoux à 90°, bas du dos collé au siège, et remonte sans verrouiller les genoux.' } },
            { id: 'incl', nom: 'Développé incliné haltères', reps: '8 à 10', sub: 'haut des pectoraux', sets: 3, repos: 120, unit: 'kg par main', pas: 2,
              cue: 'Banc à 30°. Descends les haltères au niveau de la poitrine, pousse sans claquer les coudes.',
              v2: { id: 'inclb', nom: 'Développé incliné barre', reps: '6 à 8', repos: 150, unit: 'kg', pas: 2.5,
                cue: 'Banc à 30°, omoplates serrées. Descends la barre sur le haut de la poitrine, pousse à la verticale.',
                alt: 'Sans pareur, garde les haltères.' } } ] },
          { titre: 'Muscles profonds', min: 6, ex: [
            { id: 'farm', nom: 'Marche du fermier', reps: '30 m', sub: 'gainage, avant-bras, trapèzes', sets: 3, fixe: true, repos: 75, unit: 'kg par main', pas: 2,
              cue: 'Haltères lourds, épaules basses, buste droit, petits pas rapides. Tu connais ce geste de l\'Hyrox.' } ] },
          calm(['ischios', 'fessiers', 'pectoraux', 'dos'])
        ]
      },
      C: {
        nom: 'Séance C', court: 'Séance C', jour: 'vendredi', duree: '60 min', resume: 'Squat goblet, hip thrust, haltères', resume2: 'Squat avant, hip thrust, poulies',
        blocs: [
          warm('squat goblet'),
          { titre: 'Force', min: 45, ex: [
            { id: 'gob', nom: 'Squat goblet', reps: '10 à 12', sub: 'quadriceps', sets: 3, main: true, repos: 120, unit: 'kg', pas: 2,
              cue: 'Un haltère lourd contre la poitrine, coudes vers le bas. Descends entre tes genoux, buste droit.',
              alt: 'Haltère trop léger : presse à cuisses ou squat avant.',
              v2: { id: 'fsq', nom: 'Squat avant barre', reps: '6 à 8', repos: 150, unit: 'kg', pas: 2.5,
                cue: 'Barre posée sur l\'avant des épaules, coudes hauts. Descends buste droit, genoux dans l\'axe des pieds.',
                alt: 'Poignets trop raides : croise les bras sur la barre, ou garde le squat goblet avec un haltère plus lourd.' } },
            { id: 'hip', nom: 'Hip thrust barre', reps: '8 à 12', sub: 'fessiers, ischios', sets: 3, main: true, repos: 120, unit: 'kg', pas: 5,
              cue: 'Haut du dos sur un banc, barre sur les hanches. Monte le bassin, serre les fessiers une seconde en haut.' },
            { id: 'dbb', nom: 'Développé couché haltères', reps: '8 à 10', sub: 'pectoraux, triceps', sets: 3, repos: 120, unit: 'kg par main', pas: 2,
              cue: 'Haltères au-dessus de la poitrine, omoplates serrées. Descends en contrôlant, coudes à 45°.' },
            { id: 'dbrow', nom: 'Rowing haltère un bras', reps: '8 à 12', sub: 'par bras · dos', sets: 3, repos: 90, unit: 'kg', pas: 2,
              cue: 'Une main et un genou sur le banc, dos plat. Tire l\'haltère vers la hanche, sans tourner le buste.',
              v2: { id: 'srow', nom: 'Tirage horizontal à la poulie', reps: '8 à 12', sub: 'dos, biceps', repos: 90, unit: 'kg', pas: 5,
                cue: 'Assis, dos droit, genoux un peu fléchis. Tire la poignée vers le nombril en serrant les omoplates, reviens bras tendus sans arrondir le dos.' } },
            { id: 'curl', nom: 'Curl haltères', reps: '10 à 12', sub: 'biceps', sets: 3, repos: 60, unit: 'kg par main', pas: 1,
              cue: 'Coudes collés au corps, monte sans balancer. Enchaîne avec les triceps pour gagner du temps.',
              v2: { id: 'icurl', nom: 'Curl incliné haltères',
                cue: 'Banc incliné à 60°, bras qui pendent derrière le buste. Monte sans avancer les coudes. Enchaîne avec les triceps.' } },
            { id: 'tri', nom: 'Extension triceps à la poulie', reps: '10 à 12', sub: 'triceps', sets: 3, repos: 60, unit: 'kg', pas: 2.5,
              cue: 'Coudes fixes le long du corps, tends les bras vers le bas, remonte en contrôlant.',
              v2: { id: 'otri', nom: 'Extension triceps au-dessus de la tête',
                cue: 'Dos à la poulie haute, corde derrière la nuque, coudes près des oreilles. Tends les bras vers l\'avant sans bouger les coudes.',
                alt: 'Poulie prise : un haltère tenu à deux mains derrière la tête.' } } ] },
          { titre: 'Muscles profonds', min: 5, ex: [
            { id: 'side', nom: 'Gainage latéral', reps: '30 s', sub: 'par côté · obliques', sets: 3, fixe: true, repos: 30,
              cue: 'Sur un avant-bras, corps aligné de la tête aux pieds, hanche haute.' } ] },
          calm(['quadriceps', 'fessiers', 'pectoraux', 'dos'])
        ]
      }
    }
  };

  // ----- L'année 2027, quatre phases, du lundi 11 janvier au dimanche 26 décembre -----
  var PHASES = [
    { id: 'reprise', nom: 'Reprise', from: '2027-01-11', to: '2027-02-07', sets: 2,
      note: 'Deux séries par exercice, 3 répétitions en réserve. Tu réapprends les gestes avec des charges faciles.' },
    { id: 'seche', nom: 'Perte de gras', from: '2027-02-08', to: '2027-05-30', sets: 3,
      note: 'Trois séries, 1 à 2 répétitions en réserve. Tu vises 0,5 kg de moins par semaine en gardant tes charges.' },
    { id: 'construction', nom: 'Construction', from: '2027-05-31', to: '2027-10-17', sets: 3, mainSets: 4,
      note: 'Quatre séries sur les deux premiers exercices. Tu manges à ta faim, la priorité est de monter les charges.' },
    { id: 'affutage', nom: 'Affûtage', from: '2027-10-18', to: '2027-12-26', sets: 3,
      note: 'Trois séries, charges maintenues, léger déficit. Le muscle construit devient visible.' }
  ];

  // Pilote automatique : ce que le carnet décide seul chaque lundi, et dans quelles limites.
  // cible = évolution du poids visée, en kilos par semaine. entree = calories ajoutées en entrant dans la phase.
  var AUTO = {
    tot: '2027-03-08', tard: '2027-07-12',      // la phase Construction démarre entre ces deux lundis, selon le poids atteint
    marge: 0.5,                                 // objectif tenu pour atteint à un demi-kilo près
    pas: 150, plancher: 1800, plafond: 4000,    // calories : un cran à la fois, jamais sous le plancher
    attente: 14,                                // jours laissés au poids pour réagir avant un nouvel ajustement
    entree: { reprise: 0, seche: 0, construction: 450, affutage: -300 },
    // reprise : le pilote observe, et ne remonte les calories que si la perte dépasse 1 kg par semaine (l'eau des premiers jours fausse la courbe)
    cible: { reprise: [-1, null], seche: [-0.7, -0.3], construction: [0, 0.25], affutage: [-0.5, -0.15] },
    v2: ['construction', 'affutage'],           // phases où les exercices secondaires de rechange sont en place
    entrainement: { seche: 'trois séries par exercice', construction: 'quatre séries sur les deux premiers exercices et huit exercices secondaires renouvelés',
      affutage: 'trois séries, en gardant les charges atteintes' }
  };

  var MENS = [
    { id: 'taille', nom: 'Tour de taille' }, { id: 'poitrine', nom: 'Poitrine' }, { id: 'bras', nom: 'Bras' },
    { id: 'cuisse', nom: 'Cuisse' }, { id: 'hanches', nom: 'Hanches' }, { id: 'epaules', nom: 'Épaules' }, { id: 'mollet', nom: 'Mollet' }
  ];

  // 19 ouvertures et 21 suites : les deux nombres n'ont aucun diviseur commun, donc 399 paires avant de revoir la même.
  var OUV = [
    'Un jour de plus dans le carnet.', 'Le muscle se construit quand personne ne regarde.', 'Décembre 2027 se prépare aujourd\'hui.',
    'La régularité bat l\'intensité.', 'Pas besoin d\'être motivé, juste d\'être là.', 'Chaque série notée est une preuve.',
    'Le plus dur, c\'est la porte de la salle.', 'Ton corps tient les comptes.', 'Petit pas, même direction.',
    'Ce que tu répètes finit par se voir.', 'Une heure pour toi, sur vingt-quatre.', 'Le progrès aime les habitudes ennuyeuses.',
    'Tu as déjà repris, le reste suit.', 'La charge d\'hier est l\'échauffement de demain.', 'Rien d\'héroïque, juste régulier.',
    'Ton futur toi te remercie déjà.', 'On ne rate pas une année pour une mauvaise journée.', 'La forme revient plus vite qu\'elle n\'est partie.',
    'Aujourd\'hui compte autant que les autres.'
  ];
  var SUITE = [
    'Fais ta séance comme prévu, même courte.', 'Bois un verre d\'eau maintenant.', 'Note ta charge, tu la battras bientôt.',
    'Couche-toi trente minutes plus tôt ce soir.', 'Une répétition propre vaut mieux que deux bâclées.', 'Mets des protéines dans ton prochain repas.',
    'Garde deux répétitions en réserve et avance.', 'Regarde ta courbe, pas ta journée.', 'Prépare ton sac dès ce matin.',
    'Marche dix minutes après le déjeuner.', 'Respire, gaine, pousse.', 'Ajoute un kilo là où c\'était facile.',
    'Protège ton sommeil comme un rendez-vous important.', 'Remplis ta gourde avant de partir.', 'Fais simple : arrive, échauffe-toi, commence.',
    'Pense à la version de toi de décembre.', 'Coche la première série, le reste viendra.', 'Un repas correct ce midi, c\'est déjà gagné.',
    'Étire-toi cinq minutes ce soir.', 'Tiens le rythme, les résultats suivent.', 'Sois fier de ce que tu as déjà noté.'
  ];

  // Chaque choix du programme renvoie à l'étude qui le fonde.
  var SCIENCE = [
    { t: 'Environ 10 séries par muscle et par semaine', d: 'Plus le nombre de séries hebdomadaires monte, plus le muscle grossit, de façon graduée. Les trois séances cumulent 9 à 12 séries par grand groupe musculaire.',
      s: 'Schoenfeld, Ogborn, Krieger, Journal of Sports Sciences, 2017', u: 'https://pubmed.ncbi.nlm.nih.gov/27433992/' },
    { t: 'Chaque muscle travaillé au moins deux fois par semaine', d: 'Travailler un muscle deux fois par semaine ou plus donne plus de croissance qu\'une seule fois. D\'où trois séances corps entier plutôt qu\'un muscle par jour.',
      s: 'Schoenfeld, Ogborn, Krieger, Sports Medicine, 2016', u: 'https://pubmed.ncbi.nlm.nih.gov/27102172/' },
    { t: 'Charges lourdes et moyennes mélangées', d: 'Le muscle grossit autant avec des charges lourdes que légères si l\'effort est élevé, mais la force maximale vient des charges lourdes. Les gros exercices sont en 5 à 8 répétitions, les autres en 8 à 15.',
      s: 'Schoenfeld, Grgic, Ogborn, Krieger, Journal of Strength and Conditioning Research, 2017', u: 'https://pubmed.ncbi.nlm.nih.gov/28834797/' },
    { t: 'S\'arrêter 1 à 3 répétitions avant l\'échec', d: 'Aller jusqu\'à l\'échec n\'apporte qu\'un avantage minime pour la croissance. Tu gardes des répétitions en réserve, tu récupères mieux d\'une séance à l\'autre.',
      s: 'Refalo et collègues, Sports Medicine, 2023', u: 'https://pubmed.ncbi.nlm.nih.gov/36334240/' },
    { t: 'Repos longs sur les gros exercices', d: 'Chez des hommes entraînés, 3 minutes de repos ont donné plus de force et de muscle qu\'1 minute. Le minuteur est réglé sur 2 à 3 minutes pour squat, développé et soulevé de terre.',
      s: 'Schoenfeld et collègues, Journal of Strength and Conditioning Research, 2016', u: 'https://pubmed.ncbi.nlm.nih.gov/26605807/' },
    { t: 'Poids libres ou machines, même gain de muscle', d: 'Aucune différence de croissance musculaire entre poids libres et machines. Les poids libres font davantage progresser la force sur les mouvements libres, les variantes machine du programme restent donc valables.',
      s: 'Haugen et collègues, BMC Sports Science, Medicine and Rehabilitation, 2023', u: 'https://pubmed.ncbi.nlm.nih.gov/37582807/' },
    { t: 'Protéines : viser 1,6 g par kilo et par jour', d: 'Au-delà d\'environ 1,6 g par kilo de poids de corps, les protéines n\'ajoutent plus de masse maigre. Pour 90 kg, cela fait environ 145 g par jour.',
      s: 'Morton et collègues, British Journal of Sports Medicine, 2018', u: 'https://pubmed.ncbi.nlm.nih.gov/28698222/' },
    { t: 'Perdre lentement pour garder le muscle', d: 'Des sportifs qui perdaient 0,7 % de leur poids par semaine ont gagné de la masse maigre, ceux qui perdaient deux fois plus vite n\'en ont pas gagné. L\'objectif reste donc à 0,5 kg par semaine.',
      s: 'Garthe et collègues, International Journal of Sport Nutrition and Exercise Metabolism, 2011', u: 'https://pubmed.ncbi.nlm.nih.gov/21558571/' },
    { t: 'Le sommeil protège le muscle pendant la perte de gras', d: 'À régime égal, des nuits de 5 h 30 ont réduit de 55 % la part de gras dans le poids perdu par rapport à des nuits de 8 h 30. Petite étude de 10 adultes, mais le signal est net.',
      s: 'Nedeltcheva et collègues, Annals of Internal Medicine, 2010', u: 'https://pubmed.ncbi.nlm.nih.gov/20921542/' },
    { t: 'Changer une partie des exercices, pas trop souvent', d: 'Faire varier certains exercices de façon planifiée peut aider le muscle et la force, mais en changer trop souvent freine les progrès. Les gros mouvements restent donc toute l\'année, et huit exercices secondaires changent une seule fois, à l\'entrée en phase Construction.',
      s: 'Kassiano et collègues, Journal of Strength and Conditioning Research, 2022', u: 'https://pubmed.ncbi.nlm.nih.gov/35438660/' },
    { t: 'Prendre du poids lentement en phase Construction', d: 'Chez des pratiquants entraînés, prendre du poids plus vite a surtout accéléré la prise de gras, sans épaissir davantage les muscles mesurés. Le pilote vise donc au plus 0,25 kg par semaine. Petite étude, 17 personnes sur 8 semaines.',
      s: 'Helms et collègues, Sports Medicine Open, 2023', u: 'https://pubmed.ncbi.nlm.nih.gov/37914977/' }
  ];

  return {
    DEBUT: '2027-01-11', FIN: '2027-12-26', SEANCES_AN: 150,
    LIEUX: { hotel: HOTEL, salle: SALLE }, PHASES: PHASES, AUTO: AUTO, MENS: MENS,
    STRETCH: {"mollets": {"nom": "Mollets", "dur": "30 s par jambe", "cue": "Mains au mur, jambe arrière tendue, talon collé au sol. Avance le bassin.", "svg": "<svg class=\"fig\" viewBox=\"0 0 120 100\" role=\"img\" aria-label=\"Étirement du mollet : mains au mur, jambe arrière tendue, talon au sol\"><line x1=\"6\" y1=\"93\" x2=\"114\" y2=\"93\" stroke=\"currentColor\" stroke-opacity=\".3\" stroke-width=\"2\" stroke-linecap=\"round\"/><polyline points=\"107,8 107,93\" stroke=\"currentColor\" stroke-opacity=\".3\" stroke-width=\"4\" stroke-linecap=\"round\"/><polyline points=\"58,52 44,71\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"44,71 31,89\" style=\"stroke:var(--mark)\" stroke-width=\"6.5\" stroke-linecap=\"round\" fill=\"none\"/><polyline points=\"31,89 40,90\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"58,52 76,68 73,89 82,90\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"58,52 72,26\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><circle cx=\"77\" cy=\"15\" r=\"7\" fill=\"currentColor\"/><polyline points=\"72,26 89,34 104,30\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/></svg>"}, "quadriceps": {"nom": "Quadriceps", "dur": "30 s par jambe", "cue": "Debout, une main sur un appui. Attrape ta cheville et amène le talon vers la fesse, genoux serrés.", "svg": "<svg class=\"fig\" viewBox=\"0 0 120 100\" role=\"img\" aria-label=\"Étirement du quadriceps : debout, une main tient la cheville, talon vers la fesse\"><line x1=\"6\" y1=\"93\" x2=\"114\" y2=\"93\" stroke=\"currentColor\" stroke-opacity=\".3\" stroke-width=\"2\" stroke-linecap=\"round\"/><polyline points=\"101,18 101,93\" stroke=\"currentColor\" stroke-opacity=\".3\" stroke-width=\"4\" stroke-linecap=\"round\"/><polyline points=\"58,52 59,71 58,89 67,90\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"58,52 49,73\" style=\"stroke:var(--mark)\" stroke-width=\"6.5\" stroke-linecap=\"round\" fill=\"none\"/><polyline points=\"49,73 37,58 33,52\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"58,52 58,26\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><circle cx=\"58\" cy=\"15\" r=\"7\" fill=\"currentColor\"/><polyline points=\"58,26 46,42 38,57\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"58,26 78,37 98,33\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/></svg>"}, "ischios": {"nom": "Ischio-jambiers", "dur": "2 × 30 s", "cue": "Assis, jambes tendues. Penche le buste vers tes pieds en gardant le dos plat.", "svg": "<svg class=\"fig\" viewBox=\"0 0 120 100\" role=\"img\" aria-label=\"Étirement des ischio-jambiers : assis jambes tendues, buste penché vers les pieds\"><line x1=\"6\" y1=\"93\" x2=\"114\" y2=\"93\" stroke=\"currentColor\" stroke-opacity=\".3\" stroke-width=\"2\" stroke-linecap=\"round\"/><polyline points=\"38,86 68,87\" style=\"stroke:var(--mark)\" stroke-width=\"6.5\" stroke-linecap=\"round\" fill=\"none\"/><polyline points=\"68,87 98,88 100,76\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"38,86 62,56\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><circle cx=\"69\" cy=\"47\" r=\"7\" fill=\"currentColor\"/><polyline points=\"62,56 80,68 95,78\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/></svg>"}, "fessiers": {"nom": "Fessiers", "dur": "30 s par côté", "cue": "Allongé sur le dos, ramène un genou vers l'épaule opposée. L'autre jambe reste au sol.", "svg": "<svg class=\"fig\" viewBox=\"0 0 120 100\" role=\"img\" aria-label=\"Étirement du fessier : allongé sur le dos, un genou ramené vers la poitrine\"><line x1=\"6\" y1=\"93\" x2=\"114\" y2=\"93\" stroke=\"currentColor\" stroke-opacity=\".3\" stroke-width=\"2\" stroke-linecap=\"round\"/><circle cx=\"16\" cy=\"82\" r=\"7\" fill=\"currentColor\"/><polyline points=\"27,85 62,86\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"62,86 106,88 108,77\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"62,86 56,72\" style=\"stroke:var(--mark)\" stroke-width=\"6.5\" stroke-linecap=\"round\" fill=\"none\"/><polyline points=\"56,72 50,59 72,53 74,45\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"27,85 36,67 51,61\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/></svg>"}, "pectoraux": {"nom": "Pectoraux", "dur": "30 s par côté", "cue": "Avant-bras contre un montant, coude à hauteur d'épaule. Tourne le buste à l'opposé.", "svg": "<svg class=\"fig\" viewBox=\"0 0 120 100\" role=\"img\" aria-label=\"Étirement du pectoral : avant-bras contre un montant, buste tourné à l'opposé\"><line x1=\"6\" y1=\"93\" x2=\"114\" y2=\"93\" stroke=\"currentColor\" stroke-opacity=\".3\" stroke-width=\"2\" stroke-linecap=\"round\"/><polyline points=\"87,4 87,93\" stroke=\"currentColor\" stroke-opacity=\".3\" stroke-width=\"4\" stroke-linecap=\"round\"/><circle cx=\"50\" cy=\"15\" r=\"7\" fill=\"currentColor\"/><polyline points=\"50,28 50,57\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"50,57 43,90\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"50,57 57,90\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"38,29 50,28\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"50,28 62,29\" style=\"stroke:var(--mark)\" stroke-width=\"6.5\" stroke-linecap=\"round\" fill=\"none\"/><polyline points=\"62,29 81,29 81,9\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"38,29 34,45 37,59\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><path d=\"M66 47 Q52 56 36 49\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" fill=\"none\"/><polygon points=\"31,46 41,45 38,54\" fill=\"currentColor\"/></svg>"}, "dos": {"nom": "Dos", "dur": "1 min", "cue": "À genoux, fesses sur les talons. Allonge les bras loin devant et laisse descendre le front.", "svg": "<svg class=\"fig\" viewBox=\"0 0 120 100\" role=\"img\" aria-label=\"Étirement du dos : à genoux, fesses sur les talons, bras allongés loin devant\"><line x1=\"6\" y1=\"93\" x2=\"114\" y2=\"93\" stroke=\"currentColor\" stroke-opacity=\".3\" stroke-width=\"2\" stroke-linecap=\"round\"/><polyline points=\"62,89 22,90\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><polyline points=\"28,70 62,89\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><path d=\"M28 70 Q52 60 73 78\" style=\"stroke:var(--mark)\" stroke-width=\"6.5\" stroke-linecap=\"round\" fill=\"none\"/><circle cx=\"84\" cy=\"83\" r=\"7\" fill=\"currentColor\"/><polyline points=\"73,78 92,86 110,89\" stroke=\"currentColor\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/></svg>"}},
    OUV: OUV, SUITE: SUITE, SCIENCE: SCIENCE
  };
})();
