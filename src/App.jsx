import { useState, useEffect, useRef } from 'react'
import { supabase } from './supabase'

const ADMIN_PASSWORD = 'courrier2024'
const URGENCE_COLOR  = { faible: '#16a34a', normale: '#d97706', urgente: '#dc2626' }
const URGENCE_LABEL  = { faible: 'Pas urgent', normale: 'À traiter', urgente: 'Urgent !' }

const buildPhotoPrompt = (profile) =>
  `Tu es un assistant spécialisé dans le courrier administratif français pour des retraités.
Analyse ce courrier et réponds UNIQUEMENT en JSON valide, sans texte avant ou après :
{
  "expediteur": "Nom de l'organisme expéditeur",
  "explication": "Explication simple en 3-4 phrases pour une personne âgée. Ce qu'on demande, délai si présent, quoi faire.",
  "urgence": "faible",
  "reponse": "Lettre de réponse complète.\\nObjet : ...\\n\\nMadame, Monsieur,\\n\\n[corps]\\n\\nVeuillez agréer, Madame, Monsieur, l'expression de mes salutations distinguées.\\n\\n${profile ? profile.prenom + ' ' + profile.nom : '[Prénom Nom]'}\\nLe [date du jour]"
}
Valeurs urgence : faible / normale / urgente
Si ce n'est pas un courrier : {"erreur": "Ce document ne semble pas être un courrier administratif."}`

const buildTextPrompt = (texte, profile) =>
  `Tu es un assistant spécialisé dans le courrier administratif français pour des retraités.
Un client écrit : "${texte}"
Réponds UNIQUEMENT en JSON valide :
{
  "expediteur": "Sujet ou organisme concerné",
  "explication": "Résumé de la situation en 2-3 phrases simples.",
  "urgence": "normale",
  "reponse": "Réponse complète. Si lettre nécessaire :\\nObjet : ...\\n\\nMadame, Monsieur,\\n\\n[corps]\\n\\nVeuillez agréer, Madame, Monsieur, l'expression de mes salutations distinguées.\\n\\n${profile ? profile.prenom + ' ' + profile.nom : '[Prénom Nom]'}\\nLe [date du jour]"
}
Valeurs urgence : faible / normale / urgente`

const sendEmail = async (type, params) => {
  try {
    await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, ...params })
    })
  } catch (e) { console.log('Email non envoyé:', e) }
}

// ─── COMPOSANTS PARTAGÉS ─────────────────────────────────────────────────────

function Logo({ small, white }) {
  return (
    <div style={{ fontFamily: 'Lora,serif', fontSize: small ? 20 : 30, fontWeight: 600, color: white ? '#fff' : '#3D6B2C' }}>
      Courrier<span style={{ color: white ? '#B8E89A' : '#7CB96A' }}>Facile</span>
    </div>
  )
}

function Badge({ urgence }) {
  const c = URGENCE_COLOR[urgence] || '#6B7280'
  return <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 20, background: c+'18', color: c, border: `1px solid ${c}44`, flexShrink: 0 }}>{URGENCE_LABEL[urgence] || urgence}</span>
}

