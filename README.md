<div align="center">

# MECHVERSE ARENA
### Decentralized Humanoid Robot Combat League on Ethereum Sepolia

[![Ethereum Sepolia](https://img.shields.io/badge/Network-Ethereum_Sepolia-38bdf8?style=for-the-badge&logo=ethereum&logoColor=white)](https://sepolia.etherscan.io/)
[![Solidity](https://img.shields.io/badge/Smart_Contracts-Solidity-363636?style=for-the-badge&logo=solidity&logoColor=white)](https://soliditylang.org/)
[![Ethers.js v6](https://img.shields.io/badge/Web3-Ethers.js_v6-0f172a?style=for-the-badge&logo=javascript&logoColor=38bdf8)](https://docs.ethers.org/v6/)
[![ERC-20 & ERC-721](https://img.shields.io/badge/Tokens-MECH_%2B_MechNFT-f59e0b?style=for-the-badge)](https://ethereum.org/)

**Mint on-chain Humanoid Combat Robots (`MechNFT`), stake `MECH` tokens with commit-reveal escrow, and battle in a real-time 2D steel arena.**

[Play Live Demo](https://mechverse-dapp.netlify.app/) · [View Smart Contracts](#smart-contracts-sepolia-testnet) · [Arena Controls](#arena-controls)

</div>

---

## Arena Preview

<div align="center">
  <img src="PASTE_LOBBY_SCREENSHOT_URL_HERE" alt="MECHVERSE ARENA Lobby — TITAN-X vs BIOWAR" width="88%" />
  <br /><br />
  <img src="PASTE_FIGHT_SCREENSHOT_URL_HERE" alt="MECHVERSE ARENA Live Combat Ring" width="88%" />
</div>

---

## Combat Roster

| Fighter | Class | Base Stats | Signature Capability |
| :--- | :--- | :--- | :--- |
| **TITAN-X** *(Player 1)* | Heavy Chrome Mech | `HP 100` · `ATK 82` · `DEF 86` · `SPD 62` · `PWR 94` | High-impact kinetic punches & Plasma Overdrive burst |
| **STRIKER** *(Starter)* | Agile Recon Mech | `HP 100` · `ATK 78` · `DEF 62` · `SPD 94` · `PWR 72` | Rapid dash evasion & fast close-range combos |
| **BIOWAR** *(Arena Boss)* | Gold Siege Mech | `HP 100` · `ATK 86` · `DEF 90` · `SPD 54` · `PWR 82` | Reinforced gold-alloy armor & heavy counter-strikes |

---

## Key Features

* **Real-Time 2D Robot Fight Engine:** Built on HTML5 Canvas with kinetic physics, dash evasion, directional energy-shield blocking, hit-stop frames, shockwaves, and **Plasma Overdrive** special attacks.
* **On-Chain Robot NFTs (`MechNFT.sol`):** Mint persistent ERC-721 combat robots (`50 MECH` mint fee) on Sepolia with verifiable `attack`, `defense`, `speed`, `power`, and `upgradeLevel` metadata.
* **Commit-Reveal Staking & Payouts (`BattleArena.sol`):** Stake **20 MECH** using `keccak256(abi.encode(moves, salt))` commitment and claim **90 MECH** (`20 MECH` stake + `70 MECH` arena vault prize) on victory.
* **Dual Gameplay Modes:** Compete in **20 MECH Staked Matches** on-chain, practice free against the **Smart AI Bot**, or battle a friend in **2-Player Local Keyboard** mode.

---

## Smart Contracts (Sepolia Testnet)

| Contract | File | Sepolia Address |
| :--- | :--- | :--- |
| **`MECH` Token (ERC-20)** | `MECHToken.sol` | `0x4a4157c9572491c38f801e9911a93a762e0f8aaf` |
| **`MechNFT` (ERC-721)** | `MechNFT.sol` | `0x5fa9b96c33164c74b991c410905b229d0c32cfb6` |
| **`BattleArena` Escrow** | `BattleArena.sol` | `0x099f084A39cf3901B05A4EE41bc904E9d1f51025` |

---

## Arena Controls
| Action | Player 1 | Player 2 *(2P Mode)* |
| :--- | :---: | :---: |
| **Move Left / Right** | `A` / `D` | `←` / `→` |
| **Dash / Evade** | `W` | `↑` |
| **Kinetic Punch** | `F` | `U` |
| **Energy Shield Block** | `G` | `I` |
| **Plasma Special *(100% SP)*** | `H` | `O` |

---

## Run Locally

```bash
git clone [https://github.com/Nabeehashahid1234/Mechverse-arena.git](https://github.com/Nabeehashahid1234/Mechverse-arena.git)
cd Mechverse-arena
npx serve frontend
