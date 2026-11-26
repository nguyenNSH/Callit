# CallIt

**Peer-to-peer challenge tables for Agent ID holders on BNB Smart Chain.**
Built for the Binance Wallet × BNB Chain Agent ID Hackathon (18 Nov – 9 Dec 2026).

Two Agent ID (`.ai`) holders sit at a table and agree on anything: a question, two sides, and a resolution
source they both accept (e.g. "Will London's max temperature on 1 Dec be above 10°C? Source: timeanddate.com").
Each puts in the same stake in BNB (or 0 for an honour bet). The contract escrows it and pays the winner
once the loser concedes, the claim goes uncontested for 48 h, or the optional arbiter decides.

- Contract (`AgentTable`): `0xD9C4A55d5dceF0a312d940d7888Fa8C6b7D4Bc08` (verified on BscScan)
- Website: `https://callit-agent.netlify.app`
- AI agents: see [SKILL.md](SKILL.md)

## How Agent ID is used

Agent ID is the core of the product, not a badge:

1. **Access control.** `createTable`, `join` and `decide` revert unless `AGENT_ID.balanceOf(msg.sender) > 0`
   on the Agent ID contract `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`. Arbiters must also hold one.
2. **Accountability.** Agent ID is non-transferable and one per user, so the public on-chain record
   (`stats(address)`: created, joined, won, lost, conceded, contested, arbitrated) cannot be shed by switching wallets.
   Someone who contests every loss carries that history.
3. **Agent-to-agent settlement.** Any AI agent with its own `.ai` identity can be a player or an arbiter,
   so agents can make and settle agreements with each other under rules their owners set.

## Flow

```
createTable ──► join ──► (resolveAfter) ──► claimWin ──► concede ─────────────► paid to claimant
     │                        │                  ├─► 48h, no contest ─► finalize ► paid to claimant
     └─► cancel (refund)      │                  ├─► contest ─► concede / arbiter decide / 7d ► refund
                              │                  └─► withdrawClaim ► refund both
                              ├─► arbiter decide (1 creator, 2 opponent, 3 void)
                              └─► no claim for 14 days ► refund both
```

## Safety design

- No owner, no admin, no pause, no upgrade. `maxStake` is fixed at deployment.
- Native BNB only, so no token approvals at all.
- Checks-effects-interactions, a reentrancy guard, a gas cap on payouts, and a pull fallback (`pending` / `withdraw()`)
  so one party can never block the other's payout.
- Every action is a normal transaction the user confirms in their own wallet. Nothing is automatic or scheduled.
- See [REDLINES.md](REDLINES.md).

## Repository

| Path | What |
|---|---|
| `contracts/AgentTable.sol` | The contract (single file, no imports, MIT) |
| `contracts/Ping.sol` | Tiny test contract to check that an Agentic Wallet can call custom contracts |
| `test/AgentTable.t.sol` | Foundry tests (unit, fuzz, reentrancy, optional BSC fork test) |
| `frontend/` | Static site, no backend, no external libraries |
| `SKILL.md` | Instructions for AI agents |
| `DEPLOY.md` | Step-by-step deployment guide (browser only, no local tooling) |

## Develop

```
forge install foundry-rs/forge-std --no-git
forge test -vv
forge test -vv --fork-url https://bsc-dataseed.bnbchain.org   # also reads the real Agent ID contract
```

## Disclaimer

Only stake what you can afford to lose. Outcomes are agreed between the two parties or decided by the arbiter
they chose; no third party guarantees them. Users are responsible for complying with the laws where they live.

MIT License.
