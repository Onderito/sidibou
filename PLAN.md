# Sidi Bou Connect — plan et carnet de tests

## État initial au 14 décembre 2026

Mac Apple Silicon, macOS 27.2.1, environ 41 Gio disponibles. Git initialisé sans commit, base Next.js dans apps/web, Node 20.19.0 et npm 10.8.2. JDK système 22.0.1. Android Studio en cours de téléchargement. Aucun SDK détecté aux chemins usuels et aucune commande adb, sdkmanager ou gradle dans le PATH au moment du contrôle.

## Préparer le premier APK

Contrôle après installation le 14 décembre 2026. Android Studio est installé dans `/Applications` et le SDK dans `~/Library/Android/sdk`. La plateforme `android-37.0` contient `android.jar`. Les Build Tools 36.0.0 sont présents et les commandes `aapt2 version` et `adb version` fonctionnent (Platform Tools 37.0.3). Le composant optionnel Command-line Tools est absent. La première compilation reste à tester lors de la création du projet.

1. Installer l'édition Mac Apple Silicon, lancer l'assistant Standard et relever le chemin du SDK dans SDK Manager. Vérifier la présence d'une plateforme SDK, des Build Tools et des Platform Tools. Utiliser le JDK fourni par Studio pour le premier projet. [Installation officielle](https://developer.android.com/studio/install)
2. Le propriétaire confirme que le SUNMI D3 PRO fonctionne sous Android 13 (API 33). Pour ce prototype destiné au seul terminal du restaurant, le réglage proposé est `minSdk = 33`. L'écran de diagnostic pourra relever la version du firmware lors du premier essai. Demander la référence exacte sur l'étiquette de l'imprimante et, si disponible, sa notice de programmation. Masquer numéros de série et identifiants réseau sur les photos. [SDK Android 13](https://developer.android.com/about/versions/13/setup-sdk)
3. Après validation, créer le projet Kotlin Sidi Bou Connect dans apps/android. Utiliser le wrapper Gradle du projet. Vérifier la compilation par `./gradlew assembleDebug`, puis l'installation de l'APK de test sur le SUNMI. [Compiler un APK](https://developer.android.com/build/building-cmdline)

## Prototype et simulation

### APK de diagnostic 0.1

Premier projet créé dans `apps/android`. Réglages du prototype : minSdk et targetSdk 33, compileSdk 37, Android Gradle Plugin 9.2.0 et wrapper Gradle 9.4.1. Depuis ce dossier, lancer `./gradlew :app:assembleDebug` avec le JDK d'Android Studio et le SDK local configuré. Le fichier produit est `app/build/outputs/apk/debug/app-debug.apk`. Compilation et vérification de signature v2 réussies sur Mac.

Essai local du 14 décembre 2026 sur émulateur ARM API 37 : installation et lancement réussis, rapport affichant zéro périphérique, bouton de partage activé après détection et sélecteur Android ouvert. Le test du SUNMI sous Android 13 reste à effectuer.

**Premier essai à Phuket.** Hors service, laisser la XP-Q80A branchée et allumée. Installer l'APK reçu en privé et ouvrir Sidi Bou Connect. Toucher « Détecter les périphériques USB », puis « Partager le diagnostic » et sélectionner la conversation privée. Si aucun périphérique n'apparaît, transmettre également ce résultat. Si aucune messagerie n'est disponible sur la caisse, photographier uniquement le diagnostic. Ce relevé utilise la liste des périphériques fournie par Android, sans ouvrir de connexion USB. Les autorisations USB et les essais papier décrits ci-dessous correspondent aux versions suivantes.

Prévoir un écran avec actions manuelles. Afficher la version Android, les périphériques détectés, VID/PID, interfaces et endpoints. Demander l'autorisation uniquement pour l'imprimante choisie. Tester l'ouverture, la prise d'interface sans forcer, puis la libération et la fermeture. Journaliser étape, durée, résultat et nombre d'octets. [Android USB Host](https://developer.android.com/develop/connectivity/usb/host)

Séparer la génération du ticket et son transport. Sur émulateur ARM du Mac, utiliser un transport simulé, prévisualiser le bitmap et simuler refus, déconnexion et envoi partiel. Préparer un ticket fictif avec identifiant, table, heure de Phuket, quantité, noms thaï et arabe et commentaire. Prévoir des largeurs réglables pour l'essai raster.

## Essai à Phuket, hors service

| Action du propriétaire | Observation à consigner |
| --- | --- |
| Imprimer un ticket test depuis GPOS | Impression de référence réussie avant de continuer |
| Ouvrir Connect, détecter, sélectionner et autoriser la XP-Q80A | VID/PID, interface et endpoint de sortie, résultat de l'ouverture |
| Envoyer un ticket texte fictif puis libérer la connexion | Nombre d'octets transférés et présence du ticket papier, relevés séparément |
| Envoyer le ticket bitmap si le test texte réussit | Photographier le ticket fictif, relever la largeur testée et les marges. Faire vérifier le sens et les ligatures arabes par le chef et les signes thaïs par un employé |
| Fermer Connect puis imprimer à nouveau depuis GPOS | Ticket GPOS réussi après libération |

Si l'interface est occupée, arrêter le test et revenir à GPOS. Si l'issue d'un transfert est incertaine, vérifier le papier avant de relancer. Exporter sur action manuelle un journal filtré et le transmettre en conversation privée. Consigner la date, les versions, les deux résultats GPOS et la validation des lecteurs ici. Étudier le LAN si le partage USB est impraticable, après accord du propriétaire.

## Après validation matérielle

1. **Chaîne de commande minimale.** Créer les migrations Supabase et tester une commande fictive, l'authentification du terminal, les droits RLS, la reprise après coupure et le risque de doublon après transfert USB. Tester redémarrage et restrictions d'arrière-plan sur le SUNMI.
2. **Menu et gestion.** Ajouter QR de table validé côté serveur, panier multilingue et confirmation après écriture. Ajouter ensuite gestion des plats, images WebP, tables, historique et suivi des impressions dans le dashboard.
3. **Pilote avant service.** Tester le mode dégradé et le retour à GPOS. Vérifier les métriques accessibles sur Free avant de configurer les alertes à 70, 85 et 95 %. Tester une sauvegarde quotidienne externe chiffrée, sa rétention de 30 jours et la restauration du schéma, des données et des objets Storage dans un environnement isolé.

Au 14 décembre 2026, Supabase indique pour Free 500 Mo de base par projet, 1 Go de Storage et 2 millions de messages Realtime. Vingt images de 100 Ko représentent environ 2 Mo stockés. Mesurer aussi le trafic de consultation et vérifier les quotas à nouveau lors du pilote. [Quotas officiels](https://supabase.com/docs/guides/platform/billing-on-supabase)

## Maquette du ticket cuisine — version 0.1

Le 14 décembre 2026, création de [l’aperçu bilingue](docs/ticket-cuisine-test.png) à partir de la carte et du reçu GPOS fournis. Exemple fictif : table 2, un sandwich merguez avec mayonnaise et deux briks tunisiens. Rendu visuel vérifié sur Mac. Demander à un lecteur de chaque langue d’identifier la table, les quantités et le plat auquel appartient la sauce. Faire valider les noms utilisés en cuisine avant intégration. Largeur et qualité sur papier à tester à Phuket.

## Commandes et tickets — première migration locale

Le 14 décembre 2026, migration 20261214000100 et scénario supabase/tests/kitchen_orders.sql exécutés sur PGlite avec rôles Supabase simulés. Le serveur soumet le jeton de table, un identifiant stable par tentative logique et les articles avec leurs quantités. La transaction conserve le prix et les deux libellés de chaque variante et crée une tâche en attente. Le test couvre la répétition de la même commande, le prix calculé, la conservation des libellés, le refus d'un article devenu indisponible et les droits d'exécution des clients. Aucun projet distant modifié. La mise en page de la maquette est validée par le propriétaire.

Prochain essai intégré sur un projet Free de développement : connecter une commande fictive puis un terminal authentifié à la file, afficher le ticket sur émulateur, tester la reprise et la gestion des transferts incertains. Avant toute ouverture publique, ajouter les limites d'usage et valider les droits sur l'instance hébergée. La validation papier et le contrôle de GPOS se feront hors service.

## Aperçu connecté 0.2

Le propriétaire confirme le passage des premières requêtes dans le projet de développement. APK 0.2 compilé. Dans SQL Editor exécuter la migration 20261214000200, puis dev/pair-preview.sql. Copier le code retourné directement dans l'écran Tickets cuisine de l'application avec l'URL du projet et sa clé publishable. Le code est conservé en mémoire pendant la session. Pour révoquer tous les terminaux de cet essai, exécuter `update kitchen.preview_terminals set enabled=false;`. Exécuter dev/demo-order.sql pour générer deux briks sur la table TEST-2. L'écran consulte les dix derniers tickets en attente toutes les trente secondes au premier plan. La lecture conserve leur état. Vérification SQL locale avec un code valide, invalide et révoqué. La connexion à l'instance hébergée et l'essai papier restent à vérifier.

## Pilote mobile et Android 0.3 — 15 décembre 2026

Le menu reprend la carte papier du restaurant, le bandeau illustré, les couleurs bleu nuit, or et rouge. La carte présente 31 références en français, anglais et arabe. Les libellés thaïs et arabes restent à relire en cuisine. Le panier conserve sa tentative dans la session du navigateur. Les notes sont transmises telles quelles. Contrôles locaux réussis sur Chrome à 390 px avec API simulée (quantités, échec réseau, réessai, numéro reçu, RTL), compilation Next et Android, lint et simulation PostgreSQL des droits, de la réservation et des doublons.

### Activer le pilote sur le projet de développement

1. Depuis SQL Editor, exécuter dans l'ordre les deux migrations du 15 décembre. La première ajoute la carte et les opérations réservées au serveur, la seconde gère la réservation des tickets. Contrôler les prix et les traductions avant un service réel.
2. Sur le Mac, dans apps/web/.env.local, compléter SUPABASE_URL avec l'URL https du projet sans barre finale et SUPABASE_SECRET_KEY avec une clé secrète du serveur. Garder la clé dans ce fichier ignoré par Git. Relancer Next si nécessaire. Pour le déploiement, ajouter ces variables dans Vercel côté serveur.
3. Exécuter supabase/dev/pilot-table.sql. Le lien retourné est privé et fonctionne sur le Mac. Pour un téléphone, remplacer l'origine locale par l'URL HTTPS déployée et conserver le paramètre table. Le lien contient un jeton de commande, à garder hors des captures et des journaux partagés.
4. Hors service, vérifier GPOS puis installer la version 0.3. Ouvrir Tickets cuisine, rechercher les imprimantes, contrôler le VID/PID et sélectionner uniquement la XP-Q80A. Autoriser l'accès. Essayer le texte puis le bitmap. Commencer à 384 points et vérifier la largeur réelle, les deux écritures et le retour à GPOS. Si l'interface standard est absente, transmettre le diagnostic USB. Suspendre les essais en cas de conflit.
5. Contrôler les tâches dans SQL Editor avec `select order_id,state from kitchen.print_jobs order by order_id desc limit 20;`. Une ancienne démo en attente doit être examinée avant activation. Après validation matérielle et avec une file vide, exécuter supabase/dev/enable-pilot-printer.sql une seule fois. Saisir le nouveau code dans l'application avec l'URL et la clé publique. Le code de lecture précédent reste limité à l'aperçu.
6. Activer le mode automatique sur le terminal autorisé et garder l'écran ouvert. Envoyer une commande fictive depuis la table pilote. Vérifier son numéro, le papier et la reprise de GPOS. Le mode automatique s'arrête en quittant l'écran. Un transfert terminé reste une information USB. En cas de tâche sending bloquée ou needs_review, arrêter l'application, contrôler les tickets physiques et traiter manuellement la commande concernée avant toute remise en file.
7. Avant production, prévoir la reprise après redémarrage, la gestion des incidents et des réimpressions, le dashboard, la génération des QR, les options, les photos, le suivi et les sauvegardes. Vérifier la connexion hébergée et le matériel. L'application de test utilise uniquement les interfaces USB de classe imprimante.

### 15 décembre 2026 — Test mobile par QR, pilote 0.3

Commande fictive n° 2 reçue à 14 h 28 (Asia/Bangkok) pour TEST-MOBILE-1. Lecture Supabase confirmée pour 2 briks tunisiens et 1 sandwich merguez, total 750 ฿. Les deux plats ont un libellé thaï et arabe. La note libre reste en français. Ticket en attente (pending), à inclure dans la revue de la file avant activation. Aucun essai USB ou papier durant cette étape.

### 15 décembre 2026 — Sidi Bou Manager 0.1, local

Route /manager, Next.js 16.5.1. Une fiche par date de Phuket. Recettes GPOS saisies à la main, clients facultatifs, achats, salaires, charges, autres dépenses. Montants en satangs. Ne jamais ajouter les QR aux recettes GPOS déjà saisies. Solde de caisse simplifié hors calcul de bénéfice comptable.

Migration 20261215000300_manager testée dans PGlite 0.6.3 avec auth.uid simulé. Accès anonyme et compte sans autorisation refusés. Relecture de 10 000 ฿ moins 2 000 ฿ réussie, correction acceptée, doublon, révision périmée et valeur négative refusés. ESLint et TypeScript réussis. Port local de Turbopack refusé, compilation réussie avec npm run build -- --webpack.

À valider avant activation sur Supabase : appliquer la migration, renseigner SUPABASE_PUBLISHABLE_KEY dans apps/web/.env.local, créer le compte privé et autoriser uniquement son UUID vérifié dans management.managers. Tester sur HTTPS avec données fictives, rechargement, correction, déconnexion et refus d’un deuxième compte. Session limitée à une heure au maximum. Aucun changement de GPOS ou de la base distante lors de la préparation.

15 décembre 2026 — Exécution de la migration Manager signalée par le propriétaire, à confirmer lors du test de connexion. Emplacement de la clé publique préparé dans le fichier local ignoré par Git.

Manager 0.1 — Clé publique acceptée (Auth 200, e-mail activé). Lecture anonyme de manager_day refusée (401, 42501). Ancienne adresse Wi-Fi sur 3003 en 404 pour /manager. Version compilée lancée en boucle locale sur 3010, /manager répond 200 avec connexion sans recettes. Compte autorisé et essais authentifiés encore à valider.

Manager 0.1 — Un compte confirmé détecté dans Supabase Auth. Visiteur refusé (401, 42501), formulaire local disponible. Script supabase/dev/authorize-manager.sql préparé pour le seul UID vérifié par le propriétaire. Attribution et test connecté à confirmer.

Manager 0.1 — Capture du 15/12/2026 : connexion et lecture autorisée de la journée vide confirmées. Test isolé PGlite rejoué (10 000 ฿, 2 000 ฿ de dépenses, 50 clients, 8 000 ฿ de solde). Aucune écriture distante. Enregistrement depuis le formulaire connecté et relecture sur Supabase à valider.

### Sidi Bou Manager 0.2 — 15 décembre 2026

Next.js 16.5.1, Lucide React 1.92.0. Aperçu local sur le port 3010, /manager?demo=1 pour les données fictives. Six rubriques, date de Phuket, objectifs et solde en THB, périodes glissantes et mois jusqu'au jour sélectionné, export CSV, références de facture sans photo. Les lignes détaillées s'ajoutent aux montants non détaillés. GPOS reste manuel. Suivi QR en lecture seule avec actualisation à 30 s sur l'onglet du jour visible. Un transfert USB terminé ne garantit pas la sortie papier.

Tests réussis : TypeScript, ESLint, build Webpack. PGlite 0.6.3, migrations et supabase/tests/dashboard.sql, accès refusé hors gestion, prévention du doublon, ancien prix refusé, nouveau prix accepté, aucune addition QR aux ventes. Démo inspectée sur ordinateur et mobile, six rubriques à 375 px, période mensuelle de 15 jours, ajout fictif de 100 ฿ donnant 18 873 ฿ au lieu de 18 973 ฿. Aucune saisie dans la base distante.

Activation en attente du propriétaire : appliquer 20261215000400_dashboard.sql une seule fois après mise à jour du site. La migration réserve manager_day au nouveau mécanisme de saisie. Les anciennes versions de Manager doivent être rechargées. Vérifier la connexion, la présence du ticket test, la relecture d'une journée, les droits et les prix sur la nouvelle version hébergée avant service. Pas de modification en ligne, de test matériel ni de déploiement à ce stade.

### Sidi Bou Manager 0.3 — activation du dashboard et des photos
Migration 20261215000400_dashboard.sql appliquée sur Supabase après accord du propriétaire. Contrôle SQL après validation de la transaction : 1 gestionnaire, 0 journée enregistrée, 31 articles, ticket de test 2 toujours pending. Exécution du dashboard refusée à anon. Stockage sidi-bou-receipts privé avec RLS active, deux politiques dédiées, JPEG limités à 524 288 octets. L’application réduit les photos avant envoi. Un fichier envoyé avant un échec de sauvegarde ou dissocié par une correction peut rester dans le stockage privé. Prévoir une revue des fichiers non liés avant mise en production.
Tests locaux réussis avec PGlite et schéma Storage simulé : accès gestionnaire, refus tiers, référence absente refusée, tarifs et non-double comptage. ESLint, TypeScript, compilation Webpack réussis. Application locale relancée sur 3010. À valider avec la session du propriétaire : affichage du ticket et premier enregistrement avec relecture d’une photo réelle. Aucun envoi de justificatif en production pendant la migration.

Validation après activation 0.3 : dashboard local connecté, ticket 2 visible à 750 ฿ avec lignes thaïes et arabes et note originale en français. Champ photo présent. API anonyme refusée (401 / 42501), route photo hors session refusée (404, private, no-store). Aucun enregistrement de recette ou de pièce en ligne.

### Sidi Bou 0.4 — choix par plat et QR, 15 décembre 2026

Migration 20261215000500_options_tables appliquée avec accord après essais locaux. Contrôle distant : 5 sauces, 12 plats avec sauces et extras, TEST-MOBILE-1 active, accès visiteur aux tables refusé, fonction de commande réservée au serveur, ticket 2 toujours pending. Aucune commande en ligne ajoutée. Politique pilote à confirmer en cuisine : 1 sauce offerte facultative (limite absente de la carte papier), Kiri +50 ฿ et viande +100 ฿ par unité. Choix sans piment, sans oignon et sauce à part selon le plat. Libellés thaïs et arabes stockés à faire relire. Note libre inchangée. Aucun test papier.

Tests PGlite dashboard et options_tables réussis : calcul de 1 350 ฿, deux variantes, refus des choix incompatibles, des prix périmés et des suppléments non permis, nouvelle tentative idempotente et cycle QR. Menu navigateur : 350 + 500 = 850 ฿, lignes distinctes. Démo Manager : QR généré, actions PNG et impression visibles. TypeScript, ESLint et compilation Webpack réussis.
Manager sur 127.0.0.1:3010, Paramètres > Gérer les tables. Les QR créés sur localhost sont réservés au Mac. Générer les QR définitifs depuis la future adresse HTTPS. L'ancien pilote utilise le relais temporaire node apps/web/scripts/menu-preview.mjs 192.168.1.101 3003 sur le même Wi-Fi. Test de lecture par cette adresse : table active, 31 articles, JS/CSS et image accessibles, Manager et photos refusés. À vérifier : gestion connectée des tables, scan sur téléphone et ticket personnalisé sur matériel hors service.

### Vérification du premier déploiement Vercel — 916a52f

Production sur https://sidibou-flame.vercel.app. Menu et formulaire de connexion Manager accessibles en HTTPS. Les trois variables Supabase sont présentes en production. Lecture POST /api/order avec action table pour TEST-MOBILE-1 réussie (200, 31 articles et 31 prix conformes). Code pilote HTTPS généré hors Git et décodé avec Vision, domaine et jeton vérifiés. Aucune commande créée. Restent à valider sur téléphone le scan hors Wi-Fi, la saisie connectée sur le site hébergé et les essais Android hors service avant diffusion en salle.

### Sidi Bou Connect 0.4 — pilote Android
Le propriétaire confirme la reconnaissance de TEST-MOBILE-1 sur réseau mobile 4G/5G. Création des autres tables reportée. Ce contrôle valide l’accès au menu, pas l’impression.
Android 13 (API 33), APK debug versionCode 4, signature v2 vérifiée via apksigner, copie locale ignorée par Git dans .pilot. Tests Kotlin PrintCycleTest sur JVM réussis : coupure avant envoi, reprise, USB partiel, accusé perdu, échec de stockage. La reprise réseau se fait après 10 secondes uniquement en mode automatique sur écran ouvert. Réservation déjà bloquée côté serveur ou transfert incertain : suspension, contrôle humain du papier et de la file. Le marqueur local contient uniquement le numéro. Lever l’alerte locale ne modifie pas la file. Pas de relance au redémarrage ni d’autorisation de terminal créée.
Prochaine validation hors service sur SUNMI : établir une référence GPOS, vérifier le périphérique détecté, essai texte puis bitmap fictif à 384 points, vérifier le papier et GPOS après chaque essai. Ne pas activer l’automatisation avant validation matérielle et revue des anciennes tâches.

### Sidi Bou Connect 0.5 — 15 décembre 2026

APK Android 13 versionCode 5, signature debug v2 vérifiée. Le paquet local .pilot/Sidi-Bou-Connect-0.5-test.apk et .env.local sont ignorés par Git. Inspection de l’APK effectuée, URL et clé publique présentes, clé secrète Supabase absente. La caisse dérive son identifiant privé via Android Keystore et affiche une empreinte de 16 caractères. Manager autorise cette empreinte pendant dix minutes. Le terminal jumelé conserve un accès en lecture seule jusqu'au retrait.

Migration 20261215000600 appliquée sur Supabase après accord. Tests locaux PGlite réussis pour dashboard, options_tables et pairing, y compris expiration, révocation, nouvelle autorisation et refus d’impression. Quatre contrôles SQL en ligne réussis (RLS, gestion inaccessible au rôle anon, fonction de jumelage accessible, jeton invalide refusé). Aucune caisse associée et aucune commande passée. ESLint, TypeScript et build Next 16.5.1 webpack réussis. Serveur local Manager relancé sur 3010. Publication Vercel et distribution de l’APK en attente.

À vérifier hors service sur SUNMI avec le propriétaire. Contrôler GPOS avant et après chaque essai fictif, arrêter en cas de doute sur la sortie papier. Pour la lecture, ouvrir Tests papier et jumelage, afficher le code, le valider dans Manager → Paramètres → Caisse Android puis toucher Vérifier la connexion. Confirmer la lecture après réouverture et le refus après retrait. Le jumelage ne donne aucun droit de transfert automatique.

### Installation par navigateur — pilote 0.5
Le propriétaire confirme la présence du navigateur SUNMI et autorise le stockage privé de l’APK de test et la publication du site. Objet privé Supabase sidi-bou-pilot vérifié, 2 542 050 octets. Les accès direct public et anonyme ont échoué. Empreinte SHA-256 de référence dans apps/web/app/install/release.json. APK, .env.local et clés de signature exclus de Git.

Manager → Paramètres → Caisse Android émet un code de téléchargement à 12 chiffres, renouvelé chaque minute et réutilisable jusqu’à l’heure indiquée à Phuket (9 à 10 minutes). /install accepte le code par POST puis délivre un cookie HTTP uniquement de deux minutes pour le GET. Le serveur vérifie la taille et l’empreinte avant livraison. Le code de jumelage de 16 caractères est distinct. Aucun droit de lecture des commandes n’est conféré par le téléchargement.

Tests locaux réussis sur Next 16.5.1 (ESLint, build webpack et TypeScript), refus sans code et avec code incorrect, expiration du code et du cookie, refus du cookie altéré et intégrité du téléchargement. Contrôle HTTPS à refaire après déploiement. Essai sur SUNMI hors service restant, arrêter si le fournisseur bloque l’installation. Version debug de test uniquement, aucun essai papier réalisé à distance.

Déploiement 307bfea sur main vérifié en HTTPS. /manager et /install répondent 200. Sans cookie ou avec un code erroné, refus du téléchargement. Avec un code temporaire calculé localement, téléchargement complet et SHA-256 conforme à la version 0.5. Le bouton Manager en session authentifiée et la caisse physique restent à valider.

### Sidi Bou Connect 0.6 — 22 décembre 2026
Retour de Phuket sur l’application installée : imprimante branchée, aucun effet visible en touchant le test papier. Cause matérielle non établie. Dans le code 0.5, « Autoriser l’imprimante » restait muet sans imprimante sélectionnée et le message du test s’affichait sous les boutons.

Nouvel écran d’accueil avec un seul bouton « Imprimer un test » : détection automatique, demande d’autorisation USB, envoi, puis question « Le ticket est sorti ? ». Messages distincts si aucun appareil, appareil non reconnu, autorisation refusée, ouverture impossible, interface occupée ou transfert interrompu. Prise d’interface toujours sans forcer, aucune relance automatique. Diagnostic complété par le résultat du dernier test. Jumelage et anciens essais déplacés dans « Jumelage et réglages avancés ». L’impression automatique des commandes reste inactive sur une caisse jumelée.

Compilation, lint Android et PrintCycleTest réussis. Sur émulateur API 37 sans USB : ouverture, message d’absence d’imprimante, diagnostic, écran avancé et mise à jour depuis la 0.5 vérifiés. Autorisation USB, envoi et sortie papier non testables sur émulateur. Test d’acceptation hors service : ticket GPOS, « Imprimer un test », constat du papier, puis nouveau ticket GPOS. APK 0.6 déposé dans le stockage privé après accord du propriétaire (accès public et anonyme refusés), publication du site par main.

Résultat du 22 décembre 2026, rapporté par le propriétaire : 0.6 installée sur la caisse à Phuket, ticket texte « SIDI BOU TEST » sorti sur papier. Partage USB validé pour un envoi texte. Restent à confirmer l'impression GPOS après ce test, puis le ticket bitmap thaï / arabe à 384 points (lisibilité, sens de lecture, marges).

Résultat complémentaire du 22 décembre 2026, rapporté par le propriétaire : ticket thaï / arabe sorti et validé, reçu GPOS imprimé ensuite. GPOS et Sidi Bou Connect tournent sur la même machine.

### Sidi Bou Connect 0.7 — impression automatique, préparée localement
Service Android au premier plan pour imprimer pendant que GPOS reste affiché. Reprise au redémarrage et après mise à jour. L’autorisation USB peut être à redonner après un redémarrage ou un débranchement (alerte sonore, puis OK dans l’application). Aucune association USB par défaut n’est déclarée, afin de ne pas prendre la place de GPOS.

Migration 20261222000100 : une seule caisse autorisée à imprimer, activation séparée du jumelage dans Manager, réservation et accusé rejouables sans doublon, états « imprimée » (papier constaté) et « écartée ». Ticket douteux : question sur la caisse ou boutons dans Manager, jamais de réimpression sans réponse humaine. Imprimante occupée avant le premier octet : nouvel essai automatique, rien n’ayant été envoyé.

Mises à jour suivantes sans code : une caisse jumelée télécharge la version publiée depuis /install/update avec son identifiant, puis Android demande confirmation. L’ancien mode automatique manuel et la saisie de clés sont retirés de l’application.

Tests : cinq scénarios SQL sur PGlite, PrintLoopTest (ordre, réponse perdue, accusé perdu, imprimante occupée, transfert partiel, arrêt brutal, stockage plein), compilation et lint Android, TypeScript et ESLint. Sur émulateur : code de jumelage, reprise en arrière-plan après mise à jour, question sur un ticket douteux, refus d’une caisse inconnue par le serveur. Non testés : impression réelle par le service, cohabitation avec GPOS au même instant, redémarrage du SUNMI, mise à jour depuis l’application, écrans Manager en session connectée.

Mise en service après accord : migration dans SQL Editor, dépôt de l’APK, publication, installation 0.7 avec un dernier code, jumelage, activation. Test d’acceptation hors service : trois commandes fictives sur la table de test pendant que GPOS est affiché, trois tickets sans doublon, un reçu GPOS imprimé entre deux commandes, puis redémarrage de la caisse et une quatrième commande.

### Manager en français et thaï, connexion conservée — 22 décembre 2026
Le propriétaire indique que le restaurant ne veut plus utiliser GPOS. Point ouvert avant l’arrêt de GPOS : Sidi Bou ne gère ni encaissement, ni addition ou reçu client, ni prise de commande dédiée au personnel. Périmètre du remplacement et obligations locales sur les reçus à valider avec le propriétaire.

Manager : choix français / thaï par drapeaux, mémorisé par appareil, noms de plats thaïs repris de la migration du menu. Traductions à faire relire à Phuket. Connexion renouvelée automatiquement (cookie HTTP uniquement, 400 jours prolongés à chaque renouvellement). Déconnexion volontaire, effacement des cookies ou révocation Supabase demandent à nouveau les identifiants. Tout utilisateur de l’appareil accède donc aux recettes.

Connect 0.7 : bouton vers Manager, reprise de l’impression à l’ouverture si Android a arrêté le service, textes sans GPOS. Tests : renouvellement, panne, révocation et langue sur faux serveur local, six rubriques thaïes à 375 px sans débordement, reprise du service sur émulateur. Connexion réelle de plus d’une heure à vérifier en production.

Mise en ligne du 22 décembre 2026, après accord du propriétaire : migration 20261222000100 exécutée par lui dans SQL Editor, présence de manager_queue et refus anonyme vérifiés en ligne. APK 0.7 déposé en privé, site publié par main. Aucune caisse autorisée à imprimer à ce stade. Essais sur la caisse prévus le lendemain hors service, GPOS conservé en secours. Encaissement et reçu client à construire ; TVA, moyens de paiement, prix du sandwich poulet (280 ฿ sur GPOS, 300 ฿ dans Sidi Bou) et Ice Tea à confirmer.

## Caisse et encaissement (0.8, préparée le 22 décembre 2026, non publiée)

Objectif : remplacer GPOS pour la commande au comptoir, l'addition, le paiement et le reçu. L'icône « Sidi Bou » ouvre directement la caisse, sans compte ni mot de passe : la clé de la caisse jumelée et activée dans Manager suffit. Migration 20261222000200 à exécuter dans SQL Editor avant la publication. Elle écarte les commandes d'essai existantes des additions, sans les supprimer.

- Règles côté base : prix vérifiés, une seule addition payée par commande, répétition réseau sans doublon, annulation avec raison conservée, une seule caisse active. Les paiements s'ajoutent aux recettes du jour ; la saisie manuelle ne contient plus que le reste.
- Vérifié en local : 6 fichiers de tests SQL, commande de 1 510 ฿ payée 2 000 ฿ avec deux réponses réseau perdues (une commande, un paiement, 490 ฿ rendus), annulations, recettes dans Manager, français et thaï. Sur émulateur : ouverture de la caisse, démarrage sans Internet puis reprise, image du reçu sur 384 points, message sans imprimante.
- Non vérifié : reçu sur papier, essai sur le SUNMI, mise à jour intégrée, traductions thaïes par un locuteur.
- Limites : Internet obligatoire, carte et PromptPay seulement notés, pas de remise, pas de partage d'une même commande, pas d'ouverture du tiroir-caisse, pas de TVA ni de facture fiscale. TVA à confirmer avec le comptable avant l'arrêt de GPOS.
- Acceptation : hors service, installer la 0.8, refaire une commande réelle, comparer le total avec GPOS, imprimer addition et reçu, annuler un paiement, vérifier Manager, redémarrer la caisse.

Ajout avant publication : bouton Gestion dans la caisse, qui ouvre Manager dans l'application avec son propre compte (connexion gardée), et bouton de retour. L'icône ouvre la caisse dès que le terminal est jumelé. Vérifié sur émulateur : aller-retour, touche Retour, session conservée après arrêt forcé. Non vérifié : ajout d'une photo de facture depuis l'application.

Mise en ligne de la 0.8 le 22 décembre 2026, après accord du propriétaire : migration 20261222000200 exécutée par lui dans SQL Editor, présence de cashier et refus d'une caisse inconnue vérifiés en ligne. APK 0.8 déposé en privé, site publié par main. La 0.7 n'a pas été installée. Essais sur la caisse prévus le lendemain hors service, GPOS conservé en secours.

### Préparation Google Play, version 0.9 (25 décembre 2026)

Décision du propriétaire : distribuer l’application par Google Play, en test interne limité aux adresses choisies. Compte Play Console, paiement et vérification d’identité faits par le propriétaire.

Changements : cible Android 16 (API 36), service d’impression déclaré « connectedDevice », mise à jour interne et permission d’installation retirées (Google Play s’en charge), page publique /confidentialite. Clé d’envoi dédiée, conservée hors Git sur le Mac du propriétaire (apps/android/upload.jks et keystore.properties), à sauvegarder. Fichiers à envoyer dans .pilot/play.

Vérifié sur émulateur Android 17 sans USB : ouverture, réglages et retour (10 essais sur 10 une fois l’application ouverte ; 2 touchers perdus sur 10 pendant le démarrage sur un émulateur surchargé, cause non confirmée), service au premier plan, lint sans erreur, fichier signé. Après redémarrage, le service d’impression repart sans ouvrir l’application. Non testés : caisse réelle, imprimante, installation depuis Google Play.

Google signe l’application avec une autre clé que la 0.8 : désinstaller toute ancienne version avant l’installation, puis jumeler à nouveau. Test d’acceptation hors service : ticket test, jumelage, trois commandes fictives sans doublon, reçu, redémarrage et quatrième commande, puis ticket GPOS.

### Demandes notées le 25 décembre 2026, à faire après la mise en place de Google Play

Développées le même jour, voir la version 0.10 ci-dessous.

1. Ticket cuisine en français, thaï et arabe (aujourd’hui : thaï et arabe).
2. Après chaque scan de QR code, proposer d’abord la langue : français, arabe, thaï. À confirmer : garder aussi l’anglais, déjà présent dans le menu.
3. Bouton de fin de journée qui donne le total du jour. À confirmer : affichage seul ou ticket imprimé.
4. Ventes par plat sur le mois, du plus vendu au moins vendu (exemple : 50 couscous).

### Version 0.10 et installation simplifiée (25 décembre 2026)

- /install : téléchargement sans code, à la demande du propriétaire. L’application ne donne accès à rien tant que le code de la caisse n’est pas accepté dans Manager. Contrôle SHA-256 conservé.
- Manager : un seul bouton accepte le code, attend la caisse, remplace l’ancienne après confirmation et active la nouvelle.
- Ticket cuisine en français, thaï et arabe. Un nom français absent n’empêche pas la commande.
- Menu client : choix de la langue à chaque scan (français, arabe, thaï, anglais conservé). Textes thaïs à faire relire.
- Caisse : « Total de la journée » par mode de paiement, additions non payées, plats vendus, impression. Le jour change à minuit, heure de Phuket.
- Manager → Statistiques : plats les plus vendus du mois, commandes payées dans Sidi Bou uniquement.
- Deux variantes Android : « direct » (site du restaurant, clé des versions déjà installées, mise à jour intégrée) et « release » (Google Play, sans mise à jour intégrée). Passer de l’une à l’autre demande une désinstallation et un nouveau jumelage.

Script SQL 20261225000100_french_ticket_sales.sql appliqué par le propriétaire le 25 décembre 2026 (« Success »). Vérifié en ligne : manager_sales existe et reste refusée sans connexion. Ticket en français non encore vu sur papier.

Vérifié : sept fichiers de tests SQL sur base locale, TypeScript, ESLint, build Next.js, lint Android sans erreur. Base locale : ticket et total du jour rendus en image à 384 points, choix de langue, ventes du mois, activation en un bouton avec remplacement d’une caisse active. Émulateur : installation de la 0.10 par-dessus la 0.8. Non testés : caisse réelle, papier, installation par le lien sur la SUNMI, mise à jour intégrée.
