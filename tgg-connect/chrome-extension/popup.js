const DEFAULT_URL = "http://127.0.0.1:10050";
const $ = (id) => document.getElementById(id);
const normalizeBaseUrl = (value) => {
  let parsed;
  try { parsed = new URL(String(value || "").trim()); }
  catch { throw new Error("Enter a valid TGG CONNECT address."); }
  if (!["https:", "http:"].includes(parsed.protocol)) throw new Error("Address must use HTTPS or HTTP.");
  if (parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error("Use only the server address, without credentials, query or fragment.");
  return parsed.origin;
};
async function load() {
  const { baseUrl = DEFAULT_URL } = await chrome.storage.sync.get("baseUrl");
  $("baseUrl").value = baseUrl;
}
async function save() {
  const baseUrl = normalizeBaseUrl($("baseUrl").value);
  await chrome.storage.sync.set({ baseUrl });
  $("baseUrl").value = baseUrl;
  $("status").textContent = "Address saved on this Chrome profile.";
  return baseUrl;
}
$("save").addEventListener("click", async () => {
  try { await save(); } catch (error) { $("status").textContent = error.message; }
});
$("open").addEventListener("click", async () => {
  try {
    const baseUrl = await save();
    await chrome.tabs.create({ url: baseUrl + "/console" });
    $("status").textContent = "CONNECT console opened. Sign in there with your scoped operator token.";
  } catch (error) { $("status").textContent = error.message; }
});
load().catch((error) => { $("status").textContent = error.message; });
