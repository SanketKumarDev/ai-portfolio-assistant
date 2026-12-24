const $ = id => document.getElementById(id)
const el = (tag, text, cls) => {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  if (cls) node.className = cls
  return node
}
const action = (title, handler, cls = 'secondary', glyph) => {
  const node = el('button', title, cls)
  node.type = 'button'
  node.onclick = handler
  if (glyph) node.prepend(icon(glyph, 17))
  return node
}
function iconAction(label, glyph, handler) {
  const button = action('', handler, 'icon-button', glyph)
  button.title = label
  button.setAttribute('aria-label', label)
  return button
}

function copyButton(label, value, onFailure, status) {
  let timer
  const copy = iconAction(label, 'copy', async () => {
    clearTimeout(timer)
    try {
      await navigator.clipboard.writeText(value)
      copy.replaceChildren(icon('check', 17))
      if (status) status.textContent = 'Copied!'
    } catch {
      onFailure()
    }
    timer = setTimeout(() => {
      if (status) status.textContent = ''
      copy.replaceChildren(icon('copy', 17))
    }, 2200)
  })
  return copy
}

const rolePrompt = 'Is Sanket a good fit for this role?'
const unavailable = 'AI chat is temporarily unavailable. You can still contact Sanket directly.'
const body = document.body
const modal = $('modal')
const messages = $('messages')
const question = $('question')
const mobile = matchMedia('(max-width:860px)')
let info = null
let chats = []
let active = newChat()
let pending = null
let noticeTimer
const prefs = read('preferences', {dark:false, save:true})

function newChat() {
  return {id: crypto.randomUUID(), messages: [], title:'', job:null, draft:''}
}

function notify(text) {
  clearTimeout(noticeTimer)
  $('notice').textContent = text
  $('notice').hidden = false
  noticeTimer = setTimeout(() => $('notice').hidden = true, 4500)
}

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('hireme.' + key)) ?? fallback
  } catch {
    return fallback
  }
}

function write(key, value) {
  try {
    localStorage.setItem('hireme.' + key, JSON.stringify(value))
  } catch {
    notify('Could not save to this browser. Check available space and storage settings.')
  }
}

function saveChats() {
  if (!info || !prefs.save) return
  // Never persist extracted documents or unsent drafts.
  write('chats.' + info.id, chats.map(({id, title, messages}) => ({id, title, messages})))
}

function applyPrefs() {
  document.documentElement.classList.toggle('dark', prefs.dark)
  $('theme').replaceChildren(icon(prefs.dark ? 'sun' : 'moon'))
  $('theme').title = prefs.dark ? 'Use light theme' : 'Use dark theme'
  $('theme').setAttribute('aria-label', $('theme').title)
}
$('theme').onclick = () => {
  prefs.dark = !prefs.dark
  applyPrefs()
  write('preferences', prefs)
}
applyPrefs()

function showSidebar(show) {
  body.classList.toggle('show-sidebar', mobile.matches && show)
  body.classList.toggle('collapsed', !mobile.matches && !show)
  document.querySelector('main').inert = mobile.matches && show
}
$('expand').onclick = () => showSidebar(true)
$('collapse').onclick = $('scrim').onclick = () => showSidebar(false)
mobile.addEventListener('change', () => showSidebar(!mobile.matches))
document.addEventListener('keydown', event => {
  if (modal.open) return
  if (event.key === 'Escape' && mobile.matches) showSidebar(false)
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    showSidebar(true)
    $('search').focus()
  }
})

function showModal(title, ...children) {
  $('modal-title').textContent = title
  $('modal-content').replaceChildren(...children)
  modal.showModal()
}
function actions(...buttons) {
  const row = el('div', '', 'actions')
  row.append(...buttons)
  return row
}
const closeModal = () => modal.close()
$('close').onclick = closeModal
modal.addEventListener('click', e => {
  if (e.target !== modal) return
  const r = modal.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeModal()
})

