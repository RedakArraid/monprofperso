# Dossier ARTCI de Mon Prof Perso

Projet préparatoire du 29 novembre 2026. L’exploitant complète les informations d’identification, confirme le périmètre de chaque traitement et signe la demande. Les formulaires et la notice sont disponibles auprès de l’autorité. [Formulaires officiels de l’ARTCI](https://www.autoritedeprotection.ci/documents/).

## Demande d’autorisation de traitement

La création d’un compte utilise le numéro de téléphone comme identifiant. La loi n° 2013-450 soumet le traitement des numéros de téléphone à autorisation préalable à son article 7. Son article 26 exige une autorisation avant le transfert effectif vers un pays tiers. L’information donnée aux personnes lors de la collecte est définie à l’article 28. [Loi n° 2013-450](https://www.autoritedeprotection.ci/docs/Loi-2013-450.pdf).

- **Responsable**. Nom légal ou dénomination sociale, statut, adresse, représentant et références d’immatriculation et fiscales selon le cas. Coordonnées de la personne qui répond aux demandes d’exercice de droits.
- **Finalités**. Inscription et connexion par numéro de téléphone, prévention des abus, mise en relation pour des cours de soutien scolaire, candidatures et profils des enseignants, réservations et suivi pédagogique. Décrire séparément les traitements liés au paiement ou au reversement avant leur mise en service.
- **Personnes concernées**. Parents et représentants légaux, élèves dont des mineurs, candidats et professeurs. Compléter le nombre attendu de personnes et la date prévue de mise en œuvre.
- **Données**. Identification et coordonnées, données de vérification, acceptations versionnées, demandes et réservations, lieu du cours, informations de suivi scolaire, justificatifs de candidature selon la situation. Les champs libres et les pièces déposées doivent être décrits selon leur contenu réel.
- **Accès et droits**. Accès aux personnes habilitées selon leur rôle. Consultation, export et demande de suppression depuis les paramètres du compte. Les coordonnées de contact pour les autres demandes doivent être publiées.
- **Conservation**. Code valable dix minutes en production. Les demandes expirées sont purgées par la tâche périodique après vingt-quatre heures d’expiration. Compléter la durée des autres catégories et la rotation des sauvegardes selon les durées retenues et applicables.

## Annexe sur les transferts hors CEDEAO

Pour chaque destinataire concerné, compléter son identité et ses coordonnées contractuelles, les pays de traitement et d’accès, les garanties applicables, la fréquence des échanges et la conservation chez le prestataire. [Notice de l’ARTCI sur les transferts hors CEDEAO](https://www.autoritedeprotection.ci/docs/Notice%20explicative%20Comment%20remplir%20la%20demande%20de%20transfert%20de%20donnees%20V.1.2.pdf).

| Service | Données et finalité | Point à confirmer |
| --- | --- | --- |
| Contabo | Exécution de l’API, hébergement du site et conservation de la base PostgreSQL | Pays exact du serveur de production identifié en Europe dans la documentation du projet. Entité contractuelle et lieux d’accès. |
| Cloudflare R2 | Stockage des pièces et documents. Conservation de sauvegardes chiffrées. | Localisation des buckets de documents et de sauvegardes. Vérifier la juridiction, si configurée, et les clauses de traitement. |
| OpenWA et WhatsApp | Transmission du numéro du destinataire et du message de vérification, à l’inscription et lors des connexions. | Identifier l’exploitant de la passerelle et l’entité WhatsApp concernée. Confirmer pays de traitement et de conservation par prestataire. |
| OpenStreetMap | Affichage des tuiles dans les vues cartographiques. | Documenter le serveur destinataire des requêtes et la zone de traitement. |

Les échanges applicatifs utilisent HTTPS. Les fichiers privés sont servis après contrôle d’accès. Les sauvegardes externes sont chiffrées. L’acceptation dans le formulaire est horodatée et liée aux versions des documents contractuels. Le compte élève enregistre une déclaration d’accord du représentant légal.

Les autorisations accordées, leurs références et leur périmètre sont à reporter dans le dossier de mise en service.
