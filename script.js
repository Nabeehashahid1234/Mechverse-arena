const MECH_TOKEN_ADDRESS = ethers.getAddress("0x4a4157c9572491c38f801e9911a93a762e0f8aaf");
const MECH_NFT_ADDRESS = ethers.getAddress("0x5fa9b96c33164c74b991c410905b229d0c32cfb6");
const DEFAULT_BATTLE_ARENA_ADDRESS = ethers.getAddress("0x099f084A39cf3901B05A4EE41bc904E9d1f51025");
const BATTLE_ARENA_STORAGE_KEY = "mechverse.battleArenaAddress.sepolia";
let BATTLE_ARENA_ADDRESS = DEFAULT_BATTLE_ARENA_ADDRESS;

const MECH_TOKEN_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner,address spender) view returns (uint256)",
  "function transfer(address to,uint256 amount) returns (bool)",
  "function approve(address spender,uint256 amount) returns (bool)",
  "function claimStarterTokens()"
];
const MECH_NFT_ABI = [
  "function MINT_FEE() view returns (uint256)",
  "function mintRobot(string name,string head,string armor,string weapon,uint256 attack,uint256 defense,uint256 speed,uint256 power) returns (uint256)",
  "function getRobot(uint256) view returns (tuple(string name,string head,string armor,string weapon,uint256 attack,uint256 defense,uint256 speed,uint256 power,uint256 upgradeLevel))",
  "function getRobotsByOwner(address) view returns (uint256[])",
  "event RobotMinted(address indexed owner,uint256 indexed tokenId,string name)"
];
const BATTLE_ARENA_ABI = [
  "function ENTRY_STAKE() view returns (uint256)",
  "function SOLO_ARENA_PRIZE() view returns (uint256)",
  "function nextBattleId() view returns (uint256)",
  "function availableRewardBalance() view returns (uint256)",
  "function createSoloBattle(uint256 robotId,bytes32 movesHash)",
  "function previewSoloBattle(uint256 battleId,uint8[] moves,bytes32 seed) view returns (bool playerWon,uint256 playerHP,uint256 arenaHP)",
  "function settleSoloBattle(uint256 battleId,uint8[] moves,bytes32 salt)",
  "function expireSoloBattle(uint256 battleId)",
  "function cancelChallenge(uint256 battleId)",
  "function getBattle(uint256 battleId) view returns (tuple(uint256 battleId,address playerA,address playerB,uint256 robotA,uint256 robotB,uint8 moveA,uint8 moveB,address winner,uint256 robotARemainingHP,uint256 robotBRemainingHP,uint8 status) battle)",
  "function getSoloBattle(uint256 battleId) view returns (bool isSolo,bytes32 movesHash,uint256 seedBlock,uint256 deadlineBlock)",
  "event SoloBattleCreated(uint256 indexed battleId,address indexed player,uint256 indexed robotId,bytes32 movesHash,uint256 seedBlock,uint256 deadlineBlock)",
  "event SoloBattleResolved(uint256 indexed battleId,address indexed player,bool playerWon,uint256 playerHP,uint256 arenaHP,uint256 payout)"
];

const STARTERS = [
  { id: "starter-1", name: "TITAN-X", head: "Titan", armor: "Heavy", weapon: "Plasma", attack: 82, defense: 86, speed: 62, power: 94, upgradeLevel: 1 },
  { id: "starter-3", name: "STRIKER", head: "Combat", armor: "Light", weapon: "Laser", attack: 78, defense: 62, speed: 94, power: 72, upgradeLevel: 1 }
];
const STARTER_NFT = { name: "TITAN-X", head: "Combat", armor: "Heavy", weapon: "Plasma", attack: 82, defense: 86, speed: 62, power: 90 };
const BIOWAR = { id: "cpu-biowar", name: "BIOWAR", head: "Industrial", armor: "Gold", weapon: "Crusher", attack: 86, defense: 90, speed: 54, power: 82, upgradeLevel: 1 };
const ENTRY_STAKE = 20n * 10n ** 18n;
const SOLO_ARENA_PRIZE = 70n * 10n ** 18n;
const VAULT_FUND_AMOUNT = ethers.parseUnits("100", 18);
const CONTACT_DISTANCE_PX = 95;
const ROBOT_COLLISION_PX = 88;
const SEPOLIA_CHAIN_HEX = "0xaa36a7";

const state = {
  provider: null, signer: null, account: null, token: null, nft: null, arena: null,
  robots: [], opponent: "ai", entryType: "free", fighters: null, keys: new Set(),
  stakedMatch: null, activeBattle: null,
  frame: 0, lastFrame: 0, elapsed: 0, timer: 99, round: 1, clockAt: 0,
  particles: [], shockwaves: [], hitStop: 0, shake: 0,
  arenaSupportsSolo: false, vaultBalance: null, vaultTokenBalance: null, vaultRefreshId: 0,
  lastBalance: null, balanceAnimationTimer: 0,
  mintingMechNFT: false, running: false,
  canvasWidth: 0, canvasHeight: 0, dpr: 1, activeStakeStep: 0
};

const mechSpriteCache = new Map();

const $ = (id) => document.getElementById(id);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const safeError = (error) => error?.reason || error?.shortMessage || error?.message || String(error);

function setStatus(message) {
  const banner = $("statusBanner");
  if (banner) banner.textContent = message;
}

function shortAddress(address) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function formatMech(amount) {
  const [whole, fraction = ""] = ethers.formatEther(amount).split(".");
  const decimals = fraction.replace(/0+$/, "");
  return `${BigInt(whole).toLocaleString()}${decimals ? `.${decimals}` : ""}`;
}

function defaultRobot(player = "A") {
  return { ...(player === "A" ? STARTERS[0] : BIOWAR) };
}

