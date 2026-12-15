// FRA-341: original questions that replace the retired UD-GSD items
// (FRA-300/301). Offline only: no API, database or provider access.
// node scripts/generate-replacement-questions.mjs [--check] [--corpus snapshot.json]
// --corpus takes a JSON array of { id, prompt, context, answer, choices } rows
// (for example a read-only export of live questions) to check for duplicates.
// The batch is ingested as pending_review with creator "claude": Muse and
// Codex review it blind, then a human finalizes. Nothing here publishes.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateBatch } from '../server/content-contract.js';
import { evaluate } from '../server/evaluate.js';
import { unanswerableReason } from '../server/item-integrity.js';
import { compareQuestions, normalizeQuestionText } from '../server/question-duplicates.js';

const batchId = 'fra-341-claude-replacements-v1';
const output = new URL(`../content/batches/${batchId}.json`, import.meta.url);
const SEED = 341;
const LEVELS = ['A1', 'A2', 'B1', 'B2'];
const CHOICE_IDS = ['a', 'b', 'c', 'd'];

// Reading comprehension: a short document, one question, the right answer
// first, then three wrong ones. Positions are spread over a, b, c and d below.
const reading = {
  A1: [
    ['Panneau de pharmacie', 'Pharmacie du Centre. Ouverte du lundi au samedi, de 9 h à 19 h. Fermée le dimanche.', 'Quand est-ce que la pharmacie est fermée ?', 'Le dimanche.', ['Le lundi.', 'Le samedi.', 'Tous les jours à midi.']],
    ['Message d\'Inès', 'Salut Léa ! Je suis malade aujourd\'hui. Je ne viens pas au cours de danse ce soir. Bisous, Inès', 'Pourquoi Inès écrit-elle à Léa ?', 'Pour dire qu\'elle ne va pas au cours de danse.', ['Pour inviter Léa à danser.', 'Pour demander un médicament.', 'Pour changer l\'heure du cours.']],
    ['Avis dans un immeuble', 'Ascenseur en panne. Merci de prendre l\'escalier. Réparation prévue jeudi.', 'Que doivent faire les habitants ?', 'Prendre l\'escalier.', ['Attendre l\'ascenseur.', 'Appeler le réparateur.', 'Rester chez eux jeudi.']],
    ['Menu du jour', 'Menu du jour : 14 €. Entrée : salade de tomates. Plat : poulet et frites. Dessert : glace à la vanille. Boisson non comprise.', 'Qu\'est-ce qui n\'est pas compris dans le prix du menu ?', 'La boisson.', ['La salade.', 'Le poulet.', 'Le dessert.']],
    ['Petite annonce', 'À vendre : vélo bleu pour enfant de 6 à 8 ans. Très bon état. 40 €. Appelez Marc après 18 h.', 'Quand peut-on appeler Marc ?', 'Le soir, après 18 heures.', ['Le matin, avant 8 heures.', 'À midi.', 'Seulement le week-end.']],
    ['Carte postale', 'Chère Maman, nous sommes à Nice. Il fait très beau et la mer est chaude. Nous allons à la plage tous les jours. À samedi ! Paul', 'Quel temps fait-il à Nice ?', 'Il fait beau.', ['Il pleut.', 'Il fait froid.', 'Il neige.']],
    ['Information de l\'école', 'Mardi 12 mars, pas de cantine. Les élèves mangent à la maison ou apportent un pique-nique.', 'Le 12 mars, où les élèves peuvent-ils déjeuner ?', 'À la maison ou avec un pique-nique.', ['À la cantine.', 'Au restaurant.', 'À la boulangerie.']],
    ['Message de Hugo', 'Je suis devant le cinéma. Le film commence à 20 h 30. Tu arrives quand ? Hugo', 'Où est Hugo ?', 'Devant le cinéma.', ['Dans la salle de cinéma.', 'À la maison.', 'Au restaurant.']],
    ['Affiche de magasin', 'Soldes ! Moins 30 % sur toutes les chaussures. Du 8 au 20 janvier.', 'Qu\'est-ce qui est moins cher ?', 'Les chaussures.', ['Les manteaux.', 'Les sacs.', 'Les pantalons.']],
    ['Bibliothèque municipale', 'Bibliothèque municipale. Vous pouvez emprunter cinq livres pendant trois semaines. La carte est gratuite.', 'Combien de livres peut-on emprunter ?', 'Cinq.', ['Trois.', 'Huit.', 'Quinze.']],
    ['Présentation de Karim', 'Je m\'appelle Karim. J\'ai 25 ans et j\'habite à Lyon. Je travaille dans un hôpital : je suis infirmier. Le week-end, je joue au football.', 'Quel est le métier de Karim ?', 'Il est infirmier.', ['Il est médecin.', 'Il est footballeur.', 'Il est professeur.']],
    ['Annonce à la gare', 'Le train pour Bordeaux part du quai 4 à 10 h 15. Attention : il a dix minutes de retard.', 'À quelle heure le train va-t-il partir ?', 'À 10 h 25.', ['À 10 h 15.', 'À 10 h 05.', 'À 11 h 15.']],
    ['Invitation', 'Anniversaire de Chloé ! Samedi à 15 h, au parc des Roses. Apporte ton maillot de bain : il y a une piscine !', 'Qu\'est-ce qu\'il faut apporter ?', 'Un maillot de bain.', ['Un gâteau.', 'Un ballon.', 'Un parapluie.']],
    ['Règlement du parc', 'Parc ouvert de 8 h à 20 h. Les chiens sont acceptés en laisse. Interdit de faire du vélo.', 'Qu\'est-ce qui est interdit dans le parc ?', 'Faire du vélo.', ['Venir avec un chien en laisse.', 'Entrer à 9 h.', 'Se promener.']],
    ['Météo', 'Demain à Paris : le matin, des nuages ; l\'après-midi, de la pluie. Température : 12 degrés.', 'Quel temps est prévu demain après-midi ?', 'De la pluie.', ['Du soleil.', 'De la neige.', 'Une température de 25 degrés.']],
  ],
  A2: [
    ['Courriel du propriétaire', 'Bonjour Madame Diallo, le plombier passera chez vous mercredi entre 9 h et 11 h pour réparer la douche. Si vous n\'êtes pas disponible, merci de me prévenir avant mardi soir. Cordialement, M. Bertin', 'Que doit faire Mme Diallo si elle est absente mercredi matin ?', 'Prévenir M. Bertin avant mardi soir.', ['Réparer la douche elle-même.', 'Appeler le plombier mercredi.', 'Laisser la clé chez une voisine.']],
    ['Offre d\'emploi', 'Boulangerie cherche vendeur ou vendeuse pour le week-end. Horaires : samedi et dimanche, de 7 h à 13 h. Expérience non obligatoire. Envoyez votre CV par courriel.', 'Qu\'est-ce qui est vrai pour ce poste ?', 'On peut postuler sans expérience.', ['Il faut travailler tous les jours.', 'Il faut savoir faire du pain.', 'On travaille l\'après-midi.']],
    ['Un week-end raté', 'Samedi dernier, Julie voulait aller à la montagne avec des amis. Mais le matin, il neigeait beaucoup et la route était fermée. Finalement, ils sont restés à la maison et ont joué à des jeux de société.', 'Pourquoi Julie n\'est-elle pas allée à la montagne ?', 'La route était fermée à cause de la neige.', ['Ses amis étaient malades.', 'Elle n\'aimait pas la montagne.', 'Elle préférait les jeux de société.']],
    ['Tarifs du musée', 'Musée des Beaux-Arts. Entrée : 8 €. Gratuit pour les moins de 18 ans, et pour tous le premier dimanche du mois. Fermé le mardi.', 'Qui peut entrer gratuitement tous les jours d\'ouverture ?', 'Les jeunes de moins de 18 ans.', ['Tout le monde le mardi.', 'Les adultes le premier lundi du mois.', 'Les étudiants de 20 ans.']],
    ['Message d\'une collègue', 'Salut Tom, la réunion de demain est déplacée à jeudi. L\'heure et la salle ne changent pas. Peux-tu apporter les documents du projet ? Merci ! Sarah', 'Qu\'est-ce qui change pour la réunion ?', 'Le jour.', ['L\'heure.', 'La salle.', 'Le projet.']],
    ['Recette des crêpes', 'Mélangez 250 g de farine, trois œufs et un demi-litre de lait. Laissez reposer la pâte une heure. Faites cuire les crêpes dans une poêle chaude avec un peu de beurre.', 'Que faut-il faire avant de cuire les crêpes ?', 'Laisser reposer la pâte une heure.', ['Mettre la pâte au four.', 'Ajouter du sucre dans la poêle.', 'Faire chauffer le lait.']],
    ['Cours de guitare', 'Cours de guitare pour débutants à la Maison des jeunes, le mercredi de 17 h à 18 h 30. Inscription à l\'accueil avant le 15 septembre. Les guitares sont prêtées.', 'Les élèves doivent-ils avoir une guitare ?', 'Non, la Maison des jeunes en prête.', ['Oui, il faut l\'acheter avant le 15 septembre.', 'Oui, il faut la louer à l\'accueil.', 'Non, le cours est seulement théorique.']],
    ['Courriel de Malik', 'Coucou ! Je viens d\'emménager dans mon nouvel appartement. Il est plus petit que l\'ancien, mais il est près de mon travail : maintenant, je vais au bureau à pied ! Tu viens dîner samedi ? Malik', 'Qu\'est-ce que Malik apprécie dans son nouvel appartement ?', 'Il est proche de son travail.', ['Il est plus grand que l\'ancien.', 'Il a un jardin.', 'Il est moins cher.']],
    ['Piscine municipale', 'En raison de travaux, le grand bassin de la piscine sera fermé du 3 au 17 juillet. Le petit bassin reste ouvert aux horaires habituels.', 'Que se passe-t-il du 3 au 17 juillet ?', 'Seul le petit bassin est ouvert.', ['La piscine est complètement fermée.', 'Les horaires changent.', 'Le grand bassin ouvre plus tard.']],
    ['Souvenir d\'enfance', 'Quand j\'étais enfant, j\'habitais à la campagne. Chaque été, mon grand-père m\'emmenait pêcher au bord de la rivière. Aujourd\'hui, je vis en ville, mais je retourne au village tous les ans.', 'Que faisait le narrateur avec son grand-père ?', 'Il allait à la pêche.', ['Il faisait du vélo.', 'Il travaillait à la ferme.', 'Il nageait dans la mer.']],
    ['Cabinet médical', 'Cabinet du docteur Martin. Consultations sur rendez-vous uniquement. Pour prendre rendez-vous, appelez le secrétariat du lundi au vendredi, de 8 h à 12 h, ou réservez en ligne.', 'Comment peut-on voir le médecin ?', 'En prenant rendez-vous avant.', ['En venant sans rendez-vous le matin.', 'Seulement le samedi.', 'En envoyant une lettre.']],
    ['Au travail à vélo', 'Depuis janvier, je ne prends plus la voiture pour aller au travail. Je prends le vélo : c\'est plus long, 25 minutes au lieu de 15, mais je fais du sport et je dépense moins d\'argent.', 'Quel inconvénient l\'auteur trouve-t-il au vélo ?', 'Le trajet est plus long.', ['Cela coûte plus cher.', 'C\'est dangereux.', 'Il arrive fatigué au travail.']],
    ['Chat perdu', 'Perdu : un chat gris avec un collier rouge, dans le quartier de la gare, le 2 mai. Il s\'appelle Pompon. Récompense ! Contactez Mme Roux au 12, rue des Lilas.', 'Qu\'est-ce que Mme Roux propose ?', 'Une récompense.', ['Un chat à adopter.', 'Un collier rouge.', 'Une chambre à louer.']],
    ['Échanges et retours', 'Vous pouvez échanger ou rendre un article dans les 30 jours après l\'achat, avec le ticket de caisse. Les sous-vêtements ne sont ni repris ni échangés.', 'Quel article ne peut pas être rendu ?', 'Un sous-vêtement.', ['Un article acheté il y a dix jours.', 'Un pantalon avec son ticket.', 'Une veste en bon état.']],
    ['Train annulé', 'Madame, Monsieur, votre train du 14 juin a été annulé à cause d\'une grève. Vous pouvez être remboursé ou prendre gratuitement un autre train le même jour.', 'Que propose la compagnie ?', 'Un remboursement ou un autre train.', ['Un bus gratuit.', 'Une réduction sur le prochain voyage.', 'Une nuit à l\'hôtel.']],
  ],
  B1: [
    ['Le télétravail', 'De plus en plus d\'entreprises françaises proposent le télétravail deux ou trois jours par semaine. Les salariés apprécient de gagner du temps sur les transports. Mais certains disent qu\'ils se sentent isolés et qu\'ils voient moins leurs collègues. Pour cette raison, beaucoup d\'entreprises gardent des journées obligatoires au bureau.', 'Pourquoi beaucoup d\'entreprises gardent-elles des journées au bureau ?', 'Pour limiter l\'isolement des salariés.', ['Pour réduire le temps de transport.', 'Parce que le télétravail coûte trop cher.', 'Parce que les salariés refusent le télétravail.']],
    ['Lettre de réclamation', 'Madame, Monsieur, j\'ai commandé un canapé sur votre site le 3 mars. La livraison était prévue pour le 20 mars, mais je n\'ai toujours rien reçu et personne ne répond au téléphone. Je vous demande de me livrer avant la fin du mois ; sinon, j\'annulerai ma commande et je demanderai à être remboursée.', 'Que fera la cliente si le canapé n\'arrive pas avant la fin du mois ?', 'Elle annulera sa commande.', ['Elle viendra chercher le canapé.', 'Elle commandera un autre canapé.', 'Elle téléphonera encore une fois.']],
    ['Message sur un forum', 'Je cherche des conseils : je voudrais apprendre l\'italien avant mon voyage en septembre. J\'ai essayé une application, mais je m\'ennuie vite toute seule. Est-ce que quelqu\'un connaît un groupe de conversation à Lille ?', 'Que cherche l\'auteure du message ?', 'Un groupe pour pratiquer l\'italien à l\'oral.', ['Une application pour apprendre l\'italien.', 'Un voyage en Italie en septembre.', 'Un professeur particulier en ligne.']],
    ['Des arbres en ville', 'La ville de Nantes va planter 10 000 arbres d\'ici 2030. Selon la mairie, les arbres rafraîchissent les rues pendant les canicules et améliorent la qualité de l\'air. Les habitants peuvent proposer des emplacements sur le site de la ville.', 'Comment les habitants peuvent-ils participer ?', 'En proposant des lieux où planter des arbres.', ['En achetant des arbres à la mairie.', 'En plantant des arbres dans leur jardin.', 'En votant pour ou contre le projet.']],
    ['Premier emploi', 'Quand j\'ai commencé mon premier emploi, je voulais tout faire parfaitement. Je restais au bureau tard le soir et je ne prenais jamais de pause. Au bout de six mois, j\'étais épuisé. J\'ai compris qu\'il valait mieux travailler efficacement que travailler longtemps.', 'Qu\'a compris l\'auteur ?', 'Il vaut mieux bien travailler que travailler beaucoup d\'heures.', ['Il faut rester tard pour réussir.', 'Les pauses font perdre du temps.', 'Son premier emploi ne lui plaisait pas.']],
    ['Annonce de colocation', 'Colocation : chambre meublée dans un appartement de 90 m², près de l\'université. Loyer : 450 € par mois, charges comprises. Nous sommes deux étudiants calmes et nous cherchons une personne non fumeuse.', 'Quelle personne peut convenir aux colocataires ?', 'Un étudiant calme qui ne fume pas.', ['Une famille avec des enfants.', 'Une personne qui fume beaucoup.', 'Quelqu\'un qui cherche un logement vide.']],
    ['Contre le gaspillage', 'Le gaspillage alimentaire représente environ 30 kilos par personne et par an en France. Pour le réduire, des applications permettent d\'acheter à petit prix les invendus des boulangeries et des supermarchés en fin de journée.', 'À quoi servent ces applications ?', 'À acheter moins cher des produits qui n\'ont pas été vendus.', ['À commander des repas livrés à domicile.', 'À calculer ce que chaque personne jette.', 'À donner de la nourriture aux supermarchés.']],
    ['Déménagement du service', 'Bonjour à tous, notre service déménage au troisième étage le 10 avril. Merci de vider vos bureaux avant le 8 avril au soir. Des cartons seront disponibles à l\'accueil dès lundi. Les ordinateurs seront déplacés par le service informatique : ne les débranchez pas vous-mêmes.', 'Que ne doivent pas faire les employés ?', 'Débrancher leur ordinateur.', ['Prendre des cartons à l\'accueil.', 'Vider leur bureau avant le 8 avril.', 'Monter au troisième étage.']],
    ['Avis sur un restaurant', 'Nous avons dîné hier soir au Petit Jardin. Les plats étaient excellents et les prix raisonnables. En revanche, le service était très lent : nous avons attendu quarante minutes notre plat principal. Je recommande quand même ce restaurant, mais pas si vous êtes pressé.', 'Quel reproche l\'auteur de l\'avis fait-il au restaurant ?', 'Le service est trop lent.', ['Les plats sont trop chers.', 'La cuisine est mauvaise.', 'La salle est trop bruyante.']],
    ['Le sommeil des adolescents', 'Selon une étude récente, les adolescents dorment en moyenne sept heures par nuit, alors qu\'ils auraient besoin de huit à dix heures. Les chercheurs expliquent ce manque de sommeil par l\'utilisation des écrans le soir et par des cours qui commencent tôt.', 'Selon les chercheurs, quelle est une cause du manque de sommeil ?', 'L\'usage des écrans le soir.', ['Le sport pratiqué l\'après-midi.', 'Des repas trop lourds.', 'Des vacances trop longues.']],
    ['Une nouvelle habitude', 'Ce matin-là, Amélie a raté son bus. Elle a décidé de marcher jusqu\'au travail. En chemin, elle a remarqué une petite librairie qu\'elle n\'avait jamais vue. Elle y est entrée et en est ressortie avec trois livres. Depuis, elle va à pied au travail tous les jours.', 'Qu\'est-ce qui a changé dans les habitudes d\'Amélie ?', 'Elle va au travail à pied.', ['Elle prend un bus plus tôt.', 'Elle travaille dans une librairie.', 'Elle achète trois livres par jour.']],
    ['Les devoirs à la maison', 'Certains parents pensent que les devoirs à la maison sont indispensables. Pourtant, plusieurs enseignants ont décidé de les supprimer à l\'école primaire. Selon eux, les devoirs créent des inégalités : tous les enfants ne peuvent pas être aidés par leurs parents le soir.', 'Pourquoi ces enseignants ont-ils supprimé les devoirs ?', 'Parce que tous les enfants ne reçoivent pas la même aide à la maison.', ['Parce que les parents le demandaient.', 'Parce que les enfants n\'aiment pas travailler.', 'Parce que les devoirs prennent trop de temps aux enseignants.']],
    ['Appel à bénévoles', 'L\'association « Lire ensemble » recherche des bénévoles pour lire des histoires aux enfants à l\'hôpital, une heure par semaine. Aucune expérience n\'est demandée, mais une courte formation est obligatoire avant de commencer.', 'Que doivent faire les bénévoles avant de commencer ?', 'Suivre une courte formation.', ['Avoir une expérience avec les enfants.', 'Travailler à l\'hôpital.', 'Écrire des histoires.']],
    ['Réponse à une invitation', 'Chère Claire, merci pour ton invitation au mariage ! Malheureusement, je serai en Australie pour mon travail à cette date et je ne pourrai pas changer mon voyage. Je suis vraiment désolée. Je t\'envoie un petit cadeau et j\'espère qu\'on se verra à mon retour.', 'Quel est le but de ce message ?', 'Refuser une invitation en s\'excusant.', ['Accepter une invitation à un mariage.', 'Proposer un voyage en Australie.', 'Demander un cadeau à Claire.']],
    ['Les boîtes à livres', 'Dans plusieurs villes françaises, des « boîtes à livres » sont installées dans les rues. Le principe est simple : chacun peut prendre un livre gratuitement ou en déposer un. Il n\'y a ni inscription ni date de retour.', 'Quelle règle s\'applique aux boîtes à livres ?', 'On peut prendre un livre sans s\'inscrire.', ['Il faut rendre le livre au bout d\'un mois.', 'Il faut payer une petite somme.', 'On peut seulement déposer des livres neufs.']],
  ],
  B2: [
    ['La semaine de quatre jours', 'La semaine de quatre jours séduit de plus en plus d\'entreprises. Ses partisans affirment qu\'elle améliore la concentration et réduit l\'absentéisme. Ses détracteurs rappellent toutefois qu\'elle ne convient pas à tous les métiers : un hôpital ou un commerce ne peut pas fermer un jour de plus. Le débat porte donc moins sur le principe que sur ses conditions d\'application.', 'Selon l\'auteur, sur quoi porte surtout le débat ?', 'Sur la manière d\'appliquer la semaine de quatre jours selon les métiers.', ['Sur l\'intérêt même de travailler moins.', 'Sur le salaire des employés.', 'Sur la fermeture des hôpitaux.']],
    ['La randonnée rajeunit', 'Longtemps considérée comme un loisir de retraités, la randonnée attire désormais un public jeune. Les réseaux sociaux y sont pour beaucoup : les photos de sommets et de lacs donnent envie de partir. Revers de la médaille, certains sites naturels sont saturés en été, et les secours constatent davantage d\'accidents liés à un équipement inadapté.', 'Quel problème le texte mentionne-t-il ?', 'Des randonneurs mal équipés ont davantage d\'accidents.', ['Les retraités ne randonnent plus.', 'Les réseaux sociaux interdisent les photos de montagne.', 'Les sentiers sont fermés en été.']],
    ['Transports gratuits', 'Le maire a annoncé la gratuité des transports en commun le week-end. Si la mesure a été saluée par les associations écologistes, l\'opposition municipale s\'interroge sur son financement : la perte de recettes, estimée à deux millions d\'euros par an, devra être compensée, peut-être par une hausse des impôts locaux.', 'Que craint l\'opposition municipale ?', 'Que la mesure entraîne une hausse des impôts locaux.', ['Que les bus soient trop pleins le week-end.', 'Que les associations écologistes s\'y opposent.', 'Que les transports deviennent payants en semaine.']],
    ['Lire sur écran', 'Contrairement à une idée reçue, lire sur écran n\'est pas forcément moins efficace que lire sur papier. Les études montrent cependant que, pour les textes longs et complexes, la compréhension est en moyenne meilleure sur papier. Les chercheurs l\'expliquent notamment par la tendance à lire plus vite, et donc plus superficiellement, sur écran.', 'Que montrent les études citées ?', 'Le papier favorise la compréhension des textes longs et complexes.', ['Lire sur écran est toujours moins efficace.', 'On lit plus lentement sur écran.', 'Le support n\'a aucune influence sur la compréhension.']],
    ['Lettre à la directrice', 'Madame la Directrice, je me permets de vous écrire au sujet de la suppression du cours de musique à la rentrée. Je comprends les contraintes budgétaires de l\'établissement, mais je regrette qu\'aucune consultation des parents n\'ait eu lieu. Je vous serais reconnaissant de bien vouloir organiser une réunion d\'information.', 'Que reproche l\'auteur de la lettre à la directrice ?', 'De ne pas avoir consulté les parents.', ['D\'avoir augmenté le budget de l\'école.', 'D\'avoir créé un cours de musique.', 'D\'avoir annulé une réunion d\'information.']],
    ['Le covoiturage', 'Le covoiturage domicile-travail reste marginal en France malgré les aides publiques. Les usagers évoquent surtout le manque de souplesse : il faut accorder ses horaires avec ceux d\'autres personnes, ce qui complique les journées imprévues. Pour certains spécialistes, la solution passe par des applications capables de proposer des trajets à la dernière minute.', 'Pourquoi le covoiturage domicile-travail reste-t-il peu utilisé ?', 'Il oblige à s\'adapter aux horaires des autres.', ['Il coûte plus cher que la voiture individuelle.', 'Les aides publiques ont été supprimées.', 'Les applications de covoiturage n\'existent pas.']],
    ['Les musées s\'ouvrent', 'On reproche souvent aux musées d\'être intimidants. Pour attirer de nouveaux publics, certains ouvrent en nocturne, organisent des concerts ou autorisent les visiteurs à photographier les œuvres. Ces initiatives ont fait augmenter la fréquentation, même si certains conservateurs craignent que la contemplation cède la place au divertissement.', 'Quelle crainte certains conservateurs expriment-ils ?', 'Que les visiteurs viennent se divertir plutôt que regarder les œuvres.', ['Que la fréquentation des musées diminue.', 'Que les concerts abîment les œuvres.', 'Que les musées ferment le soir.']],
    ['Une panne de messagerie', 'L\'entreprise a reconnu que la panne de son service de messagerie, qui a duré six heures, était due à une erreur humaine lors d\'une mise à jour. Elle promet de renforcer ses procédures de contrôle, mais exclut toute indemnisation des utilisateurs, au motif que le service est gratuit.', 'Pourquoi l\'entreprise refuse-t-elle d\'indemniser les utilisateurs ?', 'Parce que le service ne leur coûte rien.', ['Parce que la panne était due à une attaque.', 'Parce que la panne a été très courte.', 'Parce que les utilisateurs ont fait une erreur.']],
    ['Les jardins partagés', 'Les jardins partagés se multiplient dans les grandes villes. Au-delà de la production de légumes, souvent modeste, leurs membres mettent en avant le lien social : on y rencontre des voisins d\'âges et de milieux différents. C\'est d\'ailleurs cet aspect que les municipalités soulignent lorsqu\'elles financent ces projets.', 'Selon le texte, quel est le principal intérêt des jardins partagés ?', 'Ils créent des liens entre des habitants différents.', ['Ils produisent beaucoup de légumes.', 'Ils rapportent de l\'argent aux municipalités.', 'Ils remplacent les supermarchés de quartier.']],
    ['Le téléphone au collège', 'Faut-il interdire les téléphones portables au collège ? Pour les uns, l\'interdiction protège la concentration et limite le harcèlement. Pour les autres, elle prive les élèves d\'un outil pédagogique et repousse le problème hors de l\'école. Une troisième voie consiste à apprendre aux élèves à maîtriser leur usage plutôt qu\'à l\'interdire.', 'En quoi consiste la « troisième voie » ?', 'Apprendre aux élèves à mieux maîtriser leur téléphone.', ['Interdire le téléphone seulement en classe.', 'Autoriser le téléphone sans limite.', 'Laisser chaque famille décider.']],
    ['La boulangerie artisanale', 'La boulangerie artisanale résiste mieux qu\'on ne le pensait à la concurrence des supermarchés. Selon la fédération du secteur, les clients sont prêts à payer un peu plus cher pour un pain de qualité et pour un commerce de proximité où l\'on connaît le vendeur. Le principal défi reste le recrutement : le métier, aux horaires matinaux, attire peu de jeunes.', 'Quelle difficulté les boulangeries artisanales rencontrent-elles ?', 'Elles ont du mal à recruter des jeunes.', ['Leurs clients partent vers les supermarchés.', 'Leur pain est jugé trop cher.', 'Elles ne peuvent pas ouvrir le matin.']],
    ['Critique d\'un roman', 'L\'auteur de ce roman ne cherche pas à expliquer les choix de son héroïne : il les décrit, sans les juger. Certains lecteurs y verront de la froideur ; d\'autres apprécieront cette liberté laissée au lecteur, invité à se forger sa propre opinion.', 'Selon ce critique, que fait l\'auteur du roman ?', 'Il laisse le lecteur juger lui-même l\'héroïne.', ['Il condamne les choix de l\'héroïne.', 'Il justifie longuement chaque décision.', 'Il raconte sa propre vie.']],
    ['La bibliothèque jusqu\'à minuit', 'Après deux ans d\'expérimentation, la bibliothèque universitaire a décidé de rester ouverte jusqu\'à minuit pendant les périodes d\'examens. La direction souligne que la mesure répond à une forte demande des étudiants, mais précise qu\'elle ne sera pas étendue au reste de l\'année, faute de personnel.', 'Pourquoi l\'ouverture tardive ne concernera-t-elle pas toute l\'année ?', 'Il n\'y a pas assez de personnel.', ['Les étudiants ne l\'ont pas demandée.', 'L\'expérimentation a échoué.', 'La bibliothèque ferme en dehors des examens.']],
    ['Le vélo électrique', 'Si le vélo électrique a conquis les citadins, son prix reste un frein pour beaucoup de ménages. Plusieurs régions proposent donc une aide à l\'achat, réservée aux foyers modestes. Les associations d\'usagers jugent l\'initiative positive, tout en réclamant davantage de pistes cyclables sécurisées, sans lesquelles, disent-elles, l\'aide ne suffira pas.', 'Quelle est la position des associations d\'usagers ?', 'L\'aide est utile, mais il faut aussi des pistes cyclables sûres.', ['L\'aide est inutile et doit être supprimée.', 'Le vélo électrique est trop dangereux en ville.', 'Seuls les foyers aisés devraient recevoir l\'aide.']],
    ['Quitter les grandes villes', 'Le télétravail a modifié le marché immobilier : certains cadres ont quitté les grandes villes pour des villes moyennes, où les logements sont plus spacieux et moins chers. Ce mouvement reste toutefois limité, car la plupart des emplois exigent encore une présence régulière sur place.', 'Pourquoi ce départ vers les villes moyennes reste-t-il limité ?', 'La plupart des emplois demandent encore d\'être souvent présent sur place.', ['Les logements des villes moyennes sont trop chers.', 'Les cadres préfèrent les petits appartements.', 'Le télétravail a été interdit.']],
  ],
};

