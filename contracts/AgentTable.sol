// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title AgentTable - peer-to-peer challenge tables for Agent ID holders on BNB Smart Chain
/// @notice Two Agent ID holders sit at a table, agree on any question, the two sides,
///         and a resolution source they both accept. The contract escrows the stakes and
///         pays out according to what the two parties acknowledge, or what an optional
///         arbiter (also an Agent ID holder) decides.
/// @dev    Single file, no imports, no owner, no admin, no pause, not upgradeable.
///         Stakes are native BNB (msg.value) so no token approvals are ever requested.
///         Stake 0 is allowed ("honour bet"): it only costs gas and still records stats.
interface IAgentID {
    function balanceOf(address owner) external view returns (uint256);
}

contract AgentTable {
    // ---------------------------------------------------------------------
    // Constants
    // ---------------------------------------------------------------------

    /// @notice Agent ID (SPACE ID, ERC-721, non-transferable) on BNB Smart Chain.
    IAgentID public constant AGENT_ID = IAgentID(0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F);

    uint256 public constant CONTEST_WINDOW = 48 hours;   // time to contest a claim
    uint256 public constant ARBITER_WINDOW = 7 days;     // arbiter's exclusive window after resolveAfter
    uint256 public constant CLAIM_DEADLINE = 14 days;    // after resolveAfter, unclaimed tables can be refunded
    uint256 public constant DISPUTE_TIMEOUT = 7 days;    // disputed tables can be refunded after this
    uint256 public constant MAX_HORIZON = 365 days;      // resolveAfter at most this far in the future

    uint256 public constant PAY_GAS = 50_000;            // gas forwarded on direct payouts
    uint256 public constant MAX_TEXT = 280;             // question and resolution source
    uint256 public constant MAX_SIDE = 80;               // each side label

    uint8 public constant OUTCOME_CREATOR = 1;
    uint8 public constant OUTCOME_OPPONENT = 2;
    uint8 public constant OUTCOME_VOID = 3;

    /// @notice Largest stake per side, in wei. Set once at deployment, can never change.
    uint256 public immutable maxStake;

    // ---------------------------------------------------------------------
    // Types and storage
    // ---------------------------------------------------------------------

    enum Status {
        None,      // 0 - table does not exist
        Open,      // 1 - waiting for an opponent
        Active,    // 2 - both stakes in, waiting for resolveAfter / a claim
        Claimed,   // 3 - one party claimed the win, contest window running
        Disputed,  // 4 - the other party contested the claim
        Settled,   // 5 - paid out to a winner
        Cancelled, // 6 - creator withdrew before anyone joined
        Refunded   // 7 - both parties got their own stake back
    }

    struct Table {
        address creator;
        address opponent;     // zero while the seat is open to any holder
        address arbiter;      // zero = no arbiter
        address claimant;     // who claimed the win (while Claimed / Disputed)
        address winner;       // set when Settled
        uint128 stake;        // per side, in wei
        uint40 joinBy;        // last moment an opponent can join
        uint40 resolveAfter;  // earliest moment the outcome can be settled
        uint40 claimedAt;
        uint40 disputedAt;
        Status status;
        bytes32 termsHash;    // keccak256(abi.encode(question, sideCreator, sideOpponent, resolutionSource))
    }

    struct Stats {
        uint32 created;
        uint32 joined;
        uint32 won;
        uint32 lost;
        uint32 conceded;
        uint32 contested;
        uint32 arbitrated;
    }

    struct Terms {
        string question;
        string sideCreator;
        string sideOpponent;
        string resolutionSource;
    }

    Table[] private _tables;
    mapping(uint256 => Terms) private _terms; // stored on-chain so any wallet, agent or site can read it with one call
    mapping(address => Stats) public stats;
    mapping(address => uint256) public pending; // payouts whose direct transfer failed
    uint256 public totalLocked;                 // stakes held for tables that are not finished
    uint256 public totalPending;

    uint256 private _lock = 1;

    // ---------------------------------------------------------------------
    // Events (the table text is also stored on-chain, see getTerms)
    // ---------------------------------------------------------------------

    event TableCreated(
        uint256 indexed id,
        address indexed creator,
        address indexed opponent,
        address arbiter,
        uint256 stake,
        uint40 joinBy,
        uint40 resolveAfter
    );
    event TableTerms(
        uint256 indexed id,
        string question,
        string sideCreator,
        string sideOpponent,
        string resolutionSource
    );
    event Joined(uint256 indexed id, address indexed opponent);
    event Cancelled(uint256 indexed id);
    event WinClaimed(uint256 indexed id, address indexed claimant);
    event ClaimWithdrawn(uint256 indexed id, address indexed claimant);
    event Conceded(uint256 indexed id, address indexed by);
    event Contested(uint256 indexed id, address indexed by);
    event Decided(uint256 indexed id, address indexed arbiter, uint8 outcome);
    event Settled(uint256 indexed id, address indexed winner, uint256 payout);
    event Refunded(uint256 indexed id);
    event PaymentDeferred(address indexed to, uint256 amount);
    event Withdrawn(address indexed to, uint256 amount);

    // ---------------------------------------------------------------------
    // Errors
    // ---------------------------------------------------------------------

    error NotAgentIdHolder();
    error BadStake();
    error BadTime();
    error BadRole();
    error BadText();
    error BadStatus();
    error NotAllowed();
    error TooEarly();
    error TooLate();
    error NoTable();
    error Reentrancy();
    error NothingToWithdraw();
    error TransferFailed();

    // ---------------------------------------------------------------------
    // Modifiers
    // ---------------------------------------------------------------------

    modifier onlyHolder() {
        if (AGENT_ID.balanceOf(msg.sender) == 0) revert NotAgentIdHolder();
        _;
    }

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(uint256 maxStake_) {
        maxStake = maxStake_;
    }

    // ---------------------------------------------------------------------
    // Table lifecycle
    // ---------------------------------------------------------------------

    /// @notice Open a table. msg.value is your stake; the opponent must match it exactly.
    /// @param opponent         a specific holder, or address(0) to let any holder join
    /// @param arbiter          an optional holder who may decide the outcome, or address(0)
    /// @param joinBy           unix time; the seat closes after this
    /// @param resolveAfter     unix time; nobody can settle before this
    function createTable(
        address opponent,
        address arbiter,
        string memory question,
        string memory sideCreator,
        string memory sideOpponent,
        string memory resolutionSource,
        uint40 joinBy,
        uint40 resolveAfter
    ) external payable onlyHolder nonReentrant returns (uint256 id) {
        if (msg.value > maxStake) revert BadStake();
        if (joinBy <= block.timestamp || resolveAfter < joinBy) revert BadTime();
        if (resolveAfter > block.timestamp + MAX_HORIZON) revert BadTime();
        _checkRoles(opponent, arbiter);
        _checkText(question, sideCreator, sideOpponent, resolutionSource);

        id = _tables.length;
        {
            Table storage t = _tables.push();
            t.creator = msg.sender;
            t.opponent = opponent;
            t.arbiter = arbiter;
            t.stake = uint128(msg.value);
            t.joinBy = joinBy;
            t.resolveAfter = resolveAfter;
            t.status = Status.Open;
            t.termsHash = keccak256(abi.encode(question, sideCreator, sideOpponent, resolutionSource));
        }
        {
            Terms storage x = _terms[id];
            x.question = question;
            x.sideCreator = sideCreator;
            x.sideOpponent = sideOpponent;
            x.resolutionSource = resolutionSource;
        }

        totalLocked += msg.value;
        unchecked { stats[msg.sender].created++; }

        emit TableCreated(id, msg.sender, opponent, arbiter, msg.value, joinBy, resolveAfter);
        emit TableTerms(id, question, sideCreator, sideOpponent, resolutionSource);
    }

    /// @notice Take the open seat. msg.value must equal the table's stake.
    function join(uint256 id) external payable onlyHolder nonReentrant {
        Table storage t = _get(id);
        if (t.status != Status.Open) revert BadStatus();
        if (block.timestamp > t.joinBy) revert TooLate();
        if (msg.sender == t.creator || msg.sender == t.arbiter) revert BadRole();
        if (t.opponent != address(0) && t.opponent != msg.sender) revert NotAllowed();
        if (msg.value != t.stake) revert BadStake();

        t.opponent = msg.sender;
        t.status = Status.Active;
        totalLocked += msg.value;
        unchecked { stats[msg.sender].joined++; }

        emit Joined(id, msg.sender);
    }

    /// @notice Creator can cancel an open table at any time. Anyone can cancel it after joinBy.
    ///         The creator's stake goes back to the creator.
    function cancel(uint256 id) external nonReentrant {
        Table storage t = _get(id);
        if (t.status != Status.Open) revert BadStatus();
        if (msg.sender != t.creator && block.timestamp <= t.joinBy) revert NotAllowed();

        t.status = Status.Cancelled;
        uint256 amount = t.stake;
        totalLocked -= amount;
        emit Cancelled(id);
        _pay(t.creator, amount);
    }

    /// @notice A party says "I won". Only after resolveAfter. If the table has an arbiter,
    ///         only after the arbiter's exclusive window has passed without a decision.
    function claimWin(uint256 id) external {
        Table storage t = _get(id);
        if (t.status != Status.Active) revert BadStatus();
        if (msg.sender != t.creator && msg.sender != t.opponent) revert NotAllowed();
        uint256 start = t.resolveAfter;
        if (t.arbiter != address(0)) start += ARBITER_WINDOW;
        if (block.timestamp < start) revert TooEarly();

        t.status = Status.Claimed;
        t.claimant = msg.sender;
        t.claimedAt = uint40(block.timestamp);
        emit WinClaimed(id, msg.sender);
    }

    /// @notice The claimant takes the claim back. Both parties get their own stake back.
    function withdrawClaim(uint256 id) external nonReentrant {
        Table storage t = _get(id);
        if (t.status != Status.Claimed) revert BadStatus();
        if (msg.sender != t.claimant) revert NotAllowed();
        emit ClaimWithdrawn(id, msg.sender);
        _refundBoth(id, t);
    }

    /// @notice The other party accepts the claim (also allowed after contesting). Pays the claimant.
    function concede(uint256 id) external nonReentrant {
        Table storage t = _get(id);
        if (t.status != Status.Claimed && t.status != Status.Disputed) revert BadStatus();
        address other = _other(t, t.claimant);
        if (msg.sender != other) revert NotAllowed();
        unchecked { stats[msg.sender].conceded++; }
        emit Conceded(id, msg.sender);
        _settle(id, t, t.claimant, other);
    }

    /// @notice The other party rejects the claim within CONTEST_WINDOW.
    function contest(uint256 id) external {
        Table storage t = _get(id);
        if (t.status != Status.Claimed) revert BadStatus();
        if (msg.sender != _other(t, t.claimant)) revert NotAllowed();
        if (block.timestamp > uint256(t.claimedAt) + CONTEST_WINDOW) revert TooLate();

        t.status = Status.Disputed;
        t.disputedAt = uint40(block.timestamp);
        unchecked { stats[msg.sender].contested++; }
        emit Contested(id, msg.sender);
    }

    /// @notice Anyone can finalize an uncontested claim after CONTEST_WINDOW. Pays the claimant.
    function finalize(uint256 id) external nonReentrant {
        Table storage t = _get(id);
        if (t.status != Status.Claimed) revert BadStatus();
        if (block.timestamp <= uint256(t.claimedAt) + CONTEST_WINDOW) revert TooEarly();
        _settle(id, t, t.claimant, _other(t, t.claimant));
    }

    /// @notice The arbiter decides: 1 = creator wins, 2 = opponent wins, 3 = void (refund both).
    function decide(uint256 id, uint8 outcome) external onlyHolder nonReentrant {
        Table storage t = _get(id);
        if (msg.sender != t.arbiter || t.arbiter == address(0)) revert NotAllowed();
        Status s = t.status;
        if (s != Status.Active && s != Status.Claimed && s != Status.Disputed) revert BadStatus();
        if (block.timestamp < t.resolveAfter) revert TooEarly();
        if (outcome < OUTCOME_CREATOR || outcome > OUTCOME_VOID) revert NotAllowed();

        unchecked { stats[msg.sender].arbitrated++; }
        emit Decided(id, msg.sender, outcome);

        if (outcome == OUTCOME_CREATOR) _settle(id, t, t.creator, t.opponent);
        else if (outcome == OUTCOME_OPPONENT) _settle(id, t, t.opponent, t.creator);
        else _refundBoth(id, t);
    }

    /// @notice Anyone can trigger a refund of both stakes when a table is stuck:
    ///         - Active and nobody claimed within CLAIM_DEADLINE after resolveAfter, or
    ///         - Disputed for longer than DISPUTE_TIMEOUT without a decision or concession.
    function refund(uint256 id) external nonReentrant {
        Table storage t = _get(id);
        if (t.status == Status.Active) {
            if (block.timestamp <= uint256(t.resolveAfter) + CLAIM_DEADLINE) revert TooEarly();
        } else if (t.status == Status.Disputed) {
            if (block.timestamp <= uint256(t.disputedAt) + DISPUTE_TIMEOUT) revert TooEarly();
        } else {
            revert BadStatus();
        }
        _refundBoth(id, t);
    }

    /// @notice Pull a payout whose direct transfer failed.
    function withdraw() external nonReentrant {
        uint256 amount = pending[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        pending[msg.sender] = 0;
        totalPending -= amount;
        (bool ok, ) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Withdrawn(msg.sender, amount);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    function tableCount() external view returns (uint256) {
        return _tables.length;
    }

    function getTable(uint256 id) external view returns (Table memory) {
        if (id >= _tables.length) revert NoTable();
        return _tables[id];
    }

    function getTerms(uint256 id) external view returns (Terms memory) {
        if (id >= _tables.length) revert NoTable();
        return _terms[id];
    }

    function getTables(uint256 from, uint256 count) external view returns (Table[] memory out) {
        uint256 len = _tables.length;
        if (from >= len) return new Table[](0);
        uint256 end = from + count;
        if (end > len) end = len;
        out = new Table[](end - from);
        for (uint256 i = from; i < end; i++) out[i - from] = _tables[i];
    }

    function isAgentIdHolder(address who) external view returns (bool) {
        return AGENT_ID.balanceOf(who) > 0;
    }

    // ---------------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------------

    function _checkRoles(address opponent, address arbiter) private view {
        if (opponent == msg.sender) revert BadRole();
        if (arbiter != address(0)) {
            if (arbiter == msg.sender || arbiter == opponent) revert BadRole();
            if (AGENT_ID.balanceOf(arbiter) == 0) revert NotAgentIdHolder();
        }
    }

    function _checkText(
        string memory question,
        string memory sideCreator,
        string memory sideOpponent,
        string memory resolutionSource
    ) private pure {
        uint256 q = bytes(question).length;
        if (q == 0 || q > MAX_TEXT) revert BadText();
        if (bytes(resolutionSource).length > MAX_TEXT) revert BadText();
        uint256 a = bytes(sideCreator).length;
        if (a == 0 || a > MAX_SIDE) revert BadText();
        uint256 b = bytes(sideOpponent).length;
        if (b == 0 || b > MAX_SIDE) revert BadText();
    }

    function _get(uint256 id) private view returns (Table storage) {
        if (id >= _tables.length) revert NoTable();
        return _tables[id];
    }

    function _other(Table storage t, address who) private view returns (address) {
        return who == t.creator ? t.opponent : t.creator;
    }

    function _settle(uint256 id, Table storage t, address winner, address loser) private {
        t.status = Status.Settled;
        t.winner = winner;
        uint256 pot = uint256(t.stake) * 2;
        totalLocked -= pot;
        unchecked {
            stats[winner].won++;
            stats[loser].lost++;
        }
        emit Settled(id, winner, pot);
        _pay(winner, pot);
    }

    function _refundBoth(uint256 id, Table storage t) private {
        t.status = Status.Refunded;
        uint256 amount = t.stake;
        totalLocked -= amount * 2;
        emit Refunded(id);
        _pay(t.creator, amount);
        _pay(t.opponent, amount);
    }

    /// @dev State is fully updated before this is called. A failed transfer never blocks
    ///      the other party: the amount is parked in `pending` for the recipient to withdraw.
    function _pay(address to, uint256 amount) private {
        if (amount == 0) return;
        // Gas cap so a recipient contract cannot burn the gas needed to pay the other party.
        (bool ok, ) = to.call{value: amount, gas: PAY_GAS}("");
        if (!ok) {
            pending[to] += amount;
            totalPending += amount;
            emit PaymentDeferred(to, amount);
        }
    }
}