function selectedRobot() {
  const value = $("robotSelect").value;
  return state.robots.find((robot) => robot.id === value) || STARTERS.find((robot) => robot.id === value) || defaultRobot("A");
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function buildMechSVG(side, pose = {}) {
  const isP1 = side === "A";
  const metalLight = isP1 ? "#ffffff" : "#fffbeb";
  const metalMid = isP1 ? "#cbd5e1" : "#fcd34d";
  const metalDark = isP1 ? "#475569" : "#92400e";
  const visorGlow = isP1 ? "#38bdf8" : "#f59e0b";
  const armAngle = pose.armAngle ?? 0;
  const legSwing = pose.legSwing ?? 0;
  const uid = `${side}-${Math.round(armAngle)}-${Math.round(legSwing)}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 320" width="200" height="320">
    <defs>
      <linearGradient id="chrome-${uid}" x1="0" y1="0" x2="1" y2="0.4">
        <stop offset="0%" stop-color="${metalDark}"/>
        <stop offset="28%" stop-color="${metalLight}"/>
        <stop offset="55%" stop-color="${metalMid}"/>
        <stop offset="82%" stop-color="${metalDark}"/>
        <stop offset="100%" stop-color="${metalLight}"/>
      </linearGradient>
      <linearGradient id="dome-${uid}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#334155"/>
        <stop offset="45%" stop-color="#090d14"/>
        <stop offset="100%" stop-color="#1e293b"/>
      </linearGradient>
    </defs>

    <!-- Left Leg -->
    <g transform="rotate(${-legSwing} 84 148)">
      <path d="M76 148 L92 148 L90 212 L79 212 Z" fill="url(#chrome-${uid})" stroke="#334155" stroke-width="1.2"/>
      <circle cx="84.5" cy="218" r="7.5" fill="#1e293b" stroke="#e2e8f0" stroke-width="1.6"/>
      <path d="M78 226 L91 226 L89 288 L80 288 Z" fill="url(#chrome-${uid})" stroke="#334155" stroke-width="1.2"/>
      <path d="M76 289 L92 289 L96 302 L73 302 Z" fill="url(#chrome-${uid})" stroke="#334155" stroke-width="1.3"/>
    </g>

    <!-- Right Leg -->
    <g transform="rotate(${legSwing} 116 148)">
      <path d="M108 148 L124 148 L121 212 L110 212 Z" fill="url(#chrome-${uid})" stroke="#334155" stroke-width="1.2"/>
      <circle cx="115.5" cy="218" r="7.5" fill="#1e293b" stroke="#e2e8f0" stroke-width="1.6"/>
      <path d="M109 226 L122 226 L120 288 L111 288 Z" fill="url(#chrome-${uid})" stroke="#334155" stroke-width="1.2"/>
      <path d="M108 289 L124 289 L129 302 L106 302 Z" fill="url(#chrome-${uid})" stroke="#334155" stroke-width="1.3"/>
    </g>

    <!-- Pelvis Actuator Assembly -->
    <rect x="78" y="130" width="44" height="15" rx="5" fill="url(#chrome-${uid})" stroke="#334155" stroke-width="1.2"/>
    <circle cx="84" cy="144" r="7" fill="#334155" stroke="#cbd5e1" stroke-width="1.5"/>
    <circle cx="116" cy="144" r="7" fill="#334155" stroke="#cbd5e1" stroke-width="1.5"/>

    <!-- Exposed Servo Core & Cables -->
    <rect x="85" y="105" width="30" height="24" rx="4" fill="#1e293b" stroke="#475569" stroke-width="1.1"/>
    <rect x="97" y="108" width="6" height="18" rx="2" fill="#ef4444" opacity="0.9"/>
    <path d="M80 124 Q100 132 120 124" fill="none" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round"/>

    <!-- Back Arm -->
    <g transform="rotate(${-armAngle * 0.35} 68 66)">
      <circle cx="68" cy="66" r="10" fill="url(#chrome-${uid})" stroke="#334155" stroke-width="1.2"/>
      <rect x="57" y="74" width="13" height="36" rx="5" transform="rotate(6 63 92)" fill="#334155" stroke="#94a3b8" stroke-width="1"/>
      <circle cx="60" cy="114" r="6.5" fill="#1e293b" stroke="#cbd5e1" stroke-width="1.5"/>
      <path d="M53 120 L65 120 L63 166 L54 166 Z" fill="url(#chrome-${uid})" stroke="#334155" stroke-width="1"/>
      <rect x="53" y="167" width="10" height="12" rx="3" fill="#f8fafc"/>
      <path d="M54 179 L53 190 M58 179 L58 192 M62 179 L63 189" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round"/>
    </g>

    <!-- Sculpted Chrome Chestplate -->
    <path d="M74 58 Q100 52 126 58 L121 104 Q100 110 79 104 Z" fill="url(#chrome-${uid})" stroke="#334155" stroke-width="1.3"/>
    <path d="M82 66 L100 72 L118 66" fill="none" stroke="#475569" stroke-width="1.5"/>

    <!-- Glossy Black Dome Head & Visor -->
    <rect x="92" y="46" width="16" height="12" rx="3" fill="#64748b"/>
    <rect x="85" y="10" width="30" height="39" rx="14" fill="url(#dome-${uid})" stroke="#94a3b8" stroke-width="1.3"/>
    <rect x="89" y="18" width="22" height="22" rx="6" fill="#0f172a" stroke="${visorGlow}" stroke-width="1.2"/>
    <path d="M93 22 Q100 20 107 22" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" opacity="0.65"/>

    <!-- Front Combat Arm -->
    <g transform="rotate(${armAngle} 132 66)">
      <circle cx="132" cy="66" r="10" fill="url(#chrome-${uid})" stroke="#334155" stroke-width="1.2"/>
      <rect x="130" y="74" width="13" height="36" rx="5" transform="rotate(-6 136 92)" fill="#334155" stroke="#94a3b8" stroke-width="1"/>
      <circle cx="140" cy="114" r="6.5" fill="#1e293b" stroke="#cbd5e1" stroke-width="1.5"/>
      <path d="M135 120 L147 120 L146 166 L137 166 Z" fill="url(#chrome-${uid})" stroke="#334155" stroke-width="1"/>
      <rect x="137" y="167" width="10" height="12" rx="3" fill="#f8fafc"/>
      <path d="M138 179 L137 189 M142 179 L142 192 M146 179 L147 190" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round"/>
    </g>
  </svg>`;
}

function getMechSprite(side, poseKey, armAngle, legSwing) {
  const key = `${side}:${poseKey}`;
  if (mechSpriteCache.has(key)) return mechSpriteCache.get(key);
  const img = new Image();
  const svg = buildMechSVG(side, { armAngle, legSwing });
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  mechSpriteCache.set(key, img);
  return img;
}

function renderFighterCard(container, robot, side) {
  const isP1 = side === "A";
  const stats = [["HP", 100], ["ATK", robot.attack], ["DEF", robot.defense], ["SPD", robot.speed]];

  container.innerHTML = `
    <div class="chrome-stage ${isP1 ? "" : "gold-tint"}" aria-hidden="true">
      <span class="robot-level">LV ${Number(robot.upgradeLevel || 1)}</span>
      ${buildMechSVG(side)}
    </div>

    <div class="mech-details">
      <h3>${escapeHTML(robot.name)}</h3>
      <small>${robot.id === "cpu-biowar" ? (state.opponent === "player" ? "PLAYER 2 · KEYBOARD" : "ARENA AI BOT") : robot.id.startsWith("starter-") ? "CHROME EXOSKELETON" : `MECH NFT #${escapeHTML(robot.id)}`}</small>
      <div class="stats-list">
        ${stats.map(([label, value]) => `
          <div class="stat-row">
            <span>${label}</span>
            <div class="stat-bar"><i style="width:${clamp(Number(value), 0, 100)}%"></i></div>
            <b>${value}</b>
          </div>`).join("")}
      </div>
    </div>`;
}

function updateLobbyCards() {
  renderFighterCard($("playerFighter"), selectedRobot(), "A");
  renderFighterCard($("opponentFighter"), defaultRobot("B"), "B");
  const isStake = state.entryType === "stake";
  document.body.classList.toggle("stake-selected", isStake);
  $("escrowBreakdown").hidden = !isStake;
  $("stakeTracker").hidden = !isStake;
  $("p2KeyboardHints").hidden = state.opponent !== "player";
  document.querySelectorAll("[data-entry]").forEach((button) => {
    const selected = button.dataset.entry === state.entryType;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  document.querySelectorAll("[data-opponent]").forEach((button) => {
    const selected = button.dataset.opponent === state.opponent;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  $("entryDescription").textContent = isStake
    ? "Single-wallet live stake · 20 MECH escrow -> win +90 MECH on Sepolia"
    : "Free practice · no tokens required";

  const panel = $("arenaDeploymentPanel");
  if (panel) {
    panel.hidden = false;
    $("deployedArenaAddress").textContent = BATTLE_ARENA_ADDRESS;
    $("deploymentStatus").textContent = state.arenaSupportsSolo
      ? `Active BattleArena ready at ${shortAddress(BATTLE_ARENA_ADDRESS)}.`
      : "Connect MetaMask on Sepolia.";
  }

  const mintAction = $("mintMechAction");
  if (mintAction) {
    mintAction.hidden = !state.account || !state.nft || state.robots.length > 0;
    $("mintMechBtn").disabled = state.mintingMechNFT;
  }

  updateBattleRecoveryUI();
}

function updateBattleRecoveryUI() {
  const active = state.activeBattle;
  const panel = $("battleRecoveryPanel");
  const activeCard = $("activeBattleCard");
  panel.hidden = !active;
  activeCard.hidden = !active;
  if (active) {
    $("activeBattleStatus").textContent = active.isSolo
      ? `ACTIVE SOLO STAKE MATCH · BATTLE #${active.id} · READY TO FIGHT & CLAIM +90 MECH`
      : `OPEN CHALLENGE · BATTLE #${active.id} · CANCEL TO REFUND 20 MECH`;
    $("cancelActiveBattleBtn").hidden = active.isSolo || active.status !== 0;
    $("expireSoloBattleBtn").hidden = !active.isSolo || !active.canExpire;
    $("enterArenaBtn").childNodes[0].textContent = `RESUME BATTLE #${active.id} `;
    $("enterArenaBtn").classList.add("resume-active");
  } else {
    $("enterArenaBtn").childNodes[0].textContent = "ENTER ARENA ";
    $("enterArenaBtn").classList.remove("resume-active");
  }
}