// Word order: the sentence, its meaning (shown so only one order is right),
// and the grammar point. The capital on the first word and the punctuation
// attached to the last one fix both ends.
const order = {
  A1: [
    ['Je n\'aime pas les épinards.', 'I don\'t like spinach.', 'négation ne… pas'],
    ['Mon frère a une voiture rouge.', 'My brother has a red car.', 'adjectif de couleur après le nom'],
    ['Nous habitons dans une petite maison.', 'We live in a small house.', 'adjectif avant le nom'],
    ['Il fait très froid aujourd\'hui.', 'It is very cold today.', 'la météo avec faire'],
    ['Ma mère travaille à la banque.', 'My mother works at the bank.', 'ordre sujet, verbe, complément'],
    ['Le chat dort sur le canapé.', 'The cat is sleeping on the sofa.', 'préposition de lieu'],
    ['Je vais au marché le samedi.', 'I go to the market on Saturdays.', 'habitude avec le + jour'],
    ['Elle ne parle pas italien.', 'She doesn\'t speak Italian.', 'négation ne… pas'],
    ['Il y a un grand parc près d\'ici.', 'There is a big park near here.', 'il y a'],
    ['Les enfants jouent dans le jardin.', 'The children are playing in the garden.', 'ordre sujet, verbe, complément'],
  ],
  A2: [
    ['Hier, nous sommes allés au musée.', 'Yesterday we went to the museum.', 'passé composé avec être'],
    ['Je ne l\'ai pas encore lu.', 'I haven\'t read it yet.', 'pronom et négation au passé composé'],
    ['Elle s\'est levée très tôt ce matin.', 'She got up very early this morning.', 'verbe pronominal au passé composé'],
    ['Il faisait beau quand nous sommes partis.', 'The weather was nice when we left.', 'imparfait et passé composé'],
    ['Nous allons lui téléphoner demain soir.', 'We are going to call him tomorrow evening.', 'futur proche et pronom'],
    ['Je te donnerai la réponse demain.', 'I will give you the answer tomorrow.', 'futur simple et pronom'],
    ['Ils ont acheté une nouvelle voiture.', 'They bought a new car.', 'adjectif avant le nom'],
    ['Il n\'y a plus de lait dans le frigo.', 'There is no more milk in the fridge.', 'négation ne… plus'],
    ['Mon appartement est plus grand que le tien.', 'My apartment is bigger than yours.', 'comparatif'],
    ['Je me suis couché tard hier soir.', 'I went to bed late last night.', 'verbe pronominal au passé composé'],
  ],
  B1: [
    ['Je ne pense pas qu\'il vienne ce soir.', 'I don\'t think he is coming tonight.', 'subjonctif après ne pas penser que'],
    ['C\'est le livre dont je t\'ai parlé.', 'It is the book I told you about.', 'pronom relatif dont'],
    ['Si j\'avais su, je serais venu plus tôt.', 'If I had known, I would have come earlier.', 'hypothèse au passé'],
    ['Elle me l\'a expliqué hier après-midi.', 'She explained it to me yesterday afternoon.', 'double pronom'],
    ['Nous avons décidé de partir plus tôt.', 'We decided to leave earlier.', 'verbe + de + infinitif'],
    ['Il faut que tu finisses ce dossier.', 'You have to finish this file.', 'subjonctif après il faut que'],
    ['Je n\'ai jamais vu un film aussi long.', 'I have never seen such a long film.', 'négation ne… jamais'],
    ['Les photos que j\'ai prises sont floues.', 'The photos I took are blurry.', 'accord du participe avec avoir'],
    ['Depuis qu\'il habite ici, il est plus heureux.', 'Since he has lived here, he has been happier.', 'depuis que'],
    ['Elle aurait dû nous prévenir avant.', 'She should have warned us beforehand.', 'conditionnel passé de devoir'],
  ],
  B2: [
    ['Bien qu\'il soit fatigué, il continue à travailler.', 'Although he is tired, he keeps working.', 'bien que + subjonctif'],
    ['C\'est en lisant qu\'on apprend le mieux.', 'It is by reading that you learn best.', 'mise en relief et gérondif'],
    ['Je doute qu\'elle ait reçu mon message.', 'I doubt that she received my message.', 'subjonctif passé'],
    ['Il est parti sans que nous le sachions.', 'He left without us knowing.', 'sans que + subjonctif'],
    ['Plus on attend, plus le problème s\'aggrave.', 'The longer we wait, the worse the problem gets.', 'plus… plus'],
    ['Il aurait fallu en parler plus tôt.', 'We should have talked about it earlier.', 'conditionnel passé de falloir'],
    ['Quoi qu\'il arrive, nous resterons solidaires.', 'Whatever happens, we will stand together.', 'quoi que + subjonctif'],
    ['Ce n\'est qu\'après la réunion que j\'ai compris.', 'It was only after the meeting that I understood.', 'ne… que et mise en relief'],
    ['Elle s\'est fait couper les cheveux.', 'She had her hair cut.', 'se faire + infinitif'],
    ['À condition que tu sois prêt, nous partirons demain.', 'Provided you are ready, we will leave tomorrow.', 'à condition que + subjonctif'],
  ],
};

