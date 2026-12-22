# PharmaTrace

**Blockchain-backed pharmaceutical supply chain custody tracking and post-dispense counterfeit detection.**

Built for hackathon submission (December 2026) and deployed on **Ethereum Sepolia**.

---

## Problem Statement

Counterfeit and diverted medications remain a critical global patient-safety threat. Once packaging leaves a manufacturer, opaque multi-hop handoffs make it difficult for pharmacies, regulators, and patients to confirm authenticity — and static QR codes can be easily photocopied onto fake boxes.

## Solution

**PharmaTrace** anchors every pharmaceutical batch lifecycle on-chain in Solidity (`0.8.20`) with role-gated writes, immutable custody trails, and automatic clone detection:

1. **Role-Gated Issuance:** Only the `regulator` can approve or revoke `verifiedManufacturers` (and recall compromised batches). Only verified manufacturers can register new batches in the `Manufactured` stage and generate scannable QR labels.
2. **Enforced Custody Progression:** Each handover (`Manufactured → Distributed → AtPharmacy → Dispensed`, with distributor-to-distributor hops allowed) must be signed by the current custodian. Once a batch is marked `Dispensed` (or `Recalled`), further custody transfers are locked on-chain.
3. **Post-Dispense Counterfeit Alerting:** Every verification scan can be logged via `logScan(batchId, location)`. The **first** scan after a batch is `Dispensed` is accepted as genuine patient verification. **Any subsequent scan (`postDispenseScanCount > 1`) permanently flags the batch as counterfeit (`counterfeitFlagged = true`) and emits a `CounterfeitAlert` event.**

---

## Live Deployment

| Field | Value |
| --- | --- |
| **GitHub Repository** | [github.com/LuckyOpps/PharmaTrace](https://github.com/LuckyOpps/PharmaTrace) |
| **Live Web App (Vercel)** | `https://pharma-trace-*.vercel.app` *(replace with exact URL after deployment completes)* |
| **Vercel Project** | `pharma-trace` (`main` branch, 5 `NEXT_PUBLIC_*` Sepolia env vars) |
| **Network** | Ethereum Sepolia (`Chain ID: 11155111`) |
| **Contract Address** | [`0xd580F69808416B7535F1d7600AB7d5059f3Bf629`](https://sepolia.etherscan.io/address/0xd580F69808416B7535F1d7600AB7d5059f3Bf629) |
| **Solidity Version** | `^0.8.20` (`contracts/PharmaTrace.sol`) |
| **Verified Sample Batch** | `PT-2026-0001` — Amoxicillin 500mg, Apex Pharma Labs, 1000 units (`Dispensed`, 2 post-dispense scans logged triggering the **COUNTERFEIT ALERT**) |

---

## Tech Stack

- **Smart Contract:** Solidity `0.8.20` ([contracts/PharmaTrace.sol](contracts/PharmaTrace.sol))
- **Frontend:** Next.js `16.5.3` (App Router), React `19.3.1`, TypeScript `5`, Tailwind CSS `4`
- **Web3 Integration:** `ethers` v6 (`BrowserProvider` + `JsonRpcProvider` fallback with bytecode check)
- **QR Generation & Scanning:** `qrcode.react` (PNG label export) & `html5-qrcode` (live camera + image upload fallback)
- **Icons:** `lucide-react`

---

## 2-Minute Demo Walkthrough

No wallet or gas is required to inspect live state on Sepolia.

1. **Inspect Roles & Batch Creation (`Manufacture & Admin` tab)**
   - Connect MetaMask on **Ethereum Sepolia (`11155111`)**. The header displays **`Regulator`** and/or **`Manufacturer`** role badges read directly from the contract.
   - Show the **Register New Batch** form, live **Batch QR Label** (`Download PNG` / `Copy ID`), and **Regulator Administration** controls (`Verify / Revoke Manufacturer`, `Issue Recall`, `Transfer Regulator`).
2. **Trace Custody Lock (`Transfer Custody` tab)**
   - Click batch **`PT-2026-0001`** (or enter it and click **Load Batch**).
   - Walk through the visual stage stepper (`Manufactured → Distributed → At Pharmacy → Dispensed`) and the full chronological custody timeline.
   - Point out that once a batch reaches `Dispensed`, the transfer form locks and displays that it is in a terminal stage — preventing re-circulation or tampering.
3. **Verify & Trigger Counterfeit Alert (`Verify & Scan` tab)**
   - Enter **`PT-2026-0001`** (or scan/upload its QR image) and click **`Verify (Read-Only)`** — zero gas required.
   - Observe the red **COUNTERFEIT ALERT — Duplicate Post-Dispense Scan Detected** banner showing **2** post-dispense scans logged on-chain, the full **On-Chain Scan Audit Log**, and the **Custody Trail**.
   - *(Optional live write)* Register a fresh batch, move it to `Dispensed`, click **Log On-Chain Scan** once (genuine), then click **Log On-Chain Scan** a second time to emit a live `CounterfeitAlert` event on Sepolia.

---

## Local Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# (Windows PowerShell: Copy-Item .env.example .env.local)

# 3. Fill in .env.local with the Sepolia values below (or your own deployment)
# 4. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment Variables

| Variable | Description | Example / Sepolia Value |
| --- | --- | --- |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | Deployed `PharmaTrace` address | `0xd580F69808416B7535F1d7600AB7d5059f3Bf629` |
| `NEXT_PUBLIC_RPC_URL` | Read-only JSON-RPC endpoint | `https://ethereum-sepolia-rpc.publicnode.com` |
| `NEXT_PUBLIC_CHAIN_ID` | Numeric target chain ID | `11155111` |
| `NEXT_PUBLIC_CHAIN_NAME` | Display name for network switcher | `Sepolia` |
| `NEXT_PUBLIC_BLOCK_EXPLORER_URL` | Block explorer base URL | `https://sepolia.etherscan.io` |

> Never put private keys or API secrets in `NEXT_PUBLIC_*` variables. `.env.local` is ignored by `.gitignore`.

---

## Deploy to Vercel

1. Push this repository to GitHub (confirm `.env.local` is **not** staged).
2. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
3. Keep the default **Next.js** framework preset (`npm run build`).
4. Under **Environment Variables**, add all five `NEXT_PUBLIC_*` variables listed above (for **Production**, **Preview**, and **Development**).
5. Click **Deploy**. Once live, open the deployment URL and test **`Verify (Read-Only)`** with batch `PT-2026-0001`.

---

## Project Structure

```text
contracts/
  PharmaTrace.sol   # Solidity 0.8.20 supply-chain & counterfeit-alert contract
lib/
  contract.ts       # Typed ethers v6 ABI, providers, role checks & QR payload helpers
app/
  layout.tsx        # App metadata & fonts
  page.tsx          # 3-tab PharmaTrace UI (Manufacture, Custody, Verify & Scan)
.env.example        # Placeholder environment variable template
```

## License

MIT
