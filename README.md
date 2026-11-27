<div align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:080b10,50:0f172a,100:0284c7&height=230&section=header&text=MECHVERSE%20ARENA&fontSize=52&fontColor=f8fafc&fontAlignY=38&desc=Decentralized%20Humanoid%20Robot%20Combat%20League%20on%20Ethereum%20Sepolia&descSize=17&descAlignY=58&descColor=7dd3fc" width="100%" alt="MECHVERSE ARENA Banner" />

  <p align="center">
    <a href="https://mechverse-dapp.netlify.app/">
      <img src="https://img.shields.io/badge/LIVE_ARENA-PLAY_NOW-38bdf8?style=for-the-badge&logo=vercel&logoColor=080b10" alt="Live Demo" />
    </a>
    <a href="https://sepolia.etherscan.io/address/0x099f084A39cf3901B05A4EE41bc904E9d1f51025">
      <img src="https://img.shields.io/badge/NETWORK-ETHEREUM_SEPOLIA-0f172a?style=for-the-badge&logo=ethereum&logoColor=38bdf8" alt="Sepolia Network" />
    </a>
    <img src="https://img.shields.io/badge/CONTRACTS-SOLIDITY_0.8-1e293b?style=for-the-badge&logo=solidity&logoColor=f8fafc" alt="Solidity" />
    <img src="https://img.shields.io/badge/WEB3-ETHERS.JS_V6-0f172a?style=for-the-badge&logo=javascript&logoColor=f59e0b" alt="Ethers.js v6" />
  </p>

  <p align="center">
    <strong>Mint on-chain Humanoid Combat Robots (<code>MechNFT</code>), lock <code>MECH</code> tokens in commit-reveal escrow matches, and compete in a real-time 2D steel fighting arena.</strong>
  </p>
</div>

---

## Overview

**MECHVERSE ARENA** merges a responsive HTML5 Canvas 2D fighting game with verifiable Ethereum smart contracts. Every fighter is backed by on-chain stats, and competitive matches use a cryptographic commit-reveal flow (`keccak256`) so players can stake **20 MECH** and claim **90 MECH** directly to their MetaMask wallet upon victory.

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Real-Time Combat Engine</h3>
      <ul>
        <li><strong>60 FPS HTML5 Canvas Arena:</strong> Smooth character physics, dash evades, directional energy shields, hit-stop impact frames, and shockwave particles.</li>
        <li><strong>Plasma Overdrive Specials:</strong> Build SP energy through combos and unleash high-damage overdrive finishers.</li>
        <li><strong>3 Play Modes:</strong> Live On-Chain Stake Matches, Smart AI Bot Sparring, and 2-Player Local Keyboard Battles.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>On-Chain Web3 Architecture</h3>
      <ul>
        <li><strong>ERC-721 Robot Roster (<code>MechNFT</code>):</strong> Mint persistent humanoid mech NFTs with verifiable <code>ATK</code>, <code>DEF</code>, <code>SPD</code>, and <code>POWER</code> stats.</li>
        <li><strong>ERC-20 Economy (<code>MECHToken</code>):</strong> Built-in starter faucet (<code>1,000 MECH</code>) for instant Sepolia testnet onboarding.</li>
        <li><strong>Trustless Escrow (<code>BattleArena</code>):</strong> Commit-reveal match settlement with automated <code>+90 MECH</code> winner payouts.</li>
      </ul>
    </td>
  </tr>
</table>

---

## Combat Roster

| Mech Unit | Designation | Base Attributes | Combat Specialty |
| :--- | :--- | :--- | :--- |
| **TITAN-X** | `Player 1 · Heavy Chrome` | `HP 100` · `ATK 82` · `DEF 86` · `SPD 62` · `PWR 94` | High-impact kinetic punches & Plasma Overdrive burst |
| **STRIKER** | `Starter · Agile Recon` | `HP 100` · `ATK 78` · `DEF 62` · `SPD 94` · `PWR 72` | Rapid dash evasion & fast close-range combo chains |
| **BIOWAR** | `Arena Boss · Gold Siege` | `HP 100` · `ATK 86` · `DEF 90` · `SPD 54` · `PWR 82` | Reinforced gold-alloy chassis & heavy counter-strikes |

---

## Match & Escrow Lifecycle

1. **Onboard & Claim:** Connect MetaMask on **Ethereum Sepolia** and claim `1,000 MECH` starter tokens from the top bar.
2. **Mint Fighter NFT:** Mint your chrome humanoid robot (`50 MECH` mint fee) into `MechNFT.sol`.
3. **Commit Stake:** Select **20 MECH Stake → Win 90 MECH**, approve `20 MECH`, and lock your salted move commitment hash in `BattleArena.sol`.
4. **Fight & Settle:** Defeat your opponent in the live 2D arena, then execute `settleSoloBattle` to receive **90 MECH** (`20 MECH` stake + `70 MECH` arena vault bonus).

---

## Verified Smart Contracts (Sepolia)

| Contract | File | Contract Address | Etherscan |
| :--- | :--- | :--- | :--- |
| **MECH Token (ERC-20)** | `MECHToken.sol` | `0x4a4157c9572491c38f801e9911a93a762e0f8aaf` | [Inspect →](https://sepolia.etherscan.io/address/0x4a4157c9572491c38f801e9911a93a762e0f8aaf) |
| **Mech NFT (ERC-721)** | `MechNFT.sol` | `0x5fa9b96c33164c74b991c410905b229d0c32cfb6` | [Inspect →](https://sepolia.etherscan.io/address/0x5fa9b96c33164c74b991c410905b229d0c32cfb6) |
| **Battle Arena Escrow** | `BattleArena.sol` | `0x099f084A39cf3901B05A4EE41bc904E9d1f51025` | [Inspect →](https://sepolia.etherscan.io/address/0x099f084A39cf3901B05A4EE41bc904E9d1f51025) |

---

## Keyboard Controls

| Action | Player 1 | Player 2 *(2P Mode)* |
| :--- | :---: | :---: |
| **Move Left / Right** | <kbd>A</kbd> / <kbd>D</kbd> | <kbd>←</kbd> / <kbd>→</kbd> |
| **Dash / Evade** | <kbd>W</kbd> | <kbd>↑</kbd> |
| **Kinetic Punch** | <kbd>F</kbd> | <kbd>U</kbd> |
| **Energy Shield Block** | <kbd>G</kbd> | <kbd>I</kbd> |
| **Plasma Overdrive *(100% SP)*** | <kbd>H</kbd> | <kbd>O</kbd> |

---

## Local Setup

```bash
# 1. Clone the repository
git clone [https://github.com/Nabeehashahid1234/Mechverse-arena.git](https://github.com/Nabeehashahid1234/Mechverse-arena.git)
cd Mechverse-arena

# 2. Launch the frontend locally
npx serve frontend