// Cloze: one blank, one word. The cue in brackets names the word to change,
// so exactly one form fits.
const cloze = {
  A1: [
    ['Présent de boire', 'Le matin, je [bois] un café. (boire)'],
    ['Présent d\'habiter', 'Vous [habitez] à Marseille ? (habiter)'],
    ['Présent de finir', 'Elles [finissent] le travail à cinq heures. (finir)'],
    ['Pluriel irrégulier', 'Il y a trois [chevaux] dans le pré. (cheval)'],
    ['Présent de vouloir', 'Nous [voulons] un grand café, s\'il vous plaît. (vouloir)'],
  ],
  A2: [
    ['Participe passé de voir', 'La semaine dernière, nous avons [vu] un très bon film. (voir)'],
    ['Imparfait de lire', 'Quand j\'étais petit, je [lisais] beaucoup de bandes dessinées. (lire)'],
    ['Futur simple de venir', 'L\'année prochaine, elle [viendra] habiter à Paris. (venir)'],
    ['Accord de beau', 'Ce sont les plus [beaux] jours de l\'été. (beau)'],
    ['Présent d\'un verbe pronominal', 'Je me [lave] les mains avant de manger. (laver)'],
  ],
  B1: [
    ['Conditionnel présent de voyager', 'Si nous avions plus de temps, nous [voyagerions] davantage. (voyager)'],
    ['Subjonctif présent de venir', 'Je veux que vous [veniez] à la réunion. (venir)'],
    ['Participe passé employé comme adjectif', 'La maison [construite] en 1900 a été rénovée. (construire)'],
    ['Gérondif de pratiquer', 'C\'est en [pratiquant] qu\'on progresse. (pratiquer)'],
    ['Négation ne… rien', 'Je n\'ai [rien] compris à ce film. (négation : nothing)'],
  ],
  B2: [
    ['Subjonctif présent après bien que', 'Bien que la situation [soit] difficile, l\'équipe reste optimiste. (être)'],
    ['Participe passé de falloir', 'Il aurait [fallu] prévenir les clients. (falloir)'],
    ['Conditionnel passé : auxiliaire', 'Si nous étions partis plus tôt, nous [serions] arrivés à l\'heure. (être)'],
    ['Pronom relatif composé avec faire face à', 'Les difficultés [auxquelles] nous faisons face sont nombreuses. (relatif)'],
    ['Subjonctif présent de prendre', 'Il est indispensable que chacun [prenne] ses responsabilités. (prendre)'],
  ],
};

