# Sidi Bou

Avancer par étapes validées avec le propriétaire. Avant chaque étape critique, expliquer l'objectif, les risques et le test d'acceptation. Consigner les résultats et les versions dans PLAN.md.

- Priorité au prototype Android natif Kotlin sur SUNMI D3 PRO. Les essais utilisent des tickets fictifs et fonctionnent hors ligne.
- Effectuer les essais physiques hors service. Préserver la configuration de GPOS et vérifier son impression après chaque essai. Traiter le partage USB, les commandes raster et la largeur utile comme des hypothèses à tester.
- Guider le propriétaire pour la saisie locale des secrets. Exclure les fichiers d'environnement et clés de signature de Git. Réserver les secrets administratifs au serveur. Limiter les journaux aux informations techniques nécessaires.
- Pour la commande, valider la table et calculer les prix côté serveur. Enregistrer commande et tâche d'impression dans une transaction idempotente. Confirmer au client après validation de la transaction.
- Distinguer commande reçue, transfert USB terminé et sortie papier constatée. En cas de transfert incertain, demander une vérification humaine avant toute réimpression.
- Tickets en thaï et arabe littéraire avec heure Asia/Bangkok. Faire valider les traductions en cuisine et les stocker. Menu anglais, français et arabe avec RTL.
- Versionner les migrations, appliquer les politiques RLS et séparer les accès du terminal et du dashboard. Vérifier quotas, coûts et restauration avant production. Faire approuver toute dépense supplémentaire.
