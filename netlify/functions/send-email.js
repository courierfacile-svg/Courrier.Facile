exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' }
  const apiKey = process.env.RESEND_API_KEY
  const adminEmail = process.env.ADMIN_EMAIL || 'contact.courierfacile@gmail.com'
  if (!apiKey) return { statusCode: 200, body: JSON.stringify({ ok: false, reason: 'no_key' }) }
  const { type, to, clientName, expediteur, reponse, texteLibre } = JSON.parse(event.body)
  let subject, html, sendTo

  if (type === 'welcome') {
    sendTo = to; subject = 'Bienvenue sur CourrierFacile !'
    html = `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;background:#FAF8F3"><h1 style="font-family:Georgia,serif;color:#3D6B2C;font-size:28px;text-align:center">Courrier<span style="color:#7CB96A">Facile</span></h1><div style="background:white;border-radius:16px;padding:28px;border:1px solid #DDE9D4"><h2 style="color:#111;font-size:20px;margin:0 0 12px">Bienvenue ${clientName} ! 👋</h2><p style="color:#374151;line-height:1.7;margin:0 0 16px">Votre compte CourrierFacile est créé. Notre équipe est là pour vous aider à gérer votre courrier administratif.</p><div style="background:#F0F7EA;border-radius:10px;padding:16px;margin-bottom:16px"><p style="color:#3D6B2C;font-weight:600;margin:0 0 8px">Comment ça marche :</p><p style="color:#374151;margin:0;line-height:1.7">📷 Envoyez une photo ou écrivez votre question<br>👥 Notre équipe analyse votre demande<br>✅ Vous recevez votre réponse sous 24h par email</p></div></div><p style="text-align:center;color:#9CA3AF;font-size:12px;margin-top:20px">CourrierFacile · Service confidentiel</p></div>`
  } else if (type === 'validated') {
    sendTo = to; subject = 'Votre réponse est prête — CourrierFacile'
    html = `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;background:#FAF8F3"><h1 style="font-family:Georgia,serif;color:#3D6B2C;font-size:28px;text-align:center">Courrier<span style="color:#7CB96A">Facile</span></h1><div style="background:white;border-radius:16px;padding:28px;border:1px solid #DDE9D4"><h2 style="color:#111;font-size:20px;margin:0 0 12px">Votre réponse est prête ✓</h2><p style="color:#374151;line-height:1.7;margin:0 0 16px">Bonjour ${clientName},<br><br>Notre équipe a préparé votre réponse concernant : <strong>${expediteur}</strong>.</p><div style="background:#EEF4FF;border-radius:10px;padding:16px;margin-bottom:20px;border:1px solid #C7D7FD"><p style="color:#1E4DB7;font-weight:600;font-size:11px;text-transform:uppercase;letter-spacing:.05em;margin:0 0 10px">Votre lettre de réponse</p><pre style="color:#111;font-family:monospace;font-size:13px;line-height:1.8;white-space:pre-wrap;margin:0">${reponse}</pre></div><p style="color:#6B7280;font-size:13px;margin:0">Connectez-vous sur CourrierFacile pour copier et envoyer cette lettre.</p></div><p style="text-align:center;color:#9CA3AF;font-size:12px;margin-top:20px">CourrierFacile · Service confidentiel</p></div>`
  } else if (type === 'admin_new') {
    sendTo = adminEmail; subject = `🔔 Nouvelle demande — ${clientName}`
    html = `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px 24px"><h2 style="color:#111">Nouvelle demande reçue</h2><div style="background:#F8F9FB;border-radius:10px;padding:16px;margin:16px 0"><p style="margin:0 0 6px"><strong>Client :</strong> ${clientName}</p><p style="margin:0 0 6px"><strong>Sujet :</strong> ${expediteur||'Question texte'}</p>${texteLibre?`<p style="margin:0"><strong>Message :</strong> ${texteLibre}</p>`:''}</div><p style="color:#6B7280;font-size:14px">Connectez-vous au dashboard pour valider la réponse.</p></div>`
  } else if (type === 'admin_urgent') {
    sendTo = adminEmail; subject = `🚨 URGENT — ${clientName}`
    html = `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px 24px"><div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:16px;margin-bottom:16px"><h2 style="color:#DC2626;margin:0 0 8px">⚠️ Demande URGENTE</h2><p style="color:#111;margin:0"><strong>${clientName}</strong> a marqué sa demande comme urgente.</p></div><div style="background:#F8F9FB;border-radius:10px;padding:16px"><p style="margin:0 0 6px"><strong>Sujet :</strong> ${expediteur||'Question texte'}</p>${texteLibre?`<p style="margin:0"><strong>Message :</strong> ${texteLibre}</p>`:''}</div></div>`
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from: 'CourrierFacile <onboarding@resend.dev>', to: sendTo, subject, html })
  })
  const data = await res.json()
  return { statusCode: res.ok ? 200 : 500, body: JSON.stringify(data) }
}
