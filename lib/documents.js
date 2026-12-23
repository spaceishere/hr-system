export const categories = { policy: "Дотоод журам", law: "Хууль тогтоомж", draft: "Ноорог" };

export function passages(content) {
  return content.split(/\n+/u).map(line => line.trim()).filter(Boolean);
}

export function steps(content) {
  return passages(content).filter(line =>
    /^(?:\d+(?:\.\d+)*[.)]?\s+|[-•]\s+)/u.test(line) ||
    /хүлээн ав|батал|хянана|шийдвэрлэ|бүртгэнэ|хүргүүл|мэдэгд|архив|шалга|олгоно/iu.test(line)
  ).map(line => line.replace(/^(?:\d+(?:\.\d+)*[.)]?\s+|[-•]\s+)/u, "")).slice(0, 24);
}

const stop = new Set(["байна", "байгаа", "талаар", "тухай", "хэрхэн", "ямар", "хэд", "юу", "гэж", "болох", "болон", "дотоод", "журамд", "хуульд", "хуулиар", "заасан"]);

function keywords(text) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
    .filter(word => word.length >= 3 && !stop.has(word))
    .map(word => word.length > 5 ? word.slice(0, 5) : word);
}

export function searchDocuments(question, documents) {
  const terms = [...new Set(keywords(question))];
  return ["policy", "law"].map(kind => ({
    kind,
    matches: documents.filter(doc => doc.kind === kind).flatMap(doc =>
      passages(doc.content).map((line, index) => {
        const words = new Set(keywords(line));
        return { id: doc.id, title: doc.title, line, index: index + 1,
          score: terms.filter(term => words.has(term)).length };
      })
    ).filter(hit => hit.score > 0)
      .sort((a, b) => b.score - a.score).slice(0, 3)
  }));
}
