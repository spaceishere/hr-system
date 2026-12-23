"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, BookOpen, ChevronRight, Download, FileText, GitBranch, LayoutGrid, LibraryBig, Menu, Plus, Search, Scale, UploadCloud, X } from "lucide-react";
import { categories, steps } from "../lib/documents";
import { api, usesBrowserStorage } from "../lib/workspace-client";

const tabs = [
  ["home", "Тойм", LayoutGrid], ["library", "Баримтын сан", LibraryBig],
  ["search", "Заалт хайх", Search], ["editor", "Ноорог боловсруулах", FileText],
  ["process", "Процессын зураглал", GitBranch],
];

const template = "1. Зорилго, хамрах хүрээ\n\n2. Нэр томьёо\n\n3. Оролцогч талуудын үүрэг\n\n4. Хэрэгжүүлэх дараалал\n\n5. Хяналт, баталгаажуулалт";
const date = new Intl.DateTimeFormat("mn-MN", { dateStyle: "medium" });

export default function Workspace() {
  const [section, setSection] = useState("home");
  const [docs, setDocs] = useState([]);
  const [browserStorage, setBrowserStorage] = useState(false);
  const [upload, setUpload] = useState(false);
  const [kind, setKind] = useState("policy");
  const [files, setFiles] = useState([]);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [draft, setDraft] = useState({ id: "", title: "", content: "" });
  const [processId, setProcessId] = useState("");
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [mobile, setMobile] = useState(false);
  const input = useRef(null);

  useEffect(() => {
    api().then(items => { setDocs(items); setBrowserStorage(usesBrowserStorage()); }).catch(() => setNotice({ error: true, text: "Баримтын санг уншиж чадсангүй." }));
  }, []);

  function navigate(next) {
    setSection(next);
    setMobile(false);
    setNotice(null);
  }

  function edit(doc) {
    setDraft(doc ?? { id: "", title: "", content: template });
    navigate("editor");
  }

  function openProcess(id) {
    setProcessId(id);
    navigate("process");
  }

  async function run(work) {
    setBusy(true);
    setNotice(null);
    try { await work(); }
    catch (error) { setNotice({ error: true, text: error.message || "Үйлдэл амжилтгүй боллоо." }); }
    finally { setBusy(false); }
  }

  function addFiles(selected) {
    setFiles(previous => [...previous, ...Array.from(selected)]);
  }

  function submitUpload(event) {
    event.preventDefault();
    run(async () => {
      const failures = [];
      const remaining = [];
      for (const file of files) {
        const form = new FormData();
        form.set("kind", kind);
        form.set("file", file);
        try { await api("POST", form); }
        catch (error) { failures.push(file.name + " — " + error.message); remaining.push(file); }
      }
      setDocs(await api());
      setFiles(remaining);
      if (failures.length) throw new Error(failures.join("\n"));
      setUpload(false);
      navigate("library");
      setFilter("all");
      setNotice({ text: "Баримтуудыг хадгаллаа." });
    });
  }

  function ask(event) {
    event.preventDefault();
    setResults(null);
    run(async () => setResults(await api("POST", { action: "search", question: query })));
  }

  function save(event) {
    event.preventDefault();
    run(async () => {
      const { id } = await api("POST", { ...draft, action: "save" });
      setDraft(current => ({ ...current, id }));
      setDocs(await api());
      setNotice({ text: "Баримтыг хадгаллаа." });
    });
  }

  function generateDraft() {
    if (draft.content.trim() && draft.content !== template && !window.confirm("Одоогийн текстийг AI нооргоор солих уу?")) return;
    run(async () => {
      const { content } = await api("POST", { action: "draft", title: draft.title, content: draft.content });
      setDraft(current => ({ ...current, content }));
    });
  }

  function download() {
    run(async () => {
      const file = await api("POST", { ...draft, action: "export" });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = (draft.title.trim() || "Ноорог") + ".docx";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  function remove() {
    if (!window.confirm("Энэ баримтыг устгах уу?")) return;
    run(async () => {
      await api("DELETE", undefined, draft.id);
      setDocs(await api());
      navigate("library");
      setNotice({ text: "Баримтыг устгалаа." });
    });
  }

  const active = tabs.find(([key]) => key === section);
  const filtered = docs.filter(doc => filter === "all" || doc.kind === filter);
  const processDoc = docs.find(doc => doc.id === processId) ?? (processId === "preview" ? draft : docs[0]);
  const flow = processDoc ? steps(processDoc.content) : [];

  function list(items) {
    return items.length ? <div className="rows">{items.map(doc => <button className="row" onClick={() => edit(doc)} key={doc.id}>
      <span className="file-icon"><FileText size={19}/></span>
      <span className="row-title"><strong>{doc.title}</strong><small>{date.format(new Date(doc.created))} {doc.name && " · " + doc.name.split(".").pop().toUpperCase()}</small></span>
      <span className={"tag " + doc.kind}>{categories[doc.kind]}</span><ChevronRight size={18}/>
    </button>)}</div> : <div className="empty"><FileText size={28}/><strong>Баримт алга</strong><p>Файл оруулах эсвэл шинэ ноорог үүсгээрэй.</p></div>;
  }

  return <div className="shell">
    <aside className={mobile ? "sidebar open" : "sidebar"}>
      <button className="brand" onClick={() => navigate("home")}><span><BookOpen size={22}/></span><div>HR Assistant<small>Бодлого ба журам</small></div></button>
      <nav>{tabs.map(([key, title, Icon]) => <button key={key} aria-current={section === key ? "page" : undefined} className={section === key ? "selected" : ""} onClick={() => navigate(key)}><Icon size={18}/>{title}</button>)}</nav>
      <div className="local"><i/> {browserStorage ? "Энэ браузерт хадгална" : "Локал ажлын талбар"}</div>
    </aside>
    <main>
      <header className="top"><button className="icon mobile-menu" aria-label="Цэс" onClick={() => setMobile(!mobile)}><Menu size={22}/></button><span>{active[1]}</span><button className="primary compact" onClick={() => { setNotice(null); setUpload(true); }}><Plus size={18}/> Файл оруулах</button></header>
      <div className="body">
        {notice && !upload && <div role={notice.error ? "alert" : "status"} className={"notice " + (notice.error ? "error" : "")}>{notice.text}</div>}
        {section === "home" && <>
          <section className="hero">
            <div className="hero-copy"><h1>Хүний нөөцийн<br/>баримт бичгийн төв</h1>
              <p>Дотоод журам, хууль тогтоомжоо нэг дор хадгалж, хэрэгтэй заалтаа олж, шинэ бодлого боловсруулаарай.</p>
              <button className="primary" onClick={() => navigate("search")}><Search size={18}/> Заалт хайх</button>
            </div>
            <div className="hero-art" aria-hidden="true"><div><Scale size={65} strokeWidth={1.2}/></div><div><FileText size={48} strokeWidth={1.3}/></div><span/><span/></div>
          </section>
          <div className="stats">{[["policy", BookOpen], ["law", Scale], ["draft", FileText]].map(([key, Icon]) =>
            <button className="stat" key={key} onClick={() => { setFilter(key); navigate("library"); }}><span className={"file-icon " + key}><Icon size={21}/></span><div><small>{categories[key]}</small><strong>{docs.filter(doc => doc.kind === key).length}</strong></div><ArrowRight size={17}/></button>)}</div>
          <section className="panel"><div className="panel-head"><h2>Сүүлд нэмсэн баримтууд</h2><button className="plain" onClick={() => { setFilter("all"); navigate("library"); }}>Бүгдийг харах <ArrowRight size={16}/></button></div>{list(docs.slice(0, 5))}</section>
        </>}
        {section === "library" && <>
          <div className="heading"><h1>Баримтын сан</h1><button className="secondary" onClick={() => edit()}><Plus size={17}/> Шинэ ноорог</button></div>
          <section className="panel"><div className="filters">{[["all", "Бүгд"], ...Object.entries(categories)].map(([key, title]) =>
            <button className={filter === key ? "selected" : ""} onClick={() => setFilter(key)} key={key}>{title}</button>)}</div>{list(filtered)}</section>
        </>}
        {section === "search" && <>
          <div className="heading"><h1>Заалт хайх</h1></div>
          <form className="panel form" onSubmit={ask}><label htmlFor="question">Асуулт</label>
            <textarea id="question" rows={3} maxLength={2000} value={query} onChange={event => setQuery(event.target.value)} placeholder="Жишээ нь: Ээлжийн амралтыг хэрхэн олгох вэ?" required/>
            <p className="muted">Хайлт нь таны оруулсан эх сурвалжийн текстийг ашиглана. Хуулийн хүчин төгөлдөр эсэхийг эх сурвалжаас нягтална уу.</p>
            <button className="primary" disabled={busy}><Search size={18}/> Хайх</button>
          </form>
          {results?.aiUnavailable && <div className="notice">Локал AI хариу өгөөгүй тул эх сурвалжийн тохирох мөрүүдийг харууллаа.</div>}
          {results?.summary && <section className="panel result summary"><h2>AI тайлбар</h2><p>{results.summary}</p></section>}
          {results && <div className="result-grid">{results.groups.map(group => <section className="panel result" key={group.kind}><h2>{categories[group.kind]}</h2>
            {group.matches.length ? group.matches.map(hit => <article key={hit.id + "-" + hit.index}>
              <p>{hit.line}</p><button className="plain" onClick={() => edit(docs.find(doc => doc.id === hit.id))}>{group.kind === "policy" ? "Д" : "Х"}{group.matches.indexOf(hit) + 1} · {hit.title} · Мөр {hit.index}</button>
            </article>) : <p className="muted">Тохирох заалт олдсонгүй.</p>}
          </section>)}</div>}
        </>}
        {section === "editor" && <>
          <div className="heading"><h1>{draft.id ? "Баримт засах" : "Шинэ ноорог"}</h1><button className="plain" onClick={() => navigate("library")}><ArrowLeft size={16}/> Баримтын сан</button></div>
          <form className="panel form" onSubmit={save}>
            <label htmlFor="title">Гарчиг</label><input id="title" value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} maxLength={250} required placeholder="Жишээ нь: Ээлжийн амралтын журам"/>
            <label htmlFor="content">Агуулга</label><textarea id="content" rows={15} value={draft.content} onChange={event => setDraft({ ...draft, content: event.target.value })} maxLength={250000} required/>
            <div className="actions"><button className="primary" disabled={busy}>Хадгалах</button>
              {!draft.id && !browserStorage && <button type="button" className="secondary" disabled={busy || !draft.title.trim()} onClick={generateDraft}>AI ноорог</button>}
              <button type="button" className="secondary" disabled={busy || !draft.content.trim()} onClick={download}><Download size={17}/> Word татах</button>
              <button type="button" className="secondary" disabled={!draft.content.trim()} onClick={() => openProcess("preview")}><GitBranch size={17}/> Зураглал харах</button>
              {draft.id && <button type="button" className="danger" disabled={busy} onClick={remove}>Устгах</button>}
            </div>
          </form>
        </>}
        {section === "process" && <>
          <div className="heading"><h1>Процессын зураглал</h1>{processId === "preview" && <button className="plain" onClick={() => navigate("editor")}><ArrowLeft size={16}/> Засвар руу буцах</button>}</div>
          <section className="panel form"><label htmlFor="process-source">Баримт бичиг</label>
            <select id="process-source" value={processId === "preview" ? "preview" : processDoc?.id ?? ""} onChange={event => setProcessId(event.target.value)}>
              {processId === "preview" && <option value="preview">{draft.title || "Шинэ ноорог"} (урьдчилсан харагдац)</option>}
              {!docs.length && processId !== "preview" && <option value="">Баримт алга</option>}
              {docs.map(doc => <option value={doc.id} key={doc.id}>{doc.title}</option>)}
            </select>
            <p className="muted">Дугаарласан алхам болон үйлдэл заасан мөрийг баримтын дарааллаар харуулна.</p>
            {flow.length ? <ol className="flow">{flow.map((line, index) => <li key={index}>{index > 0 && <ArrowDown size={17}/>}<div><span>{index + 1}</span>{line}</div></li>)}</ol> :
              <div className="empty"><GitBranch size={28}/><strong>Зураглах алхам олдсонгүй</strong><p>Дугаарласан алхамтай баримт сонгоорой.</p></div>}
          </section>
        </>}
      </div>
    </main>
    {upload && <div className="overlay"><form className="panel form modal" role="dialog" aria-modal="true" aria-labelledby="upload-title" onSubmit={submitUpload}>
      <div className="panel-head"><h2 id="upload-title">Файл оруулах</h2><button type="button" className="icon" disabled={busy} aria-label="Хаах" onClick={() => { setUpload(false); setFiles([]); setNotice(null); }}><X size={22}/></button></div>
      {notice && <div className="notice error" role="alert">{notice.text}</div>}
      <label htmlFor="kind">Ангилал</label><select id="kind" value={kind} disabled={busy} onChange={event => setKind(event.target.value)}><option value="policy">Дотоод журам</option><option value="law">Хууль тогтоомж</option></select>
      <input ref={input} type="file" accept=".pdf,.docx,.xlsx,.xls,.txt" hidden multiple onChange={event => { addFiles(event.target.files); event.target.value = ""; }}/>
      <button type="button" className="drop" disabled={busy} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!busy) addFiles(event.dataTransfer.files); }} onClick={() => input.current.click()}>
        <UploadCloud size={30}/><strong>Файл сонгох эсвэл чирж оруулах</strong><small>PDF, DOCX, XLSX, XLS, TXT · файл бүр {browserStorage ? 4 : 20} МБ хүртэл</small>
      </button>
      {files.map((file, index) => <div className="chosen" key={index}><FileText size={16}/><span>{file.name}</span><button type="button" className="icon" aria-label={file.name + " хасах"} disabled={busy} onClick={() => setFiles(files.filter((_, position) => position !== index))}><X size={16}/></button></div>)}
      <button className="primary" disabled={busy || !files.length}>{busy ? "Уншиж байна…" : "Файл хадгалах"}</button>
    </form></div>}
  </div>;
}
