# Conformité & cadre légal, Mon Prof Perso (Côte d'Ivoire)

Notes d'ingénierie tirées des documents officiels rangés dans `docs/legal/`.
**Ce n'est pas un avis juridique** : à valider avec un conseil/notaire et l'ARTCI
avant mise en production. Objectif : que l'architecture technique anticipe les
obligations légales ivoiriennes plutôt que de les découvrir en prod.

L’état de l’hébergement et les transferts sont décrits dans le
[dossier de préparation ARTCI](legal/ARTCI-transfert-donnees-REMPLI.md).
La [checklist de publication](SECURITY-RELEASE.md) indique les contrôles à
vérifier sur la configuration effective.

## Documents de référence (`docs/legal/`)
- **CEPICI, `CEPICI-creation-entreprise-SAS.pdf`** : liste des pièces et frais
  pour créer la société (personne morale, SAS au capital < 10 000 000 FCFA). Volet
  **constitution d'entreprise** (RCCM, statuts notariés, siège, CNPS, Identifiant
  Unique). Sans impact technique direct, mais conditionne l'existence légale de
  l'exploitant (responsable de traitement).
- **ARTCI, `ARTCI-transfert-donnees-hors-CEDEAO.pdf`** : formulaire de
  **demande de transfert de données hors espace CEDEAO**, au titre de la
  **Loi N°2013-450 du 19 juin 2013** relative à la protection des données à
  caractère personnel. Volet **protection des données**, directement lié à
  l'architecture (hébergement, stockage fichiers, paiement).

## Pourquoi ça concerne ce dépôt
L'application traite des **données à caractère personnel**, dont certaines de
**mineurs** (les élèves) et des données financières :
- `users` (nom, téléphone, rôle), `courses`/`bookings` (élève, créneau, lieu),
- `progress_subjects` (résultats scolaires → données sur des mineurs),
- `transactions`, `payment_accounts` (Mobile Money → données financières),
- `resources` et documents, conservés dans le stockage privé Cloudflare R2
  (`backend/api/src/storage.ts`).

L'exploitant est **responsable de traitement** au sens de la loi 2013-450 ;
l'ARTCI est l'autorité de contrôle.

## Obligations à anticiper (et leur traduction technique)

### 1. Localisation des données et transferts hors CEDEAO

La production utilise Contabo pour l’API et PostgreSQL, Cloudflare R2 pour les
fichiers et sauvegardes et OpenWA avec WhatsApp pour les codes. L’étude
d’hébergement en Côte d’Ivoire décrit un scénario distinct de cette configuration.
Les pays et les entités contractuelles de chaque prestataire doivent être
confirmés pour compléter l’annexe de transfert. L’article 26 de la loi
n° 2013-450 prévoit une autorisation avant tout transfert vers un pays tiers.
[Loi n° 2013-450](https://www.autoritedeprotection.ci/docs/Loi-2013-450.pdf).

### 2. Consentement (dont parental pour les mineurs)  ✅ socle en place
- **Implémenté** : à l'inscription, l'utilisateur accepte les CGU + politique de
  confidentialité (case obligatoire) ; un **consentement parental** est requis
  pour les comptes élèves. Tracé en base : `users.consent_version`,
  `users.consent_at`, `users.parental_consent` (migration `1700000008000`).
  Côté apps, l'écran d'inscription bloque la création tant que le consentement
  requis n'est pas donné (Android + iOS).
- **Textes** : brouillons rédigés dans `docs/legal/`, `CGU.md`,
  `POLITIQUE-CONFIDENTIALITE.md`, `MENTIONS-LEGALES.md` (à faire valider par un
  juriste). Gérables en **PDF via l'espace admin** : table `legal_documents`,
  endpoint `PUT /api/admin/legal/:slug`, écrans « Documents légaux » (Android + iOS),
  consultation utilisateur publique (`GET /api/legal`, `/api/legal/:slug/file`).
- **Lien depuis l'inscription** : sur l'écran d'inscription (Android + iOS), les
  mentions « Conditions d'utilisation » et « politique de confidentialité » sont
  **cliquables** et ouvrent le PDF publié (`/api/legal/{cgu,confidentialite}/file`)
  dans un **visualiseur PDF in-app** (Android `PdfRenderer`, iOS `PDFKit`, sans
  dépendance externe ; repli navigateur si le rendu échoue). Idem depuis l'écran
  utilisateur « Documents légaux ».
  *(Tant qu'aucun PDF n'est téléversé via l'espace admin, le lien renvoie un 404.)*
- Le serveur associe le consentement à la version effective des documents
  publiés et en conserve un reçu. Une révision impose une nouvelle acceptation.
  Une demande publique de devis conserve son propre reçu lié au formulaire.

### 3. Autorisation des traitements auprès de l’ARTCI

- L’inscription utilise les numéros de téléphone. L’article 7 prévoit une
  autorisation préalable pour leur traitement.
  [Loi n° 2013-450](https://www.autoritedeprotection.ci/docs/Loi-2013-450.pdf).
- Recenser les **traitements** (authentification, réservation, paiement, suivi
  scolaire, support pédagogique) et leur **finalité**, **durée de conservation**,
  **destinataires**, exactement les rubriques du formulaire ARTCI.
- À tenir à jour dans un **registre des traitements** (peut vivre ici, en `docs/`).

### 4. Droits des personnes & sécurité
- L’export et la demande de suppression sont disponibles dans les paramètres
  du compte après vérification récente de l’identité.
- **Sécurité** (déjà partiellement en place) : JWT signé, secrets en `.env`,
  scoping par utilisateur. À renforcer en prod : HTTPS, chiffrement au repos
  (Postgres + bucket), durées de conservation, journalisation des accès.

## Checklist prod (résumé)
- [ ] Identifier le responsable du traitement et renseigner ses coordonnées et
      son immatriculation selon le statut applicable.
- [ ] Confirmer les lieux de traitement et de stockage chez les prestataires.
- [x] Socle de consentement (CGU + confidentialité) + **consentement parental**
      pour les mineurs, tracé en base (migration `1700000008000`, apps câblées).
- [ ] Finaliser et publier les CGU, la politique de confidentialité et les mentions
      légales après confirmation des informations manquantes.
- [ ] Vérifier l’autorisation ARTCI qui couvre les numéros de téléphone.
- [ ] Process droits des personnes (accès / rectification / suppression).
- [ ] Politique de conservation + chiffrement au repos et en transit (prod).
- [ ] Vérifier le périmètre des autorisations de transfert hors CEDEAO
      (`legal/ARTCI-transfert-donnees-REMPLI.md`).

## Marque
Le logo officiel (`docs/logo/mp2-logo.png`), **« MP² » / « Un succès inévitable »**, utilise le vert `#0E5A43` du design system (cohérent avec `CLAUDE.md`). À
décliner en icônes d'app (Play Store / App Store) lors de la Phase 4.
