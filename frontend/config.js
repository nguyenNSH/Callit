// ==== Edit these lines after deployment (see HUONG-DAN.md, Part F) ====
window.AGENTTABLE_CONFIG = {
  appName: "CallIt",                                 // product name shown on the site (change freely)
  contract: "0xD9C4A55d5dceF0a312d940d7888Fa8C6b7D4Bc08", // AgentTable contract address after deployment
  rpc: "https://bsc-dataseed.bnbchain.org",              // public BSC RPC, used for reading data
  chainId: 56,
  explorer: "https://bscscan.com",
  // Tables containing these words are hidden from the list (website only, nothing is deleted on-chain)
  hiddenKeywords: ["election", "president", "war", "kill", "die", "death", "bầu cử", "tổng thống", "chiến tranh", "chết"],
};
