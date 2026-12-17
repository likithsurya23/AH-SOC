# Adaptive AI Honeypot — Mobile Application

Expo + React Native mobile client for the **Adaptive AI Honeypot and Deception Network**.

## Architecture

The project uses a feature-based architecture with Expo Router for navigation:

```text
mobile/
├── app/                         # Expo Router routes, layouts, and auth guards
│   ├── _layout.tsx
│   ├── index.tsx
│   ├── +not-found.tsx
│   ├── (auth)/
│   │   ├── _layout.tsx
│   │   └── login.tsx
│   └── (protected)/
│       ├── _layout.tsx
│       └── (tabs)/
│           ├── _layout.tsx
│           ├── home.tsx
│           ├── monitor.tsx
│           ├── ai-analysis.tsx
│           ├── threats.tsx
│           └── more.tsx
└── src/
    ├── features/                # Feature modules (screens, components, hooks, services, types)
    │   ├── auth/
    │   ├── dashboard/
    │   ├── monitoring/
    │   ├── ai-analysis/
    │   ├── threat-intelligence/
    │   └── profile/
    ├── components/              # Shared UI and layout components
    ├── services/                # Centralized API client and SecureStore wrapper
    ├── providers/               # App-wide React context providers
    ├── config/                  # Environment configuration
    ├── theme/                   # Design tokens
    └── mocks/                   # Typed demonstration data (not live backend data)
```

### Dependency Direction

`Expo Router (app/)` → `Feature Screens` → `Components & Hooks` → `Feature Services` → `Shared API & Storage Services` → `Express REST API`

### Path Aliases

Configured in `tsconfig.json`:

- `@/*` → `src/*`
- `@assets/*` → `assets/*`

## Environment Setup

Copy `.env.example` to `.env` and set your backend URL:

```env
EXPO_PUBLIC_API_URL=http://10.0.2.2:5000/api
```

Do not store private API keys or secrets in `EXPO_PUBLIC_*` variables.

## Scripts

```bash
npm start      # Start Expo dev server
npm run android
npm run ios
npm run web
npx tsc --noEmit
```
