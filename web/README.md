# Page vitrine + espace utilisateur, Mon Prof Perso (web)

Site statique (HTML/CSS/JS, **sans build ni dépendance**) pour la vitrine, plus
espace utilisateur **React** (`webapp/`, Vite + Tailwind/shadcn) buildé dans
`web/espace/`.

```
web/
├── index.html           # vitrine (bouton « Se connecter » / « Mon espace »)
├── connexion.html       # redirect → /espace/#/login
├── espace/              # build React (généré par `cd webapp && npm run build`)
├── js/                  # main.js, connexion.js, besoin.js
├── admin/               # console admin
└── css/styles.css

webapp/                  # source Vite + React + composants style shadcn
```

## Espace utilisateur (`/espace/`)

- Source : `webapp/` (React 19, Tailwind 4, charte MP²)
- Build : `cd webapp && npm run build` → `web/espace/`
- Login : `/espace/#/login` ou `/connexion.html`
- Session par cookie HttpOnly. Les administrateurs accèdent à `/admin/`.
- API en direct, avec état vide et indication hors ligne.

## Lancer en local

**Via docker compose** (recommandé, service `web`, nginx) :
```bash
cd webapp && npm run build
cd backend && docker compose up -d web   # → http://localhost:8095
```

**Dev hot-reload** :
```bash
cd webapp && npm run dev   # → http://localhost:5173/espace/
```

**Sans Docker** (vitrine, avec API locale sur le port 8099 pour les formulaires) :
```bash
cd web && python3 -m http.server 5050    # → http://localhost:5050
```

## Déployer
Servir `web/` avec la configuration Nginx du dépôt et relayer `/api/` vers
l’API sur le même domaine. L’espace connecté utilise ce domaine pour sa
session. Le build `web/espace/` est versionné. Voir le [guide
d’exploitation](../docs/PRODUCTION-OPERATIONS.md).

## À compléter avant publication
- **Liens des stores** : dans `index.html`, remplacer les `href="#"` (ou `#download`)
  des `.store-badge` par les URL Google Play / App Store réelles.
- **Réseaux sociaux** : gérés via l'admin (`/api/settings`).
- **Liens légaux** : PDF gérés par l'admin (`/api/legal`).