const gradeContentItem = (item, answer) => evaluate({ response_json: item.response, evaluation_json: item.evaluation }, answer);

function shuffle(tokens, seed) {
  const result = [...tokens];
  let state = seed >>> 0;
  for (let i = result.length - 1; i > 0; i--) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    const j = state % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  if (result.join(' ') === tokens.join(' ')) result.push(result.shift());
  return result;
}

const provenance = { kind: 'original', source_author: 'Franco', license_id: 'original',
  attribution_text: 'Original Franco questions written for this app; no exam questions or published texts copied.' };

function base(level, type, index, title, skill) {
  return {
    external_id: `fra-341-${level.toLowerCase()}-${type}-${String(index + 1).padStart(2, '0')}`,
    type, title,
    cefr: { level, method: 'model', confidence: 0.7,
      evidence: 'Editorial estimate from text length, vocabulary and grammar; confirmed or corrected in review.' },
    tags: ['both', `cefr-${level.toLowerCase()}`, skill, 'original-replacement-v1'],
  };
}

export function buildBatch() {
  const items = [];
  for (const level of LEVELS) {
    reading[level].forEach(([title, text, question, correct, wrong], i) => {
      // Spread the right answer over a, b, c and d.
      const position = i % CHOICE_IDS.length;
      const texts = [...wrong];
      texts.splice(position, 0, correct);
      items.push({ ...base(level, 'reading', i, title, 'reading'),
        prompt: question, context: text,
        instructions: 'Lisez le document, puis choisissez la bonne réponse.',
        response: { choices: texts.map((choice, k) => ({ id: CHOICE_IDS[k], text: choice })), answer: CHOICE_IDS[position] },
        evaluation: { mode: 'choice' },
        metadata: { teaching_point: 'Compréhension écrite', provenance } });
    });
    order[level].forEach(([sentence, meaning, topic], i) => {
      const tokens = sentence.split(' ');
      items.push({ ...base(level, 'word_order', i, topic, 'grammar'),
        prompt: `Remettez les mots dans l'ordre. Sens : « ${meaning} »`,
        instructions: 'Utilisez tous les mots une seule fois.',
        response: { tokens: shuffle(tokens, SEED + i + 100 * LEVELS.indexOf(level)), answer: sentence },
        evaluation: { mode: 'token_order' },
        metadata: { example: sentence, teaching_point: topic, shuffle_seed: SEED, provenance } });
    });
    cloze[level].forEach(([topic, marked], i) => {
      // "Sentence with [answer]. (cue)": the cue stays on the card, not in the example.
      const parts = marked.match(/^(.*\[([^\]]+)\].*?) \(([^)]+)\)$/u);
      assert.ok(parts, marked);
      const [, sentence, answer, cue] = parts;
      const context = `${sentence.replace(`[${answer}]`, '____')} (${cue})`;
      items.push({ ...base(level, 'cloze', i, topic, 'grammar'),
        context, prompt: `${topic}. Complétez avec un seul mot : ${context}`,
        response: { answer }, evaluation: { mode: 'normalized_text' },
        metadata: { example: sentence.replace(`[${answer}]`, answer), teaching_point: topic, provenance } });
    });
  }
  return { schema_version: 'content.v1', batch_id: batchId, idempotency_key: batchId,
    auto_publish: false, creator: 'claude',
    source: { id: 'franco-claude-replacements', name: 'Franco original reading, word-order and cloze questions',
      url: 'https://github.com/SnJTwoTales/franco/blob/main/scripts/generate-replacement-questions.mjs',
      license: 'Original Franco authored content',
      attribution: 'Original texts and questions written for Franco; no official examination material copied.' },
    items };
}

