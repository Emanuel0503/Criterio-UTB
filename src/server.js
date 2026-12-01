import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import OpenAI from 'openai';
import { Document, Packer, Paragraph, TextRun, HeadingLevel, ExternalHyperlink } from 'docx';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 3000);
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

function demoRecords(question) {
  return [
    {
      title: 'Example record — personalized learning and educational technology',
      authors: 'Example authors (demonstration data)',
      year: '2024',
      source: 'Demonstration source (not a real Scopus result)',
      doi: '',
      url: 'https://www.scopus.com/sources.uri?zone=TopNavBar&origin=',
      abstract: 'This is placeholder information included to demonstrate the interface. Replace demo mode by configuring a Scopus API key.',
      isDemo: true
    }
  ];
}

function escapeScopusQuery(value) {
  return value.replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
}

async function searchScopus(question) {
  if (!process.env.SCOPUS_API_KEY) return { records: demoRecords(question), demo: true, note: 'Scopus API key not configured.' };
  const query = `TITLE-ABS-KEY(${escapeScopusQuery(question)})`;
  const params = new URLSearchParams({ query, count: '6', sort: '-relevancy', field: 'dc:title,dc:creator,prism:publicationName,prism:coverDate,prism:doi,prism:url,dc:description' });
  const headers = { 'X-ELS-APIKey': process.env.SCOPUS_API_KEY, Accept: 'application/json' };
  if (process.env.SCOPUS_INST_TOKEN) headers['X-ELS-Insttoken'] = process.env.SCOPUS_INST_TOKEN;
  const response = await fetch(`https://api.elsevier.com/content/search/scopus?${params}`, { headers });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Scopus API returned ${response.status}: ${message.slice(0, 500)}`);
  }
  const data = await response.json();
  const entries = data?.['search-results']?.entry || [];
  const records = entries.filter(e => e['dc:title']).map(e => ({
    title: e['dc:title'],
    authors: e['dc:creator'] || 'Author information not returned',
    year: (e['prism:coverDate'] || '').slice(0, 4) || 'Year not returned',
    source: e['prism:publicationName'] || 'Source not returned',
    doi: e['prism:doi'] || '',
    url: e['prism:url'] || (e['prism:doi'] ? `https://doi.org/${e['prism:doi']}` : ''),
    abstract: e['dc:description'] || ''
  }));
  return { records, demo: false, note: records.length ? '' : 'Scopus returned no matching records.' };
}

function demoAnswer(question) {
  return `La pregunta «${question}» puede explorarse desde diferentes perspectivas. Para construir una explicación sólida, compara los resultados de varias investigaciones y distingue entre evidencia, interpretación y opinión.\n\nAl revisar la literatura, fíjate en cómo los autores definieron sus variables, qué metodología utilizaron, a qué población estudiaron y qué limitaciones reconocieron. Los resultados de un estudio no necesariamente se pueden generalizar a todos los contextos.\n\n**Para profundizar:** ¿Qué conceptos necesitas definir primero? ¿Qué resultados coinciden o se contradicen entre los estudios? ¿Qué evidencia adicional ayudaría a responder tu pregunta?\n\nEsta es una respuesta de demostración. Configura las claves de Scopus y OpenAI para generar una respuesta real respaldada por los registros recuperados.`;
}

