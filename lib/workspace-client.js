import { searchDocuments } from "./documents";

let browserMode;
let database;

function openDatabase() {
  if (database) return database;
  database = new Promise((resolve, reject) => {
    const request = indexedDB.open("hr-assistant", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("documents", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => {
    database = null;
    throw error;
  });
  return database;
}

async function records(mode, operation) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("documents", mode);
    const request = operation(tx.objectStore("documents"));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

async function listRecords() {
  const items = await records("readonly", store => store.getAll());
  return items.sort((a, b) => b.created.localeCompare(a.created))
    .map(({ file, ...doc }) => doc);
}

async function remote(method, data, id) {
  const form = data instanceof FormData;
  const response = await fetch("/api/workspace" + (id ? "?id=" + encodeURIComponent(id) : ""), {
    method,
    headers: data && !form ? { "Content-Type": "application/json" } : undefined,
    body: form ? data : data ? JSON.stringify(data) : undefined
  });
  const json = response.headers.get("content-type")?.includes("application/json");
  if (!response.ok) {
    throw new Error(json ? (await response.json()).error : "Үйлдлийг дуусгаж чадсангүй.");
  }
  if (method === "GET") browserMode = response.headers.get("X-Workspace-Storage") === "browser";
  return json ? response.json() : response.blob();
}

export function usesBrowserStorage() {
  return browserMode === true;
}

export async function api(method = "GET", data, id) {
  if (browserMode === undefined) {
    const initial = await remote("GET");
    if (method === "GET") return browserMode ? listRecords() : initial;
  }
  if (!browserMode) return remote(method, data, id);
  if (method === "GET") return listRecords();
  if (method === "DELETE") return records("readwrite", store => store.delete(id));
  if (data instanceof FormData) {
    const file = data.get("file");
    if (file.size > 4 * 1024 * 1024) throw new Error("Веб хувилбарт файл 4 МБ-аас хэтрэхгүй байна.");
    const doc = await remote("POST", data);
    await records("readwrite", store => store.add({ ...doc, file }));
    return { id: doc.id };
  }
  if (data.action === "search") return { groups: searchDocuments(data.question, await listRecords()) };
  if (data.action === "save") {
    const title = data.title.trim();
    const content = data.content.trim();
    if (!title || !content) throw new Error("Гарчиг болон агуулгаа оруулна уу.");
    if (!data.id) {
      const created = new Date().toISOString();
      const docId = crypto.randomUUID();
      await records("readwrite", store => store.add({
        id: docId, title, content, kind: "draft", name: "", size: 0, created
      }));
      return { id: docId };
    }
    await records("readwrite", store => {
      const request = store.get(data.id);
      request.onsuccess = () => {
        if (!request.result) { store.transaction.abort(); return; }
        store.put({ ...request.result, title, content });
      };
      return request;
    }).catch(error => { throw error ?? new Error("Баримт олдсонгүй."); });
    return { id: data.id };
  }
  return remote(method, data, id);
}