function setStakeStep(step, status) {
  const item = document.querySelector(`[data-stake-step="${step}"]`);
  if (!item) return;
  item.classList.remove("is-active", "is-complete", "is-error");
  if (status === "active") { item.classList.add("is-active"); state.activeStakeStep = step; }
  else if (status === "complete") { item.classList.add("is-complete"); if (state.activeStakeStep === step) state.activeStakeStep = 0; }
  else if (status === "error") { item.classList.add("is-error"); state.activeStakeStep = 0; }
}

function resetStakeTracker() {
  state.activeStakeStep = 0;
  document.querySelectorAll("[data-stake-step]").forEach((item) => item.classList.remove("is-active", "is-complete", "is-error"));
}

function setWalletUI(connected, message = "") {
  const telemetry = $("walletTelemetry");
  const connecting = !connected && /CONNECTING/i.test(message);
  telemetry.classList.toggle("is-connected", connected);
  telemetry.classList.toggle("is-connecting", connecting);
  $("walletNetwork").textContent = connected ? "SEPOLIA LIVE" : connecting ? "SEPOLIA · CONNECTING" : "WALLET OFFLINE";
  $("walletAddress").textContent = connected ? shortAddress(state.account) : connecting ? "WAITING FOR METAMASK" : "NO ACCOUNT";
  $("fightWallet").textContent = connected ? `SEPOLIA · ${shortAddress(state.account)}` : "SEPOLIA · WALLET OFFLINE";
  const connectBtn = $("connectWalletBtn");
  if (connectBtn) {
    connectBtn.textContent = connected ? `${shortAddress(state.account)}` : "Connect MetaMask";
    connectBtn.classList.toggle("is-connected", connected);
  }
}

function showBalanceIncrease(amount) {
  const formatted = `+${formatMech(amount)} MECH`;
  document.querySelectorAll(".balance-win-pop").forEach((badge) => {
    badge.textContent = formatted;
    badge.hidden = false;
  });
  document.querySelectorAll(".live-balance-pill, .pill-badge").forEach((pill) => {
    pill.classList.remove("balance-payout");
    void pill.offsetWidth;
    pill.classList.add("balance-payout");
  });
  if (state.balanceAnimationTimer) window.clearTimeout(state.balanceAnimationTimer);
  state.balanceAnimationTimer = window.setTimeout(() => {
    document.querySelectorAll(".balance-win-pop").forEach((badge) => { badge.hidden = true; });
    document.querySelectorAll(".live-balance-pill, .pill-badge").forEach((pill) => pill.classList.remove("balance-payout"));
    state.balanceAnimationTimer = 0;
  }, 4000);
}

async function updateBalance() {
  if (!state.token || !state.account) return;
  const [balance, vaultBalance] = await Promise.all([
    state.token.balanceOf(state.account),
    state.token.balanceOf(BATTLE_ARENA_ADDRESS)
  ]);
  const previousBalance = state.lastBalance;
  state.lastBalance = balance;
  state.vaultTokenBalance = vaultBalance;
  const formatted = `${formatMech(balance)} MECH`;
  const formattedVault = `${formatMech(vaultBalance)} MECH`;
  $("mechBalance").textContent = formatted;
  $("arenaMechBalance").textContent = formatted;
  $("vaultBalanceHeader").textContent = formattedVault;
  $("arenaVaultBalance").textContent = formattedVault;
  $("lobbyBalance").textContent = formatted;
  $("fightWallet").textContent = `SEPOLIA · ${formatted} · ${shortAddress(state.account)}`;
  $("claimTokensBtn").hidden = balance !== 0n;
  if (previousBalance !== null && balance > previousBalance) {
    showBalanceIncrease(balance - previousBalance);
  }
}

async function refreshVaultStatus(showFundedMessage = false) {
  const requestId = ++state.vaultRefreshId;
  const button = $("fundVaultBtn");
  button.hidden = true;
  if (!state.account || !state.arena || !state.token) return false;
  try {
    const [availableBalance, tokenBalance] = await Promise.all([
      state.arena.availableRewardBalance(),
      state.token.balanceOf(BATTLE_ARENA_ADDRESS)
    ]);
    if (requestId !== state.vaultRefreshId) return false;
    state.vaultBalance = availableBalance;
    state.vaultTokenBalance = tokenBalance;
    $("vaultBalanceHeader").textContent = `${formatMech(tokenBalance)} MECH`;
    $("arenaVaultBalance").textContent = `${formatMech(tokenBalance)} MECH`;
    const isUnderfunded = availableBalance < SOLO_ARENA_PRIZE;
    button.hidden = !isUnderfunded;
    button.disabled = false;
    if (showFundedMessage && !isUnderfunded) setStatus("Vault Funded! Ready for 20 MECH -> +90 MECH Live Battles.");
    return true;
  } catch (error) {
    console.error(error);
    button.hidden = false;
    return false;
  }
}

async function loadOwnedRobots(preferredId = "") {
  const ids = await state.nft.getRobotsByOwner(state.account);
  const owned = [];
  for (const tokenId of ids) {
    const robot = await state.nft.getRobot(tokenId);
    owned.push({
      id: tokenId.toString(), name: robot.name, head: robot.head, armor: robot.armor,
      weapon: robot.weapon, attack: Number(robot.attack), defense: Number(robot.defense),
      speed: Number(robot.speed), power: Number(robot.power), upgradeLevel: Number(robot.upgradeLevel)
    });
  }
  state.robots = owned;
  const select = $("robotSelect");
  if (owned.length) {
    select.innerHTML = owned.map((robot) => `<option value="${escapeHTML(robot.id)}">#${escapeHTML(robot.id)} · ${escapeHTML(robot.name)}</option>`).join("");
    if (preferredId && owned.some((robot) => robot.id === String(preferredId))) select.value = String(preferredId);
    setStatus(`Ready! ${owned.length} Mech NFT${owned.length === 1 ? "" : "s"} loaded on Sepolia.`);
  } else {
    select.innerHTML = STARTERS.map((robot) => `<option value="${robot.id}">#${robot.id.slice(8)} · ${robot.name} · STARTER</option>`).join("");
    setStatus("No Mech NFTs found. Mint one below for on-chain stakes, or play Free Practice.");
  }
  updateLobbyCards();
}

async function scanWalletBattles() {
  if (!state.account || !state.arena) {
    state.activeBattle = null;
    updateBattleRecoveryUI();
    return;
  }
  try {
    const account = state.account.toLowerCase();
    const robotId = String(selectedRobot().id);
    const nextBattleId = BigInt(await state.arena.nextBattleId());
    let found = null;
    for (let id = nextBattleId - 1n; id >= 1n; id--) {
      const b = await state.arena.getBattle(id);
      const status = Number(b.status ?? b[10]);
      if (status !== 0 && status !== 1) continue;
      const playerA = String(b.playerA ?? b[1]).toLowerCase();
      const robotA = String(b.robotA ?? b[3]);
      if (playerA === account && robotA === robotId) {
        const solo = await state.arena.getSoloBattle(id);
        const isSolo = Boolean(solo.isSolo ?? solo[0]);
        const currentBlock = await state.provider.getBlockNumber();
        const deadlineBlock = BigInt(solo.deadlineBlock ?? solo[3] ?? 0);
        found = {
          id: id.toString(),
          robotAId: robotA,
          status,
          isSolo,
          seedBlock: String(solo.seedBlock ?? solo[2] ?? 0),
          deadlineBlock: String(deadlineBlock),
          canExpire: isSolo && BigInt(currentBlock) > deadlineBlock
        };
        break;
      }
    }
    state.activeBattle = found;
    updateBattleRecoveryUI();
  } catch (error) {
    console.error("Battle scan error:", error);
  }
}