async function generateAnswer(question, records, demo) {
  if (!openai || demo) return demoAnswer(question);
  const context = records.map((r, i) => `SOURCE ${i + 1}\nTitle: ${r.title}\nAuthors: ${r.authors}\nYear: ${r.year}\nJournal/source: ${r.source}\nDOI: ${r.doi}\nAbstract: ${r.abstract || '(No abstract returned)'}\n`).join('\n');
  const response = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    temperature: 0.5,
    messages: [
      { role: 'system', content: 'Eres ScholarAI, un asistente académico que promueve el aprendizaje y pensamiento crítico. Responde en español. Usa únicamente la información de las fuentes proporcionadas para afirmaciones específicas sobre estudios. No inventes autores, cifras, resultados, citas ni bibliografía. Si solo hay metadatos o abstracts, dilo explícitamente y no afirmes haber leído el texto completo. Explica el tema de forma clara, sintetiza hallazgos y posibles perspectivas/limitaciones, evita entregar una respuesta cerrada que fomente copiar sin aprender, y termina con 2-3 preguntas de investigación para que el estudiante profundice. Si las fuentes no bastan, indícalo. No incluyas referencias ficticias en el cuerpo; las fuentes se mostrarán por separado.' },
      { role: 'user', content: `Pregunta del estudiante: ${question}\n\nRegistros recuperados de Scopus:\n${context}\n\nEscribe una explicación orientadora y crítica basada en estos registros.` }
    ]
  });
  return response.choices?.[0]?.message?.content?.trim() || 'No se pudo generar una respuesta.';
}

app.post('/api/ask', async (req, res) => {
  const question = String(req.body?.question || '').trim();
  if (!question) return res.status(400).json({ error: 'Escribe una pregunta.' });
  if (question.length > 1200) return res.status(400).json({ error: 'La pregunta debe tener máximo 1200 caracteres.' });
  try {
    const result = await searchScopus(question);
    const answer = await generateAnswer(question, result.records, result.demo);
    res.json({ question, answer, sources: result.records, demo: result.demo, note: result.note, usedAbstracts: result.records.some(r => r.abstract) });
  } catch (error) {
    console.error('Ask error:', error.message);
    res.status(502).json({ error: 'No fue posible consultar Scopus o generar la respuesta. Revisa las claves y el acceso a la API.', detail: process.env.NODE_ENV === 'development' ? error.message : undefined });
  }
});

app.post('/api/export-docx', async (req, res) => {
  const { question, answer, sources } = req.body || {};
  if (!question || !answer) return res.status(400).json({ error: 'Faltan pregunta o respuesta.' });
  const children = [
    new Paragraph({ text: 'ScholarAI — Respuesta académica', heading: HeadingLevel.TITLE }),
    new Paragraph({ children: [new TextRun({ text: 'Pregunta: ', bold: true }), new TextRun(String(question))] }),
    new Paragraph({ text: 'Respuesta orientadora', heading: HeadingLevel.HEADING_1 }),
    ...String(answer).split(/\n+/).filter(Boolean).map(line => new Paragraph(line.replace(/^\*\*/g, '').replace(/\*\*$/g, ''))),
    new Paragraph({ text: 'Fuentes consultadas', heading: HeadingLevel.HEADING_1 })
  ];
  (Array.isArray(sources) ? sources : []).forEach((source, i) => {
    const citation = `${i + 1}. ${source.authors || 'Autoría no disponible'} (${source.year || 's. f.'}). ${source.title}. ${source.source || ''}${source.doi ? ` DOI: ${source.doi}` : ''}${source.isDemo ? ' [Fuente de demostración; no es una referencia real]' : ''}`;
    children.push(new Paragraph(citation));
    if (source.url && !source.isDemo) children.push(new Paragraph({ children: [new ExternalHyperlink({ link: source.url, children: [new TextRun({ text: source.url, style: 'Hyperlink' })] })] }));
  });
  children.push(new Paragraph({ text: 'Nota: verifica los metadatos y consulta el texto completo cuando tengas acceso. La disponibilidad de abstracts o texto completo depende de Scopus y de los permisos institucionales.' }));
  const doc = new Document({ sections: [{ children }] });
  const buffer = await Packer.toBuffer(doc);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  res.setHeader('Content-Disposition', 'attachment; filename="ScholarAI-respuesta.docx"');
  res.send(buffer);
});

app.get('/api/status', (req, res) => res.json({ scopusConfigured: Boolean(process.env.SCOPUS_API_KEY), openaiConfigured: Boolean(process.env.OPENAI_API_KEY), demoMode: !(process.env.SCOPUS_API_KEY && process.env.OPENAI_API_KEY) }));
app.listen(port, () => console.log(`ScholarAI running at http://localhost:${port}`));
