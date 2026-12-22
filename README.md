# PharmaTrace

**Blockchain-backed pharmaceutical supply chain custody tracking and post-dispense counterfeit verification on Ethereum Sepolia.**

Built for hackathon submission (December 2026) with a gasless Next.js backend relayer, passcode-based RBAC, real-time QR verification, and PWA / Android APK support.

---

## Live Deployment

| Field | Value |
| --- | --- |
| **Live Web App (Vercel)** | [pharma-trace-psi.vercel.app](https://pharma-trace-psi.vercel.app) |
| **GitHub Repository** | [github.com/LuckyOpps/PharmaTrace](https://github.com/LuckyOpps/PharmaTrace) |
| **Network** | Ethereum Sepolia (`Chain ID: 11155111`) |
| **Contract Address** | [`0xd580F69808416B7535F1d7600AB7d5059f3Bf629`](https://sepolia.etherscan.io/address/0xd580F69808416B7535F1d7600AB7d5059f3Bf629) |
| **Solidity Version** | `^0.8.20` (`contracts/PharmaTrace.sol`) |
| **Verified Sample Batch** | `PT-2026-0001` — Amoxicillin 500mg, Apex Pharma Labs, 1,000 units (`Dispensed`, 2 post-dispense scans logged triggering the **COUNTERFEIT ALERT**) |

---

## Features & Architecture

- **Gasless Backend Relayer (`app/api/batches/*`):** Server-side `ethers` v6 routes submit Sepolia transactions using a server-only `RELAYER_PRIVATE_KEY` (with optional wallet signing fallback if unset), so users need zero MetaMask popups or gas.
- **Passcode-Based RBAC (`app/api/auth/*`):** HMAC-SHA256 signed HTTP-only session cookies with constant-time passcode checks and per-IP rate limiting:
  - **`Public Verifier` (default guest):** Instant access to **Verify & Scan** — no login, passcode, or wallet required.
  - **`Supply Chain` (`SUPPLY_PASSWORD`):** Access to **Transfer Custody** and **Verify & Scan**.
  - **`Admin` (`ADMIN_PASSWORD`):** Full access to **Manufacture & Admin** (batch registration, PNG QR label export, and **Recall Batch**), **Transfer Custody**, and **Verify & Scan**.
- **On-Chain Counterfeit Detection (`contracts/PharmaTrace.sol`):**
  - Enforces forward-only custody progression (`Manufactured → Distributed → AtPharmacy → Dispensed`, locking custody on `Dispensed` or `Recalled`).
  - First post-dispense scan succeeds as genuine verification; any subsequent scan (`postDispenseScanCount > 1`) sets `counterfeitFlagged = true` and emits `CounterfeitAlert`.
- **Dark Clinical Obsidian UI & Animations (`components/animations/`):**
  - `MolecularBg.tsx` interactive `<canvas>` particle constellation background.
  - Floating frosted-glass navbar with `layoutId="navPill"` sliding active pill and blur-fade `<AnimatePresence mode="wait">` view transitions.
  - `QrLaserScan.tsx` simulated GS1/QR laser sweep + real camera/image QR scanning (`html5-qrcode`) and downloadable PNG QR labels (`qrcode.react`).
  - Interactive **Custody Timeline** spring accordions and scroll-scrubbed `ScrollShowcase.tsx` protocol overview.
- **PWA Ready:** `public/manifest.json` + `192×192` and `512×512` PNG icons ready for **Add to Home Screen** and **PWABuilder** Android APK packaging.

---

## Quick Start (Local Initialization)

### Prerequisites
- Node.js `>= 20` (LTS recommended) and `npm`
- *(Optional)* A testnet-only Sepolia wallet private key funded with Sepolia ETH for gasless relayer writes

### 1. Clone & Install

```bash
git clone https://github.com/LuckyOpps/PharmaTrace.git
cd PharmaTrace
npm install
```

### 2. Configure Environment Variables

```bash
# macOS / Linux
cp .env.example .env.local

# Windows PowerShell
Copy-Item .env.example .env.local
```

Generate a random `SESSION_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Fill in `.env.local`:

```env
# ── Public client & contract config ───────────────────────────────────────────
NEXT_PUBLIC_CONTRACT_ADDRESS=0xd580F69808416B7535F1d7600AB7d5059f3Bf629
NEXT_PUBLIC_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
NEXT_PUBLIC_CHAIN_ID=11155111
NEXT_PUBLIC_CHAIN_NAME=Sepolia
NEXT_PUBLIC_BLOCK_EXPLORER_URL=https://sepolia.etherscan.io

# ── Server-only secrets (NEVER prefix with NEXT_PUBLIC_) ──────────────────────
RELAYER_PRIVATE_KEY=<your_testnet_only_sepolia_private_key>
SESSION_SECRET=<your_64_char_random_hex_secret>
ADMIN_PASSWORD=<your_admin_passcode>
SUPPLY_PASSWORD=<your_supply_chain_passcode>
```

> `.env.local` is ignored by `.gitignore`. Never commit private keys, session secrets, or passcodes to GitHub, and never place them in `NEXT_PUBLIC_*` variables.

### 3. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 4. Verify & Build

```bash
npx tsc --noEmit
npm run lint
npm run build
# (On Windows if Turbopack loopback socket is blocked locally: npx next build --webpack)
```

---

## 60-Second Demo Walkthrough

1. **Verify & Scan (no login, no wallet):** On the landing tab, click **`Simulate QR Scan`** or **`Verify (Read-Only)`** for sample batch **`PT-2026-0001`** to view the pulsing crimson **COUNTERFEIT ALERT** (2 post-dispense scans logged) and expand any node in the **Custody Timeline** accordion.
2. **Transfer Custody:** Click **`Access`** in the navbar, enter your `SUPPLY_PASSWORD` (or `ADMIN_PASSWORD`), load **`PT-2026-0001`**, and inspect the locked `Dispensed` stage stepper.
3. **Manufacture & Recall:** Sign in with `ADMIN_PASSWORD` to register new batches, download PNG QR labels, or issue an emergency batch recall via **Regulator On-Chain Administration**.

---

## API Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `POST /api/auth/login` | Public (rate-limited: 5 fails/min/IP) | Validates passcode and sets HTTP-only session cookie |
| `POST /api/auth/logout` | Public | Clears session cookie |
| `GET /api/auth/me` | Public | Returns `{ role, relayerEnabled }` |
| `POST /api/batches/register` | `ADMIN` only | Relays `registerBatch` on Sepolia |
| `POST /api/batches/transfer` | `ADMIN` or `SUPPLY_CHAIN` | Relays `transferCustody` on Sepolia |
| `POST /api/batches/recall` | `ADMIN` only | Relays `recallBatch` on Sepolia |
| `POST /api/batches/scan` | Public (rate-limited: 10/min/IP) | Relays `logScan` and detects `CounterfeitAlert` events |

---

## Deploy to Vercel

1. Import `LuckyOpps/PharmaTrace` at [vercel.com/new](https://vercel.com/new).
2. Add all **5 `NEXT_PUBLIC_*` variables** and all **4 server-only variables** (`RELAYER_PRIVATE_KEY`, `SESSION_SECRET`, `ADMIN_PASSWORD`, `SUPPLY_PASSWORD`) under **Project Settings → Environment Variables**.
3. Deploy from branch `main`.
4. *(Optional Android APK)* Paste your live Vercel URL (`https://pharma-trace-psi.vercel.app`) into [PWABuilder](https://www.pwabuilder.com) to package a signed Android APK using `public/manifest.json` and the `192×192` / `512×512` PNG icons.

---

## Project Structure

```text
contracts/
  PharmaTrace.sol          # Solidity 0.8.20 supply-chain & counterfeit-alert contract
lib/
  contract.ts              # Typed ethers v6 ABI, provider helpers & QR payload codec
  server/
    auth.ts                # HMAC HTTP-only session cookies & constant-time RBAC
    rate-limit.ts          # Per-IP sliding-window rate limiter
    relayer.ts             # Server-only Sepolia relayer wallet & error sanitizer
components/
  animations/
    MolecularBg.tsx        # Fixed canvas particle-constellation background
    MotionPrimitives.tsx   # Reusable Framer Motion springs, blur-fade & KPI counters
    QrLaserScan.tsx        # Animated cyan GS1/QR laser-sweep overlay
    QrScannerPanel.tsx     # Camera & image-upload QR decoder (html5-qrcode)
    ScrollShowcase.tsx     # Scroll-scrubbed protocol overview band
app/
  api/                     # Auth & gasless batch relayer Route Handlers
  components/
    PasscodeModal.tsx      # Role access unlock modal
  layout.tsx               # Fonts, metadata, viewport & PWA manifest links
  globals.css              # Dark clinical obsidian theme & glass panel utilities
  page.tsx                 # Floating glass navbar & 3-view PharmaTrace app
public/
  manifest.json            # PWA manifest (standalone, #050810)
  icon-192.png             # 192×192 PNG app icon
  icon-512.png             # 512×512 PNG app icon
  icon.svg                 # Vector shield logo
```

## License

MIT
