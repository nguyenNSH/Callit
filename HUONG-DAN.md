# Hướng dẫn chi tiết từng bước (cho người không biết code)

Đọc hết một phần rồi mới làm. Mỗi bước có mục **"✅ Đúng khi…"** để bạn tự kiểm tra trước khi đi tiếp.
Tên nút trên app/web có thể hơi khác do cập nhật giao diện. Nếu không thấy nút, chụp màn hình hỏi lại.

**Bản đồ:**

| Phần | Việc | Thời gian |
|---|---|---|
| A | Chuẩn bị ví trình duyệt có BNB | 20–30 phút |
| B | Deploy contract thử `Ping` | 10 phút |
| C | Thử gọi `Ping` từ Agentic Wallet (**quyết định dự án có làm tiếp được không**) | 30–60 phút |
| D | Deploy contract thật `AgentTable` | 10 phút |
| E | Verify (công khai mã nguồn) trên BscScan | 15 phút |
| F | Đưa trang web lên mạng | 15 phút |
| G | Tạo repo GitHub công khai | 15 phút |
| H | Chơi thử, kéo người, nộp bài | đến 09/12 |
| — | Lỗi thường gặp | cuối file |

⚠️ **Quy tắc an toàn xuyên suốt:** không bao giờ gõ hoặc dán **seed phrase (12/24 từ)** hay **private key** vào Remix,
trang web, chat với AI, hay bất kỳ đâu. Không ai cần chúng để làm các bước dưới đây.

---

## 📍 Tiến độ hiện tại (cập nhật 26/11)

| Phần | Trạng thái | Ghi chú |
|---|---|---|
| A. Ví có BNB | ✅ | ví deploy `0xAd29…2B696` (còn ít BNB, nạp thêm ~0,01 nếu cần) |
| B. Contract Ping | ✅ | `0x02396922E5ebA38AeBa79CD1E95FF865E88d27B2` |
| C. Agentic Wallet gọi Ping | ⏳ **chưa xong — quan trọng nhất** | đang cài skill cho Claude Code |
| D. Contract AgentTable | ✅ | `0xD9C4A55d5dceF0a312d940d7888Fa8C6b7D4Bc08` (maxStake 0,05 BNB) |
| E. Verify BscScan | ❓ | kiểm tra dấu tích xanh tại BscScan, tab Contract |
| F. Trang web | ✅ | https://callit-agent.netlify.app (nhớ cập nhật bản CallIt, xem F1) |
| G. GitHub | ⏳ **đang làm** | |
| H. Chơi thử, kéo người, nộp bài | ⏳ | hạn 09/12/2026, 15:00 giờ VN |

---

## PHẦN A — Chuẩn bị ví trình duyệt có BNB

Bạn cần một ví **trên trình duyệt máy tính** để deploy. Ví này **khác** với Agentic Wallet (ví của AI trong app Binance).
Mình khuyên dùng **MetaMask** dạng tiện ích Chrome, vì Remix hỗ trợ tốt nhất. Đừng dùng WalletConnect (quét QR bằng điện thoại):
nó dễ kết nối nhầm mạng, đúng như lỗi bạn vừa gặp.

### A1. Cài MetaMask

1. Mở Chrome, vào **https://metamask.io/download**
2. Bấm **Install MetaMask for Chrome** → **Add to Chrome** → **Add extension**.
3. Góc trên bên phải Chrome hiện biểu tượng con cáo. Nếu không thấy, bấm biểu tượng mảnh ghép 🧩 → bấm ghim 📌 cạnh MetaMask.
4. Bấm con cáo → **Create a new wallet** → đặt mật khẩu.
5. MetaMask hiện **12 từ bí mật**. Chép ra **giấy**, cất kỹ. Không chụp ảnh, không lưu trên máy, không gửi cho ai (kể cả mình).

✅ **Đúng khi:** bấm con cáo thấy ví với địa chỉ dạng `0x…` và số dư 0.

### A2. Chuyển MetaMask sang mạng BNB Smart Chain

