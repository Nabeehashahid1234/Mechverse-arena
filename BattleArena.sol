// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IMechNFT {
    struct Robot {
        string name;
        string head;
        string armor;
        string weapon;
        uint256 attack;
        uint256 defense;
        uint256 speed;
        uint256 power;
        uint256 upgradeLevel;
    }
    function ownerOf(uint256 tokenId) external view returns (address);
    function getRobot(uint256 tokenId) external view returns (Robot memory);
}

contract BattleArena is ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public mechToken;
    IMechNFT public mechNFT;

    uint256 public constant ENTRY_STAKE = 20 * 10**18;
    uint256 public constant BATTLE_REWARD = 50 * 10**18; // 50 MECH reward
    uint256 public constant SOLO_ARENA_PRIZE = 70 * 10**18;
    uint256 public constant SOLO_MOVE_COUNT = 5;
    uint256 public nextBattleId = 1;
    uint256 public totalEscrowedStakes;
    uint256 public totalSoloRewardsReserved;

    enum BattleStatus { Open, Active, Completed, Cancelled }

    struct Battle {
        uint256 battleId;
        address playerA;
        address playerB;
        uint256 robotA;
        uint256 robotB;
        uint8 moveA; // 0 = None, 1 = Attack, 2 = Defend, 3 = Special
        uint8 moveB;
        address winner;
        uint256 robotARemainingHP;
        uint256 robotBRemainingHP;
        BattleStatus status;
    }

    struct SoloBattle {
        bytes32 movesHash;
        uint256 seedBlock;
        uint256 deadlineBlock;
        uint256 robotAttack;
        uint256 robotDefense;
        uint256 robotSpeed;
        uint256 robotPower;
        bool exists;
    }

    mapping(uint256 => Battle) public battles;
    mapping(uint256 => SoloBattle) private soloBattles;
    mapping(uint256 => bool) public robotInBattle;
    mapping(address => uint256) public playerWins;
    mapping(address => uint256) public playerLosses;

    event ChallengeCreated(uint256 indexed battleId, address indexed playerA, uint256 robotA);
    event ChallengeAccepted(uint256 indexed battleId, address indexed playerB, uint256 robotB);
    event ChallengeCancelled(uint256 indexed battleId, address indexed playerA);
    event MoveSubmitted(uint256 indexed battleId, address indexed player, uint8 move);
    event BattleResolved(uint256 indexed battleId, address indexed winner, uint256 reward);
    event SoloBattleCreated(uint256 indexed battleId, address indexed player, uint256 indexed robotId, bytes32 movesHash, uint256 seedBlock, uint256 deadlineBlock);
    event SoloBattleResolved(uint256 indexed battleId, address indexed player, bool playerWon, uint256 playerHP, uint256 arenaHP, uint256 payout);
    event SoloBattleExpired(uint256 indexed battleId, address indexed player);

    constructor(address _mechToken, address _mechNFT) {
        mechToken = IERC20(_mechToken);
        mechNFT = IMechNFT(_mechNFT);
    }

    function availableRewardBalance() public view returns (uint256) {
        return mechToken.balanceOf(address(this)) - totalEscrowedStakes - totalSoloRewardsReserved;
    }

    // Core Function 4: Player A creates a PvP battle challenge
    function createChallenge(uint256 _robotId) external nonReentrant returns (uint256) {
        require(mechNFT.ownerOf(_robotId) == msg.sender, "You do not own this robot");
        require(!robotInBattle[_robotId], "Robot is already in an active battle");
        mechToken.safeTransferFrom(msg.sender, address(this), ENTRY_STAKE);

        uint256 battleId = nextBattleId++;
        robotInBattle[_robotId] = true;
        totalEscrowedStakes += ENTRY_STAKE;

        battles[battleId] = Battle({
            battleId: battleId,
            playerA: msg.sender,
            playerB: address(0),
            robotA: _robotId,
            robotB: 0,
            moveA: 0,
            moveB: 0,
            winner: address(0),
            robotARemainingHP: 100,
            robotBRemainingHP: 100,
            status: BattleStatus.Open
        });

        emit ChallengeCreated(battleId, msg.sender, _robotId);
        return battleId;
    }

    function createSoloBattle(uint256 _robotId, bytes32 _movesHash) external nonReentrant returns (uint256) {
        require(mechNFT.ownerOf(_robotId) == msg.sender, "You do not own this robot");
        require(!robotInBattle[_robotId], "Robot is already in an active battle");
        require(availableRewardBalance() >= SOLO_ARENA_PRIZE, "Solo AI vault needs 70 MECH available");
        IMechNFT.Robot memory player = mechNFT.getRobot(_robotId);
        mechToken.safeTransferFrom(msg.sender, address(this), ENTRY_STAKE);

        uint256 battleId = nextBattleId++;
        uint256 seedBlock = block.number + 1;
        uint256 deadlineBlock = block.number + 200;
        robotInBattle[_robotId] = true;
        totalEscrowedStakes += ENTRY_STAKE;
        totalSoloRewardsReserved += SOLO_ARENA_PRIZE;

        battles[battleId] = Battle({
            battleId: battleId,
            playerA: msg.sender,
            playerB: address(this),
            robotA: _robotId,
            robotB: 0,
            moveA: 0,
            moveB: 0,
            winner: address(0),
            robotARemainingHP: 100,
            robotBRemainingHP: 100,
            status: BattleStatus.Active
        });
        soloBattles[battleId] = SoloBattle({
            movesHash: _movesHash,
            seedBlock: seedBlock,
            deadlineBlock: deadlineBlock,
            robotAttack: player.attack,
            robotDefense: player.defense,
            robotSpeed: player.speed,
            robotPower: player.power,
            exists: true
        });

        emit SoloBattleCreated(battleId, msg.sender, _robotId, _movesHash, seedBlock, deadlineBlock);
        return battleId;
    }

    function previewSoloBattle(uint256 _battleId, uint8[] calldata _moves, bytes32 _seed)
        external
        view
        returns (bool playerWon, uint256 playerHP, uint256 arenaHP)
    {
        require(_moves.length == SOLO_MOVE_COUNT, "Submit exactly five moves");
        SoloBattle storage solo = soloBattles[_battleId];
        require(solo.exists, "Not a solo AI battle");
        IMechNFT.Robot memory player = _soloRobotSnapshot(solo);
        return _simulateSoloBattle(player, _moves, _seed);
    }

    function settleSoloBattle(uint256 _battleId, uint8[] calldata _moves, bytes32 _salt) external nonReentrant {
        Battle storage b = battles[_battleId];
        SoloBattle storage solo = soloBattles[_battleId];
        require(solo.exists, "Not a solo AI battle");
        require(b.status == BattleStatus.Active, "Solo battle is not active");
        require(b.playerA == msg.sender, "Only the player can reveal solo moves");
        require(block.number > solo.seedBlock, "Arena AI seed block has not been mined");
        require(block.number <= solo.deadlineBlock, "Solo battle reveal deadline passed");
        require(_moves.length == SOLO_MOVE_COUNT, "Submit exactly five moves");
        require(keccak256(abi.encode(_moves, _salt)) == solo.movesHash, "Move reveal does not match commitment");

        bytes32 seed = blockhash(solo.seedBlock);
        require(seed != bytes32(0), "Arena AI seed is unavailable");
        IMechNFT.Robot memory player = _soloRobotSnapshot(solo);
        (bool playerWon, uint256 playerHP, uint256 arenaHP) = _simulateSoloBattle(player, _moves, seed);

        b.robotARemainingHP = playerHP;
        b.robotBRemainingHP = arenaHP;
        b.winner = playerWon ? b.playerA : address(this);
        b.status = BattleStatus.Completed;
        robotInBattle[b.robotA] = false;
        totalEscrowedStakes -= ENTRY_STAKE;
        totalSoloRewardsReserved -= SOLO_ARENA_PRIZE;

        uint256 payout = playerWon ? ENTRY_STAKE + SOLO_ARENA_PRIZE : 0;
        if (playerWon) {
            playerWins[b.playerA]++;
            mechToken.safeTransfer(b.playerA, payout);
        } else {
            playerLosses[b.playerA]++;
        }

        emit BattleResolved(_battleId, b.winner, playerWon ? SOLO_ARENA_PRIZE : 0);
        emit SoloBattleResolved(_battleId, b.playerA, playerWon, playerHP, arenaHP, payout);
    }

    function expireSoloBattle(uint256 _battleId) external nonReentrant {
        Battle storage b = battles[_battleId];
        SoloBattle storage solo = soloBattles[_battleId];
        require(solo.exists, "Not a solo AI battle");
        require(b.status == BattleStatus.Active, "Solo battle is not active");
        require(block.number > solo.deadlineBlock, "Solo battle reveal window is still open");

        b.status = BattleStatus.Cancelled;
        b.winner = address(this);
        robotInBattle[b.robotA] = false;
        totalEscrowedStakes -= ENTRY_STAKE;
        totalSoloRewardsReserved -= SOLO_ARENA_PRIZE;
        playerLosses[b.playerA]++;
        emit SoloBattleExpired(_battleId, b.playerA);
    }

    // Core Function 5: Player B accepts the challenge with their own Robot NFT
    function acceptChallenge(uint256 _battleId, uint256 _robotId) external nonReentrant {
        Battle storage b = battles[_battleId];
        require(b.status == BattleStatus.Open, "Battle not open");
        require(b.playerA != msg.sender, "Cannot battle yourself");
        require(mechNFT.ownerOf(_robotId) == msg.sender, "You do not own this robot");
        require(!robotInBattle[_robotId], "Robot is already in an active battle");
        mechToken.safeTransferFrom(msg.sender, address(this), ENTRY_STAKE);

        b.playerB = msg.sender;
        b.robotB = _robotId;
        b.status = BattleStatus.Active;
        robotInBattle[_robotId] = true;
        totalEscrowedStakes += ENTRY_STAKE;

        emit ChallengeAccepted(_battleId, msg.sender, _robotId);
    }

    function cancelChallenge(uint256 _battleId) external nonReentrant {
        Battle storage b = battles[_battleId];
        require(b.status == BattleStatus.Open, "Challenge is not open");
        require(b.playerA == msg.sender, "Only the challenger can cancel");

        b.status = BattleStatus.Cancelled;
        robotInBattle[b.robotA] = false;
        totalEscrowedStakes -= ENTRY_STAKE;
        mechToken.safeTransfer(b.playerA, ENTRY_STAKE);

        emit ChallengeCancelled(_battleId, msg.sender);
    }

    // Core Function 6: Submit tactical move (1 = Attack, 2 = Defend, 3 = Special)
    function submitMove(uint256 _battleId, uint8 _move) external {
        Battle storage b = battles[_battleId];
        require(b.status == BattleStatus.Active, "Battle is not active");
        require(_move >= 1 && _move <= 3, "Invalid move (1-3)");

        if (msg.sender == b.playerA) {
            require(b.moveA == 0, "Move already submitted");
            b.moveA = _move;
        } else if (msg.sender == b.playerB) {
            require(b.moveB == 0, "Move already submitted");
            b.moveB = _move;
        } else {
            revert("Not a participant in this battle");
        }

        emit MoveSubmitted(_battleId, msg.sender, _move);
    }

    // Core Function 7: Calculate combat outcome on-chain & reward winner
    function resolveBattle(uint256 _battleId) external nonReentrant {
        Battle storage b = battles[_battleId];
        require(b.status == BattleStatus.Active, "Battle not ready");
        require(b.moveA != 0 && b.moveB != 0, "Both players must submit moves first");
        require(availableRewardBalance() >= BATTLE_REWARD, "Reward vault needs 50 MECH");

        IMechNFT.Robot memory rA = mechNFT.getRobot(b.robotA);
        IMechNFT.Robot memory rB = mechNFT.getRobot(b.robotB);

        uint256 dmgToB = _calculateDamage(rA, rB, b.moveA, b.moveB);
        uint256 dmgToA = _calculateDamage(rB, rA, b.moveB, b.moveA);

        b.robotARemainingHP = dmgToA >= 100 ? 0 : 100 - dmgToA;
        b.robotBRemainingHP = dmgToB >= 100 ? 0 : 100 - dmgToB;

        // Determine winner (Speed breaks exact HP ties)
        if (b.robotARemainingHP > b.robotBRemainingHP) {
            b.winner = b.playerA;
        } else if (b.robotBRemainingHP > b.robotARemainingHP) {
            b.winner = b.playerB;
        } else {
            b.winner = rA.speed >= rB.speed ? b.playerA : b.playerB;
        }

        b.status = BattleStatus.Completed;
        robotInBattle[b.robotA] = false;
        robotInBattle[b.robotB] = false;

        if (b.winner == b.playerA) {
            playerWins[b.playerA]++;
            playerLosses[b.playerB]++;
        } else {
            playerWins[b.playerB]++;
            playerLosses[b.playerA]++;
        }

        totalEscrowedStakes -= ENTRY_STAKE * 2;
        mechToken.safeTransfer(b.winner, ENTRY_STAKE * 2 + BATTLE_REWARD);

        emit BattleResolved(_battleId, b.winner, BATTLE_REWARD);
    }

    function _calculateDamage(
        IMechNFT.Robot memory attacker,
        IMechNFT.Robot memory defender,
        uint8 atkMove,
        uint8 defMove
    ) internal pure returns (uint256) {
        uint256 rawPower = attacker.attack + (attacker.speed / 4);
        if (atkMove == 3) {
            // Special move uses Power stat for heavy burst
            rawPower += (attacker.power / 2);
        } else if (atkMove == 2) {
            // Defend stance reduces offensive output
            rawPower = (rawPower * 60) / 100;
        }

        uint256 mitigation = defender.defense / 3;
        if (defMove == 2) {
            // Defend stance doubles armor mitigation
            mitigation *= 2;
        }

        if (rawPower <= mitigation) return 10; // Minimum chip damage
        uint256 finalDmg = rawPower - mitigation;
        return finalDmg > 95 ? 95 : finalDmg;
    }

    function _simulateSoloBattle(
        IMechNFT.Robot memory player,
        uint8[] calldata _moves,
        bytes32 _seed
    ) internal pure returns (bool playerWon, uint256 playerHP, uint256 arenaHP) {
        IMechNFT.Robot memory arenaAI = IMechNFT.Robot({
            name: "BIOWAR",
            head: "Industrial",
            armor: "Gold",
            weapon: "Crusher",
            attack: 86,
            defense: 90,
            speed: 54,
            power: 82,
            upgradeLevel: 1
        });
        playerHP = 100;
        arenaHP = 100;

        for (uint256 turn = 0; turn < SOLO_MOVE_COUNT; turn++) {
            uint8 playerMove = _moves[turn];
            require(playerMove >= 1 && playerMove <= 3, "Moves must be Attack, Defend, or Special");
            uint8 aiMove = uint8(uint256(keccak256(abi.encode(_seed, turn))) % 3 + 1);
            uint256 damageToAI = _calculateDamage(player, arenaAI, playerMove, aiMove);
            uint256 damageToPlayer = _calculateDamage(arenaAI, player, aiMove, playerMove);
            arenaHP = damageToAI >= arenaHP ? 0 : arenaHP - damageToAI;
            playerHP = damageToPlayer >= playerHP ? 0 : playerHP - damageToPlayer;
            if (playerHP == 0 || arenaHP == 0) break;
        }

        playerWon = playerHP > arenaHP || (playerHP == arenaHP && player.speed >= arenaAI.speed);
    }

    function _soloRobotSnapshot(SoloBattle storage solo) internal view returns (IMechNFT.Robot memory) {
        return IMechNFT.Robot({
            name: "",
            head: "",
            armor: "",
            weapon: "",
            attack: solo.robotAttack,
            defense: solo.robotDefense,
            speed: solo.robotSpeed,
            power: solo.robotPower,
            upgradeLevel: 1
        });
    }

    function getBattle(uint256 _battleId) external view returns (Battle memory) {
        return battles[_battleId];
    }

    function getSoloBattle(uint256 _battleId)
        external
        view
        returns (bool isSolo, bytes32 movesHash, uint256 seedBlock, uint256 deadlineBlock)
    {
        SoloBattle storage solo = soloBattles[_battleId];
        return (solo.exists, solo.movesHash, solo.seedBlock, solo.deadlineBlock);
    }
}