# Gestion Tournois SRC — Reprise de travail

## Lire juste ce qui est utile

- Identifier le besoin, la branche et les fichiers concernés avant de charger le contexte. `package.json` donne la version et les commandes actuelles ; le code et les tests priment sur les anciens descriptions et numéros de lignes.
- `AI_GUIDE.md` est le référentiel détaillé et historique (> 100 000 caractères). Ne pas le charger intégralement par défaut : chercher le titre ou le terme utile, puis lire uniquement les sections proches. Conserver le guide et les règles existantes.
- Routage : calendrier/poules/classements/finales → sections 2 et 4 du guide ; TV et tablettes → sections 2 et 3 ; affectation et feuilles des officiels → section « Officiels et séparation des sessions » ; synchronisation, sauvegardes et accès → « Tournois en ligne et dossiers médias » et section 5.
- Charger les compétences et sources nécessaires à la mission, pas tous les spécialistes. Éviter les lectures répétées, les gros fichiers générés, les médias et les journaux complets ; récupérer les erreurs pertinentes sans masquer un échec.
- En fin de mission significative, actualiser la section utile du document existant : décision, fichiers modifiés, tests réellement exécutés, limite et prochaine étape. Ne pas recopier le guide ni accumuler des comptes rendus redondants.

## Invariants et contrôle

- Préserver les modes Windows local et Cloudflare en ligne, l’isolation des tournois, les droits organisateur/TV/tablette, la reprise après coupure et les résultats officiels. Ne jamais publier de données de tournoi, liens d'accès ou secrets.
- Le score en direct n'est pas le résultat officiel. Ne pas modifier les règles sportives, qualifications, repêchages ou classements sans validation de la demande.
- Vérifier les changements avec les tests ciblés, puis `npm test`, `npm run lint` et `npm run build` selon le périmètre. Pour l’interface, faire un essai réel du parcours concerné sur les formats utilisés. Un test web n'est pas un test de l'exécutable Windows. Ne pas présenter un test non réalisé comme réussi.
- Répondre en français clair : résultat, points restant à valider, sans bruit technique inutile. Ne pas déployer ni lancer une publication hors du périmètre demandé.
