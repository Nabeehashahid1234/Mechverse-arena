// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract MechNFT is ERC721, Ownable {
    IERC20 public mechToken;
    uint256 private _nextTokenId = 1;

    uint256 public constant MINT_FEE = 50 * 10**18;     // 50 MECH to build a robot
    uint256 public constant UPGRADE_FEE = 20 * 10**18;  // 20 MECH per upgrade

    struct Robot {
        string name;
        string head;      // Scout, Combat, Tactical
        string armor;     // Light, Heavy, Titanium
        string weapon;    // Laser, Plasma, Cannon
        uint256 attack;
        uint256 defense;
        uint256 speed;
        uint256 power;
        uint256 upgradeLevel;
    }

    mapping(uint256 => Robot) public robots;
    mapping(address => uint256[]) private _ownerRobots;

    event RobotMinted(address indexed owner, uint256 indexed tokenId, string name);
    event RobotUpgraded(uint256 indexed tokenId, uint8 statType, uint256 newLevel);

    constructor(address _mechTokenAddress) ERC721("MECHVERSE Robot", "MECHBOT") Ownable(msg.sender) {
        mechToken = IERC20(_mechTokenAddress);
    }

    // Core Function 2: Mint a custom Robot NFT
    function mintRobot(
        string memory _name,
        string memory _head,
        string memory _armor,
        string memory _weapon,
        uint256 _attack,
        uint256 _defense,
        uint256 _speed,
        uint256 _power
    ) external returns (uint256) {
        require(bytes(_name).length > 0, "Robot name required");
        require(_attack + _defense + _speed + _power <= 320, "Total base stats exceed 320 cap");
        require(mechToken.transferFrom(msg.sender, address(this), MINT_FEE), "MECH mint fee transfer failed");

        uint256 tokenId = _nextTokenId++;
        _safeMint(msg.sender, tokenId);

        robots[tokenId] = Robot({
            name: _name,
            head: _head,
            armor: _armor,
            weapon: _weapon,
            attack: _attack,
            defense: _defense,
            speed: _speed,
            power: _power,
            upgradeLevel: 1
        });

        _ownerRobots[msg.sender].push(tokenId);
        emit RobotMinted(msg.sender, tokenId, _name);
        return tokenId;
    }

    // Core Function 3: Upgrade Robot Stats using MECH Tokens
    // statType: 1 = Attack, 2 = Defense, 3 = Speed, 4 = Power
    function upgradeRobot(uint256 _tokenId, uint8 _statType) external {
        require(ownerOf(_tokenId) == msg.sender, "Not robot owner");
        require(_statType >= 1 && _statType <= 4, "Invalid stat type");
        require(mechToken.transferFrom(msg.sender, address(this), UPGRADE_FEE), "MECH upgrade fee failed");

        Robot storage bot = robots[_tokenId];
        if (_statType == 1) bot.attack += 10;
        else if (_statType == 2) bot.defense += 10;
        else if (_statType == 3) bot.speed += 10;
        else if (_statType == 4) bot.power += 10;

        bot.upgradeLevel += 1;
        emit RobotUpgraded(_tokenId, _statType, bot.upgradeLevel);
    }

    function getRobot(uint256 _tokenId) external view returns (Robot memory) {
        require(_ownerOf(_tokenId) != address(0), "Robot does not exist");
        return robots[_tokenId];
    }

    function getRobotsByOwner(address _owner) external view returns (uint256[] memory) {
        return _ownerRobots[_owner];
    }
}