function Spinner({ size = 40 }) {
  return <div style={{ width: size, height: size, border: '3px solid #DDE9D4', borderTopColor: '#3D6B2C', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto' }} />
}

function StatusBar({ status, urgent }) {
  const steps = ['Reçue', 'En cours de traitement', 'Réponse disponible']
  const current = status === 'validated' ? 2 : 1
  return (
    <div style={{ marginBottom: 16 }}>
      {urgent && <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '8px 12px', fontSize: 13, color: '#DC2626', fontWeight: 600, marginBottom: 10 }}>🚨 Demande urgente — traitement prioritaire</div>}
      <div style={{ display: 'flex', alignItems: 'center' }}>
        {steps.map((step, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', flex: i < steps.length - 1 ? 1 : 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 70 }}>
              <div style={{ width: 24, height: 24, borderRadius: '50%', background: i <= current ? '#3D6B2C' : '#E5E7EB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: i <= current ? 'white' : '#9CA3AF', fontWeight: 700, marginBottom: 4 }}>
                {i < current ? '✓' : i + 1}
              </div>
              <span style={{ fontSize: 10, color: i <= current ? '#3D6B2C' : '#9CA3AF', fontWeight: i === current ? 600 : 400, textAlign: 'center', lineHeight: 1.3 }}>{step}</span>
            </div>
            {i < steps.length - 1 && <div style={{ flex: 1, height: 2, background: i < current ? '#3D6B2C' : '#E5E7EB', margin: '0 4px', marginBottom: 16 }} />}
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── LANDING PAGE ─────────────────────────────────────────────────────────────

function LandingPage({ onLogin, onSignup }) {
  const [visible, setVisible] = useState(false)
  const [showFaq, setShowFaq] = useState(null)
  const [contactForm, setContactForm] = useState({ nom: '', email: '', message: '' })
  const [contactSent, setContactSent] = useState(false)

  useEffect(() => { const t = setTimeout(() => setVisible(true), 100); return () => clearTimeout(t) }, [])

  const faqs = [
    { q: 'Quels types de courriers traitez-vous ?', r: 'Nous traitons tous les courriers administratifs du quotidien : impôts, CPAM, assurances, banque, mutuelle, EDF, amendes, retraite, logement, et bien plus encore.' },
    { q: 'Combien de temps faut-il pour recevoir une réponse ?', r: 'Nous nous engageons à vous répondre sous 24h. Vous recevrez un email dès que votre réponse est prête.' },
    { q: 'Mes courriers sont-ils confidentiels ?', r: 'Absolument. Vos documents sont traités de manière strictement confidentielle et ne sont jamais partagés avec des tiers.' },
    { q: 'Que faire si la réponse ne me convient pas ?', r: 'Notre équipe retravaille votre réponse gratuitement jusqu\'à ce qu\'elle vous convienne parfaitement.' },
    { q: 'Comment puis-je annuler mon abonnement ?', r: 'Vous pouvez annuler à tout moment, sans engagement, directement depuis votre espace client.' },
  ]

  const tarifs = [
    { nom: 'Essentiel', prix: '29€', period: '/mois', items: ['3 courriers par mois', 'Réponse sous 24h', 'Email de confirmation', 'Historique complet'], featured: false },
    { nom: 'Sérénité', prix: '49€', period: '/mois', items: ['Courriers illimités', 'Réponse sous 24h', 'Email de confirmation', 'Historique complet', '🚨 Demandes urgentes'], featured: true },
    { nom: 'Famille', prix: '79€', period: '/mois', items: ['2 personnes couvertes', 'Courriers illimités', 'Réponse sous 24h', 'Email de confirmation', '🚨 Demandes urgentes'], featured: false },
  ]

  const handleContact = async () => {
    if (!contactForm.nom || !contactForm.email || !contactForm.message) return
    await sendEmail('admin_new', { clientName: contactForm.nom, expediteur: 'Formulaire de contact', texteLibre: `${contactForm.email} : ${contactForm.message}` })
    setContactSent(true)
  }

  return (
    <div style={{ fontFamily: "'Source Sans 3',sans-serif", overflowX: 'hidden' }}>
      {/* HERO */}
      <div style={{ background: 'linear-gradient(135deg,#2D5016 0%,#4A8025 60%,#5D9E30 100%)', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <nav style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '24px 32px', flexWrap: 'wrap', gap: 12 }}>
          <Logo white />
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {[['Tarifs','tarifs'],['FAQ','faq'],['Contact','contact']].map(([l,id]) => (
              <button key={id} onClick={() => document.getElementById(id)?.scrollIntoView({behavior:'smooth'})}
                style={{ padding: '9px 16px', borderRadius: 22, border: '1px solid rgba(255,255,255,.3)', background: 'transparent', color: 'white', fontSize: 13, cursor: 'pointer', fontFamily: "'Source Sans 3',sans-serif" }}>{l}</button>
            ))}
            <button onClick={onLogin} style={{ padding: '10px 20px', borderRadius: 22, border: '1.5px solid rgba(255,255,255,.4)', background: 'transparent', color: 'white', fontSize: 14, fontWeight: 500, cursor: 'pointer', fontFamily: "'Source Sans 3',sans-serif" }}>Se connecter</button>
            <button onClick={onSignup} style={{ padding: '10px 20px', borderRadius: 22, border: 'none', background: 'white', color: '#2D5016', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: "'Source Sans 3',sans-serif" }}>Commencer →</button>
          </div>
        </nav>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '40px 24px', opacity: visible?1:0, transform: visible?'translateY(0)':'translateY(24px)', transition: 'all .8s ease' }}>
          <div style={{ display: 'inline-block', background: 'rgba(255,255,255,.15)', borderRadius: 20, padding: '6px 16px', fontSize: 13, color: 'rgba(255,255,255,.9)', marginBottom: 24, border: '1px solid rgba(255,255,255,.2)' }}>🇫🇷 Service 100% français</div>
          <h1 style={{ fontSize: 'clamp(32px,5vw,56px)', fontWeight: 600, color: 'white', lineHeight: 1.2, marginBottom: 20, fontFamily: 'Lora,serif', maxWidth: 680 }}>Vos courriers administratifs,<br />gérés par notre équipe</h1>
          <p style={{ fontSize: 18, color: 'rgba(255,255,255,.85)', lineHeight: 1.7, maxWidth: 500, marginBottom: 12 }}>Envoyez une photo ou écrivez votre question. Notre équipe prépare votre réponse complète.</p>
          <p style={{ fontSize: 14, color: 'rgba(255,255,255,.7)', marginBottom: 36 }}>⏱ Réponse sous 24h · ✉ Envoyée par email</p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button onClick={onSignup} style={{ padding: '16px 36px', borderRadius: 14, border: 'none', background: 'white', color: '#2D5016', fontSize: 17, fontWeight: 700, cursor: 'pointer', fontFamily: "'Source Sans 3',sans-serif", boxShadow: '0 8px 30px rgba(0,0,0,.25)' }}>Créer mon compte gratuitement</button>
            <button onClick={() => document.getElementById('comment')?.scrollIntoView({behavior:'smooth'})} style={{ padding: '16px 28px', borderRadius: 14, border: '1.5px solid rgba(255,255,255,.4)', background: 'transparent', color: 'white', fontSize: 17, cursor: 'pointer', fontFamily: "'Source Sans 3',sans-serif" }}>Comment ça marche ?</button>
          </div>
          <p style={{ color: 'rgba(255,255,255,.6)', fontSize: 13, marginTop: 20 }}>✓ Sans engagement · ✓ Premier mois offert · ✓ Résiliation à tout moment</p>
        </div>
        <div style={{ textAlign: 'center', paddingBottom: 28, color: 'rgba(255,255,255,.5)', fontSize: 22, animation: 'bounce 2s infinite' }}>↓</div>
      </div>

      {/* COMMENT ÇA MARCHE */}
      <div id="comment" style={{ background: '#FAF8F3', padding: '80px 24px' }}>
        <div style={{ maxWidth: 860, margin: '0 auto', textAlign: 'center' }}>
          <h2 style={{ fontFamily: 'Lora,serif', fontSize: 34, fontWeight: 600, color: '#111', marginBottom: 12 }}>Comment ça marche ?</h2>
          <p style={{ fontSize: 16, color: '#6B7B5E', lineHeight: 1.7, marginBottom: 48 }}>Trois étapes simples. Votre réponse arrive sous 24h.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 20 }}>
            {[
              { icon: '📷', num: '1', title: 'Photo ou message', desc: 'Photographiez votre courrier ou écrivez directement votre question administrative.' },
              { icon: '👥', num: '2', title: 'Notre équipe traite', desc: 'Nos experts examinent votre demande et préparent la réponse la plus adaptée à votre situation.' },
              { icon: '✅', num: '3', title: 'Réponse sous 24h', desc: 'Vous recevez votre lettre de réponse complète par email, prête à envoyer.' },
            ].map((st, i) => (
              <div key={i} style={{ background: 'white', borderRadius: 20, padding: '32px 24px', border: '1.5px solid #E8EDDF', textAlign: 'center' }}>
                <div style={{ fontSize: 48, marginBottom: 16 }}>{st.icon}</div>
                <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#3D6B2C', color: 'white', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>{st.num}</div>
                <h3 style={{ fontSize: 18, fontWeight: 600, color: '#111', marginBottom: 10 }}>{st.title}</h3>
                <p style={{ fontSize: 14, color: '#6B7B5E', lineHeight: 1.7 }}>{st.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* COURRIERS */}
      <div style={{ background: 'white', padding: '80px 24px' }}>
        <div style={{ maxWidth: 860, margin: '0 auto', textAlign: 'center' }}>
          <h2 style={{ fontFamily: 'Lora,serif', fontSize: 34, fontWeight: 600, color: '#111', marginBottom: 44 }}>Tous vos courriers pris en charge</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 10 }}>
            {[['🏛️','Impôts'],['🏥','CPAM'],['🏦','Banque'],['🛡️','Assurances'],['💊','Mutuelle'],['🏠','Logement'],['⚡','EDF / Eau'],['📱','Téléphone'],['🚗','Amendes'],['💼','Retraite'],['📬','Relances'],['⚠️','Arnaques']].map(([icon,label],i) => (
              <div key={i} style={{ background: '#F8FBF4', border: '1px solid #E0EBDA', borderRadius: 12, padding: '16px 10px', textAlign: 'center' }}>
                <div style={{ fontSize: 28, marginBottom: 8 }}>{icon}</div>
                <div style={{ fontSize: 13, fontWeight: 500, color: '#3D6B2C' }}>{label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* TARIFS */}
      <div id="tarifs" style={{ background: '#FAF8F3', padding: '80px 24px' }}>
        <div style={{ maxWidth: 900, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <h2 style={{ fontFamily: 'Lora,serif', fontSize: 34, fontWeight: 600, color: '#111', marginBottom: 12 }}>Nos tarifs</h2>
            <p style={{ fontSize: 16, color: '#6B7B5E' }}>Sans engagement. Résiliation à tout moment.</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 16 }}>
            {tarifs.map((t, i) => (
              <div key={i} style={{ background: t.featured?'#3D6B2C':'white', borderRadius: 20, padding: '28px 24px', border: `2px solid ${t.featured?'#3D6B2C':'#DDE9D4'}`, position: 'relative' }}>
                {t.featured && <div style={{ position: 'absolute', top: -12, left: '50%', transform: 'translateX(-50%)', background: '#F59E0B', color: 'white', fontSize: 11, fontWeight: 700, padding: '4px 14px', borderRadius: 20, whiteSpace: 'nowrap' }}>⭐ Le plus populaire</div>}
                <h3 style={{ fontSize: 18, fontWeight: 600, color: t.featured?'white':'#111', marginBottom: 8 }}>{t.nom}</h3>
                <div style={{ fontSize: 36, fontWeight: 700, color: t.featured?'white':'#3D6B2C', marginBottom: 4 }}>{t.prix}<span style={{ fontSize: 14, fontWeight: 400, color: t.featured?'rgba(255,255,255,.7)':'#6B7280' }}>{t.period}</span></div>
                <div style={{ borderTop: `1px solid ${t.featured?'rgba(255,255,255,.2)':'#E5E7EB'}`, margin: '16px 0', paddingTop: 16 }}>
                  {t.items.map((item, j) => (
                    <div key={j} style={{ fontSize: 14, color: t.featured?'rgba(255,255,255,.9)':'#374151', padding: '5px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ color: t.featured?'#B8E89A':'#3D6B2C' }}>✓</span>{item}
                    </div>
                  ))}
                </div>
                <button onClick={onSignup} style={{ width: '100%', padding: 12, borderRadius: 10, border: t.featured?'none':'1.5px solid #3D6B2C', background: t.featured?'white':'transparent', color: '#3D6B2C', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: "'Source Sans 3',sans-serif" }}>
                  Commencer →
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* TÉMOIGNAGES */}
      <div style={{ background: 'white', padding: '80px 24px' }}>
        <div style={{ maxWidth: 860, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 44 }}>
            <h2 style={{ fontFamily: 'Lora,serif', fontSize: 34, fontWeight: 600, color: '#111', marginBottom: 12 }}>Ils nous font confiance</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 20 }}>
            {[
              { nom: 'Marie, 72 ans', texte: "Je ne savais plus quoi faire avec mes lettres des impôts. Maintenant j'envoie juste une photo et je reçois une réponse sous 24h !", note: '⭐⭐⭐⭐⭐' },
              { nom: 'Georges, 68 ans', texte: "Simple, rapide, efficace. Mon petit-fils m'a inscrit et je ne m'en passe plus.", note: '⭐⭐⭐⭐⭐' },
              { nom: 'Simone, 75 ans', texte: "Enfin un service fait pour nous ! L'équipe est réactive et les réponses toujours parfaites.", note: '⭐⭐⭐⭐⭐' },
            ].map((t, i) => (
              <div key={i} style={{ background: '#FAF8F3', borderRadius: 16, padding: 24, border: '1.5px solid #E8EDDF' }}>
                <div style={{ fontSize: 18, marginBottom: 12 }}>{t.note}</div>
                <p style={{ fontSize: 15, color: '#374151', lineHeight: 1.7, marginBottom: 16, fontStyle: 'italic' }}>"{t.texte}"</p>
                <p style={{ fontSize: 13, fontWeight: 600, color: '#3D6B2C' }}>{t.nom}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* FAQ */}
      <div id="faq" style={{ background: '#FAF8F3', padding: '80px 24px' }}>
        <div style={{ maxWidth: 680, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <h2 style={{ fontFamily: 'Lora,serif', fontSize: 34, fontWeight: 600, color: '#111', marginBottom: 12 }}>Questions fréquentes</h2>
          </div>
          {faqs.map((faq, i) => (
            <div key={i} onClick={() => setShowFaq(showFaq===i?null:i)}
              style={{ background: 'white', borderRadius: 12, padding: '16px 20px', marginBottom: 8, cursor: 'pointer', border: `1px solid ${showFaq===i?'#3D6B2C':'#E5E7EB'}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 15, fontWeight: 500, color: '#111' }}>{faq.q}</span>
                <span style={{ fontSize: 18, color: '#3D6B2C', transform: showFaq===i?'rotate(45deg)':'none', transition: 'transform .2s' }}>+</span>
              </div>
              {showFaq===i && <p style={{ fontSize: 14, color: '#6B7B5E', lineHeight: 1.7, marginTop: 12, marginBottom: 0 }}>{faq.r}</p>}
            </div>
          ))}
        </div>
      </div>

      {/* CONTACT */}
      <div id="contact" style={{ background: 'white', padding: '80px 24px' }}>
        <div style={{ maxWidth: 520, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 44 }}>
            <h2 style={{ fontFamily: 'Lora,serif', fontSize: 34, fontWeight: 600, color: '#111', marginBottom: 12 }}>Une question ?</h2>
            <p style={{ fontSize: 16, color: '#6B7B5E' }}>Notre équipe vous répond sous 24h.</p>
          </div>
          {contactSent ? (
            <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 16, padding: 28, textAlign: 'center' }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>✓</div>
              <p style={{ fontSize: 16, fontWeight: 600, color: '#16a34a' }}>Message envoyé !</p>
              <p style={{ fontSize: 14, color: '#6B7B5E', marginTop: 8 }}>Nous vous répondrons sous 24h.</p>
            </div>
          ) : (
            <div style={{ background: '#FAF8F3', borderRadius: 20, padding: 28, border: '1.5px solid #DDE9D4' }}>
              {[['nom','Votre nom','Jean Dupont','text'],['email','Votre email','jean@email.com','email']].map(([k,l,p,t]) => (
                <div key={k} style={{ marginBottom: 14 }}>
                  <label style={s.label}>{l}</label>
                  <input value={contactForm[k]} onChange={e => setContactForm(f=>({...f,[k]:e.target.value}))} type={t} placeholder={p} style={s.input} />
                </div>
              ))}
              <div style={{ marginBottom: 20 }}>
                <label style={s.label}>Votre message</label>
                <textarea value={contactForm.message} onChange={e => setContactForm(f=>({...f,message:e.target.value}))} rows={4} placeholder="Votre question..." style={{ ...s.input, resize: 'none', lineHeight: 1.6 }} />
              </div>
              <button onClick={handleContact} style={s.primaryBtn}>Envoyer →</button>
            </div>
          )}
        </div>
      </div>

      {/* CTA */}
      <div style={{ background: 'linear-gradient(135deg,#2D5016,#4A8025)', padding: '80px 24px', textAlign: 'center' }}>
        <h2 style={{ fontFamily: 'Lora,serif', fontSize: 34, fontWeight: 600, color: 'white', marginBottom: 16 }}>Prêt à en finir avec le stress administratif ?</h2>
        <button onClick={onSignup} style={{ padding: '18px 44px', borderRadius: 14, border: 'none', background: 'white', color: '#2D5016', fontSize: 18, fontWeight: 700, cursor: 'pointer', fontFamily: "'Source Sans 3',sans-serif" }}>Commencer gratuitement →</button>
        <p style={{ color: 'rgba(255,255,255,.5)', fontSize: 13, marginTop: 16 }}>✓ Sans carte bancaire · ✓ Premier mois offert</p>
      </div>
      <div style={{ background: '#1a1a1a', padding: '20px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <Logo white small />
        <p style={{ fontSize: 12, color: '#6B7280' }}>© 2025 CourrierFacile · contact.courierfacile@gmail.com · Données confidentielles</p>
      </div>
    </div>
  )
}

// ─── AUTH ─────────────────────────────────────────────────────────────────────

function AuthScreen({ defaultMode, onAuth, onBack }) {
  const [mode, setMode]       = useState(defaultMode || 'login')
  const [email, setEmail]     = useState('')
  const [pwd, setPwd]         = useState('')
  const [error, setError]     = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const [showForgot, setShowForgot] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotSent, setForgotSent]   = useState(false)

  const handle = async () => {
    if (!email || !pwd) { setError('Remplissez tous les champs.'); return }
    setError(''); setSuccess(''); setLoading(true)
    if (mode === 'login') {
      const { data, error: e } = await supabase.auth.signInWithPassword({ email, password: pwd })
      if (e) setError('Email ou mot de passe incorrect.')
      else onAuth(data.user)
    } else {
      if (pwd.length < 6) { setError('Mot de passe : 6 caractères minimum.'); setLoading(false); return }
      const { data, error: e } = await supabase.auth.signUp({ email, password: pwd, options: { emailRedirectTo: 'https://courrierfacile.netlify.app' } })
      if (e) setError(e.message)
      else if (data.user && !data.session) setSuccess('✓ Vérifiez votre boîte mail pour confirmer votre compte.')
      else if (data.user) onAuth(data.user)
    }
    setLoading(false)
  }

  const sendForgot = async () => {
    if (!forgotEmail) return
    setLoading(true)
    await supabase.auth.resetPasswordForEmail(forgotEmail, { redirectTo: 'https://courrierfacile.netlify.app' })
    setForgotSent(true); setLoading(false)
  }

  if (showForgot) return (
    <div style={{ minHeight: '100vh', background: '#FAF8F3', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <button onClick={() => setShowForgot(false)} style={{ position: 'fixed', top: 20, left: 20, background: 'none', border: 'none', fontSize: 14, color: '#6B7280', cursor: 'pointer', fontFamily: "'Source Sans 3',sans-serif" }}>← Retour</button>
      <div style={{ width: '100%', maxWidth: 400 }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}><Logo /></div>
        <div style={s.card}>
          <div style={{ textAlign: 'center', marginBottom: 20 }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🔑</div>
            <h2 style={{ fontFamily: 'Lora,serif', fontSize: 20, fontWeight: 600, color: '#111', marginBottom: 8 }}>Mot de passe oublié</h2>
            <p style={{ fontSize: 14, color: '#6B7B5E', lineHeight: 1.6 }}>Entrez votre email pour recevoir un lien de réinitialisation.</p>
          </div>
          {forgotSent ? (
            <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 10, padding: 14, fontSize: 14, color: '#16a34a', textAlign: 'center' }}>✓ Email envoyé ! Vérifiez votre boîte mail.</div>
          ) : (
            <>
              <label style={s.label}>Votre email</label>
              <input value={forgotEmail} onChange={e => setForgotEmail(e.target.value)} type="email" placeholder="jean.dupont@email.com" style={{ ...s.input, marginBottom: 16 }} onKeyDown={e => e.key==='Enter'&&sendForgot()} />
              <button onClick={sendForgot} disabled={loading} style={{ ...s.primaryBtn, opacity: loading?.7:1 }}>{loading?'…':'Envoyer le lien →'}</button>
            </>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', background: '#FAF8F3', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <button onClick={onBack} style={{ position: 'fixed', top: 20, left: 20, background: 'none', border: 'none', fontSize: 14, color: '#6B7280', cursor: 'pointer', fontFamily: "'Source Sans 3',sans-serif" }}>← Retour</button>
      <div style={{ width: '100%', maxWidth: 400 }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}><Logo /></div>
        <div style={s.card}>
          <div style={{ display: 'flex', background: '#F3F4F6', borderRadius: 10, padding: 4, marginBottom: 24 }}>
            {['login','signup'].map(m => (
              <button key={m} onClick={() => { setMode(m); setError(''); setSuccess('') }}
                style={{ flex: 1, padding: 9, borderRadius: 8, border: 'none', cursor: 'pointer', fontFamily: "'Source Sans 3',sans-serif", fontSize: 14, fontWeight: 500, background: mode===m?'#fff':'transparent', color: mode===m?'#111':'#6B7280', boxShadow: mode===m?'0 1px 3px rgba(0,0,0,.1)':'none' }}>
                {m==='login'?'Se connecter':'Créer un compte'}
              </button>
            ))}
          </div>
          <label style={s.label}>Email</label>
          <input value={email} onChange={e=>setEmail(e.target.value)} type="email" placeholder="jean.dupont@email.com" style={{...s.input,marginBottom:14}} onKeyDown={e=>e.key==='Enter'&&handle()} />
          <label style={s.label}>Mot de passe</label>
          <input value={pwd} onChange={e=>setPwd(e.target.value)} type="password" placeholder="••••••••" style={{...s.input,marginBottom:mode==='login'?8:20}} onKeyDown={e=>e.key==='Enter'&&handle()} />
          {mode==='login'&&<div style={{textAlign:'right',marginBottom:16}}><button onClick={()=>setShowForgot(true)} style={{background:'none',border:'none',fontSize:13,color:'#3D6B2C',cursor:'pointer',fontFamily:"'Source Sans 3',sans-serif",textDecoration:'underline'}}>Mot de passe oublié ?</button></div>}
          {error&&<div style={{...s.errorBox,marginBottom:14}}>{error}</div>}
          {success&&<div style={{background:'#F0FDF4',border:'1px solid #BBF7D0',borderRadius:10,padding:'12px 14px',fontSize:14,color:'#16a34a',marginBottom:14}}>{success}</div>}
          <button onClick={handle} disabled={loading} style={{...s.primaryBtn,opacity:loading?.7:1}}>{loading?'…':mode==='login'?'Se connecter →':'Créer mon compte →'}</button>
        </div>
      </div>
    </div>
  )
}

// ─── ONBOARDING ───────────────────────────────────────────────────────────────

function Onboarding({ user, onDone }) {
  const [step, setStep]       = useState(0)
  const [prenom, setPrenom]   = useState('')
  const [nom, setNom]         = useState('')
  const [error, setError]     = useState('')
  const [loading, setLoading] = useState(false)

  const saveProfile = async () => {
    if (!prenom.trim()||!nom.trim()) { setError('Remplissez votre prénom et nom.'); return }
    setLoading(true); setError('')
    const { error: e } = await supabase.from('profiles').upsert({ id: user.id, prenom: prenom.trim(), nom: nom.trim(), email: user.email||'' })
    if (e) { setError('Erreur : '+e.message); setLoading(false); return }
    await sendEmail('welcome', { to: user.email, clientName: prenom.trim()+' '+nom.trim() })
    setLoading(false); setStep(2)
  }

  const steps = [
    { icon:'👋', title:'Bienvenue sur CourrierFacile !', desc:"Nous allons configurer votre compte en 2 étapes rapides.", content:<button onClick={()=>setStep(1)} style={s.primaryBtn}>C'est parti →</button> },
    { icon:'📝', title:'Comment vous appelez-vous ?', desc:'Votre nom sera automatiquement ajouté à toutes vos lettres.',
      content:(
        <div>
          <div style={{display:'flex',gap:10,marginBottom:14}}>
            <div style={{flex:1}}><label style={s.label}>Prénom</label><input value={prenom} onChange={e=>setPrenom(e.target.value)} placeholder="Jean" style={s.input}/></div>
            <div style={{flex:1}}><label style={s.label}>Nom</label><input value={nom} onChange={e=>setNom(e.target.value)} placeholder="Dupont" style={s.input}/></div>
          </div>
          {error&&<div style={{...s.errorBox,marginBottom:14}}>{error}</div>}
          <button onClick={saveProfile} disabled={loading} style={{...s.primaryBtn,opacity:loading?.7:1}}>{loading?'Enregistrement…':'Continuer →'}</button>
        </div>
      )
    },
    { icon:'✅', title:'Vous êtes prêt !', desc:"Notre équipe est disponible pour vous aider.",
      content:(
        <div style={{display:'flex',flexDirection:'column',gap:10}}>
          {['📷 Photo de courrier — pour les lettres reçues','✍️ Message texte — pour poser une question','⏱ Réponse sous 24h par notre équipe','✉ Notification par email quand c\'est prêt'].map((tip,i)=>(
            <div key={i} style={{background:'#F0F7EA',borderRadius:10,padding:'10px 14px',fontSize:14,color:'#3D6B2C',fontWeight:500}}>{tip}</div>
          ))}
          <button onClick={onDone} style={{...s.primaryBtn,marginTop:8}}>Envoyer ma première demande →</button>
        </div>
      )
    }
  ]

  const cur = steps[step]
  return (
    <div style={{minHeight:'100vh',background:'#FAF8F3',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:24}}>
      <div style={{width:'100%',maxWidth:440}}>
        <div style={{textAlign:'center',marginBottom:24}}><Logo/></div>
        <div style={{display:'flex',gap:8,marginBottom:24,justifyContent:'center'}}>
          {steps.map((_,i)=><div key={i} style={{width:i===step?32:8,height:8,borderRadius:4,background:i<=step?'#3D6B2C':'#DDE9D4',transition:'all .3s'}}/>)}
        </div>
        <div style={{...s.card,textAlign:'center'}}>
          <div style={{fontSize:52,marginBottom:18}}>{cur.icon}</div>
          <h2 style={{fontFamily:'Lora,serif',fontSize:22,fontWeight:600,color:'#111',marginBottom:12}}>{cur.title}</h2>
          <p style={{fontSize:15,color:'#6B7B5E',lineHeight:1.7,marginBottom:24}}>{cur.desc}</p>
          {cur.content}
        </div>
      </div>
    </div>
  )
}

// ─── PAGE PROFIL ──────────────────────────────────────────────────────────────

function ProfilePage({ user, profile, onSave, onBack }) {
  const [prenom, setPrenom]   = useState(profile.prenom)
  const [nom, setNom]         = useState(profile.nom)
  const [email, setEmail]     = useState(profile.email||'')
  const [error, setError]     = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const [changePwd, setChangePwd] = useState(false)
  const [newPwd, setNewPwd]       = useState('')
  const [pwdOk, setPwdOk]         = useState('')

  const saveProfile = async () => {
    if (!prenom.trim()||!nom.trim()) { setError('Remplissez votre prénom et nom.'); return }
    setLoading(true); setError(''); setSuccess('')
    const { error: e } = await supabase.from('profiles').update({ prenom:prenom.trim(), nom:nom.trim(), email:email.trim() }).eq('id',user.id)
    if (e) { setError('Erreur : '+e.message); setLoading(false); return }
    onSave({...profile,prenom:prenom.trim(),nom:nom.trim(),email:email.trim()})
    setSuccess('✓ Profil mis à jour !'); setLoading(false)
  }

  const savePassword = async () => {
    if (newPwd.length<6) { setError('Mot de passe : 6 caractères minimum.'); return }
    setLoading(true); setError('')
    const { error: e } = await supabase.auth.updateUser({ password: newPwd })
    if (e) { setError('Erreur : '+e.message); setLoading(false); return }
    setPwdOk('✓ Mot de passe modifié !'); setNewPwd(''); setChangePwd(false); setLoading(false)
  }

  return (
    <div style={s.page}>
      <div style={{display:'flex',alignItems:'center',gap:12,paddingBottom:20}}>
        <button onClick={onBack} style={{background:'none',border:'none',fontSize:20,cursor:'pointer',color:'#6B7280',padding:0}}>←</button>
        <Logo/>
      </div>
      <h2 style={{fontFamily:'Lora,serif',fontSize:22,fontWeight:600,color:'#111',marginBottom:20}}>Mon profil</h2>
      <div style={s.card}>
        <div style={{width:56,height:56,borderRadius:'50%',background:'#E0F0D4',display:'flex',alignItems:'center',justifyContent:'center',fontSize:20,fontWeight:600,color:'#3D6B2C',margin:'0 auto 20px'}}>
          {prenom[0]}{nom[0]}
        </div>
        <label style={s.label}>Prénom</label>
        <input value={prenom} onChange={e=>setPrenom(e.target.value)} style={{...s.input,marginBottom:14}}/>
        <label style={s.label}>Nom</label>
        <input value={nom} onChange={e=>setNom(e.target.value)} style={{...s.input,marginBottom:14}}/>
        <label style={s.label}>Email de notification</label>
        <input value={email} onChange={e=>setEmail(e.target.value)} type="email" style={{...s.input,marginBottom:20}}/>
        {error&&<div style={{...s.errorBox,marginBottom:14}}>{error}</div>}
        {success&&<div style={{background:'#F0FDF4',border:'1px solid #BBF7D0',borderRadius:10,padding:'12px 14px',fontSize:14,color:'#16a34a',marginBottom:14}}>{success}</div>}
        <button onClick={saveProfile} disabled={loading} style={{...s.primaryBtn,opacity:loading?.7:1}}>{loading?'Enregistrement…':'Enregistrer les modifications'}</button>
      </div>
      <div style={{...s.card,marginTop:12}}>
        <h3 style={{fontSize:15,fontWeight:600,color:'#111',marginBottom:14}}>Changer de mot de passe</h3>
        {!changePwd?(
          <button onClick={()=>setChangePwd(true)} style={s.ghostBtn}>Modifier mon mot de passe</button>
        ):(
          <div>
            <label style={s.label}>Nouveau mot de passe</label>
            <input value={newPwd} onChange={e=>setNewPwd(e.target.value)} type="password" placeholder="6 caractères minimum" style={{...s.input,marginBottom:14}}/>
            {pwdOk&&<div style={{background:'#F0FDF4',border:'1px solid #BBF7D0',borderRadius:10,padding:'12px 14px',fontSize:14,color:'#16a34a',marginBottom:14}}>{pwdOk}</div>}
            <div style={{display:'flex',gap:8}}>
              <button onClick={()=>setChangePwd(false)} style={{...s.ghostBtn,flex:1}}>Annuler</button>
              <button onClick={savePassword} disabled={loading} style={{flex:2,padding:12,background:'#3D6B2C',color:'white',border:'none',borderRadius:10,fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:"'Source Sans 3',sans-serif",opacity:loading?.7:1}}>{loading?'…':'Confirmer'}</button>
            </div>
          </div>
        )}
      </div>
      <p style={s.footer}>Vos données sont sécurisées.</p>
    </div>
  )
}

// ─── VUE CLIENT ───────────────────────────────────────────────────────────────

function ClientView({ user, profile, onLogout, onEditProfile }) {
  const fileRef                         = useRef()
  const [imagePreview, setImagePreview] = useState(null)
  const [texteLibre, setTexteLibre]     = useState('')
  const [mode, setMode]                 = useState('idle')
  const [state, setState]               = useState('idle')
  const [dragOver, setDragOver]         = useState(false)
  const [error, setError]               = useState('')
  const [subs, setSubs]                 = useState([])
  const [subId, setSubId]               = useState(null)
  const [loadingSubs, setLoadingSubs]   = useState(true)
  const [copied, setCopied]             = useState(false)
  const [isUrgent, setIsUrgent]         = useState(false)

  const isPaid = profile.plan && profile.plan !== 'gratuit'
  const cur = subs.find(s => s.id === subId)

  useEffect(() => { load(); const t = setInterval(load,8000); return ()=>clearInterval(t) }, [])

  const load = async () => {
    const { data } = await supabase.from('submissions').select('*').eq('user_id',user.id).order('created_at',{ascending:false})
    if (data) setSubs(data)
    setLoadingSubs(false)
  }

  const loadFile = (file) => {
    if (!file?.type.startsWith('image/')) { setError('Veuillez choisir une image.'); return }
    const r = new FileReader()
    r.onload = e => { setImagePreview(e.target.result); setState('preview'); setError('') }
    r.readAsDataURL(file)
  }

  const analyzePhoto = async () => {
    setState('loading'); setError('')
    try {
      const b64 = imagePreview.split(',')[1]
      const res = await fetch('/api/analyze', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ messages:[{role:'user',content:[
          {type:'image',source:{type:'base64',media_type:'image/jpeg',data:b64}},
          {type:'text',text:buildPhotoPrompt(profile)}
        ]}]})
      })
      const data = await res.json()
      if (!res.ok) throw new Error('API')
      const parsed = JSON.parse(data.content[0].text.replace(/```json|```/g,'').trim())
      if (parsed.erreur) { setError(parsed.erreur); setState('preview'); return }
      const { data: row, error: e } = await supabase.from('submissions').insert({
        user_id:user.id, type:'photo', expediteur:parsed.expediteur||'Expéditeur inconnu',
        explication:parsed.explication||'', urgence:parsed.urgence||'normale',
        urgent:isUrgent, ai_response:parsed.reponse||'', status:'pending',
        client_name:profile.prenom+' '+profile.nom, client_email:profile.email||'', image_url:imagePreview
      }).select().single()
      if (e) throw e
      await sendEmail('admin_new',{clientName:profile.prenom+' '+profile.nom,expediteur:parsed.expediteur})
      if (isUrgent) await sendEmail('admin_urgent',{clientName:profile.prenom+' '+profile.nom,expediteur:parsed.expediteur})
      setSubs(p=>[row,...p]); setSubId(row.id); setState('waiting')
    } catch { setError('Réessayez avec une photo plus nette.'); setState('preview') }
  }

  const analyzeTexte = async () => {
    if (!texteLibre.trim()) { setError('Écrivez votre question ou demande.'); return }
    setState('loading'); setError('')
    try {
      const res = await fetch('/api/analyze', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ messages:[{role:'user',content:buildTextPrompt(texteLibre,profile)}]})
      })
      const data = await res.json()
      if (!res.ok) throw new Error('API')
      const parsed = JSON.parse(data.content[0].text.replace(/```json|```/g,'').trim())
      const { data: row, error: e } = await supabase.from('submissions').insert({
        user_id:user.id, type:'texte', expediteur:parsed.expediteur||'Question',
        explication:parsed.explication||'', urgence:parsed.urgence||'normale',
        urgent:isUrgent, ai_response:parsed.reponse||'', status:'pending',
        client_name:profile.prenom+' '+profile.nom, client_email:profile.email||'', texte_libre:texteLibre
      }).select().single()
      if (e) throw e
      await sendEmail('admin_new',{clientName:profile.prenom+' '+profile.nom,expediteur:parsed.expediteur,texteLibre})
      if (isUrgent) await sendEmail('admin_urgent',{clientName:profile.prenom+' '+profile.nom,expediteur:parsed.expediteur,texteLibre})
      setSubs(p=>[row,...p]); setSubId(row.id); setState('waiting')
    } catch { setError('Une erreur est survenue. Réessayez.'); setState('idle') }
  }

  const reset = () => { setImagePreview(null);setState('idle');setSubId(null);setError('');setCopied(false);setMode('idle');setTexteLibre('');setIsUrgent(false) }

  const UrgentToggle = () => (
    isPaid ? (
      <div onClick={()=>setIsUrgent(!isUrgent)}
        style={{display:'flex',alignItems:'center',gap:10,padding:'10px 14px',borderRadius:10,border:`1.5px solid ${isUrgent?'#DC2626':'#E5E7EB'}`,background:isUrgent?'#FEF2F2':'#F8F9FB',cursor:'pointer',marginBottom:14}}>
        <div style={{width:20,height:20,borderRadius:4,border:`2px solid ${isUrgent?'#DC2626':'#9CA3AF'}`,background:isUrgent?'#DC2626':'transparent',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
          {isUrgent&&<span style={{color:'white',fontSize:12}}>✓</span>}
        </div>
        <div>
          <p style={{fontSize:13,fontWeight:600,color:isUrgent?'#DC2626':'#374151',margin:0}}>🚨 Marquer comme urgent</p>
          <p style={{fontSize:11,color:'#6B7280',margin:0}}>Traitement prioritaire par notre équipe</p>
        </div>
      </div>
    ) : (
      <div style={{display:'flex',alignItems:'center',gap:10,padding:'10px 14px',borderRadius:10,border:'1.5px solid #E5E7EB',background:'#F8F9FB',marginBottom:14,opacity:.6}}>
        <div style={{width:20,height:20,borderRadius:4,border:'2px solid #D1D5DB',flexShrink:0}}/>
        <div>
          <p style={{fontSize:13,fontWeight:600,color:'#9CA3AF',margin:0}}>🚨 Marquer comme urgent</p>
          <p style={{fontSize:11,color:'#9CA3AF',margin:0}}>Disponible avec l'abonnement Sérénité</p>
        </div>
      </div>
    )
  )

  if (loadingSubs) return <div style={{...s.page,display:'flex',alignItems:'center',justifyContent:'center'}}><Spinner size={48}/></div>

  if (state==='waiting'&&cur) {
    const ok = cur.status==='validated'
    return (
      <div style={s.page}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',paddingBottom:20}}>
          <Logo/>
          <div style={{display:'flex',gap:8}}>
            <button onClick={onEditProfile} style={s.logoutBtn}>Mon profil</button>
            <button onClick={onLogout} style={s.logoutBtn}>Déconnexion</button>
          </div>
        </div>
        <div style={s.card}>
          <StatusBar status={cur.status} urgent={cur.urgent}/>
          {cur.image_url&&<img src={cur.image_url} alt="" style={{width:'100%',maxHeight:180,objectFit:'cover',borderRadius:12,marginBottom:16}}/>}
          {cur.texte_libre&&<div style={{background:'#F8F9FB',borderRadius:10,padding:'10px 14px',marginBottom:14,fontSize:14,color:'#374151',fontStyle:'italic'}}>"{cur.texte_libre}"</div>}
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:14}}>
            <span style={{fontWeight:600,fontSize:15,color:'#111'}}>{cur.expediteur}</span>
            <Badge urgence={cur.urgence}/>
          </div>
          <div style={s.block('#F0F7EA','#D1EAB8')}>
            <span style={s.bLabel('#3D6B2C')}>Résumé de votre demande</span>
            <p style={{fontSize:15,color:'#111',lineHeight:1.7}}>{cur.explication}</p>
          </div>
          {ok?(
            <div style={{...s.block('#EEF4FF','#C7D7FD'),marginTop:12}}>
              <span style={s.bLabel('#1E4DB7')}>Votre réponse ✓</span>
              <p style={{fontSize:14,color:'#111',lineHeight:1.8,whiteSpace:'pre-line',fontFamily:'monospace'}}>{cur.validated_response}</p>
              <button onClick={()=>{navigator.clipboard.writeText(cur.validated_response);setCopied(true);setTimeout(()=>setCopied(false),2500)}}
                style={{...s.outlineBtn,marginTop:14,width:'100%'}}>{copied?'✓ Copié !':'Copier la réponse'}</button>
            </div>
          ):(
            <div style={{...s.block('#FFFBEB','#FDE68A'),marginTop:12,textAlign:'center'}}>
              <div style={{fontSize:32,marginBottom:10}}>⏳</div>
              <p style={{fontSize:16,fontWeight:600,color:'#92400E'}}>Votre demande est en cours de traitement</p>
              <p style={{fontSize:14,color:'#B45309',marginTop:6,lineHeight:1.5}}>
                Notre équipe prépare votre réponse.<br/>
                Vous recevrez un email dès qu'elle est prête.<br/>
                <strong>Délai habituel : sous 24h</strong>
              </p>
            </div>
          )}
          <button onClick={reset} style={{...s.ghostBtn,marginTop:14}}>Nouvelle demande</button>
        </div>
        {subs.length>1&&(
          <div style={{marginTop:16}}>
            <p style={{fontSize:12,color:'#9aaa8c',marginBottom:8,textAlign:'center'}}>Vos demandes précédentes</p>
            {subs.slice(1,6).map(sub=>(
              <div key={sub.id} onClick={()=>setSubId(sub.id)}
                style={{background:'#fff',border:'1px solid #E5E7EB',borderRadius:10,padding:'10px 14px',marginBottom:6,cursor:'pointer',display:'flex',justifyContent:'space-between',alignItems:'center'}}
                onMouseEnter={e=>e.currentTarget.style.borderColor='#3D6B2C'}
                onMouseLeave={e=>e.currentTarget.style.borderColor='#E5E7EB'}>
                <div>
                  <span style={{fontSize:11,color:'#9aaa8c',marginRight:6}}>{sub.type==='texte'?'✍️':'📷'}</span>
                  {sub.urgent&&<span style={{fontSize:11,color:'#DC2626',marginRight:6}}>🚨</span>}
                  <span style={{fontSize:13,color:'#111',fontWeight:500}}>{sub.expediteur}</span>
                  <span style={{fontSize:11,color:'#9CA3AF',marginLeft:8}}>{new Date(sub.created_at).toLocaleDateString('fr-FR')}</span>
                </div>
                <Badge urgence={sub.status==='validated'?'faible':sub.urgence}/>
              </div>
            ))}
          </div>
        )}
        <p style={s.footer}>Bonjour {profile.prenom} — vos données sont sécurisées.</p>
      </div>
    )
  }

  return (
    <div style={s.page}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',paddingBottom:16}}>
        <Logo/>
        <div style={{display:'flex',gap:8}}>
          <button onClick={onEditProfile} style={s.logoutBtn}>Mon profil</button>
          <button onClick={onLogout} style={s.logoutBtn}>Déconnexion</button>
        </div>
      </div>
      <p style={{...s.tagline,textAlign:'center',marginBottom:20}}>Bonjour {profile.prenom} 👋<br/>Comment puis-je vous aider ?</p>
      <div style={s.card}>
        {state==='idle'&&mode==='idle'&&(
          <div style={{display:'flex',flexDirection:'column',gap:12}}>
            {[
              {m:'photo',icon:'📷',title:'Photo d\'un courrier',desc:"J'ai reçu une lettre et je veux une réponse"},
              {m:'texte',icon:'✍️',title:'Écrire une question',desc:"J'ai une question ou je veux rédiger une lettre"}
            ].map(btn=>(
              <button key={btn.m} onClick={()=>setMode(btn.m)}
                style={{padding:'20px',border:'1.5px solid #D1E8C5',borderRadius:14,background:'#F8FBF4',cursor:'pointer',textAlign:'center',fontFamily:"'Source Sans 3',sans-serif"}}
                onMouseEnter={e=>{e.currentTarget.style.borderColor='#3D6B2C';e.currentTarget.style.background='#EDF7E4'}}
                onMouseLeave={e=>{e.currentTarget.style.borderColor='#D1E8C5';e.currentTarget.style.background='#F8FBF4'}}>
                <div style={{fontSize:36,marginBottom:8}}>{btn.icon}</div>
                <div style={{fontSize:16,fontWeight:600,color:'#3D6B2C',marginBottom:4}}>{btn.title}</div>
                <div style={{fontSize:13,color:'#6B7B5E'}}>{btn.desc}</div>
              </button>
            ))}
          </div>
        )}
        {mode==='photo'&&state==='idle'&&(
          <div>
            <button onClick={()=>setMode('idle')} style={{background:'none',border:'none',fontSize:13,color:'#6B7280',cursor:'pointer',marginBottom:16,fontFamily:"'Source Sans 3',sans-serif"}}>← Retour</button>
            <div onDragOver={e=>{e.preventDefault();setDragOver(true)}} onDragLeave={()=>setDragOver(false)}
              onDrop={e=>{e.preventDefault();setDragOver(false);loadFile(e.dataTransfer.files[0])}}
              onClick={()=>fileRef.current.click()}
              style={{...s.uploadZone,borderColor:dragOver?'#3D6B2C':'#B5CC99',background:dragOver?'#E0F0D4':'#F8FBF4'}}>
              <input ref={fileRef} type="file" accept="image/*" capture="environment" style={{display:'none'}} onChange={e=>loadFile(e.target.files[0])}/>
              <div style={{fontSize:48,marginBottom:14}}>📷</div>
              <p style={{fontSize:18,fontWeight:600,color:'#3D6B2C',lineHeight:1.4,marginBottom:6}}>Prendre une photo<br/>de votre courrier</p>
              <p style={{fontSize:13,color:'#6B7B5E'}}>Ou cliquez pour choisir une image</p>
            </div>
          </div>
        )}
        {mode==='texte'&&state==='idle'&&(
          <div>
            <button onClick={()=>setMode('idle')} style={{background:'none',border:'none',fontSize:13,color:'#6B7280',cursor:'pointer',marginBottom:16,fontFamily:"'Source Sans 3',sans-serif"}}>← Retour</button>
            <label style={s.label}>Votre question ou demande</label>
            <textarea value={texteLibre} onChange={e=>setTexteLibre(e.target.value)} rows={5}
              placeholder={"Exemples :\n• J'ai reçu une amende, comment la contester ?\n• Je veux résilier mon assurance habitation\n• Comment demander un remboursement à la CPAM ?"}
              style={{...s.input,resize:'vertical',lineHeight:1.6,marginBottom:14}}/>
            {error&&<div style={{...s.errorBox,marginBottom:12}}>{error}</div>}
            <div style={{background:'#F0F7EA',borderRadius:10,padding:'10px 14px',marginBottom:14,fontSize:13,color:'#3D6B2C'}}>
              ✓ Réponse signée : <strong>{profile.prenom} {profile.nom}</strong>
            </div>
            <UrgentToggle/>
            <button onClick={analyzeTexte} style={s.primaryBtn}>Envoyer ma demande →</button>
          </div>
        )}
        {state==='preview'&&imagePreview&&(
          <div>
            <div style={{position:'relative',marginBottom:16}}>
              <img src={imagePreview} alt="" style={{width:'100%',borderRadius:12,maxHeight:260,objectFit:'cover',display:'block'}}/>
              <button onClick={reset} style={{position:'absolute',top:8,right:8,width:30,height:30,borderRadius:'50%',background:'rgba(0,0,0,.6)',border:'none',color:'white',fontSize:14,cursor:'pointer'}}>✕</button>
            </div>
            {error&&<div style={{...s.errorBox,marginBottom:12}}>{error}</div>}
            <div style={{background:'#F0F7EA',borderRadius:10,padding:'10px 14px',marginBottom:14,fontSize:13,color:'#3D6B2C'}}>
              ✓ Lettre signée : <strong>{profile.prenom} {profile.nom}</strong>
            </div>
            <UrgentToggle/>
            <button onClick={analyzePhoto} style={s.primaryBtn}>Envoyer ma demande →</button>
          </div>
        )}
        {state==='loading'&&(
          <div style={{textAlign:'center',padding:'48px 0'}}>
            <Spinner/>
            <p style={{color:'#6B7B5E',fontSize:16,marginTop:18}}>Envoi de votre demande…</p>
            <p style={{color:'#9aaa8c',fontSize:13,marginTop:6}}>Cela prend quelques secondes</p>
          </div>
        )}
      </div>
      {subs.length>0&&state==='idle'&&mode==='idle'&&(
        <div style={{marginTop:16}}>
          <p style={{fontSize:12,color:'#9aaa8c',marginBottom:8,textAlign:'center'}}>Vos demandes récentes</p>
          {subs.slice(0,5).map(sub=>(
            <div key={sub.id} onClick={()=>{setSubId(sub.id);setState('waiting')}}
              style={{background:'#fff',border:'1px solid #E5E7EB',borderRadius:10,padding:'10px 14px',marginBottom:6,cursor:'pointer',display:'flex',justifyContent:'space-between',alignItems:'center'}}
              onMouseEnter={e=>e.currentTarget.style.borderColor='#3D6B2C'}
              onMouseLeave={e=>e.currentTarget.style.borderColor='#E5E7EB'}>
              <div>
                <span style={{fontSize:11,color:'#9aaa8c',marginRight:4}}>{sub.type==='texte'?'✍️':'📷'}</span>
                {sub.urgent&&<span style={{fontSize:11,color:'#DC2626',marginRight:4}}>🚨</span>}
                <span style={{fontSize:13,color:'#111',fontWeight:500}}>{sub.expediteur}</span>
                <span style={{fontSize:11,color:'#9CA3AF',marginLeft:8}}>{new Date(sub.created_at).toLocaleDateString('fr-FR')}</span>
              </div>
              <div style={{display:'flex',alignItems:'center',gap:6}}>
                {sub.status==='validated'&&<span style={{fontSize:11,color:'#16a34a',fontWeight:600}}>✓</span>}
                <Badge urgence={sub.status==='validated'?'faible':sub.urgence}/>
              </div>
            </div>
          ))}
        </div>
      )}
      <p style={s.footer}>Vos documents sont confidentiels et sécurisés.</p>
    </div>
  )
}

// ─── VUE ADMIN ────────────────────────────────────────────────────────────────

function AdminView() {
  const [subs, setSubs]         = useState([])
  const [loading, setLoading]   = useState(true)
  const [tab, setTab]           = useState('pending')
  const [sel, setSel]           = useState(null)
  const [rep, setRep]           = useState('')
  const [note, setNote]         = useState('')
  const [saving, setSaving]     = useState(false)
  const [search, setSearch]     = useState('')
  const [fUrgence, setFUrgence] = useState('tous')
  const [fDate, setFDate]       = useState('tous')

  useEffect(()=>{ load(); const t=setInterval(load,12000); return()=>clearInterval(t) },[])

  const load = async () => {
    const{data}=await supabase.from('submissions').select('*').order('created_at',{ascending:false})
    if(data)setSubs(data); setLoading(false)
  }

  const pending = subs.filter(s=>s.status==='pending')
  const done    = subs.filter(s=>s.status!=='pending')

  const avgTime = (() => {
    const v=subs.filter(s=>s.status==='validated'&&s.validated_at)
    if(!v.length)return null
    const avg=v.reduce((a,s)=>a+(new Date(s.validated_at)-new Date(s.created_at)),0)/v.length
    const h=Math.round(avg/3600000)
    return h<1?'< 1h':h+'h'
  })()

  const filtered = (() => {
    let r=tab==='pending'?pending:done
    if(search.trim()){const q=search.toLowerCase();r=r.filter(s=>(s.expediteur||'').toLowerCase().includes(q)||(s.client_name||'').toLowerCase().includes(q)||(s.texte_libre||'').toLowerCase().includes(q))}
    if(fUrgence!=='tous')r=r.filter(s=>s.urgence===fUrgence)
    if(fDate!=='tous'){const d=fDate==='1j'?1:fDate==='7j'?7:30;r=r.filter(s=>new Date(s.created_at)>=new Date(Date.now()-d*86400000))}
    return [...r.filter(s=>s.urgent),...r.filter(s=>!s.urgent)]
  })()

  const open  = (sub) => { setSel(sub); setRep(sub.validated_response||sub.ai_response); setNote(sub.admin_note||'') }
  const close = () => { setSel(null); setRep(''); setNote('') }

  const validate = async () => {
    setSaving(true)
    await supabase.from('submissions').update({status:'validated',validated_response:rep,admin_note:note,validated_at:new Date().toISOString()}).eq('id',sel.id)
    if(sel.client_email) await sendEmail('validated',{to:sel.client_email,clientName:sel.client_name,expediteur:sel.expediteur,reponse:rep})
    await load(); setSaving(false); close()
  }

  const reject = async () => {
    await supabase.from('submissions').update({status:'rejected',admin_note:note}).eq('id',sel.id)
    await load(); close()
  }

  const pill = (a) => ({padding:'6px 12px',borderRadius:8,border:'1px solid #E5E7EB',cursor:'pointer',fontFamily:"'Source Sans 3',sans-serif",fontSize:12,fontWeight:500,background:a?'#111':'#fff',color:a?'#fff':'#6B7280'})

  return (
    <div style={{minHeight:'100vh',background:'#F8F9FB',fontFamily:"'Source Sans 3',sans-serif"}}>
      <div style={{background:'#fff',borderBottom:'1px solid #E5E7EB',padding:'0 24px',display:'flex',alignItems:'center',justifyContent:'space-between',height:60}}>
        <div style={{display:'flex',alignItems:'center',gap:12}}>
          <Logo small/>
          <span style={{fontSize:12,color:'#6B7280',background:'#F3F4F6',padding:'3px 10px',borderRadius:20}}>Tableau de bord</span>
        </div>
        {pending.length>0&&<span style={{background:'#DC2626',color:'white',fontSize:12,fontWeight:700,padding:'4px 12px',borderRadius:20}}>{pending.filter(s=>s.urgent).length>0?'🚨 ':''}{pending.length} en attente</span>}
      </div>
      <div style={{maxWidth:900,margin:'0 auto',padding:'28px 20px'}}>
        <div style={{display:'grid',gridTemplateColumns:'repeat(5,1fr)',gap:10,marginBottom:28}}>
          {[
            {label:'Clients',val:new Set(subs.map(s=>s.user_id)).size,color:'#6B7280'},
            {label:'En attente',val:pending.length,color:'#d97706'},
            {label:'Validés',val:subs.filter(s=>s.status==='validated').length,color:'#16a34a'},
            {label:'Total',val:subs.length,color:'#3D6B2C'},
            {label:'Temps moyen',val:avgTime||'—',color:'#6366F1'},
          ].map(st=>(
            <div key={st.label} style={{background:'#fff',border:'1px solid #E5E7EB',borderRadius:12,padding:'14px 16px'}}>
              <div style={{fontSize:22,fontWeight:600,color:st.color}}>{st.val}</div>
              <div style={{fontSize:11,color:'#6B7280',marginTop:2}}>{st.label}</div>
            </div>
          ))}
        </div>
        <div style={{display:'flex',gap:4,marginBottom:16,background:'#F3F4F6',borderRadius:10,padding:4,width:'fit-content'}}>
          {[{key:'pending',label:'À valider ('+pending.length+')'},{key:'done',label:'Traités ('+done.length+')'}].map(t=>(
            <button key={t.key} onClick={()=>setTab(t.key)} style={{padding:'7px 18px',borderRadius:8,border:'none',cursor:'pointer',fontFamily:"'Source Sans 3',sans-serif",fontSize:13,fontWeight:500,background:tab===t.key?'#fff':'transparent',color:tab===t.key?'#111':'#6B7280',boxShadow:tab===t.key?'0 1px 3px rgba(0,0,0,.1)':'none'}}>{t.label}</button>
          ))}
        </div>
        <div style={{display:'flex',gap:8,marginBottom:16,flexWrap:'wrap',alignItems:'center'}}>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher…"
            style={{flex:1,minWidth:180,padding:'8px 12px',borderRadius:10,border:'1px solid #E5E7EB',fontSize:13,fontFamily:"'Source Sans 3',sans-serif",outline:'none'}}/>
          <div style={{display:'flex',gap:4}}>
            {[['tous','Tout'],['faible','Pas urgent'],['normale','À traiter'],['urgente','Urgent']].map(([k,l])=>(
              <button key={k} onClick={()=>setFUrgence(k)} style={pill(fUrgence===k)}>{l}</button>
            ))}
          </div>
          <div style={{display:'flex',gap:4}}>
            {[['tous','Tout'],['1j','Auj.'],['7j','7j'],['30j','30j']].map(([k,l])=>(
              <button key={k} onClick={()=>setFDate(k)} style={pill(fDate===k)}>{l}</button>
            ))}
          </div>
          {(search||fUrgence!=='tous'||fDate!=='tous')&&(
            <button onClick={()=>{setSearch('');setFUrgence('tous');setFDate('tous')}} style={{padding:'6px 12px',borderRadius:8,border:'1px solid #FECACA',background:'#FEF2F2',color:'#DC2626',fontSize:12,cursor:'pointer',fontFamily:"'Source Sans 3',sans-serif"}}>Réinitialiser</button>
          )}
        </div>
        {filtered.length>0&&<p style={{fontSize:12,color:'#9CA3AF',marginBottom:10}}>{filtered.length} résultat{filtered.length>1?'s':''}</p>}
        {loading?<div style={{textAlign:'center',padding:60}}><Spinner/></div>
        :filtered.length===0?(
          <div style={{textAlign:'center',padding:'80px 20px',color:'#9CA3AF'}}>
            <div style={{fontSize:44,marginBottom:14}}>📭</div>
            <p>{search||fUrgence!=='tous'||fDate!=='tous'?'Aucun résultat':tab==='pending'?'Aucun courrier en attente':'Aucun courrier traité'}</p>
          </div>
        ):(
          <div style={{display:'flex',flexDirection:'column',gap:8}}>
            {filtered.map(sub=>(
              <div key={sub.id} onClick={()=>open(sub)}
                style={{background:'#fff',border:`1px solid ${sub.urgent?'#FECACA':'#E5E7EB'}`,borderRadius:12,padding:'14px 18px',cursor:'pointer',display:'flex',gap:14,alignItems:'center'}}
                onMouseEnter={e=>e.currentTarget.style.borderColor=sub.urgent?'#DC2626':'#374151'}
                onMouseLeave={e=>e.currentTarget.style.borderColor=sub.urgent?'#FECACA':'#E5E7EB'}>
                {sub.image_url
                  ?<img src={sub.image_url} alt="" style={{width:52,height:52,borderRadius:8,objectFit:'cover',flexShrink:0}}/>
                  :<div style={{width:52,height:52,borderRadius:8,background:'#F0F7EA',display:'flex',alignItems:'center',justifyContent:'center',fontSize:22,flexShrink:0}}>✍️</div>
                }
                <div style={{flex:1,minWidth:0}}>
                  <div style={{display:'flex',gap:8,alignItems:'center',marginBottom:4}}>
                    {sub.urgent&&<span style={{fontSize:11,background:'#FEF2F2',color:'#DC2626',padding:'2px 8px',borderRadius:20,fontWeight:700}}>🚨 URGENT</span>}
                    <span style={{fontWeight:600,fontSize:14,color:'#111'}}>{sub.expediteur}</span>
                    <Badge urgence={sub.urgence}/>
                    {sub.status==='validated'&&<span style={{fontSize:11,color:'#16a34a',fontWeight:700}}>✓ Validé</span>}
                    {sub.status==='rejected'&&<span style={{fontSize:11,color:'#dc2626',fontWeight:700}}>✕ Refusé</span>}
                  </div>
                  <p style={{fontSize:13,color:'#6B7280',overflow:'hidden',whiteSpace:'nowrap',textOverflow:'ellipsis',marginBottom:2}}>{sub.texte_libre||sub.explication}</p>
                  <p style={{fontSize:12,color:'#9CA3AF'}}>{sub.client_name} · {new Date(sub.created_at).toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {sel&&(
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.45)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:100,padding:20}}
          onClick={e=>{if(e.target===e.currentTarget)close()}}>
          <div style={{background:'#fff',borderRadius:16,width:'100%',maxWidth:680,maxHeight:'92vh',overflow:'auto'}}>
            <div style={{padding:'16px 22px',borderBottom:'1px solid #E5E7EB',display:'flex',justifyContent:'space-between',alignItems:'center',position:'sticky',top:0,background:'#fff',zIndex:1}}>
              <div style={{display:'flex',gap:10,alignItems:'center'}}>
                {sel.urgent&&<span style={{fontSize:12,background:'#FEF2F2',color:'#DC2626',padding:'3px 10px',borderRadius:20,fontWeight:700}}>🚨 URGENT</span>}
                <span style={{fontWeight:600,fontSize:16,color:'#111'}}>{sel.expediteur}</span>
                <Badge urgence={sel.urgence}/>
              </div>
              <button onClick={close} style={{background:'none',border:'none',fontSize:20,cursor:'pointer',color:'#6B7280'}}>✕</button>
            </div>
            <div style={{padding:'20px 22px',display:'flex',flexDirection:'column',gap:16}}>
              {sel.image_url&&<img src={sel.image_url} alt="" style={{width:'100%',borderRadius:10,maxHeight:200,objectFit:'cover'}}/>}
              {sel.texte_libre&&(
                <div style={{background:'#F8F9FB',borderRadius:10,padding:'12px 14px'}}>
                  <p style={{fontSize:11,fontWeight:700,textTransform:'uppercase',letterSpacing:'.07em',color:'#6B7280',marginBottom:6}}>Message du client</p>
                  <p style={{fontSize:14,color:'#111',lineHeight:1.7,fontStyle:'italic'}}>"{sel.texte_libre}"</p>
                </div>
              )}
              <div style={{background:'#F8F9FB',borderRadius:10,padding:'10px 14px'}}>
                <p style={{fontSize:14,fontWeight:600,color:'#111',margin:'0 0 2px'}}>{sel.client_name}</p>
                <p style={{fontSize:12,color:'#6B7280',margin:0}}>{sel.client_email||'Pas d\'email'}</p>
              </div>
              <div style={s.block('#F0F7EA','#D1EAB8')}>
                <span style={s.bLabel('#3D6B2C')}>Résumé de la demande</span>
                <p style={{fontSize:14,color:'#111',lineHeight:1.7}}>{sel.explication}</p>
              </div>
              <div>
                <span style={{...s.bLabel('#1E4DB7'),display:'block',marginBottom:8}}>Réponse — modifiez si nécessaire</span>
                <textarea value={rep} onChange={e=>setRep(e.target.value)} rows={12}
                  style={{width:'100%',padding:'12px 14px',borderRadius:10,border:'1.5px solid #E5E7EB',fontSize:13,lineHeight:1.8,fontFamily:'monospace',color:'#111',resize:'vertical',background:'#FAFAFA',outline:'none'}}/>
              </div>
              <div>
                <span style={{...s.bLabel('#6B7280'),display:'block',marginBottom:8}}>Note interne (non visible par le client)</span>
                <textarea value={note} onChange={e=>setNote(e.target.value)} rows={3} placeholder="Vos notes privées sur ce client ou cette demande…"
                  style={{width:'100%',padding:'12px 14px',borderRadius:10,border:'1.5px solid #E5E7EB',fontSize:13,lineHeight:1.6,fontFamily:"'Source Sans 3',sans-serif",color:'#111',resize:'vertical',background:'#FFFBEB',outline:'none'}}/>
              </div>
              {sel.status==='pending'?(
                <div style={{display:'flex',gap:10}}>
                  <button onClick={validate} disabled={saving}
                    style={{flex:1,padding:14,background:saving?'#9CA3AF':'#16a34a',color:'white',border:'none',borderRadius:10,fontSize:16,fontWeight:600,cursor:saving?'not-allowed':'pointer',fontFamily:"'Source Sans 3',sans-serif"}}>
                    {saving?'Sauvegarde…':sel.client_email?'Valider + notifier ✓':'Valider ✓'}
                  </button>
                  <button onClick={reject} style={{padding:'14px 18px',background:'#FEF2F2',color:'#DC2626',border:'1px solid #FECACA',borderRadius:10,fontSize:14,cursor:'pointer',fontFamily:"'Source Sans 3',sans-serif"}}>Refuser</button>
                </div>
              ):(
                <div style={{textAlign:'center',padding:12,borderRadius:10,background:sel.status==='validated'?'#F0FDF4':'#FEF2F2'}}>
                  <span style={{fontWeight:600,color:sel.status==='validated'?'#16a34a':'#DC2626'}}>{sel.status==='validated'?'✓ Validé':'✕ Refusé'}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── LOGIN ADMIN ──────────────────────────────────────────────────────────────

function AdminLogin({ onSuccess, onCancel }) {
  const [pwd,setPwd]=useState('');const [err,setErr]=useState(false)
  const go=()=>{if(pwd===ADMIN_PASSWORD)onSuccess();else{setErr(true);setPwd('')}}
  return(
    <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.5)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:999,padding:20}}>
      <div style={{background:'#fff',borderRadius:16,padding:'32px 28px',width:'100%',maxWidth:360,textAlign:'center',fontFamily:"'Source Sans 3',sans-serif"}}>
        <div style={{fontSize:36,marginBottom:14}}>🔒</div>
        <h2 style={{fontSize:18,fontWeight:600,color:'#111',marginBottom:6}}>Accès réservé</h2>
        <p style={{fontSize:14,color:'#6B7280',marginBottom:20}}>Entrez votre mot de passe</p>
        <input autoFocus type="password" placeholder="Mot de passe" value={pwd}
          onChange={e=>{setPwd(e.target.value);setErr(false)}} onKeyDown={e=>e.key==='Enter'&&go()}
          style={{width:'100%',padding:'12px 14px',borderRadius:10,marginBottom:8,border:'1.5px solid '+(err?'#DC2626':'#E5E7EB'),fontSize:15,outline:'none',textAlign:'center',letterSpacing:'.1em',background:err?'#FEF2F2':'#fff',fontFamily:"'Source Sans 3',sans-serif"}}/>
        {err&&<p style={{fontSize:13,color:'#DC2626',marginBottom:8}}>Mot de passe incorrect</p>}
        <div style={{display:'flex',gap:8,marginTop:8}}>
          <button onClick={onCancel} style={{flex:1,padding:11,background:'#F3F4F6',color:'#6B7280',border:'none',borderRadius:10,fontSize:14,cursor:'pointer',fontFamily:"'Source Sans 3',sans-serif"}}>Annuler</button>
          <button onClick={go} style={{flex:2,padding:11,background:'#111',color:'white',border:'none',borderRadius:10,fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:"'Source Sans 3',sans-serif"}}>Accéder →</button>
        </div>
      </div>
    </div>
  )
}

// ─── STYLES ───────────────────────────────────────────────────────────────────

const s = {
  page:       {maxWidth:440,margin:'0 auto',padding:'28px 20px',minHeight:'100vh',fontFamily:"'Source Sans 3',sans-serif"},
  tagline:    {fontSize:16,color:'#6B7B5E',lineHeight:1.6,marginTop:8},
  card:       {background:'#fff',borderRadius:20,padding:'24px 22px',border:'1.5px solid #DDE9D4',boxShadow:'0 4px 24px rgba(0,0,0,.05)'},
  label:      {display:'block',fontSize:13,fontWeight:500,color:'#374151',marginBottom:6},
  input:      {width:'100%',padding:'10px 12px',borderRadius:10,border:'1.5px solid #E5E7EB',fontSize:14,fontFamily:"'Source Sans 3',sans-serif",color:'#111',outline:'none',background:'#fff',display:'block'},
  uploadZone: {border:'2.5px dashed',borderRadius:16,padding:'36px 24px',textAlign:'center',cursor:'pointer',transition:'all .2s'},
  primaryBtn: {width:'100%',padding:17,fontSize:18,fontWeight:600,background:'linear-gradient(135deg,#3D6B2C,#5A9A40)',color:'white',border:'none',borderRadius:12,cursor:'pointer',fontFamily:"'Source Sans 3',sans-serif",boxShadow:'0 4px 14px rgba(61,107,44,.3)'},
  ghostBtn:   {width:'100%',padding:12,fontSize:14,color:'#6B7B5E',background:'transparent',border:'1px solid #D1E8C5',borderRadius:10,cursor:'pointer',fontFamily:"'Source Sans 3',sans-serif"},
  outlineBtn: {padding:'11px 18px',background:'#EEF4FF',color:'#1E4DB7',border:'1px solid #C7D7FD',borderRadius:10,fontSize:14,fontWeight:500,cursor:'pointer',fontFamily:"'Source Sans 3',sans-serif"},
  logoutBtn:  {padding:'7px 14px',fontSize:13,color:'#6B7280',background:'transparent',border:'1px solid #E5E7EB',borderRadius:20,cursor:'pointer',fontFamily:"'Source Sans 3',sans-serif"},
  block:      (bg,bd)=>({background:bg,border:'1px solid '+bd,borderRadius:12,padding:'14px 16px'}),
  bLabel:     (c)=>({fontSize:11,fontWeight:700,textTransform:'uppercase',letterSpacing:'.07em',color:c,marginBottom:8,display:'block'}),
  errorBox:   {background:'#FEF2F2',border:'1px solid #FECACA',borderRadius:10,padding:'12px 14px',fontSize:14,color:'#DC2626'},
  footer:     {textAlign:'center',fontSize:12,color:'#9aaa8c',marginTop:16}
}

// ─── APP ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [screen,setScreen]             = useState('landing')
  const [authMode,setAuthMode]         = useState('login')
  const [user,setUser]                 = useState(null)
  const [profile,setProfile]           = useState(null)
  const [loadingAuth,setLoadingAuth]   = useState(true)
  const [view,setView]                 = useState('client')
  const [adminUnlocked,setAdminUnlocked] = useState(false)
  const [showAdminLogin,setShowAdminLogin] = useState(false)

  useEffect(()=>{
    supabase.auth.getSession().then(({data:{session}})=>{
      if(session?.user){setUser(session.user);fetchProfile(session.user.id);setScreen('app')}
      else setLoadingAuth(false)
    })
    const{data:{subscription}}=supabase.auth.onAuthStateChange((_e,session)=>{
      if(session?.user){setUser(session.user);fetchProfile(session.user.id);setScreen('app')}
      else{setUser(null);setProfile(null);setLoadingAuth(false);setScreen('landing')}
    })
    return()=>subscription.unsubscribe()
  },[])

  const fetchProfile=async(id)=>{
    const{data}=await supabase.from('profiles').select('*').eq('id',id).single()
    setProfile(data||null);setLoadingAuth(false)
  }

  const handleAuth=(u)=>{setUser(u);setScreen('app')}
  const handleLogout=async()=>{
    await supabase.auth.signOut()
    setUser(null);setProfile(null);setScreen('landing');setAdminUnlocked(false);setView('client')
  }

  if(loadingAuth)return(
    <div style={{minHeight:'100vh',display:'flex',alignItems:'center',justifyContent:'center',background:'#FAF8F3'}}>
      <Spinner size={52}/>
    </div>
  )

  return(
    <div style={{minHeight:'100vh'}}>
      <style>{`
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(8px)}}
        button{cursor:pointer;transition:opacity .15s,transform .1s}
        button:hover{opacity:.92}button:active{transform:scale(0.97)}
        textarea,input{outline:none}
        input:focus{border-color:#3D6B2C!important}
        textarea:focus{border-color:#3D6B2C!important}
      `}</style>

      {showAdminLogin&&<AdminLogin onSuccess={()=>{setAdminUnlocked(true);setShowAdminLogin(false);setView('admin')}} onCancel={()=>setShowAdminLogin(false)}/>}

      {screen==='landing'&&<LandingPage onLogin={()=>{setAuthMode('login');setScreen('auth')}} onSignup={()=>{setAuthMode('signup');setScreen('auth')}}/>}
      {screen==='auth'&&<AuthScreen defaultMode={authMode} onAuth={handleAuth} onBack={()=>setScreen('landing')}/>}
      {screen==='profile'&&profile&&<ProfilePage user={user} profile={profile} onSave={p=>{setProfile(p);setScreen('app')}} onBack={()=>setScreen('app')}/>}

      {screen==='app'&&(
        <div style={{background:view==='admin'?'#F8F9FB':'#FAF8F3',minHeight:'100vh'}}>
          {user&&(
            <div style={{position:'fixed',bottom:20,right:20,zIndex:998,display:'flex',gap:8}}>
              {view==='admin'?(
                <>
                  <button onClick={handleLogout} style={{padding:'9px 14px',borderRadius:22,border:'1.5px solid #E5E7EB',background:'#fff',color:'#DC2626',fontSize:12,fontWeight:500,fontFamily:"'Source Sans 3',sans-serif",boxShadow:'0 2px 10px rgba(0,0,0,.10)'}}>Déconnexion admin</button>
                  <button onClick={()=>setView('client')} style={{padding:'9px 18px',borderRadius:22,border:'1.5px solid #E5E7EB',background:'#fff',color:'#6B7280',fontSize:13,fontFamily:"'Source Sans 3',sans-serif",boxShadow:'0 2px 10px rgba(0,0,0,.10)'}}>← Vue client</button>
                </>
              ):(
                <button onClick={()=>adminUnlocked?setView('admin'):setShowAdminLogin(true)}
                  style={{padding:'9px 18px',borderRadius:22,border:'1.5px solid #E5E7EB',background:'#fff',color:'#6B7280',fontSize:13,fontFamily:"'Source Sans 3',sans-serif",boxShadow:'0 2px 10px rgba(0,0,0,.10)'}}>
                  🔒 Dashboard
                </button>
              )}
            </div>
          )}
          {!user&&<AuthScreen defaultMode="login" onAuth={handleAuth} onBack={()=>setScreen('landing')}/>}
          {user&&!profile&&<Onboarding user={user} onDone={()=>fetchProfile(user.id)}/>}
          {user&&profile&&view==='client'&&<ClientView user={user} profile={profile} onLogout={handleLogout} onEditProfile={()=>setScreen('profile')}/>}
          {user&&profile&&view==='admin'&&<AdminView/>}
        </div>
      )}
    </div>
  )
}