async function ensureSepoliaNetwork() {
  const chainId = String(await window.ethereum.request({ method: "eth_chainId" })).toLowerCase();
  if (chainId !== SEPOLIA_CHAIN_HEX) {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: SEPOLIA_CHAIN_HEX }]
    });
  }
}

async function autoConnectWallet() {
  if (!window.ethereum) {
    setWalletUI(false, "METAMASK NOT DETECTED");
    setStatus("MetaMask was not detected. Install MetaMask to play on Sepolia.");
    return;
  }
  try {
    state.provider = new ethers.BrowserProvider(window.ethereum);
    setWalletUI(false, "CONNECTING");
    let accounts = await window.ethereum.request({ method: "eth_accounts" });
    if (!accounts || !accounts.length) {
      accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    }
    await ensureSepoliaNetwork();
    state.provider = new ethers.BrowserProvider(window.ethereum);
    state.signer = await state.provider.getSigner(accounts[0]);
    state.account = ethers.getAddress(await state.signer.getAddress());
    state.token = new ethers.Contract(MECH_TOKEN_ADDRESS, MECH_TOKEN_ABI, state.signer);
    state.nft = new ethers.Contract(MECH_NFT_ADDRESS, MECH_NFT_ABI, state.signer);
    state.arena = new ethers.Contract(BATTLE_ARENA_ADDRESS, BATTLE_ARENA_ABI, state.signer);
    state.arenaSupportsSolo = true;
    setWalletUI(true);
    await Promise.all([updateBalance(), loadOwnedRobots()]);
    await refreshVaultStatus();
    await scanWalletBattles();
  } catch (error) {
    console.error(error);
    setWalletUI(false);
    setStatus(`Wallet connection failed: ${safeError(error)}`);
  }
}

async function connectMetaMaskInteractive() {
  if (!window.ethereum) {
    setWalletUI(false, "METAMASK NOT DETECTED");
    setStatus("MetaMask was not detected. Install MetaMask to play on Sepolia.");
    return;
  }
  try {
    setWalletUI(false, "CONNECTING");
    setStatus("Requesting MetaMask account connection…");
    await window.ethereum.request({
      method: "wallet_requestPermissions",
      params: [{ eth_accounts: {} }]
    });
    state.lastBalance = null;
    await autoConnectWallet();
  } catch (error) {
    await autoConnectWallet();
  }
}

async function claimStarterTokens() {
  if (!state.token) return;
  try {
    $("claimTokensBtn").disabled = true;
    setStatus("Confirm 1,000 MECH claim in MetaMask…");
    const tx = await state.token.claimStarterTokens();
    await tx.wait();
    await updateBalance();
    setStatus("1,000 MECH claimed successfully!");
  } catch (error) {
    setStatus(`Claim failed: ${safeError(error)}`);
  } finally {
    $("claimTokensBtn").disabled = false;
  }
}

async function fundBattleArenaVault() {
  if (!state.token || !state.account) return;
  const btn = $("fundVaultBtn");
  btn.disabled = true;
  try {
    setStatus("Funding Arena Vault with 100 MECH… Confirm in MetaMask.");
    const tx = await state.token.transfer(BATTLE_ARENA_ADDRESS, VAULT_FUND_AMOUNT);
    await tx.wait();
    await updateBalance();
    await refreshVaultStatus(true);
  } catch (error) {
    setStatus(`Vault funding failed: ${safeError(error)}`);
  } finally {
    btn.disabled = false;
  }
}

async function mintStarterMechNFT() {
  if (!state.nft || !state.token || !state.account || state.mintingMechNFT) return;
  state.mintingMechNFT = true;
  updateLobbyCards();
  try {
    const fee = await state.nft.MINT_FEE();
    const allowance = await state.token.allowance(state.account, MECH_NFT_ADDRESS);
    if (allowance < fee) {
      setStatus("Approving 50 MECH mint fee in MetaMask…");
      const appTx = await state.token.approve(MECH_NFT_ADDRESS, fee);
      await appTx.wait();
    }
    setStatus("Minting your Mech NFT on Sepolia…");
    const tx = await state.nft.mintRobot(
      STARTER_NFT.name, STARTER_NFT.head, STARTER_NFT.armor, STARTER_NFT.weapon,
      STARTER_NFT.attack, STARTER_NFT.defense, STARTER_NFT.speed, STARTER_NFT.power
    );
    await tx.wait();
    await updateBalance();
    await loadOwnedRobots();
    setStatus("Mech NFT Minted! Ready for 20 MECH -> +90 MECH Stake Battles.");
  } catch (error) {
    setStatus(`Mint failed: ${safeError(error)}`);
  } finally {
    state.mintingMechNFT = false;
    updateLobbyCards();
  }
}

async function cancelActiveBattle() {
  const battle = state.activeBattle;
  if (!battle || battle.isSolo || battle.status !== 0) return;
  try {
    $("cancelActiveBattleBtn").disabled = true;
    setStatus(`Cancelling Battle #${battle.id} and refunding 20 MECH…`);
    const tx = await state.arena.cancelChallenge(battle.id);
    await tx.wait();
    await updateBalance();
    await refreshVaultStatus();
    await scanWalletBattles();
    setStatus(`Battle #${battle.id} cancelled and 20 MECH refunded!`);
  } catch (error) {
    setStatus(`Cancel failed: ${safeError(error)}`);
  } finally {
    $("cancelActiveBattleBtn").disabled = false;
  }
}

async function expireSoloBattle() {
  const battle = state.activeBattle;
  if (!battle || !battle.isSolo) return;
  try {
    $("expireSoloBattleBtn").disabled = true;
    setStatus(`Unlocking Mech from expired Battle #${battle.id}…`);
    const tx = await state.arena.expireSoloBattle(battle.id);
    await tx.wait();
    await updateBalance();
    await refreshVaultStatus();
    await scanWalletBattles();
    setStatus(`Mech unlocked and ready!`);
  } catch (error) {
    setStatus(`Expire failed: ${safeError(error)}`);
  } finally {
    $("expireSoloBattleBtn").disabled = false;
  }
}

