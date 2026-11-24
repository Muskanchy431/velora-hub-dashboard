import assert from "node:assert/strict";

const csvPath = "/home/ubuntu/Downloads/IBM-Telco-Customer-Churn.csv";
const appUrl = process.env.VALIDATION_APP_URL ?? "https://3000-iu4nauzxu0qvwc8wbtp3o-52203678.us3.manus.computer/";
const targets = await fetch("http://127.0.0.1:9222/json").then(response => response.json());
const target = targets.find(entry => entry.type === "page");
if (!target?.webSocketDebuggerUrl) throw new Error("No local Chromium page target is available.");

const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
let nextId = 1;
const pending = new Map();
socket.addEventListener("message", event => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
});
function command(method, params = {}) {
  const id = nextId++;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, message => message.error ? reject(new Error(message.error.message)) : resolve(message.result)));
}
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const evaluate = async expression => (await command("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;

await command("Page.enable");
await command("DOM.enable");
await command("Page.navigate", { url: appUrl });
await wait(2200);
let text = await evaluate("document.body.innerText");
assert.match(text, /Upload Dataset|Replace Dataset/, `Overview did not expose the existing dataset upload entry point. URL: ${await evaluate("location.href")}; title: ${await evaluate("document.title")}; body: ${text.slice(0, 240)}`);
if (text.includes("Upload Dataset") || text.includes("Replace Dataset")) {
  await evaluate("Array.from(document.querySelectorAll('button')).find(button => /Upload Dataset|Replace Dataset/.test(button.textContent))?.click()");
  await wait(400);
}
const documentRoot = await command("DOM.getDocument", { depth: 2 });
const input = await command("DOM.querySelector", { nodeId: documentRoot.root.nodeId, selector: "input[type=file]" });
assert.ok(input.nodeId, `The Upload Dataset dialog does not expose a file input. Buttons: ${await evaluate("Array.from(document.querySelectorAll('button')).map(button => button.textContent.trim()).join(' | ')")}; body: ${(await evaluate("document.body.innerText")).slice(0, 520)}`);
await command("DOM.setFileInputFiles", { files: [csvPath], nodeId: input.nodeId });
await wait(4200);
text = await evaluate("document.body.innerText");
assert.match(text, /source rows/, "The uploaded CSV did not reach schema profiling in the UI.");
await evaluate(`(() => {
  const requested = { "Customer ID": "customerID", "Total Charges": "TotalCharges", "Observed Churn": "Churn", "Contract": "Contract", "Tenure": "tenure" };
  document.querySelectorAll('.mapping-grid label').forEach(label => {
    const select = label.querySelector('select');
    const key = Object.keys(requested).find(name => label.innerText.includes(name));
    if (select && key) { select.value = requested[key]; select.dispatchEvent(new Event('change', { bubbles: true })); }
  });
})()`);
await wait(350);
await evaluate("Array.from(document.querySelectorAll('button')).find(button => button.textContent.includes('Confirm dataset'))?.click()");
await wait(5200);
text = await evaluate("document.body.innerText");
assert.match(text, /Active dataset: IBM-Telco-Customer-Churn|IBM-Telco-Customer-Churn/, "Confirming the mapped CSV did not activate it in the browser UI.");
assert.match(text, /Customer groups by Contract|GROUP BY Contract/, "The browser UI did not identify Contract as the grouping dimension.");
assert.doesNotMatch(text, /Lifecycle Stage.*Contract|GROUP BY Lifecycle Stage.*Contract/, "Contract was incorrectly presented as lifecycle evidence.");
assert.match(text, /7,043/, "The active Overview did not display the uploaded dataset’s customer count.");
console.log(JSON.stringify({ browserUpload: "pass", sourceRowsDetected: text.includes("7,043"), activeDatasetRendered: text.match(/Active dataset: [^\n]+/)?.[0] ?? null }, null, 2));
socket.close();
