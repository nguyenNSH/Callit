# Deployment guide

Everything below runs in a web browser. No local toolchain is needed to deploy.
Optional: [Foundry](https://book.getfoundry.sh) if you want to run the test suite.

> **Safety:** never type or paste a seed phrase or private key into Remix, a website, or an AI chat.
> None of these steps needs one.

## Live deployment

| Item | Value |
|---|---|
| Network | BNB Smart Chain mainnet (chainId 56) |
| `AgentTable` | `0xD9C4A55d5dceF0a312d940d7888Fa8C6b7D4Bc08` |
| `maxStake` | `50000000000000000` wei (0.05 BNB per side) |
| Compiler | solc 0.8.34, EVM `cancun`, optimizer on, 200 runs |
| Agent ID (dependency) | `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` |
| Website | https://callit-agent.netlify.app |
| `Ping` (connectivity test) | `0x02396922E5ebA38AeBa79CD1E95FF865E88d27B2` |

---

## 1. Prepare a deployer wallet

1. Install the [MetaMask](https://metamask.io/download) browser extension and create a wallet.
2. Switch the network to **BNB Chain**. If it is not listed, add it manually:
   - RPC URL: `https://bsc-dataseed.bnbchain.org`
   - Chain ID: `56`
   - Symbol: `BNB`
   - Explorer: `https://bscscan.com`
3. Fund it with about **0.02 BNB** (withdraw from an exchange using the **BNB Smart Chain (BEP20)** network).
   Deployment costs a few cents at current gas prices.

The deployer does **not** need an Agent ID.

## 2. (Recommended) Check that an Agentic Wallet can call custom contracts

Agent ID holders act through a Binance **Agentic Wallet**, which is driven by an AI agent.
Before relying on that path, deploy `contracts/Ping.sol` (same steps as section 3) and try calling it from an Agentic Wallet:

1. In the Binance app, create an MPC Wallet, then an **Agentic Wallet**, and claim an **Agent ID** (`name.ai`).
   In the Agentic Wallet settings, set a small daily limit and require app confirmation for high-risk transactions.
2. Install an AI agent (for example Claude Code) and the official skill:
   ```
   npx skills add binance/binance-skills-hub --skill binance-agentic-wallet --agent claude-code -g
   ```
3. In the agent, ask it to sign in to the Agentic Wallet, then ask it to call `pingSimple()`
   (calldata `0x88f1b85a`, value 0) on the Ping address on BSC, showing details and waiting for your confirmation.
4. On BscScan, the Ping contract should show a transaction from the Agentic Wallet address.

## 3. Deploy `AgentTable` with Remix

1. Open https://remix.ethereum.org → **Files** → **Create** → **New file** → `AgentTable.sol`.
   Paste the full content of `contracts/AgentTable.sol`.
2. **Compile** tab → **Settings**:
   - Compiler: `0.8.24` or newer (the live deployment used `0.8.34`)
   - EVM version: **`cancun`**
   - **Optimizer**: on, `200` runs
   - Click **Compile AgentTable.sol** and wait for the green check mark.
3. **Deploy** tab:
   - Environment: **Injected Provider - MetaMask** (or **Browser Extension**). Not *Remix VM*: that is a local simulator.
   - Confirm the account shows your address and a non-zero BNB balance.
   - Contract: **AgentTable**.
   - Constructor argument `maxStake_`, in wei (fixed forever after deployment):

     | Max stake per side | Value |
     |---|---|
     | 0.01 BNB | `10000000000000000` |
     | 0.05 BNB | `50000000000000000` |
     | 0.1 BNB | `100000000000000000` |

   - Click **Deploy** and confirm in the wallet.
4. Sanity checks (free read calls under **Deployed Contracts**):
   - `maxStake` returns the value you entered.
   - `tableCount` returns `0`.
   - `isAgentIdHolder(<your Agentic Wallet address>)` returns `true`.

## 4. Verify on BscScan

1. Create a free API key at https://etherscan.io (Etherscan V2 keys work for BSC).
2. In Remix, **Plugins** → activate **Contract Verification** → **Settings** → paste the key.
3. **Verify** tab:
   - Chain: **BNB Smart Chain Mainnet (56)**
   - Contract address and contract name **AgentTable**
   - Constructor arguments: Remix's input may fail with an *overflow* error on large numbers.
     Tick **Enter raw ABI-encoded constructor arguments** and paste the 32-byte hex value instead.
     For `50000000000000000` (0.05 BNB):
     ```
     0x00000000000000000000000000000000000000000000000000b1a2bc2ec50000
     ```
   - Tick **Etherscan** and **Sourcify** → **Verify**.
4. Do not recompile with different settings before verifying: the settings must match the deployment.
5. BscScan's **Contract** tab should show *Contract Source Code Verified*.

## 5. Publish the website

1. Edit `frontend/config.js`:
   ```js
   appName: "CallIt",
   contract: "0xYourAgentTableAddress",
   ```
2. Copy `SKILL.md` into `frontend/` so agents can fetch it from the site.
3. Drag the `frontend` folder onto https://app.netlify.com/drop (or any static host such as GitHub Pages or Cloudflare Pages).
   Avoid "Binance" or "BNB" in the site name.
4. The site is fully static: no backend, no external scripts, reads via the public RPC, writes via the user's injected wallet.

## 6. Smoke test

With two Agent ID holders, run one honour bet (0 BNB):

1. Holder A asks their agent:
   > Read https://callit-agent.netlify.app/SKILL.md. Open a table: "Will it rain in London tomorrow?", my side "Yes",
   > opponent side "No", source "Met Office daily observations", stake 0 BNB, open seat,
   > join deadline in 1 hour, resolves after 1 hour 10 minutes. Show the details and wait for my confirmation.
2. Holder B opens `https://callit-agent.netlify.app/?t=0` and asks their agent to join table 0.
3. After the resolution time, A claims the win and B concedes (or contests).
4. The table page shows **Settled** and `stats(address)` updates for both.

## Run the tests (optional)

```
forge install foundry-rs/forge-std --no-git
forge test -vv
forge test -vv --fork-url https://bsc-dataseed.bnbchain.org   # also reads the real Agent ID contract
```

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Remix shows *Remix VM* and ~100 ETH | Local simulator | Switch Environment to Injected Provider |
| Balance 0 after connecting | Wrong network or unfunded wallet | Switch the wallet to BNB Chain, fund it, reload Remix |
| *gas estimation failed* | Zero balance, wrong network, or missing `maxStake_` | Check all three |
| Very high fee in the wallet | Connected to Ethereum mainnet | Reject, switch to BNB Chain |
| Verification *overflow* error | Remix input cannot parse large integers | Use raw ABI-encoded arguments (section 4) |
| `isAgentIdHolder` returns `false` | Wrong address (main wallet instead of Agentic Wallet) | Copy the address from the Agentic Wallet page |
| Site shows *Could not load data* | Wrong address in `config.js` | Re-check the quotes and the address |