async function enterArena() {
  if (state.entryType === "free") {
    state.stakedMatch = null;
    beginLiveFight(false);
    return;
  }

  if (!state.account || !state.arena || !state.token) {
    await autoConnectWallet();
    if (!state.account || !state.arena || !state.token) {
      setStatus("Connect MetaMask on Sepolia before starting an on-chain stake match.");
      return;
    }
  }
  const robot = selectedRobot();
  if (robot.id.startsWith("starter-")) {
    setStatus("Click [ ⚡ Mint Chrome Mech NFT ] first — on-chain stakes require an owned Mech NFT.");
    return;
  }

  try {
    $("enterArenaBtn").disabled = true;
    resetStakeTracker();
    $("stakeTracker").hidden = false;

    if (state.activeBattle?.isSolo && !state.activeBattle.canExpire) {
      const savedRaw = localStorage.getItem(`mechverse.liveStake.${state.activeBattle.id}`);
      if (savedRaw) {
        state.stakedMatch = JSON.parse(savedRaw);
        beginLiveFight(true);
        return;
      }
    }

    setStakeStep(1, "active");
    const balance = await state.token.balanceOf(state.account);
    if (balance < ENTRY_STAKE) throw new Error("You need at least 20 MECH in your wallet.");
    const vaultAvail = await state.arena.availableRewardBalance();
    if (vaultAvail < SOLO_ARENA_PRIZE) {
      throw new Error("Arena Vault needs at least 70 MECH. Click [ + Fund Vault (100) ] in the top bar first.");
    }

    const allowance = await state.token.allowance(state.account, BATTLE_ARENA_ADDRESS);
    if (allowance < ENTRY_STAKE) {
      setStatus("Step 1/2: Approve 20 MECH in MetaMask…");
      const approveTx = await state.token.approve(BATTLE_ARENA_ADDRESS, ENTRY_STAKE);
      await approveTx.wait();
    }
    setStakeStep(1, "complete");

    setStakeStep(2, "active");
    const salt = ethers.hexlify(ethers.randomBytes(32));
    const initialMoves = [3, 1, 3, 2, 1];
    const movesHash = ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(["uint8[]", "bytes32"], [initialMoves, salt])
    );

    setStatus("Step 2/2: Confirm 20 MECH Stake Lock in MetaMask…");
    const tx = await state.arena.createSoloBattle(robot.id, movesHash);
    const receipt = await tx.wait(1);

    const iface = new ethers.Interface(BATTLE_ARENA_ABI);
    let battleId = "";
    let seedBlock = 0;
    for (const log of receipt.logs || []) {
      if (log.address.toLowerCase() !== BATTLE_ARENA_ADDRESS.toLowerCase()) continue;
      try {
        const parsed = iface.parseLog(log);
        if (parsed?.name === "SoloBattleCreated") {
          battleId = String(parsed.args.battleId ?? parsed.args[0]);
          seedBlock = Number(parsed.args.seedBlock ?? parsed.args[4]);
        }
      } catch {}
    }
    if (!battleId) {
      const nextId = BigInt(await state.arena.nextBattleId());
      battleId = String(nextId - 1n);
    }

    state.stakedMatch = {
      id: battleId,
      robotId: robot.id,
      moves: initialMoves,
      salt,
      seedBlock,
      settled: false
    };
    localStorage.setItem(`mechverse.liveStake.${battleId}`, JSON.stringify(state.stakedMatch));

    await updateBalance();
    await refreshVaultStatus();
    await scanWalletBattles();
    setStakeStep(2, "complete");
    setStakeStep(3, "active");
    beginLiveFight(true);
  } catch (error) {
    console.error(error);
    if (state.activeStakeStep) setStakeStep(state.activeStakeStep, "error");
    setStatus(`Stake setup failed: ${safeError(error)}`);
  } finally {
    $("enterArenaBtn").disabled = false;
  }
}

function normalizeFighter(robot, x, direction) {
  return {
    ...robot, x, vx: 0, direction, hp: 100, energy: 0, block: false, walking: false,
    punch: 0, punchDone: false, cooldown: 0, special: 0, hitFlash: 0, fall: 0,
    jumpTime: 0, jumpHeight: 0, dustAt: 0, aiAt: 0, retreatUntil: 0
  };
}

function beginLiveFight(isStaked) {
  state.timer = 99;
  state.round = 1;
  state.clockAt = performance.now();
  state.elapsed = 0;
  state.hitStop = 0;
  state.shake = 0;
  state.particles = [];
  state.shockwaves = [];
  const robotA = selectedRobot();
  const robotB = defaultRobot("B");
  state.fighters = { A: normalizeFighter(robotA, .32, 1), B: normalizeFighter(robotB, .68, -1) };
  state.fighters.A.energy = 25;
  state.fighters.B.energy = 25;
  state.running = true;

  $("hudNameA").textContent = robotA.name;
  $("hudNameB").textContent = state.opponent === "ai" ? robotB.name : `${robotB.name} · P2`;
  $("hudMetaA").textContent = robotA.id.startsWith("starter-") ? "PLAYER 1" : `MECH NFT #${robotA.id}`;
  $("hudMetaB").textContent = state.opponent === "ai" ? "SMART AI BOT" : "PLAYER 2 · KEYBOARD";
  $("roundStatus").textContent = isStaked ? `BATTLE #${state.stakedMatch.id}` : "ROUND 1";
  $("matchTimer").textContent = "0:99";
  $("fightStatus").textContent = isStaked
    ? "20 MECH LOCKED! USE KEYBOARD TO WIN +90 MECH!"
    : "FIGHT! USE LAPTOP KEYS TO STRIKE.";
  $("chainPotBadge").hidden = !isStaked;
  $("settleSoloBtn").hidden = true;
  $("balanceBreakdown").hidden = true;
  $("resultOverlay").hidden = true;
  $("koFlash").classList.remove("show");
  $("koFlash").textContent = "K.O.!";

  document.querySelectorAll("[data-control], [data-action]").forEach((button) => {
    const isP2 = button.dataset.control?.startsWith("b-") || button.dataset.action?.startsWith("b-");
    button.disabled = state.opponent === "ai" && isP2;
  });

  showScreen("arena");
  updateHud("A", state.fighters.A);
  updateHud("B", state.fighters.B);
  $("fightCanvas").focus({ preventScroll: true });
  if (state.frame) cancelAnimationFrame(state.frame);
  state.lastFrame = 0;
  state.frame = requestAnimationFrame(gameFrame);
}

async function settleStakedMatch() {
  const match = state.stakedMatch;
  if (!match || match.settled || !state.arena || !state.token) return;
  const btn = $("settleSoloBtn");
  btn.disabled = true;
  const previousBalance = state.lastBalance ?? await state.token.balanceOf(state.account);
  try {
    $("rewardNote").textContent = "Verifying & claiming +90 MECH on Sepolia… Confirm in MetaMask.";
    const tx = await state.arena.settleSoloBattle(match.id, match.moves, match.salt);
    const receipt = await tx.wait(1);
    match.settled = true;
    localStorage.removeItem(`mechverse.liveStake.${match.id}`);

    const iface = new ethers.Interface(BATTLE_ARENA_ABI);
    let payout = 0n;
    let didWin = false;
    for (const log of receipt.logs || []) {
      if (log.address.toLowerCase() !== BATTLE_ARENA_ADDRESS.toLowerCase()) continue;
      try {
        const parsed = iface.parseLog(log);
        if (parsed?.name === "SoloBattleResolved") {
          didWin = Boolean(parsed.args.playerWon ?? parsed.args[2]);
          payout = BigInt(parsed.args.payout ?? parsed.args[5] ?? 0n);
        }
      } catch {}
    }

    state.lastBalance = previousBalance;
    await updateBalance();
    await refreshVaultStatus();
    await scanWalletBattles();

    if (didWin && payout > 0n) {
      $("rewardLine").innerHTML = `+${formatMech(payout)} <small>MECH</small>`;
      $("balanceBreakdown").textContent =
        `Previous Balance: ${formatMech(previousBalance)} MECH  →  Reward Won: +${formatMech(payout)} MECH  →  New Balance: ${formatMech(state.lastBalance)} MECH`;
      $("balanceBreakdown").hidden = false;
      $("rewardNote").textContent = "Confirmed on Sepolia! +90 MECH added directly to your wallet balance.";
      setStatus(`Victory settled! +90 MECH added to your wallet.`);
    } else {
      $("rewardLine").innerHTML = `0 <small>MECH</small>`;
      $("rewardNote").textContent = "On-chain settlement completed and your Mech NFT is unlocked.";
    }
    btn.hidden = true;
    $("playAgainBtn").textContent = "RETURN TO LOBBY";
    $("playAgainBtn").hidden = false;
  } catch (error) {
    console.error(error);
    btn.disabled = false;
    $("rewardNote").textContent = `Claim failed: ${safeError(error)}`;
  }
}

