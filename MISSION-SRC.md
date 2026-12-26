# SRC — Suivi de la consolidation

Historique des travaux publiés dans la [PR nº 2](https://github.com/tommcol/Gestion-tournois-src/pull/2). La référence et la branche de sauvegarde ont été contrôlées à `d8ca1eb`. Aucun tournoi réel n’a été utilisé pour les essais.

| Chantier | Réalisation et vérification | Reste à faire |
|---|---|---|
| 01 · Calendrier | Trois commits initiaux examinés. La génération compare les variantes et propose un choix explicite du moteur historique. Six tailles testées, en comptant aussi l’attente moyenne entre deux matchs. Références `2f1a30a`, `141f653`, `6eca1be`, `f5a75b4`. | L’interface affiche le calcul jusqu’à la réponse du serveur et bloque un deuxième lancement. Vérifié dans Chromium avec huit équipes et douze matchs. Référence `5870830`. Reste le calcul hors du fil principal en mode sans serveur, les scénarios montrant un gain et audit complet des contraintes sur des profils hétérogènes. Le retour historique concerne la planification avec l’affectation des officiels en vigueur. |
| 02 · Poules | Répartition, aperçu et identifiants de poules. Les quatre exemples du cahier des charges sont testés. Référence `7cabfc5`. | Répétition manuelle du parcours poules vers finales. |
| 03 · Suisse | Degré exact, sans revanche ni auto-rencontre, refus des configurations impossibles et options compatibles. Test exhaustif de 2 à 35 équipes. Génération bloquée après le lancement. | Essai manuel des feuilles de route. |
| 04 · Officiels | Groupement préalable des sessions et réduction des recherches de candidats répétées. Réaffectation au sein de chaque session quand une mission reste vacante. Le test de pénurie passe de un à deux terrains arbitrés, avec les quotas respectés. Références `18a9b54`, `64b80bf`. | Dans les scénarios SRC avec seulement cinq officiels, tous atteignent le plafond d’affectation autorisé et les postes restant à couvrir correspondent aux quotas. Référence `0afb4a6`. |
| 05 · Régie | Console rétractable dans le calendrier, résultats manquants, prochaine session, accès TV, scores validés dans le bandeau. Référence `d2467f7`. | Intégration complète des commandes, état de sauvegarde, prolongations et expérience commune aux finales. |
| 06 · Speaker | Suggestions locales avant le tournoi, en poules et en finales. Les annonces de finales utilisent les équipes et terrains confirmés et le vainqueur enregistré. Annonce personnalisée, priorités et acquittement. Références `d2467f7`, `2c2411e`. | Une annonce de clôture est proposée dans la vue globale après validation de tous les matchs des finales. Référence `e2670e6`. Reste à conserver les acquittements après fermeture. |
| 07 · TV | Canevas fixe 1920 × 1080 existant. Les prochains matchs affichent les officiels extérieurs et le libellé staff/volontaire par rôle. Références `de76868`, `5fd8091`. | Essai sur écran réel, validation visuelle des noms longs, des transitions et du contrôle TV. |
| 08 · Sauvegardes | Archives du serveur local écrites atomiquement et sans limite de cinq. Copie avant lancement, transition de phase et réinitialisation via les commandes administrateur. L’intégration vérifie sept archives relisibles, dont la première. Le menu Export / Import propose un aperçu JSON et une confirmation. Il lance une copie de sécurité et le serveur local archive l’état précédent. Références `0d7fbc4`, `7cedc24`, `3e6952d`. | Un test serveur valide la liste, la lecture, la restauration, la sauvegarde de sécurité et la réinitialisation du chrono. Références `6024f5a`, `42a3632`. Parcours Chromium vérifié depuis la sélection de l’archive jusqu’à la confirmation et la persistance. Référence `5870830`. Reste l’état général d’écriture dans la régie et la répétition après coupure. |
| 09 · Heure de fin | Fin des poules estimée depuis le chrono commun, la pause en cours et les sessions restantes. Les finales affichent aussi leur estimation à partir des sessions restantes et du chrono commun. Elle est masquée si une rencontre reste à programmer ou part en prolongation. Le simulateur de configuration est préservé. Références `d2467f7`, `af4a6dd`. L’heure initiale et l’écart sont affichés pour les poules sur les tournois démarrés avec cette version. Référence `e2670e6`. | Heure initiale et écart pour les finales. |
| 10 · Performances | Index des équipes dans le calendrier, mesures du calendrier et des officiels. Les tests réseau existants couvrent les échanges incrémentaux. | Mesures mémoire, interface, temps de démarrage et Windows portable. |
| 11 · Bilan | Bilan consultable après les poules avec équipes, joueurs, terrains, missions, forfaits et scores des finales validées. Référence `4df594b`. | Durée réelle et impression dédiée. |
| 12 · Validation | Compilation TypeScript et Vite réussie. 87 tests réussis, dont serveur de production, synchronisation incrémentale, finales, archives et lecture des sauvegardes. La [compilation Windows de la version précédente](https://github.com/tommcol/Gestion-tournois-src/actions/runs/46493093622) a réussi. | Répétition avec quatre équipes et un terrain dans Chromium. Génération et lancement en régie, TV et poste ouverts, score transmis par le protocole terrain, six matchs de poules, tableau final terminé et TV rechargée. La saisie de fin de tournoi a été automatisée par le protocole local. Forfait depuis la régie, prolongation à deux points, coupure du réseau du poste pendant l’envoi et redémarrage du serveur vérifiés. Correction du poste bloqué sur un ancien match validé par la régie. Référence `0afb4a6`. Restent la répétition physique et le portable Windows après ce correctif. |

## Temps mesurés

Scénarios synthétiques. Les deux colonnes calendrier comparent une exécution de la référence et une exécution du moteur avec variantes. Les colonnes officiels donnent la médiane de cinq exécutions, mesurées isolément sur un autre scénario synthétique de même taille. Les indicateurs de qualité du calendrier sont identiques dans les six cas.

| Équipes / terrains | Calendrier historique | Avec variantes | Officiels avant | Officiels après |
|---|---:|---:|---:|---:|
| 16 / 2 | 14 ms | 16 ms | 0,9 ms | 0,9 ms |
| 32 / 4 | 14 ms | 37 ms | 2,9 ms | 2,1 ms |
| 64 / 6 | 27 ms | 90 ms | 15,5 ms | 14,5 ms |
| 100 / 8 | 92 ms | 301 ms | 50,8 ms | 43,1 ms |
| 200 / 12 | 259 ms | 425 ms | 246,7 ms | 210,0 ms |
| 300 / 16 | 426 ms | 961 ms | 600,0 ms | 428,9 ms |

La comparaison n’a apporté aucun gain de qualité sur ces exemples. Les mesures servent à comparer les versions dans l’environnement de test, elles ne prédisent pas les temps sur l’ordinateur du tournoi.

## Formats utilisés pour la dernière vérification SRC

Les simulations utilisent quatre terrains et des poules de cinq. Dans les scénarios jeunes, deux terrains sont réservés à chaque catégorie.

| Tournoi | Équipes | Matchs de poules | Sessions | Conflits de terrain, d’équipe ou d’officiel |
|---|---:|---:|---:|---:|
| Adultes | 30 | 60 | 15 | 0 |
| Jeunes | 15 + 15 | 60 | 15 | 0 |
| Jeunes, essai de marge | 30 + 30 | 120 | 30 | 0 |

Les matchs de la répétition navigateur ont été joués sur un scénario distinct de quatre équipes. Aucun tournoi réel n’a été modifié.


## Consolidation du 1er décembre 2026

- `f3798d0` et `c25ab14` : blocage de la génération automatique des tableaux incomplets, validation des appariements manuels ; compilation Windows et scénarios CI réussis sur ces révisions.
- `5f33c72` et `3fb62df` : régie compacte, mises à jour ciblées des terrains et du chronomètre, console des finales et suivi de la copie locale.
- `b811e51` : état des sauvegardes et archives du serveur local, suppression des rediffusions live identiques. La [CI Windows](https://github.com/tommcol/Gestion-tournois-src/actions/runs/46691634714) compile avec succès, 93 tests réussis sur 94. L'unique échec est une sérialisation circulaire dans le test React, corrigée dans `280a65c`. L'indicateur d'archive reste limité à la durée de vie du serveur local ; il ne certifie pas les archives Cloudflare.
- `280a65c` et suite : contrôle d'identité du serveur au démarrage Electron, compilation Vite automatique si le dossier dist manque au lancement des tests, test de journée accélérée avec 60 équipes, 120 matchs, 15 sessions, jusqu'à dix terrains actifs, 2 400 scores live et autant de doublons. Les mesures de mémoire et de trafic sont écrites dans les diagnostics CI. Elles ne constituent pas encore une mesure de huit heures sur un PC physique ni du démarrage du portable Windows.
- Les changements récents sont dans la PR nº 2, pas dans main. La validation graphique et les essais physiques restent nécessaires.

## Validation confirmée — révision 32348d0

Les [tests Windows](https://github.com/tommcol/Gestion-tournois-src/actions/runs/46694127567) et la [validation graphique Chromium](https://github.com/tommcol/Gestion-tournois-src/actions/runs/46694128016) sont réussis sur le même commit : 97/97 tests, compilation du portable, captures et contrôles de disposition sur 1, 4 et 10 terrains. Le scénario accéléré 60 équipes / 120 matchs / 15 sessions a traité 2 400 scores et supprimé 2 400 rediffusions identiques ; 731 ms de traitement moteur, pic échantillonné du tas JS 54 Mio. Les 500 changements du test réseau représentent 550 216 088 octets en états complets et 149 863 octets en correctifs. Ce ne sont ni des mesures du trafic physique complet, ni une endurance réelle de huit heures.

- [Portable Windows testé en CI](https://github.com/tommcol/Gestion-tournois-src/actions/runs/46694127567/artifacts/15513121763).
- [Captures régie Chromium](https://github.com/tommcol/Gestion-tournois-src/actions/runs/46694128016/artifacts/15512996769).
- Nouveau contre-test indépendant : `tests/organizerCountertest.test.mjs`, 28 contrôles en chaîne via Socket.IO historique, inspirés du rapport externe. Le script original de l'autre IA n'est pas disponible ; ne pas assimiler ce test à une reproduction exacte. Sa validation CI est distincte du résultat 97/97 ci-dessus.

## Validation de référence — révision 774eaad

Le 1er décembre 2026, la [CI Windows](https://github.com/tommcol/Gestion-tournois-src/actions/runs/46696098516) et la [CI graphique](https://github.com/tommcol/Gestion-tournois-src/actions/runs/46696098626) ont réussi sur la même révision. La suite comprend 98 tests réussis et aucun échec. Le contre-test organisateur indépendant a exécuté ses 28 contrôles avec succès ; il constitue un seul test dans les 98. Les deux rapports convergent sur les fonctionnalités communes, mais les scripts et révisions diffèrent. Le tableau incomplet à quatre qualifiés pour huit places est désormais refusé. Le test accéléré de charge confirme 120 résultats, 2 400 scores live et 2 400 doublons filtrés : 595 ms de traitement moteur et un pic de tas JS échantillonné de 54 Mio. Les valeurs ne sont pas un benchmark du PC physique.

- [EXE portable de référence](https://github.com/tommcol/Gestion-tournois-src/actions/runs/46696098516/artifacts/15514396825) (archive ZIP, accès GitHub éventuellement requis).
- [Captures de référence](https://github.com/tommcol/Gestion-tournois-src/actions/runs/46696098626/artifacts/15514077547) : 1, 4 et 10 terrains en poules et régie des finales, deux résolutions. Les contrôles automatisés ne remplacent pas une appréciation visuelle humaine.

### Recette physique avant utilisation réelle

- Extraire le portable sur le PC hôte ; sauvegarder les données existantes et utiliser un tournoi fictif pour les essais.
- Contrôler le démarrage, l'ouverture du calendrier, les textes longs, la vigilance et la lisibilité sur les deux écrans habituels de 15 et 25 pouces.
- Connecter les tablettes et la TV sur le réseau local. Vérifier les pastilles, les scores live, la saisie manuelle, le chrono commun, les conflits et la reconnexion en cours de match.
- Tester un passage de session, les phases finales, la prolongation et la fermeture/réouverture. Vérifier les archives, puis restaurer une archive sur les seules données fictives.
- Mesurer la mémoire totale du PC, le temps de démarrage réel et la stabilité pendant une journée représentative. Les tests accélérés ne valident pas ces points.
- La recette physique reste obligatoire avant utilisation réelle. Les références historiques sont conservées ; la consolidation du code dans main, demandée le 26 décembre, ne vaut pas validation physique. Les éventuels points fonctionnels secondaires encore ouverts dans ce document ne sont pas réputés réalisés par cette validation.


## Consolidation des branches — 26 décembre 2026

- Décision du créateur : réunir les développements dans `main`, référence unique ; ne supprimer aucune branche historique avant accord. Points de départ : main `9944b99`, optimisation-calendrier `9646705` (49 commits propres), codex/fix-core-reliability `5e409b6` (18 commits propres), sauvegarde-calendrier `d8ca1eb` (déjà ancêtre de main).
- Reprendre le calendrier, le moteur de comparaison, l'affectation des officiels, la régie compacte 1 à 10 terrains, le speaker, le chronomètre et les archives de la branche calendrier ; conserver l'habillage TV de 2.6.0 et les protections de score et de catégorie de décembre. Les deux contrôles de finales restent actifs : poules terminées et tableau complet. Les anciennes corrections de fiabilité sont reprises par les implémentations plus récentes (écritures atomiques, archives, démarrage Windows identifié, synchronisation incrémentale, thèmes configurables) ; ne pas réintroduire l'ancienne synchronisation complète ou les couleurs fixes. Conserver les anciens commits dans l'ascendance.
- Ajustements de compatibilité : aucun doublon de commandes en régie, vigilance des sessions antérieures et du staff, officiels externes et libellés complets sur TV, taille des noms adaptée ; tests de finales avec données de poules explicites. Le moteur historique du calendrier reste disponible.
- Validation locale sur données fictives : 101/101 tests, TypeScript, build Vite et build du serveur réussis. Chromium : régie poules avec 1, 4 et 10 terrains, régie finales, persistance des pastilles et scores live, TV accueil, passage aux matchs et affichage des officiels à 1920×1080 et 1366×768. Captures inspectées ; test de non-troncature du libellé staff ajouté.
- Limites : aucun test du portable Windows sur le PC SRC, aucune répétition matérielle TV/tablettes ni endurance réelle. Pas de modification des règles sportives ou de données de tournoi. La recette physique ci-dessus reste à effectuer.