function howItWorks() {
  showModal('How it works',
    el('strong', 'Sanket’s profile'),
    el('p', 'Groq streams answers using Sanket’s portfolio, your question, job requirements and recent questions.'),
    el('strong', 'Check a role'),
    el('p', 'Add a job description to see relevant experience and gaps. Use the results to guide your interview.'),
    el('strong', 'Explore projects'),
    el('p', 'Ask how Sanket used a skill. When a project has a source link, you can open the code on GitHub.'),
    el('strong', 'Your privacy'),
    el('p', 'The browser keeps the attached job description in this tab until you remove it or refresh. Saved conversations may include role details. You can turn off history in chat settings.'),
    actions(action('Got it', closeModal, 'primary')))
}
$('about').onclick = $('mode').onclick = howItWorks

$('settings').onclick = () => {
  const save = el('input')
  save.type = 'checkbox'
  save.checked = prefs.save
  const remember = el('label', 'Save conversations in this browser', 'setting')
  remember.prepend(save)
  const update = () => {
    if (prefs.save && !save.checked) {
      try {
        for (const key of Object.keys(localStorage)) {
          if (key.startsWith('hireme.chats.')) localStorage.removeItem(key)
        }
      } catch { notify('Browser storage unavailable.') }
    }
    prefs.save = save.checked
    write('preferences', prefs)
    saveChats()
    closeModal()
  }
  showModal('Chat settings', remember,
    el('p', 'Turning this off clears saved history for all profiles on this device. Open chats remain until you reload.', 'info'),
    actions(action('Cancel', closeModal), action('Save settings', update, 'primary')))
}

function editChat(chat) {
  const title = el('input')
  title.type = 'text'
  title.maxLength = 100
  title.value = chat.title
  title.setAttribute('aria-label', 'Chat title')
  const save = () => {
    chat.title = title.value.trim() || chat.title
    saveChats()
    renderHistory()
    closeModal()
  }
  const remove = () => {
    if (chat === active) openChat(newChat())
    chats = chats.filter(c => c !== chat)
    saveChats()
    renderHistory()
    closeModal()
  }
  const confirm = () => showModal('Delete chat?', el('p', '“' + chat.title + '” will be removed from this browser.'),
    actions(action('Cancel', closeModal), action('Delete chat', remove, 'danger')))
  showModal('Edit chat', title, actions(action('Delete', confirm, 'secondary', 'trash'), action('Save title', save, 'primary')))
  title.select()
  title.onkeydown = e => { if (e.key === 'Enter') save() }
}

function renderHistory() {
  const query = $('search').value.trim().toLowerCase()
  const list = $('history')
  list.replaceChildren()
  for (const chat of chats) {
    if (query && !chat.title.toLowerCase().includes(query)
      && !chat.messages.some(m => m.content.toLowerCase().includes(query))) continue
    const row = el('div', '', 'history-item')
    row.classList.toggle('active', active === chat)
    const open = action('', () => openChat(chat), '', 'bubble')
    open.append(el('span', chat.title))
    open.title = chat.title
    row.append(open, iconAction('Edit ' + chat.title, 'more', () => editChat(chat)))
    list.append(row)
  }
  if (!list.children.length) {
    list.append(el('p', query ? 'No matching chats.' : 'Your conversations will appear here.', 'history-empty'))
  }
}
$('search').oninput = renderHistory
$('new-chat').onclick = $('mobile-new').onclick = () => openChat(newChat())

function adjustInput() {
  question.style.height = 'auto'
  question.style.height = question.scrollHeight + 'px'
  active.draft = question.value
}
question.oninput = adjustInput
window.addEventListener('resize', adjustInput)

function openChat(chat) {
  if (active !== chat && pending) stop()
  active = chat
  $('search').value = ''
  if (mobile.matches) showSidebar(false)
  question.value = chat.draft
  renderHistory()
  renderConversation()
  adjustInput()
  if (chat.needsJob) {
    notify('Add the job description again to ask about this role. Its text is not saved.')
    chat.needsJob = false
  }
  if (!mobile.matches) question.focus()
}

