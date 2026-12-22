# PharmaTrace — Hackathon Submission

> **Submission Deadline:** December 24, 2026

## Pitch

**PharmaTrace** is a blockchain-backed pharmaceutical supply chain verification dApp that anchors drug batch custody and QR provenance on Ethereum Sepolia. It prevents counterfeit re-circulation by locking custody after dispensing and automatically flagging a permanent on-chain **Counterfeit Alert** if a dispensed batch's QR code is scanned more than once.

---

## Links & On-Chain Deployment

- **GitHub Repository:** https://github.com/LuckyOpps/PharmaTrace
- **Live App (Vercel):** `https://pharma-trace-*.vercel.app` *(update with exact URL once deployed)*
- **Vercel Project:** `pharma-trace` (branch `main`, configured with `NEXT_PUBLIC_*` Sepolia env vars)
- **Network:** Ethereum Sepolia (`Chain ID: 11155111`)
- **Contract Address:** [`0xd580F69808416B7535F1d7600AB7d5059f3Bf629`](https://sepolia.etherscan.io/address/0xd580F69808416B7535F1d7600AB7d5059f3Bf629)
- **Solidity Version:** `^0.8.20` (`contracts/PharmaTrace.sol`)
- **Verified Sample Batch:** `PT-2026-0001`
  - **Drug:** Amoxicillin 500mg
  - **Manufacturer:** Apex Pharma Labs
  - **Quantity:** 1,000 units
  - **Stage:** `Dispensed`
  - **Verification Status:** 2 post-dispense scans logged — **COUNTERFEIT ALERT** triggered on-chain

---

## Key Features Implemented

- **Role-Based Access Control (`contracts/PharmaTrace.sol`):** Separate `regulator` and `verifiedManufacturers` permissions enforced on-chain, plus live **`Regulator`** and **`Manufacturer`** role badges in the header.
- **Full Batch Lifecycle & Custody Lock:** Tracks `Manufactured → Distributed → AtPharmacy → Dispensed` (plus regulator-only `Recalled`). Transfers require the current custodian's signature and permanently lock once a batch reaches `Dispensed` or `Recalled`.
- **Automatic Counterfeit Detection (`logScan`):** First scan after `Dispensed` succeeds as genuine patient verification; any additional scan (`postDispenseScanCount > 1`) sets `counterfeitFlagged = true` and emits `CounterfeitAlert`.
- **QR Label Export & Dual-Mode Scanning:** Generates downloadable PNG QR labels (`qrcode.react`) and supports both live camera scanning and image-upload decoding (`html5-qrcode`).
- **Zero-Gas Read-Only Verification:** Anyone can inspect batch authenticity, custody timelines, and scan audit logs with no wallet connected via `ethers` v6 (`BrowserProvider` + `JsonRpcProvider` fallback with bytecode validation).

---

## 60-Second Demo Script

1. **0:00–0:15 — Problem & Roles (`Manufacture & Admin` tab):**
   Open the app connected on **Ethereum Sepolia**. Point to the **`Regulator`** and **`Manufacturer`** role badges in the header proving live on-chain role checks, alongside batch registration, PNG QR label export, and regulator recall controls.
2. **0:15–0:35 — Custody Lock (`Transfer Custody` tab):**
   Load sample batch **`PT-2026-0001`** (Amoxicillin 500mg, Apex Pharma Labs, 1,000 units). Walk through the stage stepper (`Manufactured → Distributed → At Pharmacy → Dispensed`) and note that the handover form is locked because `Dispensed` is a terminal stage.
3. **0:35–1:00 — Counterfeit Alert (`Verify & Scan` tab):**
   Enter **`PT-2026-0001`** and click **`Verify (Read-Only)`** — zero gas required. Show the red **COUNTERFEIT ALERT** banner displaying **2** post-dispense scans logged on-chain, proving that copied QR codes on fake packaging are instantly detected.
