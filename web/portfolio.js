// Only render links from the owner's structured data, never Markdown from a reply.
function external(label, href, host, cls = '') {
  const link = el('a', label, cls)
  const url = new URL(href)
  if (url.protocol !== 'https:' || url.username || url.password || (host && url.hostname !== host)) {
    return el('span', label)
  }
  link.href = url.href
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.append(icon('corner', 14))
  return link
}

function renderOwner(owner) {
  $('owner-name').textContent = owner.name
  $('title').textContent = owner.title
  const initials = owner.name.split(/\s+/).map(s => s[0]).join('').slice(0, 2)
  $('avatar').textContent = initials
  if (owner.avatar || info.photo) {
    const image = el('img')
    image.alt = ''
    image.referrerPolicy = 'no-referrer'
    image.onload = () => $('avatar').replaceChildren(image)
    image.src = info.photo ? '/static/assets/profile.jpg' : owner.avatar
  }
  $('social').replaceChildren()
  if (owner.github) $('social').append(external('GitHub', owner.github, 'github.com'))
  if (owner.linkedin) $('social').append(external('LinkedIn', owner.linkedin, 'www.linkedin.com'))
  $('contact').onclick = () => contactDetails(owner)
}

function gmailCompose(owner, interview = false) {
  const url = new URL('https://mail.google.com/mail/')
  url.search = new URLSearchParams({view: 'cm', fs: '1', to: owner.email})
  if (interview) {
    url.searchParams.set('su', 'Interview invitation for ' + owner.name)
    url.searchParams.set('body', [
      'Hi ' + owner.name.split(' ')[0] + ',', '',
      'We’d like to invite you to interview for the [role] position at [company].',
      'Would [date and time, including time zone] work for you?', '',
      'Best,', '[Your name]'
    ].join('\n'))
  }
  return url.href
}

function contactRow(value, glyph, href) {
  const row = el('div', '', 'contact-row')
  const link = el('a')
  link.href = href
  if (glyph === 'mail') {
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.title = 'Compose in Gmail'
  }
  const label = el('span', value)
  link.append(icon(glyph, 18), label)
  const status = el('span', '', 'copy-status')
  status.setAttribute('role', 'status')
  const copyLabel = glyph === 'mail' ? 'Copy email address' : 'Copy phone number'
  const copy = copyButton(copyLabel, value, () => {
    const range = document.createRange()
    range.selectNodeContents(label)
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    status.textContent = 'Use Copy on the selected text'
  }, status)
  row.append(link, copy, status)
  return row
}

function contactDetails(owner) {
  const list = el('div', '', 'contact-list')
  if (owner.email) list.append(contactRow(owner.email, 'mail', gmailCompose(owner)))
  if (owner.phone) list.append(contactRow(owner.phone, 'phone', 'tel:' + owner.phone.replace(/\s/g, '')))
  if (owner.email) {
    const options = el('div', '', 'mail-options')
    const other = el('a', 'Other mail app', 'secondary')
    other.href = 'mailto:' + owner.email
    other.prepend(icon('mail', 16))
    options.append(external('Open Gmail', gmailCompose(owner), 'mail.google.com', 'secondary'), other)
    list.append(options)
  }
  if (owner.meeting) list.append(external('Schedule an interview', owner.meeting, null, 'primary'))
  else if (owner.email) {
    const invite = external('Request an interview via Gmail', gmailCompose(owner, true), 'mail.google.com', 'primary')
    invite.prepend(icon('calendar', 18))
    list.append(invite)
  }
  showModal('Contact ' + owner.name, el('p', [owner.title, owner.location].filter(Boolean).join(' · ')), list)
}

function projectEvidence(data) {
  const group = el('div', '', 'project-evidence')
  if (data.cards.length) {
    group.append(el('h3', data.role ? 'Project evidence for this role' : 'Explore the code'))
  }
  for (const project of data.cards) {
    const card = el('section', '', 'project-card')
    const heading = el('div', '', 'project-head')
    const title = el('strong', project.name)
    title.prepend(icon('code', 18))
    heading.append(title)
    if (project.github) heading.append(external('GitHub', project.github, 'github.com'))
    if (project.demo) heading.append(external('Live demo', project.demo))
    card.append(heading)
    if (!data.focused || data.cards.length > 1) card.append(el('p', project.description))
    const chips = el('div', '', 'stack')
    const detail = el('details')
    const summary = el('summary', 'How each skill was used')
    detail.append(summary)
    for (const [skill, reason] of Object.entries(project.skills)) {
      const href = project.source?.[skill]
      const chip = href ? external(skill, href, 'github.com') : el('span', skill)
      chips.append(chip)
      if (reason) {
        const line = el('div', '', 'evidence-row')
        line.append(href ? external(skill, href, 'github.com') : el('strong', skill), el('span', reason))
        detail.append(line)
      }
    }
    if (!data.focused) card.append(chips)
    if (detail.children.length > 1) {
      if (data.focused) {
        detail.open = true
        summary.textContent = 'How Sanket used these skills'
      }
      card.append(detail)
    } else if (data.focused) card.append(chips)
    group.append(card)
  }
  if (data.role) {
    for (const [label, skills] of [['Resume only', data.resume_only], ['Worth asking about', data.unknown]]) {
      if (!skills?.length) continue
      const line = el('div', '', 'other-skills')
      line.append(el('strong', label), el('span', skills.join(', ')))
      group.append(line)
    }
  }
  return group
}

function followUps(message) {
  const group = el('div', '', 'follow-ups')
  if (/\b(?:azure|certifications?|certified)\b/i.test(message.content)) {
    const badge = document.querySelector('.azure-badge')
    if (badge) group.append(external('Verify on Microsoft Learn', badge.href, 'learn.microsoft.com', 'secondary'))
  }
  const previous = active.messages.at(-2)?.content || ''
  const add = (label, callback) => group.append(action(label, callback, 'secondary'))
  if (message.evidence?.role && !active.job) add('Add a job description', () => jobEditor(rolePrompt))
  else if (!message.evidence?.cards?.length) add('See his projects', () => send('Explain his main projects'))
  else if (!message.evidence.role) {
    add('Check role fit', () => active.job ? send(rolePrompt) : jobEditor(rolePrompt))
  }
  if (!/skills/i.test(previous)) add('Explore AI skills', () => send('What are his top AI skills?'))
  else add('Education', () => send('What is his education?'))
  if (info?.owner) add('Contact Sanket', () => contactDetails(info.owner))
  return group
}
