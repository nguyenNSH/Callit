// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Ping - spike #0 test contract
/// @notice Deploy this first. Then try to call ping() from your Binance Agentic Wallet.
///         If it works, the wallet can reach custom contracts and AgentTable is viable.
///         Any BNB sent is returned to the sender in the same transaction.
contract Ping {
    event Pinged(address indexed from, uint256 value, string note);

    mapping(address => uint256) public pings;
    uint256 public totalPings;

    function ping(string calldata note) external payable {
        require(bytes(note).length <= 80, "note too long");
        pings[msg.sender] += 1;
        totalPings += 1;
        emit Pinged(msg.sender, msg.value, note);
        if (msg.value > 0) {
            (bool ok, ) = msg.sender.call{value: msg.value}("");
            require(ok, "refund failed");
        }
    }

    function pingSimple() external {
        pings[msg.sender] += 1;
        totalPings += 1;
        emit Pinged(msg.sender, 0, "");
    }
}
