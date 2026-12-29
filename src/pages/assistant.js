// Помощник «Юля Громова». Пока к ней не подключена модель: отвечает честным заранее заданным сообщением.
const $ = (s) => document.querySelector(s);
const log = $('#log'), text = $('#text'), send = $('#send');

function add(who, body) {
  const m = document.createElement('div');
  m.className = 'm ' + (who === 'me' ? 'me' : 'bot');
  if (who !== 'me') { const s = document.createElement('small'); s.textContent = 'Юля Громова'; m.append(s); }
  m.append(document.createTextNode(body));
  log.append(m); log.scrollTop = log.scrollHeight;
}

async function ask(q) {
  send.disabled = true;
  try { const r = await interiaPage.assistantAsk(q); add('bot', r.text); }
  catch { add('bot', 'Не получилось ответить. Попробуйте ещё раз.'); }
  finally { send.disabled = false; text.focus(); }
}

$('#form').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = text.value.trim();
  if (!q || send.disabled) return;
  text.value = ''; text.style.height = '';
  add('me', q); ask(q);
});
text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#form').requestSubmit(); } });
text.addEventListener('input', () => { text.style.height = 'auto'; text.style.height = Math.min(text.scrollHeight, 160) + 'px'; });

interiaPage.assistant().then((d) => {
  for (const k in d.tokens) document.documentElement.style.setProperty('--' + k, d.tokens[k]);
  document.body.classList.add('ready');
  add('bot', 'Здравствуйте! Я Юля Громова, помощник Interia. Модель пока не подключена, поэтому настоящих ответов я дать не могу. Когда подключим, я буду отвечать здесь.');
  text.focus();
});