// The duplicate check's view of an item: what a learner sees and answers.
function question(item, id) {
  const answer = item.type === 'reading'
    ? item.response.choices.find(choice => choice.id === item.response.answer).text
    : item.response.answer;
  return { kind: 'new', id, prompt: item.type === 'reading' ? item.prompt : item.metadata.example,
    context: item.type === 'reading' ? item.context : '', answer, choices: item.response.choices };
}

export function validateReplacementBatch(batch, corpus = []) {
  assert.deepEqual(validateBatch(batch), { valid: true, errors: [] });
  assert.equal(batch.auto_publish, false);
  assert.equal(batch.creator, 'claude');
  assert.equal(batch.items.length, 120);
  assert.equal(new Set(batch.items.map(item => item.external_id)).size, 120);
  const counts = {};
  const positions = {};
  const texts = new Set();
  for (const item of batch.items) {
    const level = item.cefr.level;
    counts[`${level}/${item.type}`] = (counts[`${level}/${item.type}`] ?? 0) + 1;
    assert.equal(unanswerableReason(item), null, item.external_id);
    assert.deepEqual(item.tags.filter(tag => ['both', 'france', 'quebec'].includes(tag)), ['both']);
    if (item.type === 'reading') {
      const { choices, answer } = item.response;
      assert.equal(choices.length, 4, item.external_id);
      assert.equal(new Set(choices.map(choice => normalizeQuestionText(choice.text))).size, 4, `Repeated choice: ${item.external_id}`);
      assert.ok(gradeContentItem(item, answer), item.external_id);
      for (const other of choices.filter(choice => choice.id !== answer)) assert.ok(!gradeContentItem(item, other.id), `Wrong choice accepted: ${item.external_id}`);
      positions[`${level}/${answer}`] = (positions[`${level}/${answer}`] ?? 0) + 1;
      const text = normalizeQuestionText(item.context);
      assert.ok(!texts.has(text), `Duplicate text: ${item.external_id}`);
      texts.add(text);
    } else if (item.type === 'word_order') {
      const correct = item.response.answer.split(' ');
      assert.ok(/^\p{Lu}/u.test(correct[0]) && /[.!]$/u.test(correct.at(-1)), `Both ends must be fixed: ${item.external_id}`);
      assert.deepEqual([...item.response.tokens].sort(), [...correct].sort());
      assert.notDeepEqual(item.response.tokens, correct);
      assert.ok(gradeContentItem(item, correct), item.external_id);
      assert.ok(!gradeContentItem(item, item.response.tokens), `Shuffled answer accepted: ${item.external_id}`);
      const swapped = [...correct];
      [swapped[1], swapped[2]] = [swapped[2], swapped[1]];
      assert.ok(!gradeContentItem(item, swapped), `Wrong order accepted: ${item.external_id}`);
    } else {
      assert.equal(item.type, 'cloze');
      assert.equal(item.context.split('____').length, 2);
      assert.ok(!/\s/u.test(item.response.answer));
      assert.ok(gradeContentItem(item, item.response.answer), item.external_id);
      assert.ok(!gradeContentItem(item, ''), item.external_id);
      assert.ok(!gradeContentItem(item, 'incorrect'), item.external_id);
    }
  }
  for (const level of LEVELS) {
    assert.equal(counts[`${level}/reading`], 15);
    assert.equal(counts[`${level}/word_order`], 10);
    assert.equal(counts[`${level}/cloze`], 5);
    // No position holds the right answer more than four times in fifteen.
    for (const id of CHOICE_IDS) assert.ok((positions[`${level}/${id}`] ?? 0) >= 3 && positions[`${level}/${id}`] <= 4, `${level} answers lean on ${id}`);
  }
  // Fail closed: a duplicate inside the batch or of a live question stops the run.
  const mine = batch.items.map((item, index) => question(item, String(index)));
  const matches = [];
  mine.forEach((left, index) => {
    for (const right of [...mine.slice(index + 1), ...corpus]) {
      const match = compareQuestions(left, { kind: 'corpus', ...right });
      if (match) matches.push({ external_id: batch.items[index].external_id, match: right.id, ...match });
    }
  });
  assert.deepEqual(matches, [], `Duplicates; replace these rows: ${JSON.stringify(matches)}`);
  return { counts, corpus_questions: corpus.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let corpus = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--corpus') {
      assert.ok(args[i + 1] && existsSync(args[i + 1]), '--corpus needs an existing JSON snapshot');
      corpus = JSON.parse(readFileSync(args[++i], 'utf8'));
      assert.ok(Array.isArray(corpus), '--corpus must hold a JSON array');
    } else assert.equal(args[i], '--check', `Unsupported argument: ${args[i]}`);
  }
  const batch = buildBatch();
  const report = validateReplacementBatch(batch, corpus);
  if (!args.includes('--check')) {
    mkdirSync(new URL('../content/batches/', import.meta.url), { recursive: true });
    writeFileSync(output, `${JSON.stringify(batch, null, 2)}\n`);
  }
  console.log(JSON.stringify({ items: batch.items.length, ...report, check_only: args.includes('--check') }, null, 2));
}
