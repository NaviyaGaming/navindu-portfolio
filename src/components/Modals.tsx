import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, CheckCircle2, ArrowUpRight, Send } from 'lucide-react';
import { ProjectItem } from './ProjectsSection';

interface ContactModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ContactModal({ isOpen, onClose }: ContactModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [service, setService] = useState('3D Modeling');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      setError('Please complete your name, email, and project brief.');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    setError('');
    setSubmitted(true);
  };

  const resetAndClose = () => {
    setSubmitted(false);
    setError('');
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          onClick={resetAndClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="contact-modal-title"
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.25 }}
            className="relative w-full max-w-lg rounded-[36px] border-2 border-[#D7E2EA]/40 bg-[#0C0C0C] p-6 sm:p-8 text-[#D7E2EA] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-6">
              <h2
                id="contact-modal-title"
                className="hero-heading font-black uppercase text-2xl sm:text-3xl tracking-tight"
              >
                Start a Project
              </h2>
              <button
                type="button"
                onClick={resetAndClose}
                aria-label="Close Contact Modal"
                className="p-2 rounded-full border border-[#D7E2EA]/30 text-[#D7E2EA] hover:bg-[#D7E2EA]/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {submitted ? (
              <div className="py-8 flex flex-col items-center text-center gap-4">
                <CheckCircle2 className="w-12 h-12 text-[#BBCCD7]" />
                <h3 className="text-xl font-semibold uppercase tracking-wide">
                  Inquiry Received
                </h3>
                <p className="text-sm text-[#D7E2EA]/75 max-w-sm leading-relaxed">
                  Thanks, {name}! Navindu will review your {service} brief and reply to{' '}
                  <span className="text-white font-medium">{email}</span> within 24 hours.
                </p>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="mt-4 rounded-full border-2 border-[#D7E2EA] px-8 py-2.5 text-sm font-medium uppercase tracking-widest hover:bg-[#D7E2EA]/10 transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
                {error && (
                  <p
                    role="alert"
                    className="text-xs text-rose-400 bg-rose-950/40 border border-rose-500/30 rounded-xl px-3.5 py-2.5"
                  >
                    {error}
                  </p>
                )}

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="contact-name"
                    className="text-xs uppercase tracking-widest text-[#D7E2EA]/70"
                  >
                    Your Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full rounded-2xl border border-[#D7E2EA]/25 bg-[#14161B] px-4 py-3 text-sm text-white placeholder-[#D7E2EA]/35 focus:border-[#D7E2EA] focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="contact-email"
                    className="text-xs uppercase tracking-widest text-[#D7E2EA]/70"
                  >
                    Email Address
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@studio.com"
                    className="w-full rounded-2xl border border-[#D7E2EA]/25 bg-[#14161B] px-4 py-3 text-sm text-white placeholder-[#D7E2EA]/35 focus:border-[#D7E2EA] focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="contact-service"
                    className="text-xs uppercase tracking-widest text-[#D7E2EA]/70"
                  >
                    Service Needed
                  </label>
                  <select
                    id="contact-service"
                    value={service}
                    onChange={(e) => setService(e.target.value)}
                    className="w-full rounded-2xl border border-[#D7E2EA]/25 bg-[#14161B] px-4 py-3 text-sm text-white focus:border-[#D7E2EA] focus:outline-none"
                  >
                    <option value="3D Modeling">01 · 3D Modeling</option>
                    <option value="Rendering">02 · Rendering</option>
                    <option value="Motion Design">03 · Motion Design</option>
                    <option value="Branding">04 · Branding</option>
                    <option value="Web Design">05 · Web Design</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="contact-message"
                    className="text-xs uppercase tracking-widest text-[#D7E2EA]/70"
                  >
                    Project Brief
                  </label>
                  <textarea
                    id="contact-message"
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell Navindu about your timeline, goals, and 3D vision..."
                    className="w-full rounded-2xl border border-[#D7E2EA]/25 bg-[#14161B] px-4 py-3 text-sm text-white placeholder-[#D7E2EA]/35 focus:border-[#D7E2EA] focus:outline-none resize-none"
                  />
                </div>

                <button
                  type="submit"
                  className="mt-2 inline-flex items-center justify-center gap-2 rounded-full text-white font-medium uppercase tracking-widest px-8 py-3.5 text-sm cursor-pointer transition-transform active:scale-95"
                  style={{
                    background:
                      'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
                    boxShadow:
                      '0px 4px 4px rgba(181, 1, 167, 0.25), 4px 4px 12px #7721B1 inset',
                    outline: '2px solid #FFFFFF',
                    outlineOffset: '-3px',
                  }}
                >
                  <Send className="w-4 h-4" />
                  Send Brief
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface ProjectModalProps {
  project: ProjectItem | null;
  onClose: () => void;
  onInquire: () => void;
}

export function ProjectModal({
  project,
  onClose,
  onInquire,
}: ProjectModalProps) {
  return (
    <AnimatePresence>
      {project && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-modal-title"
            initial={{ opacity: 0, scale: 0.95, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 24 }}
            transition={{ duration: 0.25 }}
            className="relative w-full max-w-4xl rounded-[40px] border-2 border-[#D7E2EA] bg-[#0C0C0C] p-6 sm:p-8 text-[#D7E2EA] shadow-2xl my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-6">
              <div>
                <div className="text-xs uppercase tracking-widest text-[#D7E2EA]/60">
                  {project.number} · {project.category} Showcase
                </div>
                <h2
                  id="project-modal-title"
                  className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-[#D7E2EA] mt-1"
                >
                  {project.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Project Preview"
                className="p-2.5 rounded-full border border-[#D7E2EA]/30 text-[#D7E2EA] hover:bg-[#D7E2EA]/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm sm:text-base font-light text-[#D7E2EA]/80 leading-relaxed mb-6">
              {project.summary}
            </p>

            <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-wider text-[#D7E2EA]/70 mb-6">
              {project.deliverables.map((d, i) => (
                <React.Fragment key={d}>
                  <span>{d}</span>
                  {i < project.deliverables.length - 1 && (
                    <span aria-hidden="true">·</span>
                  )}
                </React.Fragment>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
              <img
                src={project.col1Img1}
                alt={`${project.name} detail 1`}
                referrerPolicy="no-referrer"
                className="w-full h-48 object-cover rounded-[28px] bg-[#16181D]"
              />
              <img
                src={project.col1Img2}
                alt={`${project.name} detail 2`}
                referrerPolicy="no-referrer"
                className="w-full h-48 object-cover rounded-[28px] bg-[#16181D]"
              />
              <img
                src={project.col2Img}
                alt={`${project.name} detail 3`}
                referrerPolicy="no-referrer"
                className="w-full h-48 object-cover rounded-[28px] bg-[#16181D]"
              />
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onInquire();
                }}
                className="inline-flex items-center gap-2 rounded-full border-2 border-[#D7E2EA] px-6 py-2.5 text-xs sm:text-sm font-medium uppercase tracking-widest hover:bg-[#D7E2EA]/10 transition-colors cursor-pointer"
              >
                Request Similar Project
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