function showJob() {
  const area = $('attachments')
  area.replaceChildren()
  const file = active.job
  if (file) {
    const box = el('div', '', 'tag')
    const edit = action('', () => jobEditor(), '', 'briefcase')
    edit.title = 'Edit ' + file.name
    edit.append(el('span', file.name))
    box.append(edit, iconAction('Remove ' + file.name, 'close', () => {
      active.job = null
      showJob()
    }))
    area.append(box)
  }
  area.hidden = !area.children.length
  question.placeholder = file ? 'Ask how Sanket fits this role…' : 'Ask anything about Sanket…'
}

async function responseError(response) {
  const data = await response.json().catch(() => ({}))
  return typeof data.detail === 'string' ? data.detail : 'Could not process the request. Check the input and try again.'
}

function jobEditor(ask = '') {
  if (pending) return
  const original = active.job
  let filename = original?.name || ''
  const input = el('input')
  input.type = 'file'
  input.accept = '.pdf,.docx,.txt'
  input.hidden = true
  const helper = el('p', 'Paste the role requirements or choose a job description file.')
  const error = el('p', '', 'error')
  error.setAttribute('role', 'alert')
  const editor = el('textarea')
  editor.placeholder = 'Paste or type the job description here…'
  editor.maxLength = 24000
  editor.value = original?.text || ''
  editor.setAttribute('aria-label', 'Job description')
  const picker = action(filename || 'Choose file or drop it here', () => input.click(), 'file-select', 'upload')
  const save = action(ask ? 'Check role fit' : original ? 'Save changes' : 'Add description', () => {
    const text = editor.value.trim()
    if (!text) return
    active.job = {text, name: filename || 'Job description'}
    showJob()
    closeModal()
    if (ask) send(ask)
    else question.focus()
  }, 'primary')
  editor.oninput = () => { save.disabled = !editor.value.trim() }
  editor.oninput()
  const upload = async file => {
    if (!file || picker.disabled) return
    error.textContent = ''
    if (file.size > 5 * 1024 * 1024) {
      error.textContent = 'Please choose a file under 5 MB.'
      return
    }
    const form = new FormData()
    form.append('file', file)
    picker.disabled = save.disabled = editor.disabled = true
    picker.textContent = 'Reading file…'
    try {
      const response = await fetch('/api/job-description', {method:'POST', body:form})
      if (!response.ok) throw Error(await responseError(response))
      editor.value = (await response.json()).text
      filename = file.name
    } catch (err) {
      error.textContent = err.message
    } finally {
      picker.disabled = editor.disabled = false
      picker.replaceChildren(icon('upload', 17), filename || 'Choose file or drop it here')
      editor.oninput()
    }
  }
  input.onchange = () => { upload(input.files[0]); input.value = '' }
  picker.ondragover = e => { e.preventDefault(); picker.classList.add('over') }
  picker.ondragleave = () => picker.classList.remove('over')
  picker.ondrop = e => {
    e.preventDefault()
    picker.classList.remove('over')
    upload(e.dataTransfer.files[0])
  }
  showModal('Job description', helper, input, picker, editor, error,
    el('p', 'PDF, DOCX or TXT up to 5 MB. Sending a question shares the job text with Groq.', 'info'),
    actions(action('Cancel', closeModal), save))
  editor.focus()
}
$('job').onclick = () => jobEditor()

