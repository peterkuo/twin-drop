# Handoff — `twin-drop`（雙生方塊）

- **目前版本**：`v001`（首發本機已提交，**待 GH 發布員建倉、啟用 Pages 與上架 `webApps`**）
- **產品定位**：極簡懷舊小遊戲系列 **#03（混合型：反射 × 動腦驗證作）** —— 6×12 雙格落塊旋轉、獨立重力堆疊、四連同色同符號連鎖消除（×2/×4/×8…＋全清獎勵），支援休閒（無倒數）／街機／每日三模式、GEO／LCD 雙主題、Web Audio 輕合成音、18 語系與完全離線可用。
- **測試矩陣**：[tools/test-profile.json](../tools/test-profile.json)（`status: confirmed`，主力覆蓋手機直向 `390×844`、手機橫向 `844×390`、桌機 `1280×800`）。

## 驗收與評審紀錄

| 檢查項目 | 結果 | 備註 |
|---|---|---|
| `node --test tools/state-test.mjs` | **PASS (3/3)** | 每日種子確定性、邊牆踢牆旋轉、2 段重力連鎖與全清獎勵 |
| `node --test tools/verify.mjs` | **PASS (20/20)** | 18 語系、離線單檔 `offline.html`、SW 同步、目錄譯名、控件綁定全綠 |
| `test-profile.mjs --require-confirmed` | **PASS** | 9/9 主力環境確認 |
| `stability-lint.mjs . --strict` | **PASS** | `0 error(s), 0 warn(s)` |
| `stability-smoke.mjs .` | **PASS (8/8)** | 全關卡通過 |
| **獨立唯讀評審團 2.1（Round 1）** | **93 / 100 PASS** | 0 P0 / 0 P1；6 項合規底線全綠 |

## 公開目錄 1 行介紹草稿

- **zh-TW**：6×12 極簡雙格落塊連鎖益智，四種幾何符號色盲友善，支援休閒／街機／每日模式與 GEO／LCD 雙主題。
- **en**：Minimalist 6×12 falling-pair gravity chain puzzle with shape-coded blocks, Zen/Arcade/Daily modes, and GEO/LCD themes.
