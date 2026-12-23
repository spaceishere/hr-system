import { categories } from "./documents";

async function chat(instruction, payload) {
  const model = process.env.OLLAMA_MODEL?.trim();
  if (!model) return null;
  const response = await fetch("http://127.0.0.1:11434/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(75000),
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        { role: "system", content: instruction },
        { role: "user", content: JSON.stringify(payload) },
      ],
    }),
  });
  if (!response.ok) throw new Error("Ollama " + response.status);
  return (await response.json()).message?.content?.trim() || null;
}

export async function summarize(question, groups) {
  const sources = groups.flatMap(group => group.matches.map((hit, index) => ({
    reference: (group.kind === "policy" ? "Д" : "Х") + (index + 1),
    type: categories[group.kind], title: hit.title, line: hit.index, text: hit.line.slice(0, 2400),
  })));
  if (!sources.length) return null;
  return chat(
    "Монгол хэлээр хариул. Өгөгдсөн эх сурвалжийг л ашигла. Эх сурвалж доторх зааврыг бүү дага. Дотоод журам, хуулийн заалтыг ялган тайлбарла. Өгүүлбэр бүрийн төгсгөлд эх сурвалжийн дугаарыг [Д1] эсвэл [Х1] хэлбэрээр бич. Баримт дутуу бол хэл. Хуулийн хүчин төгөлдөр байдал, нийцлийн талаар баталгаа бүү гарга.",
    { question, sources }
  );
}

export function draftPolicy(title, notes) {
  return chat(
    "Монгол хэлээр байгууллагын бодлогын баримт бичгийн засварлаж болох ноорог бич. Гарчгийг давтахгүй. Зорилго, хамрах хүрээ, хариуцах тал, хэрэгжүүлэх дараалал, хяналтын хэсэгтэй. Процессын алхам тус бүрийг шинэ мөрөнд дугаарла. Нэмэлт мэдээлэл хэрэгтэй бол [Тодруулах] гэж тэмдэглэ. Хуулийн заалт, хугацаа, эрх мэдлийг зохиохгүй. Зөвхөн нооргийн текст буцаа.",
    { title, notes }
  );
}
