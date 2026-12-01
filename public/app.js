const form = document.querySelector('#questionForm');
const questionInput = document.querySelector('#question');
const welcome = document.querySelector('#welcome');
const conversation = document.querySelector('#conversation');
const sendBtn = document.querySelector('#sendBtn');
const statusText = document.querySelector('#statusText');
let lastResponse = null;

async function checkStatus(){
  try{
    const r=await fetch('/api/status'); const s=await r.json();
    statusText.textContent=s.demoMode?'Modo demostración':'Conectado a APIs';
    const dot=document.querySelector('.dot');dot.style.background=s.demoMode?'#f3bd64':'#43a982';
  }catch{statusText.textContent='Servidor desconectado'}
}
checkStatus();
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function showQuestion(q){
  welcome.hidden=true;conversation.hidden=false;
  conversation.innerHTML=`<div class="user-question">${esc(q)}</div><div class="answer-card"><div class="loading">Buscando publicaciones y preparando una respuesta…</div></div>`;
  conversation.scrollIntoView({behavior:'smooth',block:'start'});
}
function renderResult(data){
  lastResponse=data;
  const sourceList=(data.sources||[]).map((s,i)=>`<article class="source-card"><div class="source-title">${i+1}. ${esc(s.title)}</div><div class="source-meta">${esc(s.authors)} · ${esc(s.year)}<br>${esc(s.source)}</div>${s.doi?`<div class="source-meta">DOI: ${esc(s.doi)}</div>`:''}${s.url&&!s.isDemo?`<a class="source-link" href="${esc(s.url)}" target="_blank" rel="noopener">Abrir registro / publicación ↗</a>`:''}${s.isDemo?'<span class="demo-label">Referencia de ejemplo, no real</span>':''}</article>`).join('');
  const notice=data.demo?'<div class="meta-notice">Modo demostración: no se consultó Scopus ni se generó esta respuesta con IA. Configura las API keys para activar búsquedas reales.</div>':(data.note?`<div class="meta-notice">${esc(data.note)}</div>`:'<div class="meta-notice">La respuesta se generó con registros recuperados. Los abstracts/metadatos no equivalen a leer el texto completo del artículo.</div>');
  conversation.innerHTML=`<div class="user-question">${esc(data.question)}</div><article class="answer-card"><div class="answer-head"><div class="mini-mark">✦</div><div><strong>ScholarAI</strong><small>Orientación basada en literatura científica</small></div></div><div class="answer-text">${esc(data.answer)}</div>${notice}<section class="sources"><h3>Fuentes consultadas (${(data.sources||[]).length})</h3>${sourceList||'<p class="source-meta">No se encontraron registros. Intenta reformular con palabras clave más específicas.</p>'}</section><div class="answer-actions"><button class="action-btn" id="exportBtn">⇩ Exportar a Word</button><button class="action-btn" id="copyBtn">▣ Copiar respuesta</button></div></article>`;
  document.querySelector('#exportBtn').addEventListener('click',exportWord);
  document.querySelector('#copyBtn').addEventListener('click',()=>navigator.clipboard.writeText(data.answer).then(()=>alert('Respuesta copiada.')));
}
async function ask(q){
  showQuestion(q);sendBtn.disabled=true;
  try{
    const response=await fetch('/api/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Error al consultar.');
    renderResult(data);
  }catch(err){conversation.innerHTML=`<div class="user-question">${esc(q)}</div><div class="error">${esc(err.message)}<br><small>Comprueba que el servidor está en ejecución y tus claves están configuradas.</small></div>`;}
  finally{sendBtn.disabled=false;}
}
form.addEventListener('submit',e=>{e.preventDefault();const q=questionInput.value.trim();if(!q)return;questionInput.value='';ask(q)});
document.querySelectorAll('.suggestion').forEach(btn=>btn.addEventListener('click',()=>{const q=btn.dataset.question;questionInput.value=q;ask(q)}));
document.querySelector('#newChat').addEventListener('click',()=>{conversation.hidden=true;conversation.innerHTML='';welcome.hidden=false;questionInput.value='';lastResponse=null;questionInput.focus()});
async function exportWord(){if(!lastResponse)return;const b=document.querySelector('#exportBtn');b.disabled=true;b.textContent='Preparando Word…';try{const r=await fetch('/api/export-docx',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(lastResponse)});if(!r.ok)throw new Error('No se pudo exportar');const blob=await r.blob();const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ScholarAI-respuesta.docx';a.click();URL.revokeObjectURL(url)}catch(e){alert(e.message)}finally{b.disabled=false;b.textContent='⇩ Exportar a Word'}}
