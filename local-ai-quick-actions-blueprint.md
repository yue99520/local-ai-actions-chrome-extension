# Local AI Quick Actions（Chrome 擴充功能）藍圖與最小可行骨架

> 目標：選字 → 浮窗 → 套動作模板（翻譯／名詞解釋／人物介紹…）→ 送到 **本機 AI 模型（localhost）** → 串流回傳 → 即時顯示。  
> 架構採 **Manifest V3**，包含 content script／background service worker／options page。

---

## 目錄
- [整體架構藍圖（Manifest V3）](#整體架構藍圖manifest-v3)
- [最小可行骨架（可直接改名與擴充）](#最小可行骨架可直接改名與擴充)
  - [`manifest.json`](#manifestjson)
  - [`content.js`（偵測選取、顯示浮窗、接收串流）](#contentjs偵測選取顯示浮窗接收串流)
  - [`background.js`（統一請求與串流解析）](#backgroundjs統一請求與串流解析)
  - [`options.html`（簡易設定頁）](#optionshtml簡易設定頁)
- [事件流（Big Picture）](#事件流big-picture)
- [落地步驟（分階段）](#落地步驟分階段)
- [常見坑與解法](#常見坑與解法)
- [進階與擴充方向](#進階與擴充方向)
- [備註與相容性](#備註與相容性)

---

## 整體架構藍圖（Manifest V3）

- **Content Script**：偵測使用者選取的文字，計算位置，**插入浮窗（Shadow DOM）**。點選動作（翻譯／名詞解釋／人物介紹…）後，發訊息給 background。
- **Background Service Worker**：接收 content 訊息、套用 Prompt 範本，**向本機模型（localhost）發請求**，解析**串流**結果並回推到 content。
- **Options Page**：設定本機端點、模型名稱、System Prompt、動作模板、黑名單網站、快捷鍵等。
- **Permissions**：`storage`, `contextMenus`, `scripting`, `activeTab`；`host_permissions` 指向你的本機端點（例：`http://localhost:11434/*`、`http://127.0.0.1:1234/*`）。
- **本機模型**：建議用 **Ollama**（`http://localhost:11434/api/chat`）或 **LM Studio**（OpenAI 相容端點）。請確保伺服器回應包含 **CORS** 標頭（至少 `Access-Control-Allow-Origin`）。

> CORS 若遇擋：改由 **background** fetch（本範例即在 background），並在伺服器端允許來源。

---

## 最小可行骨架（可直接改名與擴充）

> 檔名以專案根目錄為準：`manifest.json`、`content.js`、`background.js`、`options.html`。把下列內容貼進對應檔案後，至 `chrome://extensions` 以「Load unpacked」載入資料夾。

### `manifest.json`
```json
{
  "manifest_version": 3,
  "name": "Local AI Quick Actions",
  "version": "0.1.0",
  "permissions": ["storage", "contextMenus", "scripting", "activeTab"],
  "host_permissions": ["http://localhost:11434/*", "http://127.0.0.1:1234/*"],
  "background": { "service_worker": "background.js" },
  "options_page": "options.html",
  "content_scripts": [{
    "matches": ["<all_urls>"],
    "js": ["content.js"],
    "run_at": "document_idle",
    "all_frames": true
  }],
  "icons": { "16": "icon16.png", "48": "icon48.png", "128": "icon128.png" },
  "commands": {
    "open_quick_actions": {
      "suggested_key": { "default": "Alt+Q" },
      "description": "Open AI quick actions on selection"
    }
  }
}
```

### `content.js`（偵測選取、顯示浮窗、接收串流）
```js
// --- Shadow DOM 容器，避免汙染頁面樣式 ---
const CONTAINER_ID = "__local_ai_quick_actions__";
let root, panel, resultBox, actionBar, loadingId = 0;

function ensureContainer() {
  if (document.getElementById(CONTAINER_ID)) return;
  const host = document.createElement('div');
  host.id = CONTAINER_ID;
  host.style.position = 'fixed';
  host.style.zIndex = '2147483647';
  host.style.top = '0'; host.style.left = '0';
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = \`
    .panel{position:absolute; max-width:480px; min-width:280px; background:#111;
      color:#eee; border:1px solid #333; border-radius:12px; box-shadow:0 8px 24px rgba(0,0,0,.3); font:13px/1.4 system-ui; overflow:hidden}
    .bar{display:flex; gap:6px; padding:8px; border-bottom:1px solid #222; background:#171717}
    .btn{padding:4px 8px; border:1px solid #2a2a2a; border-radius:8px; cursor:pointer; user-select:none}
    .btn:hover{background:#222}
    .res{max-height:300px; overflow:auto; padding:10px; white-space:pre-wrap}
    .hint{opacity:.6}
    .spinner{opacity:.7; font-style:italic}
    .close{margin-left:auto}
  \`;
  shadow.appendChild(style);
  const div = document.createElement('div');
  shadow.appendChild(div);
  root = div;
}

function getSelectedTextAndRect() {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) {
    // input/textarea 的選取
    const el = document.activeElement;
    if (el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type === 'text'))) {
      const { selectionStart, selectionEnd, value } = el;
      if (selectionStart != null && selectionEnd != null && selectionEnd > selectionStart) {
        // 粗略估位置：用元素的 bounding
        return { text: value.slice(selectionStart, selectionEnd), rect: el.getBoundingClientRect() };
      }
    }
    return null;
  }
  const range = sel.getRangeAt(0).cloneRange();
  const rect = range.getBoundingClientRect();
  return { text: sel.toString().trim(), rect };
}

function showPanelAt(rect) {
  ensureContainer();
  if (!panel) {
    panel = document.createElement('div'); panel.className = 'panel';
    actionBar = document.createElement('div'); actionBar.className = 'bar';
    const mkBtn = (t, action) => {
      const b = document.createElement('button'); b.className='btn'; b.textContent=t;
      b.onclick = () => runAction(action);
      return b;
    };
    actionBar.append(
      mkBtn('翻譯', 'translate'),
      mkBtn('名詞解釋', 'explain'),
      mkBtn('人物介紹', 'person'),
    );
    const close = document.createElement('button'); close.className='btn close'; close.textContent='✕';
    close.onclick = hidePanel;
    actionBar.append(close);

    resultBox = document.createElement('div'); resultBox.className = 'res hint';
    resultBox.textContent = '選一個動作開始…';

    panel.append(actionBar, resultBox);
    root.appendChild(panel);
  }
  const x = Math.min(rect.left + window.scrollX, window.scrollX + window.innerWidth - 520);
  const y = rect.top + window.scrollY - 14;
  panel.style.left = \`\${Math.max(10, x)}px\`;
  panel.style.top  = \`\${Math.max(10, y)}px\`;
  panel.style.display = 'block';
}

function hidePanel(){ if(panel) panel.style.display='none'; }

function onSelection() {
  const data = getSelectedTextAndRect();
  if (!data || !data.text) { hidePanel(); return; }
  showPanelAt(data.rect);
}

async function runAction(action){
  const data = getSelectedTextAndRect();
  if (!data || !data.text) return;
  resultBox.classList.remove('hint');
  resultBox.textContent = '思考中…'; resultBox.classList.add('spinner');
  const myLoadId = ++loadingId; // 防競態
  chrome.runtime.sendMessage({ type:'ASK_LOCAL_AI', action, text: data.text }, (resp) => {
    if (chrome.runtime.lastError) return;
  });
}

// 接收串流增量
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'AI_DELTA') {
    resultBox.classList.remove('spinner');
    if (!resultBox.dataset.started) { resultBox.textContent=''; resultBox.dataset.started='1'; }
    resultBox.textContent += msg.delta;
  } else if (msg.type === 'AI_DONE') {
    // 可在此做收尾或複製按鈕
  } else if (msg.type === 'AI_ERROR') {
    resultBox.classList.remove('spinner');
    resultBox.textContent = \`錯誤：\${msg.error}\`;
  }
});

// 事件：選取/滑鼠放開/視窗變動時重新定位
document.addEventListener('mouseup', onSelection);
document.addEventListener('keyup', (e)=>{ if(e.key==='Escape') hidePanel(); });
window.addEventListener('scroll', ()=>{ if(panel && panel.style.display!=='none') onSelection(); }, {passive:true});
window.addEventListener('resize', ()=>{ if(panel && panel.style.display!=='none') onSelection(); }, {passive:true});

// 快捷鍵支援（來自 commands）
chrome.runtime.onMessage.addListener((m)=>{ if(m.type==='OPEN_QUICK_ACTIONS_HOTKEY') onSelection(); });
```

### `background.js`（統一請求與串流解析）
```js
// 基本設定（可改用 chrome.storage 讀取）
let cfg = {
  endpoint: "http://localhost:11434/api/chat", // Ollama chat
  model: "qwen2.5:7b",                          // 例：Ollama 模型名
  system: "You are a helpful assistant. Reply in Traditional Chinese by default."
};

// 安裝時建立右鍵選單
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "local-ai-ask", title: "用本機 AI 詢問", contexts: ["selection"] });
});
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "local-ai-ask" && info.selectionText) {
    chrome.tabs.sendMessage(tab.id, { type:'OPEN_QUICK_ACTIONS_HOTKEY' });
  }
});

// 文字模板
function buildPrompt(action, text){
  const trimmed = text.length > 2000 ? text.slice(0,2000) + "\\n...(截斷)" : text;

  if (action === 'translate') {
    return { role:'user', content: \`將以下內容翻譯成繁體中文，保留術語精確性，分段對齊：\\n---\\n\${trimmed}\` };
  }
  if (action === 'explain') {
    return { role:'user', content: \`以要點方式解釋以下名詞/段落，包含定義、用途、常見坑、延伸關鍵詞：\\n---\\n\${trimmed}\` };
  }
  if (action === 'person') {
    return { role:'user', content: \`若為具名人物，提供100字內的中立簡介 + 3個代表性作品/事件（如適用）。若不是人物，改為名詞解釋。\\n---\\n\${trimmed}\` };
  }
  // fallback
  return { role:'user', content: \`請協助整理以下內容：\\n---\\n\${trimmed}\` };
}

// 串流：Ollama /api/chat (SSE-like，每行一個 JSON)
async function askOllamaStream(messages, onDelta) {
  const resp = await fetch(cfg.endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: cfg.model,
      stream: true,
      options: { temperature: 0.2 },
      messages: [{ role:'system', content: cfg.system }, ...messages]
    })
  });
  if (!resp.ok || !resp.body) throw new Error(\`HTTP \${resp.status}\`);

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    // Ollama 逐行 JSON，如：{"message":{"content":"..."},"done":false}
    for (const line of chunk.split('\\n')) {
      const t = line.trim();
      if (!t) continue;
      try {
        const j = JSON.parse(t);
        if (j.message?.content) onDelta(j.message.content);
      } catch (_) {
        // 忽略非 JSON 行
      }
    }
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'ASK_LOCAL_AI') {
    (async () => {
      try {
        const user = buildPrompt(msg.action, msg.text);
        await askOllamaStream([user], (delta) => {
          if (sender.tab?.id) chrome.tabs.sendMessage(sender.tab.id, { type:'AI_DELTA', delta });
        });
        if (sender.tab?.id) chrome.tabs.sendMessage(sender.tab.id, { type:'AI_DONE' });
      } catch (e) {
        if (sender.tab?.id) chrome.tabs.sendMessage(sender.tab.id, { type:'AI_ERROR', error: String(e.message || e) });
      }
    })();
    sendResponse({ ok: true });
  }
  return true; // keep channel open for async
});
```

### `options.html`（簡易設定頁）
```html
<!doctype html>
<html>
  <meta charset="utf-8"/>
  <title>Local AI Settings</title>
  <style>body{font:14px system-ui; padding:16px; max-width:720px}</style>
  <h2>Local AI Settings</h2>
  <label>Endpoint <input id="ep" style="width:100%" placeholder="http://localhost:11434/api/chat"></label><br><br>
  <label>Model <input id="model" style="width:100%" placeholder="qwen2.5:7b"></label><br><br>
  <label>System Prompt<br>
    <textarea id="sys" style="width:100%; height:120px">You are a helpful assistant. Reply in Traditional Chinese by default.</textarea>
  </label><br><br>
  <button id="save">Save</button>
  <script>
    chrome.storage.local.get(['endpoint','model','system'], v=>{
      ep.value = v.endpoint || 'http://localhost:11434/api/chat';
      model.value = v.model || 'qwen2.5:7b';
      sys.value = v.system || 'You are a helpful assistant. Reply in Traditional Chinese by default.';
    });
    save.onclick = ()=>{
      chrome.storage.local.set({ endpoint: ep.value, model: model.value, system: sys.value }, ()=> alert('Saved'));
    };
    // 背景讀取用（可擴充）
    chrome.storage.onChanged.addListener((changes)=>{
      chrome.runtime.getBackgroundPage?.(()=>{}); // MV3 無法直接，建議在 background 啟動時載入 storage
    });
  </script>
</html>
```

> 小註：上面 `background.js` 目前把 `cfg` 寫死。實作時請在 Service Worker 啟動時從 `chrome.storage.local` 讀到 `endpoint/model/system` 覆蓋 `cfg`。

---

## 事件流（Big Picture）

1. 使用者框選文字 → `content.js` 取得文字與 bounding rect → 顯示浮窗。
2. 點「翻譯／名詞解釋／人物介紹」→ `content.js` 發訊息 `ASK_LOCAL_AI`。
3. `background.js` 組 Prompt → 呼叫 **本機模型端點**（建議串流）→ 持續回送 `AI_DELTA`。
4. `content.js` 將增量寫進浮窗 → 完成。

---

## 落地步驟（分階段）

**Phase 0：本機模型與 CORS**
- 決定跑哪個：Ollama / LM Studio（OpenAI 相容）。  
- 開端點＋確認回應含 `Access-Control-Allow-Origin: *`（或 extension id）。

**Phase 1：MVP**
- 做出上述四檔：`manifest.json`、`content.js`、`background.js`、`options.html`（可先硬編 `endpoint/model`）。
- 在 `chrome://extensions` → Load unpacked → 測選字→能出現浮窗→能回覆結果。

**Phase 2：設定與模板**
- `options.html` 存取 `endpoint/model/system`。  
- 將動作模板（translate/explain/person）做成可編輯文字（支援變數：`{{text}}`）。

**Phase 3：使用體驗**
- 加入 **右鍵選單**、**快捷鍵**（`Alt+Q`）、「複製結果」按鈕。
- 限制過長選取（> N 字）自動摘要後再請模型。
- 浮窗位置：跟隨捲動／視窗大小變化；點頁面空白處關閉。

**Phase 4：相容性**
- **Shadow DOM** 避免樣式衝突；z-index 用超高值。  
- input/textarea 的選取讀取；iframe（`all_frames: true`），跨網域 iframe 可視需求略過。  
- PDF 站點多半在自帶 viewer，必要時加例外處理或停用。

**Phase 5：進階**
- **Action 擴充**：語氣改寫、摘要、列出重點、生成 QA、程式碼解釋。  
- **自動判斷動作**（可 + 一步小分類 prompt，或簡單規則）。  
- **結果歷史** 與 **站點黑名單**（不顯示浮窗）。  
- 串流解析通用化：同時支援 OpenAI 相容（`/v1/chat/completions` SSE）。

---

## 常見坑與解法

- **CORS 被擋**：用 background fetch；伺服器回應加上 `Access-Control-Allow-Origin`。
- **網站 CSS 影響浮窗**：用 Shadow DOM，避免繼承字體大小。
- **選取在 input/textarea 讀不到**：改從 `selectionStart/End` 取值。
- **過長上下文導致速度慢**：先摘要再細化；或限制字數並提示截斷。
- **跨網域 iframe**：content script 只注入到符合 `matches` 的 frame；無法控制的忽略。
- **PDF**：視需求支援，否則在 options 加「停用 PDF 網頁」。

---

## 進階與擴充方向

- **多模型路由**：翻譯走小模型、解釋走大模型。  
- **自定義變數**：目標語言、輸出格式、字數上限。  
- **工作區模板同步**：用 `chrome.storage.sync` 在多台機器共享。  
- **Hotkey 工作流**：選字後直接 `Alt+Q` 觸發預設動作。  
- **安全與隱私**：站點白名單（只在允許的網域啟用）。  
- **UI 強化**：增加複製、Pin 結果、拖曳移動面板、深色／淺色主題。

---

## 備註與相容性

- **模型端點**：本示例預設 **Ollama** 的 `/api/chat` 串流輸出（逐行 JSON）。  
  - 若使用 **LM Studio／OpenAI 相容**：需改為 `/v1/chat/completions` + SSE 解析（可在 `background.js` 寫第二條 code path）。
- **權限**：若本機端點不是 `localhost:11434`，請調整 `host_permissions`。  
- **MV3 Service Worker**：閒置會被回收；可用事件（訊息／contextMenus）喚醒。  
- **Shadow DOM**：避免與頁面 CSS 打架；z-index 用超大值（這裡用 `2147483647`）。

---

> 需要我幫你把骨架改成 **TypeScript + ESBuild/Vite 打包** 或 **OpenAI 相容 API** 版本，我可以直接給你可跑的最小專案結構。
