// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../contracts/AgentTable.sol";

/// @dev Run: forge test -vv
///      Fork run (reads the real Agent ID contract): forge test -vv --fork-url https://bsc-dataseed.bnbchain.org
contract AgentTableTest is Test {
    AgentTable table;
    address constant AID = 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F;

    address alice = makeAddr("alice.ai");
    address bob = makeAddr("bob.ai");
    address carol = makeAddr("carol.ai"); // arbiter
    address mallory = makeAddr("no-agent-id");

    uint256 constant MAX = 0.05 ether;
    uint256 constant STAKE = 0.01 ether;

    function setUp() public {
        if (AID.code.length == 0) vm.etch(AID, hex"00");
        _holder(alice, true);
        _holder(bob, true);
        _holder(carol, true);
        _holder(mallory, false);
        table = new AgentTable(MAX);
        vm.deal(alice, 1 ether);
        vm.deal(bob, 1 ether);
        vm.deal(carol, 1 ether);
        vm.deal(mallory, 1 ether);
    }

    // ---------------------------------------------------------------- helpers

    function _holder(address who, bool yes) internal {
        vm.mockCall(AID, abi.encodeWithSelector(IAgentID.balanceOf.selector, who), abi.encode(yes ? 1 : 0));
    }

    function _create(address opponent, address arbiter, uint256 stake) internal returns (uint256 id) {
        vm.prank(alice);
        id = table.createTable{value: stake}(
            opponent,
            arbiter,
            "Max temperature in London on 2026-12-01 above 10C?",
            "Yes",
            "No",
            "timeanddate.com London history page",
            uint40(block.timestamp + 1 days),
            uint40(block.timestamp + 2 days)
        );
    }

    function _active(address arbiter) internal returns (uint256 id) {
        id = _create(address(0), arbiter, STAKE);
        vm.prank(bob);
        table.join{value: STAKE}(id);
    }

    function _status(uint256 id) internal view returns (AgentTable.Status) {
        return table.getTable(id).status;
    }

    function _solvent() internal view {
        assertGe(address(table).balance, table.totalLocked() + table.totalPending());
    }

    // ---------------------------------------------------------------- create / join / cancel

    function test_createAndJoin() public {
        uint256 id = _active(address(0));
        AgentTable.Table memory t = table.getTable(id);
        assertEq(t.creator, alice);
        assertEq(t.opponent, bob);
        assertEq(uint8(t.status), uint8(AgentTable.Status.Active));
        assertEq(table.totalLocked(), 2 * STAKE);
        assertEq(address(table).balance, 2 * STAKE);
        AgentTable.Terms memory x = table.getTerms(id);
        assertEq(x.sideCreator, "Yes");
        assertEq(x.sideOpponent, "No");
        assertEq(t.termsHash, keccak256(abi.encode(x.question, x.sideCreator, x.sideOpponent, x.resolutionSource)));
        _solvent();
    }

    function test_revert_createNotHolder() public {
        vm.prank(mallory);
        vm.expectRevert(AgentTable.NotAgentIdHolder.selector);
        table.createTable{value: STAKE}(address(0), address(0), "q", "a", "b", "", uint40(block.timestamp + 1), uint40(block.timestamp + 2));
    }

    function test_revert_joinNotHolder() public {
        uint256 id = _create(address(0), address(0), STAKE);
        vm.prank(mallory);
        vm.expectRevert(AgentTable.NotAgentIdHolder.selector);
        table.join{value: STAKE}(id);
    }

    function test_revert_stakeAboveMax() public {
        vm.prank(alice);
        vm.expectRevert(AgentTable.BadStake.selector);
        table.createTable{value: MAX + 1}(address(0), address(0), "q", "a", "b", "", uint40(block.timestamp + 1), uint40(block.timestamp + 2));
    }

    function test_revert_wrongJoinStake() public {
        uint256 id = _create(address(0), address(0), STAKE);
        vm.prank(bob);
        vm.expectRevert(AgentTable.BadStake.selector);
        table.join{value: STAKE - 1}(id);
    }

    function test_revert_badTimes() public {
        vm.startPrank(alice);
        vm.expectRevert(AgentTable.BadTime.selector);
        table.createTable(address(0), address(0), "q", "a", "b", "", uint40(block.timestamp), uint40(block.timestamp + 2));
        vm.expectRevert(AgentTable.BadTime.selector);
        table.createTable(address(0), address(0), "q", "a", "b", "", uint40(block.timestamp + 5), uint40(block.timestamp + 4));
        vm.expectRevert(AgentTable.BadTime.selector);
        table.createTable(address(0), address(0), "q", "a", "b", "", uint40(block.timestamp + 1), uint40(block.timestamp + 366 days));
        vm.stopPrank();
    }

    function test_revert_badText() public {
        vm.startPrank(alice);
        vm.expectRevert(AgentTable.BadText.selector);
        table.createTable(address(0), address(0), "", "a", "b", "", uint40(block.timestamp + 1), uint40(block.timestamp + 2));
        vm.expectRevert(AgentTable.BadText.selector);
        table.createTable(address(0), address(0), "q", "", "b", "", uint40(block.timestamp + 1), uint40(block.timestamp + 2));
        string memory long = string(new bytes(281));
        vm.expectRevert(AgentTable.BadText.selector);
        table.createTable(address(0), address(0), long, "a", "b", "", uint40(block.timestamp + 1), uint40(block.timestamp + 2));
        vm.stopPrank();
    }

    function test_revert_roles() public {
        vm.startPrank(alice);
        vm.expectRevert(AgentTable.BadRole.selector);
        table.createTable(alice, address(0), "q", "a", "b", "", uint40(block.timestamp + 1), uint40(block.timestamp + 2));
        vm.expectRevert(AgentTable.BadRole.selector);
        table.createTable(bob, bob, "q", "a", "b", "", uint40(block.timestamp + 1), uint40(block.timestamp + 2));
        vm.expectRevert(AgentTable.NotAgentIdHolder.selector);
        table.createTable(bob, mallory, "q", "a", "b", "", uint40(block.timestamp + 1), uint40(block.timestamp + 2));
        vm.stopPrank();

        uint256 id = _create(address(0), carol, STAKE);
        vm.prank(carol);
        vm.expectRevert(AgentTable.BadRole.selector);
        table.join{value: STAKE}(id);
        vm.prank(alice);
        vm.expectRevert(AgentTable.BadRole.selector);
        table.join{value: STAKE}(id);
    }

    function test_reservedSeat() public {
        uint256 id = _create(bob, address(0), STAKE);
        vm.prank(carol);
        vm.expectRevert(AgentTable.NotAllowed.selector);
        table.join{value: STAKE}(id);
        vm.prank(bob);
        table.join{value: STAKE}(id);
        assertEq(uint8(_status(id)), uint8(AgentTable.Status.Active));
    }

    function test_joinAfterDeadline() public {
        uint256 id = _create(address(0), address(0), STAKE);
        vm.warp(block.timestamp + 1 days + 1);
        vm.prank(bob);
        vm.expectRevert(AgentTable.TooLate.selector);
        table.join{value: STAKE}(id);
    }

    function test_cancel() public {
        uint256 id = _create(address(0), address(0), STAKE);
        vm.prank(bob);
        vm.expectRevert(AgentTable.NotAllowed.selector);
        table.cancel(id);

        uint256 before = alice.balance;
        vm.prank(alice);
        table.cancel(id);
        assertEq(alice.balance, before + STAKE);
        assertEq(uint8(_status(id)), uint8(AgentTable.Status.Cancelled));
        assertEq(table.totalLocked(), 0);

        vm.prank(alice);
        vm.expectRevert(AgentTable.BadStatus.selector);
        table.cancel(id);
    }

    function test_anyoneCancelsAfterJoinBy() public {
        uint256 id = _create(address(0), address(0), STAKE);
        vm.warp(block.timestamp + 1 days + 1);
        uint256 before = alice.balance;
        vm.prank(mallory);
        table.cancel(id);
        assertEq(alice.balance, before + STAKE);
    }

    // ---------------------------------------------------------------- claim flow

    function test_claimConcede() public {
        uint256 id = _active(address(0));
        vm.prank(alice);
        vm.expectRevert(AgentTable.TooEarly.selector);
        table.claimWin(id);

        vm.warp(block.timestamp + 2 days);
        vm.prank(mallory);
        vm.expectRevert(AgentTable.NotAllowed.selector);
        table.claimWin(id);

        vm.prank(alice);
        table.claimWin(id);

        vm.prank(alice); // claimant cannot concede to herself
        vm.expectRevert(AgentTable.NotAllowed.selector);
        table.concede(id);

        uint256 before = alice.balance;
        vm.prank(bob);
        table.concede(id);
        assertEq(alice.balance, before + 2 * STAKE);
        assertEq(uint8(_status(id)), uint8(AgentTable.Status.Settled));
        assertEq(table.getTable(id).winner, alice);
        (, , uint32 won, , , , ) = table.stats(alice);
        (, , , uint32 lost, uint32 conceded, , ) = table.stats(bob);
        assertEq(won, 1);
        assertEq(lost, 1);
        assertEq(conceded, 1);
        _solvent();
    }

    function test_claimFinalize() public {
        uint256 id = _active(address(0));
        vm.warp(block.timestamp + 2 days);
        vm.prank(bob);
        table.claimWin(id);

        vm.expectRevert(AgentTable.TooEarly.selector);
        table.finalize(id);

        vm.warp(block.timestamp + 48 hours + 1);
        uint256 before = bob.balance;
        vm.prank(mallory); // anyone
        table.finalize(id);
        assertEq(bob.balance, before + 2 * STAKE);

        vm.expectRevert(AgentTable.BadStatus.selector);
        table.finalize(id);
    }

    function test_contestThenRefund() public {
        uint256 id = _active(address(0));
        vm.warp(block.timestamp + 2 days);
        vm.prank(alice);
        table.claimWin(id);
        vm.prank(bob);
        table.contest(id);
        assertEq(uint8(_status(id)), uint8(AgentTable.Status.Disputed));

        vm.expectRevert(AgentTable.TooEarly.selector);
        table.refund(id);

        vm.warp(block.timestamp + 7 days + 1);
        uint256 a = alice.balance;
        uint256 b = bob.balance;
        table.refund(id);
        assertEq(alice.balance, a + STAKE);
        assertEq(bob.balance, b + STAKE);
        _solvent();
    }

    function test_contestThenConcede() public {
        uint256 id = _active(address(0));
        vm.warp(block.timestamp + 2 days);
        vm.prank(alice);
        table.claimWin(id);
        vm.prank(bob);
        table.contest(id);
        vm.prank(bob);
        table.concede(id);
        assertEq(table.getTable(id).winner, alice);
    }

    function test_contestTooLate() public {
        uint256 id = _active(address(0));
        vm.warp(block.timestamp + 2 days);
        vm.prank(alice);
        table.claimWin(id);
        vm.warp(block.timestamp + 48 hours + 1);
        vm.prank(bob);
        vm.expectRevert(AgentTable.TooLate.selector);
        table.contest(id);
    }

    function test_withdrawClaim() public {
        uint256 id = _active(address(0));
        vm.warp(block.timestamp + 2 days);
        vm.prank(alice);
        table.claimWin(id);
        vm.prank(bob);
        vm.expectRevert(AgentTable.NotAllowed.selector);
        table.withdrawClaim(id);
        vm.prank(alice);
        table.withdrawClaim(id);
        assertEq(uint8(_status(id)), uint8(AgentTable.Status.Refunded));
        assertEq(table.totalLocked(), 0);
    }

    function test_refundUnclaimed() public {
        uint256 id = _active(address(0));
        vm.warp(block.timestamp + 2 days + 14 days);
        vm.expectRevert(AgentTable.TooEarly.selector);
        table.refund(id);
        vm.warp(block.timestamp + 1);
        table.refund(id);
        assertEq(uint8(_status(id)), uint8(AgentTable.Status.Refunded));
    }

    // ---------------------------------------------------------------- arbiter

    function test_arbiterDecides() public {
        for (uint8 outcome = 1; outcome <= 3; outcome++) {
            uint256 id = _active(carol);
            vm.warp(block.timestamp + 2 days);
            uint256 a = alice.balance;
            uint256 b = bob.balance;
            vm.prank(carol);
            table.decide(id, outcome);
            if (outcome == 1) assertEq(alice.balance, a + 2 * STAKE);
            if (outcome == 2) assertEq(bob.balance, b + 2 * STAKE);
            if (outcome == 3) {
                assertEq(alice.balance, a + STAKE);
                assertEq(bob.balance, b + STAKE);
            }
        }
        (, , , , , , uint32 arbitrated) = table.stats(carol);
        assertEq(arbitrated, 3);
        _solvent();
    }

    function test_arbiterGuards() public {
        uint256 id = _active(carol);
        vm.prank(carol);
        vm.expectRevert(AgentTable.TooEarly.selector);
        table.decide(id, 1);
        vm.warp(block.timestamp + 2 days);
        vm.prank(alice);
        vm.expectRevert(AgentTable.NotAllowed.selector);
        table.decide(id, 1);
        vm.prank(carol);
        vm.expectRevert(AgentTable.NotAllowed.selector);
        table.decide(id, 4);
        vm.prank(carol);
        vm.expectRevert(AgentTable.NotAllowed.selector);
        table.decide(id, 0);
    }

    function test_noArbiterCannotDecide() public {
        uint256 id = _active(address(0));
        vm.warp(block.timestamp + 2 days);
        vm.prank(carol);
        vm.expectRevert(AgentTable.NotAllowed.selector);
        table.decide(id, 1);
    }

    function test_absentArbiterThenClaim() public {
        uint256 id = _active(carol);
        vm.warp(block.timestamp + 2 days);
        vm.prank(alice);
        vm.expectRevert(AgentTable.TooEarly.selector);
        table.claimWin(id);
        vm.warp(block.timestamp + 7 days);
        vm.prank(alice);
        table.claimWin(id);
        vm.prank(bob);
        table.contest(id);
        vm.prank(carol); // arbiter can still resolve a dispute
        table.decide(id, 2);
        assertEq(table.getTable(id).winner, bob);
    }

    // ---------------------------------------------------------------- honour bets, pending, reentrancy

    function test_zeroStake() public {
        uint256 id = _create(address(0), address(0), 0);
        vm.prank(bob);
        table.join(id);
        vm.warp(block.timestamp + 2 days);
        vm.prank(alice);
        table.claimWin(id);
        vm.prank(bob);
        table.concede(id);
        (, , uint32 won, , , , ) = table.stats(alice);
        assertEq(won, 1);
        assertEq(address(table).balance, 0);
    }

    function test_failedPaymentGoesToPending() public {
        Rejector r = new Rejector(table);
        _holder(address(r), true);
        vm.deal(address(r), 1 ether);
        uint256 id = r.create(STAKE);
        vm.prank(bob);
        table.join{value: STAKE}(id);
        vm.warp(block.timestamp + 2 days);
        r.claim(id);
        vm.prank(bob);
        table.concede(id);
        assertEq(table.pending(address(r)), 2 * STAKE);
        assertEq(table.totalPending(), 2 * STAKE);
        _solvent();
        r.setAccept(true);
        r.pull();
        assertEq(table.pending(address(r)), 0);
        assertEq(address(table).balance, 0);
    }

    function test_reentrancyBlocked() public {
        Reenterer r = new Reenterer(table);
        _holder(address(r), true);
        vm.deal(address(r), 1 ether);
        uint256 id = r.create(STAKE);
        vm.prank(bob);
        table.join{value: STAKE}(id);
        vm.warp(block.timestamp + 2 days);
        r.claim(id);
        vm.prank(bob);
        table.concede(id); // reentry attempt inside receive() fails -> payout parked
        assertEq(table.pending(address(r)), 2 * STAKE);
        assertEq(address(table).balance, 2 * STAKE);
        _solvent();
    }

    function test_getTables() public {
        _create(address(0), address(0), 0);
        _create(address(0), address(0), 0);
        _create(address(0), address(0), 0);
        assertEq(table.tableCount(), 3);
        assertEq(table.getTables(1, 10).length, 2);
        assertEq(table.getTables(5, 10).length, 0);
        vm.expectRevert(AgentTable.NoTable.selector);
        table.getTable(3);
    }

    function testFuzz_stakeAndTiming(uint96 stake, uint32 joinDelta, uint32 resolveDelta) public {
        stake = uint96(bound(stake, 0, MAX));
        joinDelta = uint32(bound(joinDelta, 1, 30 days));
        resolveDelta = uint32(bound(resolveDelta, 0, 300 days));
        vm.prank(alice);
        uint256 id = table.createTable{value: stake}(
            address(0), address(0), "q", "a", "b", "",
            uint40(block.timestamp + joinDelta), uint40(block.timestamp + joinDelta + resolveDelta)
        );
        vm.prank(bob);
        table.join{value: stake}(id);
        vm.warp(block.timestamp + joinDelta + resolveDelta);
        vm.prank(bob);
        table.claimWin(id);
        vm.warp(block.timestamp + 48 hours + 1);
        uint256 before = bob.balance;
        table.finalize(id);
        assertEq(bob.balance, before + 2 * uint256(stake));
        assertEq(address(table).balance, 0);
    }

    /// @dev Only meaningful with --fork-url: the real Agent ID contract must answer balanceOf.
    function test_fork_realAgentIdContract() public {
        if (block.chainid != 56) return;
        vm.clearMockedCalls();
        // Deployer of an existing hackathon entry, reported as holding kontoru.ai.
        address knownHolder = 0x4Fbb7839AE388f166E92B736BC7C8f1A45d8713E;
        assertTrue(table.isAgentIdHolder(knownHolder));
        assertFalse(table.isAgentIdHolder(address(0xdead)));
    }
}

contract Rejector {
    AgentTable t;
    bool accept;
    constructor(AgentTable t_) { t = t_; }
    function create(uint256 stake) external returns (uint256) {
        return t.createTable{value: stake}(address(0), address(0), "q", "a", "b", "", uint40(block.timestamp + 1 days), uint40(block.timestamp + 2 days));
    }
    function claim(uint256 id) external { t.claimWin(id); }
    function setAccept(bool a) external { accept = a; }
    function pull() external { t.withdraw(); }
    receive() external payable { require(accept, "no"); }
}

contract Reenterer {
    AgentTable t;
    uint256 lastId;
    constructor(AgentTable t_) { t = t_; }
    function create(uint256 stake) external returns (uint256 id) {
        id = t.createTable{value: stake}(address(0), address(0), "q", "a", "b", "", uint40(block.timestamp + 1 days), uint40(block.timestamp + 2 days));
        lastId = id;
    }
    function claim(uint256 id) external { t.claimWin(id); }
    receive() external payable {
        t.finalize(lastId); // must revert -> whole receive reverts -> payout deferred
    }
}