// Render the small Markdown subset we request using text nodes only.
function formatAnswer(container, text) {
  const fragment = document.createDocumentFragment()
  let list
  for (const line of text.split('\n')) {
    if (!line.trim()) { list = null; continue }
    const bullet = /^\s*(?:[-*•]|\d+\.)\s+/.exec(line)
    if (!bullet) list = null
    else if (!list) {
      list = el('ul')
      fragment.append(list)
    }
    const block = el(bullet ? 'li' : 'p')
    const content = line.slice(bullet?.[0].length || 0).replace(/^#{1,5} /, '')
    content.split(/(\*\*[^*]+\*\*)/g).forEach((s, i) => {
      block.append(i % 2 ? el('strong', s.slice(2, -2)) : s)
    })
    const parent = list || fragment
    parent.append(block)
  }
  container.replaceChildren(fragment)
}

function answerControls(message) {
  const buttons = el('div', '', 'message-end')
  if (message.content) {
    const links = (message.evidence?.cards || []).map(p => p.github).filter(Boolean)
    buttons.append(copyButton('Copy answer', [message.content, ...links].join('\n'),
      () => notify('Could not copy. Select the answer to copy it manually.')))
  }
  if (message.stopped) buttons.append('Response stopped')
  if ((message.stopped || message.error) && active.messages.at(-1) === message) {
    buttons.append(action('Try again', () => {
      if (!info.live) return notify(unavailable)
      const last = active.messages.at(-2)
      if (last.jobName && !active.job) {
        notify('Add your job description before retrying.')
        return
      }
      active.messages.splice(-2)
      send(last.content)
    }, 'icon-button'))
  }
  return buttons
}

function addMessage(message) {
  const row = el('article', '', 'message ' + message.role)
  if (message.role === 'assistant') {
    const line = el('div', 'Sanket AI', 'byline')
    const img = el('img')
    img.src = '/static/assets/mascot.png'
    img.alt = ''
    img.width = img.height = 31
    line.prepend(img)
    row.append(line)
  } else if (message.jobName) {
    const tags = el('div', '', 'file-tags')
    const tag = el('span', message.jobName)
    tag.prepend(icon('briefcase', 15))
    tags.append(tag)
    row.append(tags)
  }
  const content = el('div', '', 'content')
  row.append(content)
  if (message.role === 'assistant') {
    formatAnswer(content, message.content)
    if (message.error) row.append(el('p', message.error, 'message-error'))
    if (Array.isArray(message.evidence?.cards)) row.append(projectEvidence(message.evidence))
    row.append(answerControls(message))
    if (!pending && !message.error && !message.stopped && active.messages.at(-1) === message) {
      row.append(followUps(message))
    }
  } else content.textContent = message.content
  messages.append(row)
}

function setBusy(value) {
  $('send').replaceChildren(icon(value ? 'stop' : 'arrow', 23))
  $('send').title = value ? 'Stop response' : 'Send message'
  $('send').setAttribute('aria-label', $('send').title)
  $('job').disabled = value
  $('attachments').inert = value
  $('announcement').textContent = value ? 'Generating answer' : 'Response ended'
}

function renderConversation(scroll = true) {
  const chatting = active.messages.length > 0
  body.classList.toggle('chatting', chatting)
  $('intro').hidden = $('prompts').hidden = chatting
  messages.hidden = !chatting
  const top = messages.scrollTop
  messages.replaceChildren()
  active.messages.forEach(addMessage)
  showJob()
  if (pending) {
    pending.output = messages.lastElementChild.querySelector('.content')
    if (!pending.answer.content) pending.output.append(el('span', 'Thinking…', 'typing'))
  }
  messages.scrollTop = scroll ? messages.scrollHeight : top
}

function nearBottom() {
  return messages.scrollHeight - messages.scrollTop - messages.clientHeight < 100
}

function finish(turn) {
  pending = null
  setBusy(false)
  const nearEnd = nearBottom()
  renderConversation(nearEnd)
  if (nearEnd && turn.answer.evidence?.cards?.length) {
    // Appending evidence can add several screens after the final streamed token.
    const answer = messages.lastElementChild
    const top = answer.getBoundingClientRect().top - messages.getBoundingClientRect().top
    if (top < 0) messages.scrollTop += top - 10
  }
  saveChats()
}

function stop() {
  const turn = pending
  turn.controller.abort()
  turn.answer.stopped = true
  finish(turn)
}

async function* readEvents(response) {
  // A network chunk may contain half a line or several complete events.
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  try {
    while (true) {
      const {value, done} = await reader.read()
      if (done) throw Error('The connection closed before the answer finished.')
      const lines = (buffer + value).split('\n')
      buffer = lines.pop()
      for (const line of lines) {
        if (line) yield JSON.parse(line)
      }
    }
  } finally {
    reader.releaseLock()
  }
}

async function streamResponse(turn, data) {
  const response = await fetch('/chat', {
    method:'POST', signal:turn.controller.signal,
    headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
  })
  if (!response.ok) throw Error(await responseError(response))
  for await (const item of readEvents(response)) {
    if (pending !== turn) return
    if (item.error) throw Error(item.error)
    if (item.done) {
      turn.answer.evidence = item.evidence
      turn.answer.redirected = item.redirected
      return
    }
    if (item.status) turn.output.replaceChildren(el('span', item.status, 'typing'))
    if (item.delta) {
      const scroll = nearBottom()
      turn.answer.content += item.delta
      formatAnswer(turn.output, turn.answer.content)
      if (scroll) messages.scrollTop = messages.scrollHeight
    }
  }
}

function recentQuestions(messages) {
  return messages.filter((message, i) => {
    const answer = messages[i + 1]
    return message.role === 'user' && message.content && answer &&
      !answer.redirected && !answer.error && !answer.stopped
  }).slice(-12).map(({role, content}) => ({role, content:content.slice(0, 6000)}))
}

async function send(text) {
  if (!info && !await getProfile()) return
  if (pending) return
  if (!info.live) return notify(unavailable)
  const {job} = active
  const prompt = text.trim() || (job ? rolePrompt : '')
  if (!prompt) return question.focus()
  const data = {
    question:prompt, history:recentQuestions(active.messages), stream:true, profile_id:info.id,
    job_description:job?.text || ''
  }
  if (!active.title) active.title = prompt.replace(/\s+/g, ' ').slice(0, 75)
  const turn = {controller:new AbortController(), answer:{role:'assistant', content:''}}
  pending = turn
  active.messages.push({role:'user', content:prompt, jobName:job?.name}, turn.answer)
  chats = [active, ...chats.filter(chat => chat !== active)]
  $('search').value = question.value = ''
  renderHistory()
  renderConversation()
  adjustInput()
  setBusy(true)
  if (!mobile.matches) question.focus()
  else question.blur()
  try {
    await streamResponse(turn, data)
  } catch (err) {
    if (pending === turn) turn.answer.error = err instanceof TypeError ? 'Could not reach the server. Check your connection and retry.' : err.message
  } finally {
    if (pending === turn) finish(turn)
  }
}

$('composer').onsubmit = e => {
  e.preventDefault()
  if (pending) stop()
  else send(question.value)
}
question.onkeydown = event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    if (!pending) send(question.value)
  }
}
const prompts = document.querySelectorAll('[data-prompt]')
prompts.forEach(button => {
  button.append(icon('corner', 17))
  button.onclick = () => {
    if (button.hasAttribute('data-role-fit') && !active.job) jobEditor(button.dataset.prompt)
    else send(button.dataset.prompt)
  }
})

async function getProfile() {
  try {
    const response = await fetch('/api/profile', {cache:'no-store'})
    if (!response.ok) throw Error()
    info = await response.json()
    $('mode').hidden = false
    $('mode-name').textContent = info.live ? 'AI chat' : 'Chat unavailable'
    $('mode').querySelector('.dot').hidden = !info.live
    if (!info.live) $('footnote').textContent = unavailable
    $('download').hidden = !info.download
    renderOwner(info.owner)
    if (prefs.save) chats = read('chats.' + info.id, []).map(chat => ({
      ...chat, job:null, draft:'', needsJob:chat.messages.some(m => m.jobName)
    }))
    renderHistory()
    return true
  } catch {
    notify('Cannot reach the server. Start FastAPI and reload this page.')
    return false
  }
}

renderHistory()
getProfile()