function finishLiveFight(winner, decision = false) {
  if (!state.running) return;
  state.running = false;
  const defeated = state.fighters[winner === "A" ? "B" : "A"];
  defeated.fall = .9;
  defeated.knockedOut = true;
  $("koFlash").textContent = decision ? "TIME!" : "K.O.!";
  $("koFlash").classList.remove("show");
  void $("koFlash").offsetWidth;
  $("koFlash").classList.add("show");
  $("fightStatus").textContent = decision ? "TIME!" : "KNOCKOUT!";

  const isStaked = Boolean(state.stakedMatch);
  const player1Won = winner === "A";

  window.setTimeout(() => {
    $("balanceBreakdown").hidden = true;
    if (isStaked) {
      $("resultKicker").textContent = `SEPOLIA STAKE MATCH · BATTLE #${state.stakedMatch.id}`;
      $("resultTitle").textContent = player1Won ? "VICTORY!" : "DEFEAT";
      $("resultSubtitle").textContent = `${state.fighters[winner].name} WINS THE RING`;
      $("rewardLine").innerHTML = player1Won ? '+90 <small>MECH</small>' : '−20 <small>MECH</small>';
      $("rewardNote").textContent = player1Won
        ? "You won the live match! Click below to settle on Sepolia and transfer +90 MECH into your wallet."
        : "Player 2 won this round. Click below to settle on Sepolia and unlock your Mech NFT.";
      $("settleSoloBtn").textContent = player1Won
        ? "Claim +90 MECH On-Chain"
        : "Settle Match & Unlock Mech";
      $("settleSoloBtn").hidden = false;
      $("settleSoloBtn").disabled = false;
      $("playAgainBtn").hidden = true;
    } else {
      $("resultKicker").textContent = "FREE PRACTICE COMPLETE";
      $("resultTitle").textContent = decision ? "TIME!" : "K.O.!";
      $("resultSubtitle").textContent = `${state.fighters[winner].name} WINS`;
      $("rewardLine").innerHTML = "PRACTICE <small>ONLY</small>";
      $("rewardNote").textContent = "Switch to [ 20 MECH Stake → Win 90 MECH ] in the lobby to play for rewards!";
      $("settleSoloBtn").hidden = true;
      $("playAgainBtn").textContent = "Play Again ↻";
      $("playAgainBtn").hidden = false;
    }
    $("resultOverlay").hidden = false;
  }, 620);
}

function showScreen(screen) {
  const isArena = screen === "arena";
  document.body.classList.toggle("in-arena", isArena);
  $("lobbyScreen").hidden = isArena;
  $("arenaScreen").hidden = !isArena;
  if (isArena) {
    resizeCanvas();
    requestAnimationFrame(resizeCanvas);
  }
}

function returnToLobby() {
  state.running = false;
  state.keys.clear();
  if (state.frame) cancelAnimationFrame(state.frame);
  state.frame = 0;
  $("chainPotBadge").hidden = true;
  showScreen("lobby");
  scanWalletBattles();
}

function startAgain() {
  if (state.stakedMatch) {
    returnToLobby();
    return;
  }
  beginLiveFight(false);
}

function startDash(player) {
  if (!state.running || (player === "B" && state.opponent === "ai")) return;
  const fighter = state.fighters?.[player];
  if (!fighter || fighter.jumpTime > 0 || fighter.fall > 0) return;
  const opponent = state.fighters[player === "A" ? "B" : "A"];
  fighter.jumpTime = .5;
  fighter.vx = Math.sign(opponent.x - fighter.x) * (2.5 + fighter.speed / 100);
  fighter.walking = true;
  $("fightStatus").textContent = `${player === "A" ? "P1" : "P2"} DASH!`;
}

function resizeCanvas() {
  const canvas = $("fightCanvas");
  const stage = canvas?.parentElement;
  if (!canvas || !stage || $("arenaScreen").hidden) return;
  const rect = stage.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.canvasWidth = rect.width;
  state.canvasHeight = rect.height;
  canvas.width = Math.round(rect.width * state.dpr);
  canvas.height = Math.round(rect.height * state.dpr);
  const context = canvas.getContext("2d");
  context.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
}

function gameFrame(timestamp) {
  if ($("arenaScreen").hidden) return;
  const dt = state.lastFrame ? Math.min((timestamp - state.lastFrame) / 1000, .04) : 0;
  state.lastFrame = timestamp;
  state.elapsed = timestamp / 1000;
  if (state.running && state.hitStop <= 0) updateFight(dt, timestamp);
  else if (state.hitStop > 0) state.hitStop -= dt;
  if (!state.running) {
    for (const fighter of Object.values(state.fighters || {})) {
      if (fighter.knockedOut && fighter.fall > 0) fighter.fall = Math.max(0, fighter.fall - dt);
    }
  }
  drawArena(timestamp);
  state.frame = requestAnimationFrame(gameFrame);
}

function updateFight(dt, timestamp) {
  const a = state.fighters.A;
  const b = state.fighters.B;
  if (!a || !b) return;
  updateAI(b, a, dt, timestamp);
  for (const [player, fighter] of [["A", a], ["B", b]]) {
    const input = state.keys;
    const defender = player === "A" ? b : a;
    fighter.x = clamp(fighter.x, .08, .92);
    fighter.direction = player === "A" ? 1 : -1;
    if (fighter.attackAction) {
      fighter.walking = fighter.attackAction.phase === "lunge" || fighter.attackAction.phase === "recovery";
      advanceAttack(player, fighter, defender, dt);
    } else {
      const left = input.has(`${player}-left`);
      const right = input.has(`${player}-right`);
      const direction = Number(right) - Number(left);
      fighter.walking = direction !== 0 && !fighter.fall;
      const acceleration = 2.8 + fighter.speed / 65;
      fighter.vx += direction * acceleration * dt;
      if (!direction) fighter.vx *= Math.exp(-7 * dt);
      fighter.vx = clamp(fighter.vx, -1.05 - fighter.speed / 220, 1.05 + fighter.speed / 220);
      if (fighter.fall) {
        fighter.fall = Math.max(0, fighter.fall - dt);
        fighter.vx *= .94;
      } else fighter.x += fighter.vx * dt;
    }
    fighter.x = clamp(fighter.x, .08, .92);
    fighter.cooldown = Math.max(0, fighter.cooldown - dt);
    if (fighter.jumpTime > 0) {
      fighter.jumpTime = Math.max(0, fighter.jumpTime - dt);
      fighter.jumpHeight = Math.sin(Math.PI * (1 - fighter.jumpTime / .5)) * 62;
    } else fighter.jumpHeight = 0;
    if (!fighter.attackAction) fighter.punch = Math.max(0, fighter.punch - dt);
    fighter.hitFlash = Math.max(0, fighter.hitFlash - dt);
    fighter.special = Math.max(0, fighter.special - dt);
    fighter.energy = Math.min(100, fighter.energy + dt * 1.5);
    fighter.block = input.has(`${player}-block`) && !fighter.fall && !fighter.attackAction;
    if (fighter.walking && timestamp - fighter.dustAt > 190) {
      fighter.dustAt = timestamp;
      addParticles(fighter.x * state.canvasWidth, state.canvasHeight * .82, 3, player === "A" ? "#73dcd0" : "#ff986d", "dust");
    }
    updateHud(player, fighter);
  }
  const gap = ROBOT_COLLISION_PX / Math.max(1, state.canvasWidth);
  if (b.x - a.x < gap) {
    const midpoint = (a.x + b.x) / 2;
    a.x = midpoint - gap / 2;
    b.x = midpoint + gap / 2;
    a.vx = Math.min(0, a.vx);
    b.vx = Math.max(0, b.vx);
  }
  updateParticles(dt);
  state.shockwaves = state.shockwaves.filter((wave) => (wave.age += dt) < wave.duration);
  if (timestamp - state.clockAt >= 1000) {
    state.clockAt = timestamp;
    state.timer--;
    $("matchTimer").textContent = `0:${String(Math.max(0, state.timer)).padStart(2, "0")}`;
    if (state.timer <= 0) finishLiveFight(a.hp >= b.hp ? "A" : "B", true);
  }
}

