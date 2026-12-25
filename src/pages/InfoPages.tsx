import { useState, type FormEvent } from 'react';
import { ExternalLink } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useRouter } from '../lib/router';
import { useSiteConfig } from '../lib/siteConfig';

export function AboutPage() {
  const { navigate } = useRouter();
  const { config } = useSiteConfig();
  const about = config.about;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
      <div className="space-y-4">
        <p className="text-sm font-medium text-accent">About {config.settings.siteName}</p>
        <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">
          {about.heading}
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
          {about.description}
        </p>
      </div>

      {about.images.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {about.images.map((img, i) => (
            <div key={img + i} className="aspect-[16/10] rounded-2xl overflow-hidden border border-slate-700/50">
              <img src={img} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {about.mission && (
          <div className="rounded-2xl glass-surface p-6 space-y-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Our Mission</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{about.mission}</p>
          </div>
        )}
        {about.vision && (
          <div className="rounded-2xl glass-surface p-6 space-y-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Our Vision</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{about.vision}</p>
          </div>
        )}
        {about.story && (
          <div className="rounded-2xl glass-surface p-6 space-y-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Our Story</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{about.story}</p>
          </div>
        )}
        {about.whyResellit && (
          <div className="rounded-2xl glass-surface p-6 space-y-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Why {config.settings.siteName}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{about.whyResellit}</p>
          </div>
        )}
      </div>

      {about.benefits.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {about.benefits.map((item, idx) => (
            <div key={item.title + idx} className="rounded-2xl glass-surface p-5 space-y-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {item.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.body}</p>
            </div>
          ))}
        </div>
      )}

      {about.teamMembers.length > 0 && (
        <div className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Team</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {about.teamMembers.map((m, idx) => (
              <div key={m.name + idx} className="rounded-2xl glass-surface p-5 space-y-3">
                {m.photoUrl && (
                  <img
                    src={m.photoUrl}
                    alt={m.name}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-xl object-cover"
                  />
                )}
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {m.name}
                  </h3>
                  <p className="text-xs text-accent">{m.role}</p>
                </div>
                {m.bio && <p className="text-xs text-slate-600 dark:text-slate-400">{m.bio}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {config.developers.length > 0 && (
        <div className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-5">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            About the Developer
          </h2>
          {config.developers.map((dev) => (
            <div key={dev.id} className="rounded-2xl glass-surface p-6 flex flex-col sm:flex-row gap-6">
              {dev.photoUrl ? (
                <img
                  src={dev.photoUrl}
                  alt={dev.fullName}
                  referrerPolicy="no-referrer"
                  className="w-28 h-28 rounded-2xl object-cover shrink-0"
                />
              ) : (
                <div className="w-28 h-28 rounded-2xl bg-slate-800 flex items-center justify-center shrink-0 font-display text-3xl font-bold text-accent">
                  {dev.fullName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="space-y-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    {dev.fullName}
                  </h3>
                  {dev.designation && <p className="text-xs text-accent">{dev.designation}</p>}
                </div>
                {dev.shortIntro && (
                  <p className="text-sm text-slate-700 dark:text-slate-300">{dev.shortIntro}</p>
                )}
                {dev.biography && (
                  <p className="text-sm text-slate-600 dark:text-slate-400 whitespace-pre-line">
                    {dev.biography}
                  </p>
                )}
                {dev.projects.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <p className="text-xs font-semibold text-slate-500">Projects</p>
                    {dev.projects.map((p, i) => (
                      <div key={p.title + i} className="text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-semibold">{p.title}</span>
                        {p.description ? ` — ${p.description}` : ''}
                        {p.url && (
                          <a href={p.url} target="_blank" rel="noreferrer" className="ml-2 text-accent inline-flex items-center gap-0.5 hover:underline">
                            Link <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => navigate('/explore')}
        className="px-6 py-3 rounded-xl bg-accent text-sm font-semibold cursor-pointer"
      >
        Explore Marketplace
      </button>
    </div>
  );
}

export function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/contact', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setSent(true);
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14 space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Contact Support
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
          Questions about campus verification, safety, or a listing? Send us a note.
        </p>
      </div>
      {sent && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          Thanks for reaching out! Your message has been saved for the support team.
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="rounded-2xl glass-surface p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input
            required
            type="text"
            placeholder="Your name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="rounded-xl bg-white dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-white"
          />
          <input
            required
            type="email"
            placeholder="Your email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            className="rounded-xl bg-white dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-white"
          />
        </div>
        <input
          required
          type="text"
          placeholder="Subject"
          value={form.subject}
          onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
          className="w-full rounded-xl bg-white dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-white"
        />
        <textarea
          required
          rows={5}
          placeholder="How can we help?"
          value={form.message}
          onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
          className="w-full rounded-xl bg-white dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm text-slate-900 dark:text-white"
        />
        <button
          type="submit"
          className="px-6 py-2.5 rounded-xl bg-accent text-sm font-semibold cursor-pointer"
        >
          Send Message
        </button>
      </form>
    </div>
  );
}

export function HelpPage() {
  const { config } = useSiteConfig();
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Help Center
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
          Answers to common questions about buying, selling, and safety on {config.settings.siteName}.
        </p>
      </div>
      <div className="space-y-4">
        {config.faqs.length === 0 ? (
          <div className="rounded-2xl glass-surface p-8 text-center text-sm text-slate-500">
            No FAQs published yet.
          </div>
        ) : (
          config.faqs.map((faq) => (
            <div key={faq.id} className="rounded-2xl glass-surface p-5 space-y-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {faq.question}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {faq.answer}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function LegalPage({ type }: { type: 'privacy' | 'terms' }) {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-6">
      <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
        {type === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
      </h1>
      <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        {type === 'privacy' ? (
          <>
            <p>
              RESellit collects only the information needed to connect students on campus: your
              name, email address, college, optional phone number, listings, and messages.
            </p>
            <p>
              Passwords are stored using salted scrypt hashes. Session tokens are kept in memory
              and verified server-side on every protected request. Personal contact information is
              never shown publicly without your explicit opt-in.
            </p>
          </>
        ) : (
          <>
            <p>
              Users are responsible for accurately describing items, setting fair INR prices, and
              complying with campus policies. Prohibited, counterfeit, or hazardous items may be
              removed by moderation without notice.
            </p>
            <p>
              All exchanges occur directly between buyers and sellers. RESellit encourages safe
              in-person meetups inside well-lit, public campus locations.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export function NotFoundPage() {
  const { navigate } = useRouter();
  return (
    <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-5">
      <p className="font-mono text-sm text-accent">404</p>
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
        Page not found
      </h1>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        The link you followed may have moved or the listing has been removed.
      </p>
      <div className="flex items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 rounded-xl bg-accent text-sm font-semibold cursor-pointer"
        >
          Back Home
        </button>
        <button
          type="button"
          onClick={() => navigate('/explore')}
          className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium cursor-pointer"
        >
          Explore Listings
        </button>
      </div>
    </div>
  );
}
