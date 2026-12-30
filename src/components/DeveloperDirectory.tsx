import { useState } from 'react';
import { ChevronDown, ExternalLink, Mail } from 'lucide-react';
import type { DeveloperProfile } from '../types';

interface DeveloperDirectoryProps {
  developers: DeveloperProfile[];
  heading?: string;
  subheading?: string;
  showProjects?: boolean;
}

export function DeveloperDirectory({
  developers,
  heading,
  subheading,
  showProjects = true,
}: DeveloperDirectoryProps) {
  const [sectionOpen, setSectionOpen] = useState(false);
  const [openIds, setOpenIds] = useState<string[]>(() =>
    developers.map((d) => d.id),
  );

  if (developers.length === 0) return null;

  const isScrollable = developers.length >= 3;
  const allOpen = developers.length > 0 && developers.every((d) => openIds.includes(d.id));

  const toggleSection = () => {
    setSectionOpen((prev) => {
      const next = !prev;
      if (next) {
        setOpenIds(developers.map((d) => d.id));
      }
      return next;
    });
  };

  const toggle = (id: string) => {
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAll = () => {
    setOpenIds(allOpen ? [] : developers.map((d) => d.id));
  };

  const sectionLabel =
    heading || (developers.length > 1 ? 'Meet the Developers' : 'Meet the Developer');

  return (
    <div
      className={`rounded-2xl glass-surface border transition-colors overflow-hidden ${
        sectionOpen
          ? 'border-[#0D9488]/50 dark:border-teal-500/50'
          : 'border-slate-200/80 dark:border-slate-800/80 hover:border-[#0D9488]/40 dark:hover:border-teal-500/40'
      }`}
    >
      {/* Entire Section Toggle Bar */}
      <button
        type="button"
        aria-expanded={sectionOpen}
        onClick={toggleSection}
        className="no-3d-lift w-full px-5 py-4 sm:px-6 sm:py-5 flex items-center justify-between gap-4 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
      >
        <div className="min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
            <span>{sectionLabel}</span>
            {developers.length > 1 && (
              <span className="text-sm font-mono font-medium text-slate-500 dark:text-slate-400">
                ({developers.length})
              </span>
            )}
          </h2>
          {subheading && (
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
              {subheading}
            </p>
          )}
        </div>

        <span
          className={`p-2 rounded-xl border shrink-0 transition-transform duration-300 ${
            sectionOpen
              ? 'rotate-180 bg-teal-50 dark:bg-teal-950/60 border-teal-300 dark:border-teal-700 text-[#0B3B8C] dark:text-teal-300'
              : 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
          aria-hidden="true"
        >
          <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5" />
        </span>
      </button>

      {/* Smoothly Collapsible Body */}
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          sectionOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className="px-4 sm:px-6 pb-5 sm:pb-6 pt-3 border-t border-slate-200/70 dark:border-slate-800/70 space-y-4">
            {developers.length > 1 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={toggleAll}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/70 cursor-pointer"
                >
                  {allOpen ? 'Collapse All' : 'Expand All'}
                </button>
              </div>
            )}

            <div
              className={`space-y-3 ${
                isScrollable ? 'max-h-[480px] overflow-y-auto pr-1.5 rounded-2xl' : ''
              }`}
            >
              {developers.map((dev) => {
                const isOpen = openIds.includes(dev.id);
                return (
                  <div
                    key={dev.id}
                    className={`rounded-2xl bg-slate-50/70 dark:bg-[#0B1120]/70 overflow-hidden border transition-colors ${
                      isOpen
                        ? 'border-[#0D9488]/50 dark:border-teal-500/50'
                        : 'border-slate-200/80 dark:border-slate-800/80'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggle(dev.id)}
                      className="no-3d-lift w-full p-4 sm:p-5 flex items-center justify-between gap-4 text-left hover:bg-slate-100/80 dark:hover:bg-slate-800/45 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        {dev.photoUrl ? (
                          <img
                            src={dev.photoUrl}
                            alt={dev.fullName}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover shrink-0 border border-slate-300/60 dark:border-slate-700/60"
                          />
                        ) : (
                          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-slate-200/80 dark:bg-slate-800/80 flex items-center justify-center shrink-0 font-display text-xl font-bold text-accent">
                            {dev.fullName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                            {dev.fullName}
                          </h3>
                          {dev.designation && (
                            <p className="text-xs sm:text-sm text-accent truncate">
                              {dev.designation}
                            </p>
                          )}
                          {!isOpen && dev.shortIntro && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5 max-w-xl">
                              {dev.shortIntro}
                            </p>
                          )}
                        </div>
                      </div>

                      <span
                        className={`p-2 rounded-xl border shrink-0 transition-transform duration-200 ${
                          isOpen
                            ? 'rotate-180 bg-teal-50 dark:bg-teal-950/60 border-teal-300 dark:border-teal-700 text-[#0B3B8C] dark:text-teal-300'
                            : 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                        aria-hidden="true"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </span>
                    </button>

                    {isOpen && (
                      <div className="px-4 sm:px-6 pb-5 pt-2 border-t border-slate-200/70 dark:border-slate-800/70 space-y-4">
                        <div className="flex flex-col sm:flex-row gap-5 items-start pt-2">
                          {dev.photoUrl && (
                            <img
                              src={dev.photoUrl}
                              alt={dev.fullName}
                              referrerPolicy="no-referrer"
                              className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover shrink-0 border border-slate-300/60 dark:border-slate-700/60"
                            />
                          )}
                          <div className="space-y-3 flex-1 min-w-0">
                            {dev.shortIntro && (
                              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                                {dev.shortIntro}
                              </p>
                            )}
                            {dev.biography && (
                              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-line">
                                {dev.biography}
                              </p>
                            )}
                            {dev.skills.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {dev.skills.map((skill, idx) => (
                                  <span
                                    key={skill + idx}
                                    className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-200/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300"
                                  >
                                    {skill}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {showProjects && dev.projects.length > 0 && (
                          <div className="pt-3 border-t border-slate-200/60 dark:border-slate-800/60 space-y-1.5">
                            <p className="text-xs font-semibold text-slate-500">Featured Projects</p>
                            {dev.projects.map((p, i) => (
                              <div
                                key={p.title + i}
                                className="text-xs text-slate-700 dark:text-slate-300"
                              >
                                <span className="font-semibold">{p.title}</span>
                                {p.description ? ` — ${p.description}` : ''}
                                {p.url && (
                                  <a
                                    href={p.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="ml-2 text-accent inline-flex items-center gap-0.5 hover:underline"
                                  >
                                    Link <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {(dev.githubUrl || dev.linkedinUrl || dev.portfolioUrl || dev.email) && (
                          <div className="flex flex-wrap gap-4 pt-2 text-xs font-medium">
                            {dev.githubUrl && (
                              <a
                                href={dev.githubUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-accent hover:underline"
                              >
                                GitHub <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            {dev.linkedinUrl && (
                              <a
                                href={dev.linkedinUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-accent hover:underline"
                              >
                                LinkedIn <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            {dev.portfolioUrl && (
                              <a
                                href={dev.portfolioUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-accent hover:underline"
                              >
                                Portfolio <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            {dev.email && (
                              <a
                                href={`mailto:${dev.email}`}
                                className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:underline"
                              >
                                <Mail className="w-3 h-3" /> {dev.email}
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