function advanceAttack(player, attacker, defender, dt) {
  const attack = attacker.attackAction;
  const width = Math.max(1, state.canvasWidth);
  const contactGap = CONTACT_DISTANCE_PX / width;
  const targetX = clamp(defender.x - attacker.direction * contactGap, .08, .92);
  attack.elapsed += dt;
  if (attack.phase === "lunge") {
    const delta = targetX - attacker.x;
    if (Math.abs(delta) * width <= 5) {
      attacker.x = targetX;
      attacker.vx = 0;
      attack.phase = "windup";
      attack.elapsed = 0;
      return;
    }
    const stepSpeed = 4.1 + attacker.speed * .012;
    attacker.x += Math.sign(delta) * Math.min(Math.abs(delta), stepSpeed * dt);
    attacker.vx = Math.sign(delta) * stepSpeed;
    attack.extension = 0;
    return;
  }
  if (attack.phase === "windup") {
    attack.extension = clamp(attack.elapsed / .075, 0, 1) * -.24;
    if (attack.elapsed >= .075) { attack.phase = "impact"; attack.elapsed = 0; attack.extension = 0; }
    return;
  }
  if (attack.phase === "impact") {
    attack.extension = clamp(attack.elapsed / .07, 0, 1);
    attacker.punch = 1 - attack.extension * .25;
    if (attack.elapsed >= .045 && Math.abs(defender.x - attacker.x) * width <= CONTACT_DISTANCE_PX + 8) {
      if (defender.jumpHeight > 38) {
        $("fightStatus").textContent = "DASH EVADE!";
        attack.phase = "recovery";
        attack.elapsed = 0;
        return;
      }
      applyHit(player, attacker, defender, attack.kind === "special"
        ? Math.round(14 + attacker.power * .12)
        : Math.round(15 + attacker.attack * .11), attack.kind === "special");
      attack.comboHits++;
      attack.elapsed = 0;
      attack.phase = attack.kind === "special" && attack.comboHits < 3 ? "comboPause" : "recovery";
    } else if (attack.elapsed > .16) {
      attack.phase = "lunge";
      attack.elapsed = 0;
    }
    return;
  }
  if (attack.phase === "comboPause") {
    attack.extension = 0;
    if (attack.elapsed >= .14) { attack.phase = "impact"; attack.elapsed = 0; }
    return;
  }
  if (attack.phase === "recovery") {
    attack.extension = 0;
    const retreat = attack.originX - attacker.x;
    if (Math.abs(retreat) * width <= 5 || attack.elapsed > .48) {
      attacker.x = Math.abs(retreat) * width <= 5 ? attack.originX : attacker.x;
      attacker.attackAction = null;
      attacker.punch = 0;
      attacker.vx = 0;
    } else {
      attacker.x += Math.sign(retreat) * Math.min(Math.abs(retreat), 1.8 * dt);
    }
  }
}

function updateAI(ai, player, dt, timestamp) {
  if (state.opponent !== "ai" || ai.fall) return;
  const distance = player.x - ai.x;
  if (Math.abs(distance) > .21) {
    state.keys.delete("B-left");
    state.keys.delete("B-right");
    state.keys.delete("B-block");
    state.keys.add(distance > 0 ? "B-right" : "B-left");
    ai.block = false;
  } else {
    state.keys.delete("B-left");
    state.keys.delete("B-right");
    if (timestamp > ai.aiAt) {
      ai.aiAt = timestamp + 820 + Math.random() * 450;
      if (ai.energy >= 100 && Math.random() > .45) startAttack("B", "special", true);
      else if (Math.random() > .28) startAttack("B", "punch", true);
    }
  }
}

function startAttack(player, action, fromAI = false) {
  if (!state.running) return;
  if (player === "B" && state.opponent === "ai" && !fromAI) return;
  const fighter = state.fighters?.[player];
  if (!fighter || fighter.cooldown > 0 || fighter.fall) return;
  if (action === "block") {
    state.keys.add(`${player}-block`);
    window.setTimeout(() => state.keys.delete(`${player}-block`), 650);
    return;
  }
  state.keys.delete(`${player}-block`);
  if (action === "special") {
    if (fighter.energy < 100 || fighter.special > 0 || fighter.attackAction) {
      $("fightStatus").textContent = "SPECIAL NEEDS FULL SP BAR!";
      return;
    }
    fighter.energy = 0;
  }
  fighter.attackAction = {
    kind: action === "special" ? "special" : "punch",
    phase: "lunge",
    elapsed: 0,
    originX: fighter.x,
    comboHits: 0,
    extension: 0
  };
  fighter.special = action === "special" ? .9 : 0;
  fighter.cooldown = action === "special" ? 1.25 : .55;
  $("fightStatus").textContent = action === "special" ? "OVERDRIVE PLASMA!" : "CLOSING IN…";
}

function applyHit(player, attacker, defender, baseDamage, special) {
  if (!state.running) return;
  const opponentKey = player === "A" ? "B" : "A";
  const mitigatedDamage = Math.max(6, baseDamage - Math.round(defender.defense * .035));
  const damage = Math.max(3, Math.round(mitigatedDamage * (defender.block ? .25 : 1)));
  defender.hp = Math.max(0, defender.hp - damage);
  defender.hitFlash = .2;
  defender.attackAction = null;
  defender.punch = 0;
  defender.vx += attacker.direction * .82;
  attacker.energy = Math.min(100, attacker.energy + 20);
  defender.energy = Math.min(100, defender.energy + 12);
  state.hitStop = .05;
  state.shake = special ? .56 : .26;
  const x = (defender.x * state.canvasWidth) - attacker.direction * 24;
  const y = state.canvasHeight * .5;
  state.shockwaves.push({ x, y, age: 0, duration: .42, color: special ? "#ffe17b" : "#ff9d45" });
  addParticles(x, y, special ? 28 : 18, special ? "#ffe17b" : "#ff9d45", "spark");
  showDamage(x, y, `-${damage} HP`, defender.block ? "BLOCKED" : "");
  $("fightStatus").textContent = defender.block ? "BLOCKED!" : special ? "PLASMA HIT!" : "CLEAN HIT!";
  updateHud(opponentKey, defender);
  if (defender.hp <= 0) finishLiveFight(player);
}

function updateHud(player, fighter) {
  const percent = clamp(fighter.hp, 0, 100);
  $(`hpBar${player}`).style.width = `${percent}%`;
  const trail = $(`hpTrail${player}`);
  if (Number.parseFloat(trail.style.width || "100") > percent) {
    window.setTimeout(() => { trail.style.width = `${percent}%`; }, 120);
  } else trail.style.width = `${percent}%`;
  $(`energyBar${player}`).style.width = `${clamp(fighter.energy, 0, 100)}%`;
}

function showDamage(x, y, amount, note) {
  const popup = document.createElement("span");
  popup.className = "damage-popup";
  popup.textContent = note ? `${amount} · ${note}` : amount;
  popup.style.left = `${x}px`;
  popup.style.top = `${y}px`;
  $("damageLayer").appendChild(popup);
  window.setTimeout(() => popup.remove(), 900);
}

function addParticles(x, y, count, color, type) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = type === "dust" ? 30 + Math.random() * 45 : 55 + Math.random() * 210;
    state.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - (type === "dust" ? 7 : 40),
      life: .35 + Math.random() * .52, maxLife: .9, color, type, radius: 1.5 + Math.random() * 3
    });
  }
}

function updateParticles(dt) {
  state.particles = state.particles.filter((particle) => {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += particle.type === "dust" ? -5 * dt : 170 * dt;
    return particle.life > 0;
  });
}

function drawArena(timestamp) {
  const canvas = $("fightCanvas");
  const context = canvas.getContext("2d");
  const width = state.canvasWidth || canvas.clientWidth;
  const height = state.canvasHeight || canvas.clientHeight;
  if (!width || !height) return;
  context.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  context.clearRect(0, 0, width, height);
  context.save();
  if (state.shake > 0) {
    const strength = state.shake * 9;
    context.translate((Math.random() - .5) * strength, (Math.random() - .5) * strength);
    state.shake = Math.max(0, state.shake - .025);
  }
  drawStadium(context, width, height, timestamp / 1000);
  if (state.fighters) {
    const floor = height * .81;
    const scale = clamp(height / 540, .55, 1.08);
    drawFighter(context, state.fighters.A, width * state.fighters.A.x, floor, scale, "A", timestamp / 1000);
    drawFighter(context, state.fighters.B, width * state.fighters.B.x, floor, scale, "B", timestamp / 1000);
  }
  drawShockwaves(context);
  drawParticles(context);
  context.restore();
}