1. Bấm con cáo → góc trên bên trái có ô tên mạng (thường ghi **Ethereum**). Bấm vào.
2. Tìm **BNB Chain** (hoặc **BNB Smart Chain**) trong danh sách → bấm chọn. Nếu cần, bấm **Add / Approve**.
3. Nếu không có trong danh sách: bấm **Add a custom network** và điền:
   - Network name: `BNB Smart Chain`
   - RPC URL: `https://bsc-dataseed.bnbchain.org`
   - Chain ID: `56`
   - Currency symbol: `BNB`
   - Block explorer: `https://bscscan.com`
   → **Save**.

✅ **Đúng khi:** ô tên mạng ghi **BNB Chain / BNB Smart Chain**, và số dư ghi đơn vị **BNB** (không phải ETH).

### A3. Nạp BNB vào MetaMask từ Binance

Cần khoảng **0,02 BNB** (đủ phí cho mọi bước, dư nhiều).

1. Trong MetaMask, bấm vào địa chỉ ví (dòng `0x12…ab`) để **copy**.
2. Mở **app Binance** → **Assets / Tài sản** → chọn **BNB** → **Withdraw / Rút**.
3. Chọn **Send via Crypto Network / Gửi qua mạng tiền mã hóa** (KHÔNG chọn chuyển nội bộ Binance).
4. Ô **Address**: dán địa chỉ MetaMask. Kiểm tra lại 4 ký tự đầu và 4 ký tự cuối.
5. Ô **Network / Mạng**: chọn **BNB Smart Chain (BEP20)**. ⚠️ Chọn sai mạng có thể mất tiền.
6. Số lượng: `0.02` → **Withdraw** → xác nhận (mã email/2FA).
7. Đợi 1–5 phút.

✅ **Đúng khi:** MetaMask (đang ở mạng BNB Chain) hiện khoảng **0,02 BNB**.

---

## PHẦN B — Deploy contract thử `Ping` lên BSC thật

Bạn đã compile thành công `ping.sol` ở bước trước. Giờ chỉ cần đổi kết nối và deploy lại.

### B1. Ngắt WalletConnect, kết nối MetaMask

