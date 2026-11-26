# Hackathon red-line checklist

Rules as reported by other entries and coverage of the announcement. Re-check against the official announcement before submitting.

| Rule | How AgentTable complies |
|---|---|
| Contract verified and open source on BscScan, owner permissions disclosed | Single-file MIT contract, verified after deployment. There is no owner: no admin functions exist. |
| No QR-code / pairing-code login for Agentic Wallet on the web, no Agentic Wallet sessions on a server | The site has no backend. Web login is the standard injected wallet (`window.ethereum`) only. Agents use their own Agentic Wallet skill locally. |
| No unlimited approvals | Stakes are native BNB. The contract never requests any token approval. |
| No bypassing user confirmation; no automatic, scheduled or bundled transfers | Every action is a single transaction the user confirms. SKILL.md requires agents to show full details and get an explicit "yes" each time. |
| No collecting seed phrases, private keys, API secrets or pairing codes | No such field exists anywhere. |
| No "Binance"/"BNB" in project, token or domain names | Name is AgentTable. No token. Domain chosen accordingly. |
| No looking up other people's wallets by name | The site never resolves `.ai` names to addresses. Users paste addresses themselves. |
| No passive-income / auto-earning claims; risk warnings on betting pages | Persistent risk banner on the site and in SKILL.md. Honour bets (0 BNB) are first-class. |
| Agent ID actively used | Gate on `createTable`, `join`, `decide` (and arbiter at creation). On-chain reputation tied to the non-transferable ID. |
| One project per team | One contract, one deployer, one submission. |