function drawStadium(ctx, width, height, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#11191c");
  sky.addColorStop(.58, "#182123");
  sky.addColorStop(1, "#080b0c");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * .5, height * .55, 3, width * .5, height * .55, width * .58);
  glow.addColorStop(0, "rgba(110,169,157,.19)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  const floor = height * .73;
  ctx.fillStyle = "#1a2223";
  ctx.fillRect(0, floor, width, height - floor);
  const ring = ctx.createRadialGradient(width * .5, height * .83, 10, width * .5, height * .83, width * .48);
  ring.addColorStop(0, "#313b37");
  ring.addColorStop(.58, "#202928");
  ring.addColorStop(1, "#111819");
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.ellipse(width * .5, height * .83, width * .47, height * .27, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(243,203,104,.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(width * .5, height * .83, width * .39, height * .215, 0, 0, Math.PI * 2);
  ctx.stroke();

  for (let rope = 0; rope < 3; rope++) {
    const y = height * (.48 + rope * .055);
    ctx.strokeStyle = `rgba(162,177,170,${.35 - rope * .06})`;
    ctx.lineWidth = 2 - rope * .3;
    ctx.beginPath();
    ctx.moveTo(width * .08, y);
    ctx.lineTo(width * .92, y);
    ctx.stroke();
  }
}

function drawFighter(ctx, fighter, x, floor, scale, player, time) {
  const facing = player === "A" ? 1 : -1;
  const attack = fighter.attackAction;
  const jumpOffset = Math.max(0, fighter.jumpHeight || 0);
  const stride = fighter.walking ? Math.sin(time * 12) : 0;

  let poseKey = "idle";
  let armAngle = -14;
  let legSwing = 0;

  if (fighter.block) {
    poseKey = "block";
    armAngle = -68;
  } else if (attack?.phase === "windup") {
    poseKey = "windup";
    armAngle = 22;
  } else if (attack?.phase === "impact") {
    poseKey = "punch";
    armAngle = -86;
  } else if (fighter.walking) {
    const stepFrame = Math.round(stride * 2);
    poseKey = `walk_${stepFrame}`;
    armAngle = -16 + stepFrame * 6;
    legSwing = stepFrame * 9;
  }

  const sprite = getMechSprite(player, poseKey, armAngle, legSwing);
  const spriteH = 220 * scale;
  const spriteW = spriteH * (200 / 320);

  // Grounded Floor Shadow
  ctx.save();
  const shadowScale = clamp(1 - jumpOffset / 160, 0.45, 1);
  ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
  ctx.beginPath();
  ctx.ellipse(x, floor + 4, 38 * scale * shadowScale, 10 * scale * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  const bob = fighter.walking ? Math.abs(stride) * 3.5 : Math.sin(time * 3) * 1.8;
  ctx.translate(x, floor - jumpOffset + bob);
  ctx.scale(facing, 1);
  if (fighter.knockedOut) {
    ctx.rotate((1 - fighter.fall / 0.9) * -1.35);
  } else if (attack?.phase === "impact") {
    ctx.rotate(0.08);
  } else if (fighter.hitFlash > 0) {
    ctx.rotate(-0.07);
  }

  if (fighter.hitFlash > 0) {
    ctx.filter = "brightness(1.75) sepia(0.8) hue-rotate(-35deg) saturate(4)";
  }

  if (sprite.complete && sprite.naturalWidth > 0) {
    ctx.drawImage(sprite, -spriteW * 0.5, -spriteH + 8 * scale, spriteW, spriteH);
  }

  // Energy Shield Aura when Blocking
  if (fighter.block) {
    ctx.strokeStyle = player === "A" ? "rgba(56, 189, 248, 0.7)" : "rgba(251, 191, 36, 0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(16 * scale, -spriteH * 0.52, spriteH * 0.36, -0.9, 0.9);
    ctx.stroke();
  }

  ctx.restore();
}

function drawShockwaves(ctx) {
  for (const wave of state.shockwaves) {
    const progress = wave.age / wave.duration;
    const alpha = 1 - progress;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = wave.color;
    ctx.lineWidth = 5 * alpha + 1;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, 10 + progress * 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawParticles(ctx) {
  for (const particle of state.particles) {
    const alpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.radius * alpha, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function bindControls() {
  $("connectWalletBtn")?.addEventListener("click", connectMetaMaskInteractive);
  $("fundVaultBtn").addEventListener("click", fundBattleArenaVault);
  $("mintMechBtn").addEventListener("click", mintStarterMechNFT);
  $("claimTokensBtn").addEventListener("click", claimStarterTokens);
  $("copyDeployedArenaAddressBtn").addEventListener("click", () => {
    navigator.clipboard?.writeText(BATTLE_ARENA_ADDRESS);
    setStatus(`Copied BattleArena address: ${BATTLE_ARENA_ADDRESS}`);
  });
  $("robotSelect").addEventListener("change", () => {
    updateLobbyCards();
    scanWalletBattles();
  });
  $("enterArenaBtn").addEventListener("click", enterArena);
  $("cancelActiveBattleBtn").addEventListener("click", cancelActiveBattle);
  $("expireSoloBattleBtn").addEventListener("click", expireSoloBattle);
  $("exitArenaBtn").addEventListener("click", returnToLobby);
  $("playAgainBtn").addEventListener("click", startAgain);
  $("settleSoloBtn").addEventListener("click", settleStakedMatch);

  document.querySelectorAll("[data-opponent]").forEach((button) => {
    button.addEventListener("click", () => {
      state.opponent = button.dataset.opponent;
      updateLobbyCards();
    });
  });

  document.querySelectorAll("[data-entry]").forEach((button) => {
    button.addEventListener("click", () => {
      state.entryType = button.dataset.entry;
      updateLobbyCards();
    });
  });

  document.querySelectorAll("[data-control]").forEach((button) => {
    const key = button.dataset.control;
    button.addEventListener("pointerdown", (e) => { e.preventDefault(); state.keys.add(key); });
    const release = () => state.keys.delete(key);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
  });

  document.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const [player, action] = button.dataset.action.split("-");
      startAttack(player.toUpperCase(), action);
    });
  });

  const keyControls = {
    a: "A-left", d: "A-right", g: "A-block", k: "A-block",
    arrowleft: "B-left", arrowright: "B-right", "2": "B-block", i: "B-block"
  };

  window.addEventListener("keydown", (event) => {
    if ($("arenaScreen").hidden || !state.running) return;
    if (event.target instanceof HTMLElement && event.target.matches("input, select, textarea")) return;
    const key = event.key.toLowerCase();
    const controlledKey = keyControls[key];
    if (controlledKey && !(controlledKey.startsWith("B-") && state.opponent === "ai")) {
      event.preventDefault();
      state.keys.add(controlledKey);
    }
    if (event.repeat) return;
    if (key === "w") startDash("A");
    else if (key === "arrowup" && state.opponent === "player") startDash("B");
    else if (["f", "j"].includes(key)) startAttack("A", "punch");
    else if (["1", "u"].includes(key)) startAttack("B", "punch");
    else if (["h", "l"].includes(key)) startAttack("A", "special");
    else if (["3", "o"].includes(key)) startAttack("B", "special");
  });

  window.addEventListener("keyup", (event) => {
    const control = keyControls[event.key.toLowerCase()];
    if (control) state.keys.delete(control);
  });

  window.addEventListener("blur", () => state.keys.clear());
  window.addEventListener("resize", resizeCanvas);
  if (window.ethereum) {
    window.ethereum.on("accountsChanged", () => {
      state.lastBalance = null;
      autoConnectWallet();
    });
    window.ethereum.on("chainChanged", () => {
      state.lastBalance = null;
      autoConnectWallet();
    });
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  $("robotSelect").innerHTML = STARTERS.map((robot) => `<option value="${robot.id}">#${robot.id.slice(8)} · ${robot.name} · STARTER</option>`).join("");
  updateLobbyCards();
  bindControls();
  await autoConnectWallet();
});