1. Mở lại tab Remix (https://remix.ethereum.org). Code `ping.sol` vẫn còn.
2. Thanh bên trái → bấm **Deploy** (biểu tượng mũi tên ◆▶).
3. Mục **Environment**, bấm vào ô đang ghi **WalletConnect** → trong danh sách chọn **Injected Provider - MetaMask**.
   (Nếu chỉ thấy "Browser Extension" hoặc tên khác có chữ MetaMask/Injected, chọn cái đó.)
4. MetaMask bật cửa sổ hỏi kết nối → chọn tài khoản → **Connect**.

✅ **Đúng khi:** ô **Account** hiện **đúng địa chỉ MetaMask** của bạn và số dư khoảng **0.02** (Remix đôi khi vẫn ghi chữ "ETH" cạnh số,
không sao, miễn **con số > 0** và MetaMask đang ở BNB Chain). Gần đó có dòng tên mạng chứa **56** hoặc **BNB**.

❌ Nếu số dư vẫn 0: mở MetaMask kiểm tra lại mạng (A2) và tiền đã về chưa (A3), rồi tải lại trang Remix (F5) và chọn lại Injected Provider.

### B2. Deploy

1. Trong khung **Deploy**: ô chọn contract phải là **Ping - ping.sol**, cạnh đó có ✓ **Compiled**.
2. Công tắc **Verify Contract on Explorers**: **tắt** (gạt sang trái) cho contract thử này, đỡ phát sinh lỗi.
3. **Value** để `0`. **Gas limit** để `auto`.
4. Bấm nút xanh **Deploy**.
5. MetaMask bật lên: kiểm tra mạng ghi **BNB Chain**, phí chỉ vài xu (≈ 0.0000x BNB) → **Confirm**.
6. Đợi 5–10 giây. Khung dưới cùng (console) hiện dòng có dấu ✅ xanh.

✅ **Đúng khi:** tab **Deployed Contracts** có `PING AT 0x…` **không** kèm nhãn "Remix VM".

### B3. Lấy và kiểm tra địa chỉ

1. Tab **Deployed Contracts** → cạnh `0x…` có biểu tượng copy 📋 → bấm.
2. Mở **https://bscscan.com**, dán vào ô tìm kiếm → Enter.

✅ **Đúng khi:** BscScan hiện trang **Contract** với 1 giao dịch "Contract Creation".
Lưu địa chỉ này vào ghi chú, gọi là **ĐỊA CHỈ PING**.

---

## PHẦN C — Thử gọi `Ping` từ Agentic Wallet (bước quyết định)

Người giữ Agent ID dùng **Agentic Wallet** (ví do AI điều khiển trong app Binance). Phần này kiểm tra
xem Agentic Wallet có gọi được một contract tự viết hay không. **Kết quả quyết định có làm tiếp AgentTable không.**

### C1. Tạo Agentic Wallet và Agent ID (nếu chưa có)

1. App Binance → chuyển sang tab **Wallet** (Binance Wallet / Web3).
2. Nếu chưa có ví, tạo **MPC Wallet** (ví keyless) theo hướng dẫn trong app.
3. Tìm mục / banner **Agentic Wallet** → tạo Agentic Wallet.
4. Tìm banner **Agent ID** → chọn tên `.ai` → claim.
5. Trong trang quản lý Agentic Wallet → **Settings** (bánh răng góc trên phải), đặt:
   - Hạn mức mỗi ngày: nhỏ, ví dụ **$20**
   - Giao dịch rủi ro cao: **Require App confirmation** (cần xác nhận trên app)
6. Copy **địa chỉ Agentic Wallet** (`0x…`), gửi vào đó khoảng **0,005 BNB** (cách làm giống A3, mạng **BNB Smart Chain (BEP20)**) để trả phí.

✅ **Đúng khi:** app hiện tên `tên-bạn.ai` và Agentic Wallet có ít BNB.

### C2. Cài AI agent trên máy tính (Claude Code)

Agentic Wallet được điều khiển qua một "skill" cài vào AI agent trên máy tính.

1. Cài **Node.js**: vào **https://nodejs.org** → tải bản **LTS** → cài như phần mềm bình thường (Next → Next → Install).
2. Mở **Terminal**:
   - Mac: nhấn `Cmd + Space`, gõ `Terminal`, Enter.
   - Windows: bấm Start, gõ `PowerShell`, Enter.
3. Dán lệnh sau vào Terminal rồi Enter (cài Claude Code):
   ```
   npm install -g @anthropic-ai/claude-code
   ```
   (Mac báo lỗi quyền "EACCES": thêm `sudo ` ở đầu lệnh, nhập mật khẩu máy. Khi gõ mật khẩu sẽ không hiện ký tự, cứ gõ rồi Enter.)
4. Cài skill Agentic Wallet:
   ```
   npx skills add binance/binance-skills-hub/skills/binance-web3/binance-agentic-wallet
   ```
   Có câu hỏi thì chọn agent **Claude Code** và chấp nhận mặc định.
5. Chạy Claude Code:
   ```
   claude
   ```
   Lần đầu sẽ yêu cầu đăng nhập tài khoản Claude của bạn → làm theo.

✅ **Đúng khi:** Terminal hiện khung chat của Claude Code.

### C3. Đăng nhập Agentic Wallet

1. Trong khung chat Claude Code, gõ:
   > Sign in to Binance Agentic Wallet
2. Agent trả về một **đường link**. Mở link đó **trên điện thoại** (gửi qua Zalo/Telegram cho chính mình) → link mở app Binance → xác nhận.
3. Quay lại máy tính, gõ:
   > Cho tôi xem địa chỉ và số dư BNB của Agentic Wallet trên BSC

✅ **Đúng khi:** agent đọc được đúng địa chỉ và số dư Agentic Wallet.

### C4. Thử gọi contract Ping

Gõ vào Claude Code (thay ĐỊA CHỈ PING bằng địa chỉ thật):

> Tôi muốn kiểm tra xem Agentic Wallet có gọi được smart contract tùy ý không.
> Hãy đọc tài liệu của baw CLI (`baw --help` và tài liệu skill) và cho tôi biết có lệnh nào gửi giao dịch tới một contract kèm calldata không.
> Nếu có, hãy dùng Agentic Wallet trên BSC (chainId 56) gọi contract `ĐỊA CHỈ PING` với calldata `0x88f1b85a` (hàm `pingSimple()`), value 0.
> Hiển thị chi tiết giao dịch và chờ tôi xác nhận trước khi gửi.

Có thể gặp các tình huống:
- Agent nói **chỉ gửi được tới địa chỉ trong sổ địa chỉ (address book)** → trong app Binance, vào Agentic Wallet → address book → thêm ĐỊA CHỈ PING → thử lại.
- Agent gửi giao dịch và app Binance hỏi xác nhận → xác nhận.
- Agent nói **không có lệnh nào làm được** → đó là kết quả ❌, ghi lại nguyên văn câu trả lời.

### C5. Kiểm tra kết quả

1. Mở `https://bscscan.com/address/ĐỊA CHỈ PING`.
2. Xem danh sách giao dịch: có giao dịch **From** = địa chỉ Agentic Wallet của bạn, **Method** = `Ping Simple` (hoặc `0x88f1b85a`), trạng thái **Success**.

**Kết quả:**
- ✅ **Có** → AgentTable khả thi. Làm tiếp Phần D.
- ❌ **Không** → **DỪNG**, chưa deploy AgentTable. Gửi cho mình/Opus: ảnh chụp câu trả lời của agent + link BscScan. Cần đổi thiết kế
  (ví dụ dùng tính năng sẵn có của Agentic Wallet như chuyển token tới địa chỉ cố định).

---

## PHẦN D — Deploy contract thật `AgentTable`

### D1. Tạo file và dán code

1. Remix → thanh bên trái bấm **Files** (biểu tượng tờ giấy).
2. Bấm **Create** → **New file** → gõ tên `AgentTable.sol` → Enter.
3. Trên máy, mở file `agenttable/contracts/AgentTable.sol` bằng **Notepad** (Windows: chuột phải → Open with → Notepad)
   hoặc **TextEdit** (Mac: chuột phải → Open With → TextEdit).
4. Nhấn `Ctrl+A` rồi `Ctrl+C` (Mac: `Cmd+A`, `Cmd+C`) để copy toàn bộ.
5. Bấm vào ô soạn thảo của Remix → `Ctrl+V` (Mac: `Cmd+V`).

✅ **Đúng khi:** dòng đầu là `// SPDX-License-Identifier: MIT`, file dài khoảng 400 dòng.

### D2. Compile

1. Thanh bên trái → **Compile** (biểu tượng chữ S).
2. Ô **Compiler**: chọn **0.8.24** (hoặc bản 0.8.x mới hơn).
3. Bấm **Advanced Configurations** → tích ☑ **Enable optimization** → ô số để **200**.
4. Bấm nút xanh **Compile AgentTable.sol**.

✅ **Đúng khi:** biểu tượng Compile có dấu ✓ xanh, không có ô đỏ.
❌ **Có lỗi đỏ:** chụp màn hình **toàn bộ khung lỗi** gửi mình/Opus. (Code này chưa từng được biên dịch thử, nên lỗi ở đây là có thể xảy ra và sửa được.)
⚠️ Cảnh báo **vàng** (warning) thì bỏ qua được.

### D3. Deploy

1. Thanh bên trái → **Deploy**. Kiểm tra Environment vẫn là **Injected Provider - MetaMask**, số dư > 0.
2. Ô chọn contract: chọn **AgentTable - AgentTable.sol** (KHÔNG chọn Ping, KHÔNG chọn IAgentID).
3. Công tắc **Verify Contract on Explorers**: **bật**. (Nếu sau này verify lỗi, làm Phần E thủ công.)
4. Cạnh / dưới nút **Deploy** có ô **maxStake_** (mức cược tối đa mỗi bên, đơn vị **wei**). Dán đúng một trong các số sau, **không dấu chấm, không dấu phẩy**:

   | Muốn tối đa | Dán số này |
   |---|---|
   | 0,01 BNB | `10000000000000000` |
   | 0,05 BNB (gợi ý) | `50000000000000000` |
   | 0,1 BNB | `100000000000000000` |

   ⚠️ Không đổi được sau khi deploy. Ghi lại con số đã dùng.
5. Bấm **Deploy** → MetaMask: kiểm tra mạng BNB Chain, phí vài xu → **Confirm**.
6. Tab **Deployed Contracts** → copy địa chỉ `AGENTTABLE AT 0x…`. Gọi là **ĐỊA CHỈ CONTRACT**.

✅ **Đúng khi:** dán ĐỊA CHỈ CONTRACT vào bscscan.com thấy trang contract.

### D4. Thử đọc contract ngay trong Remix

Trong Deployed Contracts, mở contract vừa deploy, bấm các nút xanh dương (đọc, không tốn phí):
- `maxStake` → phải ra đúng số bạn đã nhập.
- `tableCount` → `0`.
- `isAgentIdHolder` → dán **địa chỉ Agentic Wallet** của bạn → bấm → phải ra `true`.

✅ **Đúng khi:** `isAgentIdHolder` với địa chỉ Agentic Wallet trả về **true** (chứng tỏ contract đọc đúng Agent ID thật).

---

## PHẦN E — Verify mã nguồn trên BscScan

Kiểm tra trước: mở `https://bscscan.com/address/ĐỊA CHỈ CONTRACT#code`.
Nếu đã có dấu ✅ xanh **Contract Source Code Verified** (nhờ công tắc ở D3) → **bỏ qua Phần E**.

Nếu chưa:

1. Vào **https://etherscan.io/register** → đăng ký → xác nhận email → đăng nhập.
2. Bấm tên tài khoản (góc phải) → **API Keys** → **+ Add** → đặt tên `remix` → **Create**. Copy chuỗi API key.
   (Key Etherscan V2 dùng chung được cho BSC.)
3. Remix → thanh bên trái dưới cùng bấm **Plugins** (biểu tượng ổ cắm) → tìm `verification` → plugin **Contract Verification** → **Activate**.
4. Mở plugin vừa hiện ở thanh bên trái → **Settings** → dán API key vào ô Etherscan → **Save**.
5. Quay lại tab **Verify** của plugin:
   - Chain: **BNB Smart Chain Mainnet (56)**
   - Contract address: ĐỊA CHỈ CONTRACT
   - Contract: **AgentTable**
   - Constructor arguments: `maxStake_` = **đúng số** đã dùng ở D3
   - Tích **Etherscan** (và Sourcify nếu có)
   → **Verify**.
6. Đợi 1–2 phút, tải lại trang BscScan.

✅ **Đúng khi:** tab **Contract** trên BscScan có ✅ **Contract Source Code Verified**.

---

## PHẦN F — Đưa trang web lên mạng ✅ (đã xong)

Trang web: **https://callit-agent.netlify.app**

Mình đã điền sẵn mọi thứ vào các file (bạn **không cần** sửa tay nữa):

| File | Đã điền |
|---|---|
| `frontend/config.js` | tên `CallIt`, địa chỉ contract AgentTable |
| `SKILL.md`, `frontend/SKILL.md` | địa chỉ contract, link web |
| `README.md` | địa chỉ contract, link web |

### F1. Cập nhật web lên bản CallIt (nếu chưa làm)

1. Tải `frontend.zip` mới nhất → bấm đúp để giải nén → được thư mục **frontend**.
2. Vào **https://app.netlify.com** → bấm vào site **callit-agent**.
3. Tab **Deploys** → kéo **thư mục `frontend`** thả vào ô *"Drag and drop your project folder here"* ở cuối trang.
   ⚠️ Thả **trong site callit-agent**, không thả ở trang Netlify Drop (sẽ tạo site mới, link khác).
4. Mở lại link, nhấn `Cmd + Shift + R` để tải lại.

✅ **Đúng khi:** logo ghi **CallIt**, mục *Recent tables* ghi **"No tables yet. Open the first one!"**,
cuối trang dòng *Contract* là `0xD9C4A55d…Bc08`.

---

## PHẦN G — Đưa code lên GitHub (repo công khai)

Ban tổ chức yêu cầu mã nguồn công khai. Bạn dùng file **`callit.zip`** (bản mới nhất mình gửi).

### G1. Giải nén

1. Tải `callit.zip` → bấm đúp để giải nén.
2. Được thư mục tên **agenttable**. Mở ra, bên trong phải có:
   - thư mục `contracts`, `frontend`, `test`
   - file `README.md`, `SKILL.md`, `HUONG-DAN.md`, `REDLINES.md`, `foundry.toml`

### G2. Tạo tài khoản GitHub (bỏ qua nếu đã có)

1. Vào **https://github.com/signup**.
2. Nhập email → tạo mật khẩu → đặt username (tên này sẽ hiện trong link repo, ví dụ `github.com/nguyenhoang/callit`).
3. Giải câu đố xác minh → nhập mã gửi về email.

### G3. Tạo repo

1. Đăng nhập GitHub → góc trên bên phải bấm dấu **+** → **New repository**.
2. Điền:
   - **Repository name:** `callit` (không chứa `binance` / `bnb`)
   - **Description:** `Peer-to-peer challenge tables for Agent ID holders on BNB Smart Chain`
   - Chọn **Public** (bắt buộc, KHÔNG chọn Private)
   - **KHÔNG** tích *Add a README file*, để *.gitignore* và *license* là **None** (vì mình đã có sẵn file)
3. Bấm nút xanh **Create repository**.

✅ **Đúng khi:** hiện trang repo trống với dòng *"Quick setup"* và link nhỏ *"uploading an existing file"*.

### G4. Upload file

1. Trên trang repo trống, bấm link **uploading an existing file** (trong câu *"…or create a new file or uploading an existing file"*).
2. Mở Finder, vào **bên trong** thư mục `agenttable` (KHÔNG kéo chính thư mục `agenttable`, mà kéo những thứ bên trong nó).
3. Nhấn `Cmd + A` để chọn hết → kéo thả vào ô *"Drag files here"* trên GitHub.
   Dùng **Chrome** để kéo thả được cả thư mục con.
4. Đợi danh sách file hiện ra bên dưới. Kiểm tra có `contracts/AgentTable.sol`, `frontend/index.html`, `test/AgentTable.t.sol`…
5. Kéo xuống ô **Commit changes**, dòng đầu gõ `Initial release`, bấm nút xanh **Commit changes**.

✅ **Đúng khi:** trang repo hiện danh sách thư mục `contracts`, `frontend`, `test` ở trên, và bên dưới hiển thị nội dung README với tiêu đề **CallIt**.

❌ **Nếu thấy cả thư mục `agenttable` lồng bên trong** (link dạng `github.com/…/callit/agenttable/...`): bạn đã kéo nhầm thư mục ngoài.
Không sao, vẫn dùng được. Nhưng cho gọn: vào **Settings** (tab trên cùng repo) → kéo xuống cuối **Delete this repository** → tạo lại và làm lại G4.

### G5. Gắn link web vào repo

1. Trang repo → cột bên phải, mục **About** → bấm bánh răng ⚙️.
2. Ô **Website**: dán `https://callit-agent.netlify.app`.
3. Ô **Topics**: gõ `agent-id`, `bsc`, `ai-agents`, `hackathon` (Enter sau mỗi từ).
4. **Save changes**.

### G6. Lưu link repo

Copy link trên thanh địa chỉ (dạng `https://github.com/<username>/callit`). Link này dùng khi nộp bài.

---

## PHẦN H — Chơi thử, kéo người, nộp bài

### H1. Hoàn thành Phần C trước (nếu chưa)

Trước khi mời ai, phải biết **Agentic Wallet có gọi được contract không** (Phần C, thử với contract Ping
`0x02396922E5ebA38AeBa79CD1E95FF865E88d27B2`). Kết quả quyết định cách người chơi tham gia:

- ✅ Gọi được → người chơi dùng **AI agent + SKILL.md** để mở bàn / nhận kèo. Trang web dùng để xem bàn, copy link mời, chia sẻ X.
- ❌ Không gọi được → dừng lại, báo mình để đổi cách.

### H2. Chơi thử một bàn 0 BNB

Cần **2 ví có Agent ID**: của bạn và của một người bạn.

1. Trong Claude Code (đã đăng nhập Agentic Wallet), gõ:
   > Đọc file SKILL.md của CallIt tại https://callit-agent.netlify.app/SKILL.md.
   > Mở một bàn mới: câu hỏi "Will it rain in Ho Chi Minh City tomorrow?", phía tôi "Yes", phía đối thủ "No",
   > nguồn "timeanddate.com", cược 0 BNB, ai cũng nhận được, hạn nhận kèo 1 giờ nữa, có kết quả sau 1 giờ 10 phút nữa.
   > Hiển thị chi tiết và chờ tôi xác nhận.
2. Xác nhận. Sau khi xong, mở **https://callit-agent.netlify.app/?t=0** → thấy bàn **#0** trạng thái *Waiting for opponent*.
3. Gửi link `?t=0` cho bạn. Bạn bè dùng agent của họ: *"Join table 0 on CallIt (SKILL.md tại link trên)"*.
4. Sau giờ có kết quả: bạn bảo agent *"claim win on table 0"*, bạn bè bảo agent *"concede table 0"*.
5. Mở lại `?t=0` → trạng thái **Settled**.

### H3. Kéo đủ 30 Agent ID

- Hạn: **09/12/2026, 15:00 giờ Việt Nam**. Đặt mục tiêu xong trước 07/12.
- Chỉ tính **địa chỉ có Agent ID khác nhau** gọi contract. Mỗi bàn kéo được 2–3 người (chủ bàn, đối thủ, trọng tài).
- Kênh: nhóm Agent ID trên X / Telegram, Binance Square, các builder khác trong hackathon (mời họ làm trọng tài hoặc đấu với nhau).
- Theo dõi: `https://bscscan.com/address/0xD9C4A55d5dceF0a312d940d7888Fa8C6b7D4Bc08` → tab **Transactions** → đếm số địa chỉ **From** khác nhau.
- ⚠️ Không tự dùng nhiều ví của mình để tạo tương tác (có thể bị loại).
- ⚠️ Không viết "kiếm tiền", "thu nhập thụ động". Luôn kèm "only stake what you can afford to lose".

### H4. Nộp bài

1. Mở thông báo chính thức của hackathon trên binance.com → nút **Submit Project Now**.
2. Điền:
   - Tên dự án: **CallIt**
   - Website: `https://callit-agent.netlify.app`
   - Contract: `0xD9C4A55d5dceF0a312d940d7888Fa8C6b7D4Bc08`
   - Mô tả cách dùng Agent ID: copy mục **How Agent ID is used** trong README.md
   - GitHub: link ở G6
3. Đăng thread X giới thiệu CallIt → nộp link vào khảo sát giải **Promotion** (nếu có trong thông báo).

---


## Lỗi thường gặp

| Bạn thấy | Nguyên nhân | Cách sửa |
|---|---|---|
| Environment ghi **Remix VM**, số dư 99.999 | Đang dùng blockchain giả lập | B1: chọn **Injected Provider - MetaMask** |
| Số dư **0.000** sau khi kết nối ví | Ví ở sai mạng hoặc chưa có BNB | A2 (đổi sang BNB Chain), A3 (nạp BNB), rồi F5 trang Remix |
| "Transaction canceled by user (gas estimation failed)" | Thường do số dư 0 / sai mạng; hoặc thiếu tham số `maxStake_` | Như trên; với AgentTable kiểm tra ô `maxStake_` đã điền |
| Không thấy "Injected Provider" | MetaMask chưa cài hoặc đang khóa | Bấm con cáo, mở khóa, F5 trang Remix |
| MetaMask hiện phí rất cao (vài USD trở lên) | Đang ở mạng Ethereum | **Reject**, đổi mạng sang BNB Chain |
| Số đỏ cạnh tên file, lỗi compile | Dán thiếu / sai code, hoặc lỗi code | Dán lại toàn bộ file; nếu vẫn lỗi, chụp khung lỗi gửi mình |
| `isAgentIdHolder` ra `false` với ví có Agent ID | Dán nhầm địa chỉ (ví chính thay vì Agentic Wallet) | Lấy địa chỉ trong trang quản lý **Agentic Wallet** |
| Trang web ghi "Không tải được dữ liệu" | Sai địa chỉ trong `config.js` hoặc thiếu ngoặc kép | Mở lại F1, kiểm tra kỹ |

Khi hỏi, gửi kèm: **đang ở Phần/bước nào** + **ảnh chụp toàn màn hình**.
