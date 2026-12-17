import React, { useState, useRef, useEffect } from 'react';
import { 
  X, 
  ArrowLeft, 
  Upload, 
  Code, 
  Play, 
  Terminal, 
  Sun, 
  Footprints, 
  BatteryCharging, 
  CheckCircle2, 
  Layers, 
  Copy, 
  Check, 
  Flame,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Info,
  ExternalLink,
  SquareCheck,
  RotateCcw,
  SlidersHorizontal,
  Lock,
  Image as ImageIcon
} from 'lucide-react';
import { RequireKit } from '../auth/RequireKit';
import { Img } from './Img';
import { LabBlockCanvas } from './LabBlockCanvas';
import { labProgram } from '../blockly/labPrograms';
import { cld } from '../lib/cld';
import { useSearchParams } from 'react-router-dom';
import { HeroSky, PageWatermarks } from './SpaceArt';
import { NavSlot } from './NavSlot';

/**
 * Challenge difficulty badge colours.
 *
 * Kits use different vocabularies - Invisible Line and Anemometer say "Easy",
 * Darrieus says "Beginner". Both mean the entry level, so both must read green;
 * with a plain ternary "Beginner" fell through to the same purple as "Advanced"
 * and the three tiers were indistinguishable.
 */
const LEVEL_BADGE = {
  Easy: 'bg-emerald-100 text-emerald-800',
  Beginner: 'bg-emerald-100 text-emerald-800',
  Intermediate: 'bg-amber-100 text-amber-800',
  Advanced: 'bg-purple-100 text-purple-800',
  _default: 'bg-purple-100 text-purple-800',
};

export function ProjectStoreDetailModal({ 
  isOpen, 
  project, 
  onClose, 
  onUploadCode, 
  onOpenBlockCode, 
  onOpenSerialMonitor,
  device,
  owned = false,
  kitName,
}) {
  if (!isOpen || !project) return null;

  const [activeComponentTab, setActiveComponentTab] = useState(project.components?.[0]?.id || 'uv-sensor');
  /**
   * Which lab is open lives in the URL, not in state, so that opening one is
   * a real history entry.
   *
   * It used to be useState(null). Opening a lab changed nothing the browser
   * could see, so leaving for Block Studio and pressing Back returned to a
   * freshly mounted kit page with the lab gone - there was no entry holding
   * it to come back to.
   *
   * Opening pushes, so Back closes the lab. Closing replaces, so a closed lab
   * does not leave an entry to step through on the way out of the kit.
   */
  const [searchParams, setSearchParams] = useSearchParams();
  const activeLabId = searchParams.get('lab');
  // An unknown id resolves to null, which simply reads as "no lab open".
  const activeExperimentModal =
    (activeLabId && project.components?.find((c) => c.id === activeLabId)) || null;

  const openExperiment = (comp) => {
    const next = new URLSearchParams(searchParams);
    next.set('lab', comp.id);
    setSearchParams(next);
  };
  const closeExperiment = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('lab');
    setSearchParams(next, { replace: true });
  };
  // Python generated from the lab's live block canvas. Empty until a canvas
  // mounts and reports, which is why activeCode only prefers it when the lab
  // actually has a block program to start from.
  const [blockCode, setBlockCode] = useState('');
  // The same canvas as blockCode above, serialized rather than generated:
  // what 'Open in Full Block Studio' hands to the full IDE. The Python is no
  // use for that - Blockly can only reload a workspace from its own JSON.
  const [labWorkspace, setLabWorkspace] = useState(null);
  const [experimentTab, setExperimentTab] = useState('blocks'); // 'blocks' | 'code'
  const [motorSpeed, setMotorSpeed] = useState(75);
  const [motorDirection, setMotorDirection] = useState('FORWARD');
  const [motorDuration, setMotorDuration] = useState(2.0);
  const [uvInterval, setUvInterval] = useState(150);
  // Which code block was last copied. A boolean would light up every Copy button
  // at once on a kit that ships more than one program.
  const [copiedCode, setCopiedCode] = useState(null);
  const [checkedItems, setCheckedItems] = useState({});
  const [activeNav, setActiveNav] = useState('overview');

  const contentRef = useRef(null);
  const isProgrammaticScroll = useRef(false);
  const scrollTimeoutRef = useRef(null);

  const toggleCheck = (idx) => {
    setCheckedItems(prev => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleCopy = (codeText, key = 'main') => {
    navigator.clipboard.writeText(codeText);
    setCopiedCode(key);
    setTimeout(() => setCopiedCode((c) => (c === key ? null : c)), 2000);
  };

  const scrollToSection = (sectionId) => {
    setActiveNav(sectionId);
    isProgrammaticScroll.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isProgrammaticScroll.current = false;
    }, 850);

    const element = document.getElementById(`section-${sectionId}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Sections appear only when the kit actually has data for them, so a kit still
  // awaiting content (no FAQ yet, say) shows a shorter page rather than an empty
  // heading. Numbering is derived from this list, so hiding one never leaves a
  // gap like "4." followed by "6.".
  const navLinks = [
    { id: 'overview', label: 'Overview', has: true },
    { id: 'safety', label: 'Safety', has: !!(project.safetyWarnings?.hardware?.length || project.safetyWarnings?.electronics?.length) },
    { id: 'components', label: 'Components Lab', has: !!project.components?.length },
    { id: 'assembly', label: 'Assembly', has: !!project.assembly?.length },
    { id: 'coding', label: 'Coding', has: !!project.coding?.length },
    { id: 'code', label: 'Firmware', has: !!(project.code || project.codePrograms?.length) },
    { id: 'faq', label: 'FAQ', has: !!project.faq?.length },
    { id: 'challenges', label: 'Challenges', has: !!project.challenges?.length },
  ].filter((s) => s.has);

  const hasSection = (id) => navLinks.some((s) => s.id === id);
  // Overview sits at index 0 and is unnumbered, so the index doubles as the
  // section number for everything after it.
  const sectionNo = (id) => navLinks.findIndex((s) => s.id === id);

  // Kit-specific copy. Each falls back to something generic and correct, so a kit
  // that has not had this content written yet never shows another kit's wording.
  const kitLabel = kitName || project.name;
  const assemblyTitle = project.assemblyTitle || 'Mechanical Assembly';
  const codingTitle = project.codingTitle || 'Coding and Control';
  const codeFilename = project.codeFilename || `${String(project.id || 'main').replace(/-/g, '_')}.py`;

  // Some kits are one board running one program; others - anything with a
  // transmitter and a receiver - are two boards running two. Both shapes become
  // the same list here so the firmware section has one thing to render, and a
  // kit that never declared codePrograms keeps behaving exactly as before.
  const codePrograms = project.codePrograms?.length
    ? project.codePrograms
    : project.code
      ? [{ label: null, filename: codeFilename, code: project.code }]
      : [];

  // The buttons outside the firmware section (hero, footer) can only send one
  // program, so they send the first. With two boards to flash, the per-program
  // buttons inside the section are the ones that can say which is which.
  const primaryCode = codePrograms[0]?.code;
  const hardwareTitle = project.safetyWarnings?.hardwareTitle || 'Hardware & Mechanical Precautions';
  const electronicsTitle = project.safetyWarnings?.electronicsTitle || 'Electronics & Power Safety';
  const faqTitle = project.faqTitle || 'FAQ & Hardware Troubleshooting';
  const challengesTitle = project.challengesTitle || 'Robotics Mission Challenges';
  const outroCopy =
    project.outroCopy ||
    `Connect your LOF TITAN board via Web Bluetooth, upload the firmware, or customise ${kitLabel} in Block Code Studio!`;

  const specs =
    project.specs?.length
      ? project.specs
      : [
          project.requirements?.[0] && {
            label: 'SENSORS',
            value: `${project.requirements[0].qty || ''} ${project.requirements[0].name || ''}`.trim(),
          },
          project.requirements?.[1] && {
            label: 'HARDWARE',
            value: `${project.requirements[1].qty || ''} ${project.requirements[1].name || ''}`.trim(),
          },
          { label: 'MCU', value: 'ESP32-S3 TITAN' },
        ].filter(Boolean);

  const currentNavIndex = Math.max(0, navLinks.findIndex(n => n.id === activeNav));

  const handlePrevNav = () => {
    if (currentNavIndex > 0) {
      scrollToSection(navLinks[currentNavIndex - 1].id);
    }
  };

  const handleNextNav = () => {
    if (currentNavIndex < navLinks.length - 1) {
      scrollToSection(navLinks[currentNavIndex + 1].id);
    }
  };

  // Auto-detect current visible section while user is manually scrolling (Scroll Spy)
  useEffect(() => {
    const container = contentRef.current;
    if (!container) return;

    let isThrottled = false;
    const handleScroll = () => {
      // Ignore scroll-spy events triggered during programmatic smooth clicks
      if (isProgrammaticScroll.current) return;

      if (isThrottled) return;
      isThrottled = true;
      requestAnimationFrame(() => {
        if (isProgrammaticScroll.current) {
          isThrottled = false;
          return;
        }

        const containerTop = container.getBoundingClientRect().top;
        const triggerPoint = containerTop + 180;

        for (let i = navLinks.length - 1; i >= 0; i--) {
          const el = document.getElementById(`section-${navLinks[i].id}`);
          if (el) {
            const rect = el.getBoundingClientRect();
            if (rect.top <= triggerPoint) {
              setActiveNav(navLinks[i].id);
              break;
            }
          }
        }
        isThrottled = false;
      });
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      container.removeEventListener('scroll', handleScroll);
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    };
  }, [isOpen]);

  return (
    <div className="fixed inset-x-0 bottom-0 top-[var(--app-nav-h,0px)] z-[100] flex items-center justify-center backdrop-blur-md bg-slate-950/65 transition-all duration-300 animate-fade-in">
      
      {/* Main Lunar Light Modal Container */}
      <div className="relative w-full h-full flex flex-col bg-canvas overflow-hidden text-slate-800 font-sans">
        <PageWatermarks contained />
        
        {/* Kit controls live in the app's single top bar (see NavSlot), so the
            page has no toolbar of its own. Serial and Block Studio are not
            repeated here: the top bar's Monitor and Code open the same tools. */}
        <NavSlot name="start">
          <span className="hidden md:block w-px h-6 bg-line shrink-0" />
          <span className="text-[14.5px] font-bold text-heading truncate max-w-[160px] lg:max-w-[240px]" title={project.name}>
            {project.name}
          </span>

          {/* Section switcher: previous, current section (jumps to it), next. */}
          <div className="flex items-center gap-0.5 p-[3px] rounded-lg bg-subtle border border-line shrink-0">
            <button
              onClick={handlePrevNav}
              disabled={currentNavIndex === 0}
              className="w-8 h-8 rounded-md flex items-center justify-center text-muted hover:text-brand-text hover:bg-panel transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              title="Previous Section"
            >
              <ChevronLeft size={16} strokeWidth={1.8} />
            </button>
            <button
              onClick={() => scrollToSection(navLinks[currentNavIndex]?.id)}
              className="h-8 px-3 rounded-md bg-panel shadow-lof-sm min-w-[110px] sm:min-w-[140px] text-center text-[13px] font-semibold text-brand-text truncate cursor-pointer"
              title="Jump to Current Section"
            >
              {navLinks[currentNavIndex]?.label}
            </button>
            <button
              onClick={handleNextNav}
              disabled={currentNavIndex === navLinks.length - 1}
              className="w-8 h-8 rounded-md flex items-center justify-center text-muted hover:text-brand-text hover:bg-panel transition-colors disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              title="Next Section"
            >
              <ChevronRight size={16} strokeWidth={1.8} />
            </button>
          </div>
        </NavSlot>

        <NavSlot name="end">
          {owned ? (
            <button
              onClick={() => onUploadCode?.(primaryCode)}
              className="lof-primary inline-flex items-center gap-[7px] h-[38px] px-3 sm:px-3.5 rounded-lg border font-semibold text-[12.5px] whitespace-nowrap cursor-pointer"
              title="Upload & Run on LOF TITAN"
            >
              <Upload size={18} strokeWidth={1.8} />
              <span>Upload & Run</span>
            </button>
          ) : (
            <span
              className="inline-flex items-center gap-[7px] h-[38px] px-3 sm:px-3.5 rounded-lg border border-line bg-subtle text-muted font-semibold text-[12.5px] whitespace-nowrap"
              title="Get this kit to unlock the build tools"
            >
              <Lock size={16} strokeWidth={1.8} />
              <span>Kit locked</span>
            </span>
          )}
        </NavSlot>

        {/* Absent when there is nowhere to close to - an LMS-embedded kit. */}
        {onClose && (
          <NavSlot name="close">
            <button
              onClick={onClose}
              className="lof-icon-btn inline-flex items-center justify-center w-[38px] h-[38px] shrink-0 cursor-pointer"
              title="Close and Return to Store"
              aria-label="Close and return to store"
            >
              <X size={18} strokeWidth={1.8} />
            </button>
          </NavSlot>
        )}

        {/* Scrollable Articulate-Style Body Content with Enhanced Typography */}
        <div ref={contentRef} className="relative z-[1] flex-1 overflow-y-auto p-4 sm:p-8 lg:p-10 space-y-12 scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-transparent">
          
          {/* ================= 1. HERO COVER SECTION ================= */}
          <div id="section-overview" className="rounded-xl bg-white border border-slate-200/90 shadow-md p-6 sm:p-10 lg:p-12 space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              
              {/* Main Visual Frame - Sleek Full Border Fit */}
              <div className="lg:col-span-5 rounded-xl bg-slate-950 border border-slate-200/80 p-2 sm:p-2.5 flex items-center justify-center relative shadow-md overflow-hidden min-h-[340px] max-h-[400px]">
                <Img
                  id={project.heroImage}
                  alt={project.name}
                  sizes="(min-width: 1024px) 42vw, 90vw"
                  className="w-full h-full max-h-[380px] object-cover rounded-2xl transition-transform duration-500 hover:scale-105"
                  onError={(e) => {
                    e.target.srcset = '';
                    e.target.src = cld('lof-titan/banners/banner-invisible-diy');
                  }}
                />
              </div>

              {/* Title & Metadata */}
              <div className="lg:col-span-7 space-y-6 flex flex-col justify-between h-full">
                <div className="space-y-3.5">
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-heading tracking-[-0.02em] font-[750] text-slate-900 leading-tight">
                    {project.name}
                  </h1>

                  {project.description && (
                    <p className="text-slate-700 text-base sm:text-lg lg:text-xl leading-relaxed font-normal">
                      {project.description}
                    </p>
                  )}
                </div>

                {/* Key Spec Badges */}
                <div className={`grid gap-3.5 py-4 border-y border-slate-100 ${
                  specs.length >= 3 ? 'grid-cols-3' : specs.length === 2 ? 'grid-cols-2' : 'grid-cols-1'
                }`}>
                  {specs.map((spec) => (
                    <div
                      key={spec.label}
                      className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center shadow-2xs"
                    >
                      <span className="block text-xs sm:text-sm font-black text-slate-800 uppercase tracking-wider mb-1">
                        {spec.label}
                      </span>
                      <span className="text-sm sm:text-base font-extrabold text-indigo-700">
                        {spec.value}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Difficulty metadata at the bottom of the hero. */}
                <div className="flex items-center gap-3.5 text-xs sm:text-sm font-semibold text-slate-500 flex-wrap pt-1">
                  <div className="flex items-center gap-1.5 bg-slate-100 px-4 py-2 rounded-full border border-slate-200 text-slate-700 font-bold shadow-2xs">
                    <span>{project.difficulty || 'Intermediate'}</span>
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* Kit exists but its deep content has not been written yet. Without this
              the page would end after the hero and look broken. */}
          {navLinks.length === 1 && (
            <div className="p-10 sm:p-14 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex flex-col items-center text-center gap-4">
              <h2 className="text-2xl font-heading tracking-[-0.02em] font-[750] text-slate-900">
                Build guide coming soon
              </h2>
              <p className="text-sm sm:text-base text-slate-600 max-w-xl leading-relaxed">
                The assembly steps, firmware and challenges for {kitLabel} are being written.
                Everything else about this kit is ready — check back shortly.
              </p>
            </div>
          )}

          {/* ================= 2. SAFETY WARNINGS ================= */}
          {hasSection('safety') && (
          <div id="section-safety" className="space-y-5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-2xl font-heading tracking-[-0.02em] font-[750] text-slate-900">{sectionNo('safety')}. Product Safety Warnings</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              
              {/* Hardware Safety */}
              <div className="p-7 rounded-xl bg-amber-50/80 border border-amber-200/90 shadow-2xs space-y-4">
                <div className="flex items-center gap-2.5 text-amber-950 font-bold text-base border-b border-amber-200/60 pb-3">
                  <span>{hardwareTitle}</span>
                </div>
                <ol className="space-y-3.5 text-sm sm:text-base text-amber-950/90 leading-relaxed font-medium">
                  {project.safetyWarnings?.hardware?.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="shrink-0 w-6 h-6 mt-0.5 rounded-full bg-amber-200/80 text-amber-900 text-xs font-extrabold flex items-center justify-center">{idx + 1}</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Electronics Safety */}
              <div className="p-7 rounded-xl bg-rose-50/80 border border-rose-200/90 shadow-2xs space-y-4">
                <div className="flex items-center gap-2.5 text-rose-950 font-bold text-base border-b border-rose-200/60 pb-3">
                  <span>{electronicsTitle}</span>
                </div>
                <ol className="space-y-3.5 text-sm sm:text-base text-rose-950/90 leading-relaxed font-medium">
                  {project.safetyWarnings?.electronics?.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="shrink-0 w-6 h-6 mt-0.5 rounded-full bg-rose-200/80 text-rose-900 text-xs font-extrabold flex items-center justify-center">{idx + 1}</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ol>
              </div>

            </div>
          </div>
          )}

          {/* ================= 2. COMPONENTS LAB ================= */}
          {hasSection('components') && (
          <div id="section-components" className="space-y-5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-2xl font-heading tracking-[-0.02em] font-[750] text-slate-900">{sectionNo('components')}. Components Introduction & Live Labs</h2>
            </div>

            {/* Vertical Sidebar + Deep Dive Content Grid */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              
              {/* Left Column: Vertical Component Selector Toolbar */}
              <div className="md:col-span-4 lg:col-span-3 flex flex-col gap-2 p-2 rounded-2xl bg-slate-100/90 border border-slate-200 shrink-0 shadow-2xs">
                <span className="px-3 py-1.5 text-[11px] font-extrabold uppercase text-slate-400 tracking-wider">
                  Select Component
                </span>
                {project.components?.map(comp => {
                  const isActive = activeComponentTab === comp.id;
                  const shortName = comp.shortName || comp.name.split('(')[0].trim();

                  return (
                    <button
                      key={comp.id}
                      onClick={() => setActiveComponentTab(comp.id)}
                      className={`w-full p-3 rounded-xl text-left transition-all flex items-center gap-3 cursor-pointer ${
                        isActive 
                          ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/90 ring-2 ring-indigo-500/20' 
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className={`text-sm tracking-wide truncate ${isActive ? 'font-extrabold text-indigo-950' : 'font-bold text-slate-700'}`}>
                          {shortName}
                        </div>
                      </div>
                      <ChevronRight size={15} className={`shrink-0 ${isActive ? 'text-indigo-600' : 'text-slate-300'}`} />
                    </button>
                  );
                })}
              </div>

              {/* Right Column: Active Component Deep Dive Card */}
              {(() => {
                const comp = project.components?.find(c => c.id === activeComponentTab) || project.components?.[0];
                if (!comp) return null;

                // A component can carry several photos - "TB6612FNG Motor Driver
                // + BO Motors" is two parts in one entry. `images` takes an
                // array; `image` stays supported, so the components with a
                // single photo need no change.
                const compImages = comp.images?.length
                  ? comp.images
                  : comp.image
                    ? [comp.image]
                    : [];

                return (
                  <div className="md:col-span-8 lg:col-span-9 p-6 sm:p-8 rounded-xl bg-white border border-slate-200/90 shadow-md space-y-6">
                    
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-7 items-center">
                      
                      {/* Component Visual & Pinout.
                          In production the column disappears when a component has
                          neither, so customers never see an empty panel. In dev it
                          stays, showing the exact Cloudinary id to upload against -
                          that is the slot to fill when artwork arrives. */}
                      {(compImages.length || comp.pinMapping || import.meta.env.DEV) && (
                        <div className="sm:col-span-5 space-y-4">
                          {compImages.length ? (
                            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 shadow-inner flex flex-wrap items-center justify-center gap-3">
                              {compImages.map((imageId) => (
                                <Img
                                  key={imageId}
                                  id={imageId}
                                  alt={comp.name}
                                  // Two photos share the panel, so each asks for
                                  // about half the width it would alone.
                                  sizes={
                                    compImages.length > 1
                                      ? '(min-width: 640px) 20vw, 45vw'
                                      : '(min-width: 640px) 40vw, 90vw'
                                  }
                                  className={`${compImages.length > 1 ? 'w-[calc(50%-0.375rem)] max-h-48' : 'w-full max-h-72'} h-auto object-contain rounded-lg transition-transform duration-300 hover:scale-105`}
                                  onError={(e) => {
                                    e.target.srcset = '';
                                    e.target.src = cld('lof-titan/banners/banner-invisible-diy');
                                  }}
                                />
                              ))}
                            </div>
                          ) : import.meta.env.DEV ? (
                            <div className="p-6 min-h-[12rem] rounded-2xl bg-slate-50 border-2 border-dashed border-slate-300 flex flex-col items-center justify-center gap-2 text-center">
                              <ImageIcon size={30} className="text-slate-300" />
                              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                                Component image slot
                              </span>
                              <code className="text-[10px] font-mono text-slate-400 break-all px-2">
                                image: &apos;lof-titan/{project.id}/{comp.id}&apos;
                              </code>
                              <span className="text-[10px] text-slate-300">(dev only &mdash; hidden in production)</span>
                            </div>
                          ) : null}
                          {comp.pinMapping && (
                            <div>
                              <span className="inline-block px-3 py-1 rounded-full text-xs font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs">
                                {comp.pinMapping}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Hardware Theory & Working Principles */}
                      <div className={`${compImages.length || comp.pinMapping || import.meta.env.DEV ? 'sm:col-span-7' : 'sm:col-span-12'} space-y-5`}>
                        <div>
                          <h3 className="font-heading font-extrabold text-xl sm:text-2xl text-slate-900 leading-tight">
                            {comp.name}
                          </h3>
                        </div>

                        <div className="space-y-4 text-sm sm:text-base text-slate-700 leading-relaxed font-normal">
                          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                            <strong className="text-slate-900 block font-bold text-base">What is it?</strong>
                            <p className="text-slate-600">{comp.whatIsIt}</p>
                          </div>

                          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                            <strong className="text-slate-900 block font-bold text-base">How it works:</strong>
                            <p className="text-slate-600">{comp.howItWorks}</p>
                          </div>
                        </div>
                      </div>

                    </div>

                    {/* Interactive lab, offered on every component.
                        It used to require comp.experiment.testCode, which is set
                        on 4 of 85 components - so 21 of 22 kits had no lab at all.
                        That gate existed because the lab was a static picture of
                        blocks plus a canned script: with nothing to show it opened
                        empty. The lab now mounts a real Blockly workspace, so a
                        component with no authored script still gets a usable one -
                        full toolbox, real blocks, real generated Python. */}
                    {(
                      <div className="pt-5 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 bg-gradient-to-r from-indigo-50/70 via-sky-50/50 to-purple-50/70 p-5 rounded-2xl border">
                        <div className="space-y-1 text-center sm:text-left">
                          <span className="text-xs font-extrabold uppercase text-indigo-700 tracking-wider flex items-center gap-1.5 justify-center sm:justify-start">
                            Interactive Hardware Calibration Lab
                          </span>
                          <h4 className="font-bold text-base text-slate-900">
                            {comp.experiment?.title || `${comp.shortName || comp.name} Lab`}
                          </h4>
                        </div>

                        <button
                          onClick={() => openExperiment(comp)}
                          className="lof-primary w-full sm:w-auto px-6 py-3.5 rounded-2xl text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2.5 active:scale-95 cursor-pointer shrink-0"
                        >
                          <span>Launch Live Calibration Lab</span>
                          <ExternalLink size={15} className="text-indigo-200" />
                        </button>
                      </div>
                    )}

                  </div>
                );
              })()}
            </div>
          </div>
          )}

          {/* ================= 3. ASSEMBLY GUIDE ================= */}
          {hasSection('assembly') && (
          <div id="section-assembly" className="space-y-5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-2xl font-heading tracking-[-0.02em] font-[750] text-slate-900">{sectionNo('assembly')}. {assemblyTitle}</h2>
            </div>

            <RequireKit kitId={project.id} kitName={kitName} sectionName="The assembly guide">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {project.assembly?.map(item => (
                  <div key={item.step} className="p-6 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex gap-4 items-start">
                    <div className="w-10 h-10 rounded-full bg-indigo-600 text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-xs">
                      {item.step}
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="font-bold text-base text-slate-900">{item.title}</h4>
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </RequireKit>
          </div>
          )}

          {/* ================= CODING & CONTROL =================
              The path from a wired rover to a working one, in the order a
              student should tackle it. Separate from Assembly (mechanical) and
              from Firmware (the finished program). */}
          {hasSection('coding') && (
          <div id="section-coding" className="space-y-5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-2xl font-heading tracking-[-0.02em] font-[750] text-slate-900">{sectionNo('coding')}. {codingTitle}</h2>
            </div>

            <RequireKit kitId={project.id} kitName={kitName} sectionName="The coding guide">
              <ol className="space-y-3">
                {project.coding?.map((item) => (
                  <li key={item.step} className="p-5 sm:p-6 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex gap-4 items-start">
                    <div className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 font-extrabold text-sm flex items-center justify-center shrink-0">
                      {item.step}
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="font-bold text-base text-slate-900">{item.title}</h4>
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal">{item.desc}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </RequireKit>
          </div>
          )}

          {/* ================= 4. FIRMWARE CODE ================= */}
          {hasSection('code') && (
          <div id="section-code" className="space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2.5">
                <h2 className="text-2xl font-heading tracking-[-0.02em] font-[750] text-slate-900">{sectionNo('code')}. Production MicroPython Firmware</h2>
              </div>

              {/* With two programs these would be ambiguous - which board? - so
                  each program carries its own pair of buttons instead. */}
              {owned && codePrograms.length === 1 && (
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => handleCopy(codePrograms[0].code, 'main')}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs sm:text-sm font-bold text-slate-700 border border-slate-300 flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    {copiedCode === 'main' ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
                    <span>{copiedCode === 'main' ? 'Copied' : 'Copy Code'}</span>
                  </button>

                  <button
                    onClick={() => onUploadCode?.(codePrograms[0].code)}
                    className="lof-primary px-5 py-2 rounded-xl text-xs sm:text-sm font-bold text-white flex items-center gap-2 shadow-sm active:scale-95 cursor-pointer"
                  >
                    <Upload size={15} />
                    <span>Upload & Run on TITAN</span>
                  </button>
                </div>
              )}
            </div>

            <RequireKit kitId={project.id} kitName={kitName} sectionName="The firmware source">
              <div className="space-y-5">
                {codePrograms.map((program, idx) => {
                  const key = program.filename || `program-${idx}`;
                  return (
                    <div key={key} className="rounded-xl bg-[#0A1120] border border-slate-800 overflow-hidden shadow-xl">
                      {/* A label only exists on a multi-program kit, where it is
                          the thing that says which board this belongs on. */}
                      {program.label && (
                        <div className="px-5 py-3 bg-[#0A1120] border-b border-slate-800 flex items-center justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-2.5">
                            <span className="w-6 h-6 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[11px] font-extrabold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="text-sm font-extrabold text-white">{program.label}</span>
                          </div>

                          {owned && (
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleCopy(program.code, key)}
                                className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                {copiedCode === key ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                                <span>{copiedCode === key ? 'Copied' : 'Copy'}</span>
                              </button>
                              <button
                                onClick={() => onUploadCode?.(program.code)}
                                className="lof-primary px-3.5 py-1.5 rounded-lg text-[11px] font-bold text-white flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                              >
                                <Upload size={13} />
                                <span>Upload</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="px-5 py-3 bg-[#111A2D] border-b border-slate-800 flex items-center justify-between text-xs sm:text-sm text-slate-400">
                        <span className="font-mono text-cyan-400 font-bold">{program.filename || codeFilename}</span>
                        <span className="text-xs text-slate-500">MicroPython ESP32-S3 Firmware</span>
                      </div>
                      <div className="p-5 sm:p-7 font-mono text-xs sm:text-sm text-sky-200 overflow-x-auto max-h-[440px] scrollbar-thin scrollbar-thumb-slate-800 leading-relaxed">
                        <pre className="whitespace-pre">{program.code}</pre>
                      </div>
                    </div>
                  );
                })}
              </div>
            </RequireKit>
          </div>
          )}

          {/* ================= FAQ & TROUBLESHOOTING ================= */}
          {/* Hidden entirely for kits whose FAQ has not been written yet, rather
              than rendering a heading above nothing. */}
          {hasSection('faq') && (
          <div id="section-faq" className="space-y-5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-2xl font-heading tracking-[-0.02em] font-[750] text-slate-900">{sectionNo('faq')}. {faqTitle}</h2>
            </div>

            <RequireKit kitId={project.id} kitName={kitName} sectionName="Troubleshooting">
              <div className="space-y-4">
                {project.faq?.map((item, idx) => (
                  <div key={idx} className="p-6 rounded-xl bg-white border border-slate-200/90 shadow-2xs space-y-2">
                    <h4 className="font-bold text-base sm:text-lg text-indigo-900 flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-extrabold shrink-0">Q</span>
                      <span>{item.q}</span>
                    </h4>
                    <p className="text-sm sm:text-base text-slate-600 pl-8 leading-relaxed font-normal">{item.a}</p>
                  </div>
                ))}
              </div>
            </RequireKit>
          </div>
          )}

          {/* ================= CODING CHALLENGES ================= */}
          {hasSection('challenges') && (
          <div id="section-challenges" className="space-y-5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-2xl font-heading tracking-[-0.02em] font-[750] text-slate-900">{sectionNo('challenges')}. {challengesTitle}</h2>
            </div>

            <RequireKit kitId={project.id} kitName={kitName} sectionName="Mission challenges">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {project.challenges?.map(ch => (
                  <div key={ch.id} className="p-6 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex flex-col justify-between space-y-5 hover:border-indigo-300 transition-all">
                    <div className="space-y-2.5">
                      {/* Some kits have no level yet; an empty coloured pill looks
                          like a rendering fault, so drop the badge entirely. */}
                      {ch.level && (
                        <div className="flex items-center justify-between">
                          <span className={`px-3 py-1 rounded-full text-xs font-[750] uppercase ${LEVEL_BADGE[ch.level] || LEVEL_BADGE._default}`}>
                            {ch.level}
                          </span>
                        </div>
                      )}
                      <h4 className="font-bold text-base text-slate-900">{ch.title}</h4>
                      {/* `desc` is the older key used by heat-seek-rover and heartbeat.
                          Without this fallback their challenge text renders as blank. */}
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal">{ch.goal || ch.desc}</p>
                    </div>

                    {/* `hint` is a string on most kits, but some challenges ship two
                        distinct hints. Normalise to an array so both render, each in
                        its own box - joining them into one paragraph reads as a single
                        run-on hint. */}
                    {ch.hint && (
                      <div className="space-y-2">
                        {(Array.isArray(ch.hint) ? ch.hint : [ch.hint]).map((h, hi) => (
                          <div key={hi} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 leading-relaxed">
                            <strong className="text-indigo-700">Hint:</strong> {h}
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      onClick={() => onOpenBlockCode?.()}
                      className="w-full py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <Code size={15} />
                      <span>Solve in Block Studio</span>
                    </button>
                  </div>
                ))}
              </div>
            </RequireKit>
          </div>
          )}

          {/* Bottom Completion & Launch Card */}
          <div className="lof-hero p-7 sm:p-10 rounded-2xl text-white flex flex-col md:flex-row items-center justify-between gap-6">
            <HeroSky />
            <div className="relative z-[1] space-y-2 text-center md:text-left">
              <h3 className="text-[22px] font-heading tracking-[-0.015em] font-bold">Ready to Build & Deploy {project.name}?</h3>
              <p className="text-sm text-[#C9D6EE] max-w-xl leading-relaxed font-normal">
                {outroCopy}
              </p>
            </div>
            {owned ? (
              <div className="relative z-[1] flex items-center gap-3 shrink-0 flex-wrap justify-center">
                <button
                  onClick={() => onOpenBlockCode?.()}
                  className="lof-primary border px-5 py-3 rounded-lg text-sm font-semibold flex items-center gap-2 cursor-pointer"
                >
                  <Code size={16} />
                  <span>Open Block Studio</span>
                </button>
                <button
                  onClick={() => onUploadCode?.(primaryCode)}
                  className="px-5 py-3 rounded-lg text-sm font-semibold bg-transparent text-white border border-[#fff]/40 hover:bg-[#fff]/10 hover:border-[#fff] transition-colors active:scale-[.97] flex items-center gap-2 cursor-pointer"
                >
                  <Upload size={16} />
                  <span>Upload to Rover</span>
                </button>
              </div>
            ) : (
              <div className="relative z-[1] flex items-center gap-3 shrink-0 flex-wrap justify-center">
                <span className="flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold bg-[#fff]/10 text-white border border-[#fff]/30">
                  <Lock size={16} />
                  <span>Get this kit to build it</span>
                </span>
              </div>
            )}
          </div>

        </div>

      </div>

      {/* Interactive Live Experiment Modal with Visual Blocks (Popup Overlay On Top) */}
      {activeExperimentModal && (() => {
        const isDcMotor = activeExperimentModal.id === 'dc-motor';
        const isUvSensor = activeExperimentModal.id === 'uv-sensor';

        const getDynamicCode = () => {
          if (isDcMotor) {
            const isFwd = motorDirection === 'FORWARD';
            const duty = Math.round(motorSpeed * 10.23);
            return `# ================= LOF TITAN MOTOR KINEMATICS TEST =================
import time
from machine import Pin, PWM
from supervisor.led_buzzer import hw

_pwm_pool = {}
def _get_pwm(pin, freq=1000):
    if pin not in _pwm_pool:
        _pwm_pool[pin] = PWM(Pin(pin), freq=freq)
    else:
        try: _pwm_pool[pin].freq(freq)
        except Exception: pass
    return _pwm_pool[pin]

print("--- LOF TITAN MOTOR CALIBRATION TEST ---")
print("Testing Direction: ${motorDirection} at Speed: ${motorSpeed}% for ${motorDuration}s")
hw.play_startup_tone()

# 1. Engage Motors (Left M1: GPIO 15/16, Right M2: GPIO 13/14)
${isFwd 
  ? `_get_pwm(15).duty(${duty}); Pin(16, Pin.OUT).value(0)
_get_pwm(13).duty(${duty}); Pin(14, Pin.OUT).value(0)`
  : `Pin(15, Pin.OUT).value(0); _get_pwm(16).duty(${duty})
Pin(13, Pin.OUT).value(0); _get_pwm(14).duty(${duty})`}

# 2. Wait for Kinematic Stride Duration
time.sleep(${motorDuration})

# 3. Stop Motors Safely
Pin(15, Pin.OUT).value(0); Pin(16, Pin.OUT).value(0)
Pin(13, Pin.OUT).value(0); Pin(14, Pin.OUT).value(0)
print("Calibration Complete! Motors Stopped.")
hw.play_stop_tone()
`;
          } else if (isUvSensor) {
            return `# ================= LOF TITAN UV SENSOR TEST =================
import time
from machine import Pin, ADC
from supervisor.led_buzzer import hw

# Setup 12-bit ADC on Sensor Ports S1 (GPIO 2), S2 (GPIO 1), S3 (GPIO 3)
uv_left   = ADC(Pin(2), atten=ADC.ATTN_11DB)
uv_center = ADC(Pin(1), atten=ADC.ATTN_11DB)
uv_right  = ADC(Pin(3), atten=ADC.ATTN_11DB)

print("--- LOF TITAN UV SENSOR TELEMETRY ---")
print("Shine UV light on sensor to observe live ADC values (0..4095)!")
hw.play_startup_tone()

while True:
    val_l = uv_left.read()
    val_c = uv_center.read()
    val_r = uv_right.read()
    print(f"UV [Left(S1): {val_l:4d} | Center(S2): {val_c:4d} | Right(S3): {val_r:4d}]")
    time.sleep_ms(${uvInterval})
`;
          }
          return activeExperimentModal.experiment?.testCode || '';
        };

        // Seed program for this lab's canvas, if one is authored for it.
        // Kit id as well as component id: the same component id appears in many
        // kits, so a seed can be scoped to one kit's wiring.
        const blockProgram = labProgram(project.id, activeExperimentModal.id);

        // When the lab has a block program, the canvas is the source of truth -
        // what the student drags is what the Python tab shows and the footer
        // uploads. Labs driven by their own controls (the motor sliders) have no
        // block program, so they keep generating code the way they always did.
        // Which source owns the code shown in the Python tab and uploaded by the
        // footer. A lab that generates its own (the motor sliders, or a
        // kit-authored test script) keeps doing so; otherwise the canvas owns it,
        // which is what makes a lab useful on the 81 components that have no
        // authored script.
        const scriptedCode = getDynamicCode();
        const activeCode =
          blockProgram || !scriptedCode ? blockCode || scriptedCode : scriptedCode;

        // A true full-screen view, not a dialog on a dimmed backdrop. inset-0
        // on purpose: the other overlays start at --app-nav-h to keep the app
        // header reachable, but this one is a workspace with its own header and
        // action bar, and leaving that strip uncovered let the kit page behind
        // it show through along the top edge.
        return (
          <div className="fixed inset-0 z-[140] bg-canvas animate-fade-in">
            <div className="relative h-full w-full bg-canvas text-slate-800 flex flex-col overflow-hidden">
              
              {/* Top Modal Header (Lunar White Theme).
                  From sm the title sits left and the tab toggle right. Below
                  that the two stack and centre as before, because on a phone
                  one row would leave the title about 90px once the toggle and
                  the close button have taken their share.
                  The close button stays out of the flow, pinned top-right, so
                  each side reserves room for it: px-12 on the title while it
                  is centred, and sm:mr-10 on the toggle once it moves right -
                  the button reaches 48px in from the edge and the row only
                  pads 24px, so without that it would sit underneath. Height
                  is py-3 rather than a fixed h-16. */}
              <div className="relative px-6 py-3 bg-white/95 backdrop-blur-md border-b border-slate-200 flex flex-col items-center gap-2.5 sm:flex-row sm:justify-between sm:gap-3 shrink-0">
                <button
                  onClick={closeExperiment}
                  className="absolute right-3 top-3 p-2 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                  title="Close Experiment"
                >
                  <X size={20} />
                </button>

                <h3 className="w-full sm:w-auto sm:flex-1 min-w-0 truncate px-12 sm:px-0 text-center sm:text-left font-heading font-extrabold text-base sm:text-lg text-slate-900">
                  {activeExperimentModal.experiment?.title ||
                    `${activeExperimentModal.shortName || activeExperimentModal.name} Lab`}
                </h3>
                
                {/* Visual Blocks vs Code Toggle Pills */}
                <div className="flex items-center p-1 bg-slate-100 rounded-full border border-slate-200 text-xs font-bold shrink-0 sm:mr-10">
                  <button
                    onClick={() => setExperimentTab('blocks')}
                    className={`px-3.5 py-1.5 rounded-full transition-all flex items-center gap-1.5 cursor-pointer ${
                      experimentTab === 'blocks'
                        ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/80 font-black'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Layers size={14} />
                    <span>Visual Blocks</span>
                  </button>
                  <button
                    onClick={() => setExperimentTab('code')}
                    className={`px-3.5 py-1.5 rounded-full transition-all flex items-center gap-1.5 cursor-pointer ${
                      experimentTab === 'code'
                        ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/80 font-black'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Code size={14} />
                    <span>Python Code</span>
                  </button>
                </div>
              </div>

              {/* Scrollable body, full width. It used to centre its content in
                  a 72rem column via px-[max(1rem,calc((100%-72rem)/2))], which
                  on a 1900px screen meant about 380px of padding either side -
                  the lab workspace had roughly half the width available to it.
                  Now it is a plain gutter, so the blocks canvas and the guide
                  span the screen. min-h-0 lets this flex child shrink so it
                  scrolls instead of pushing the header off-screen. */}
              <div className="flex-1 min-h-0 w-full overflow-y-auto py-6 px-4 sm:px-6 space-y-6 scrollbar-thin scrollbar-thumb-slate-200">

                {/* Protocol & Guide Card (Lunar White Theme) */}
                {/* p-4.5 and shadow-2xs were silently doing nothing: 4.5 is not in
                    Tailwind 3 spacing scale and shadow-2xs is a v4 name, so this
                    card had been rendering with no padding at all. */}
                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-indigo-50/80 to-blue-50/80 border border-indigo-100/90 space-y-2 shadow-sm">
                  <span className="text-xs font-extrabold uppercase text-indigo-800 tracking-wider flex items-center gap-1.5">
                    Experiment Guide & Observation:
                  </span>
                  {/* The instruction is one string with newlines. In a single <p>
                      with whitespace-pre-line a wrapped step restarted at the left
                      margin, under its own number rather than under the text, which
                      is what read as misaligned. Each step is a row now with the
                      marker in a shrink-0 column, so continuations hang correctly. */}
                  <div className="text-xs sm:text-sm text-slate-700 leading-relaxed font-normal space-y-1.5">
                    {(activeExperimentModal.experiment?.instruction ||
                      `Build a program for the ${activeExperimentModal.shortName || activeExperimentModal.name} using the blocks, then upload it to your TITAN and watch the Serial Monitor. Drag blocks from the toolbox on the left - the Python tab shows exactly what will run.`)
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .map((line, i) => {
                        // A leading "1." or "2)" becomes its own column.
                        const cut = line.indexOf(' ');
                        const head = cut > 0 ? line.slice(0, cut) : '';
                        const numbered =
                          head.length > 1 &&
                          head.length <= 4 &&
                          (head.endsWith('.') || head.endsWith(')')) &&
                          [...head.slice(0, -1)].every((c) => c >= '0' && c <= '9');
                        if (!numbered) return <p key={i}>{line}</p>;
                        return (
                          <p key={i} className="flex gap-2">
                            <span className="shrink-0 font-semibold text-indigo-700 tabular-nums">
                              {head}
                            </span>
                            <span className="min-w-0">{line.slice(cut + 1)}</span>
                          </p>
                        );
                      })}
                  </div>
                </div>

                {/* TAB 1: VISUAL BLOCKS - a live Blockly workspace, not a
                    picture of one. This used to be ~290 lines of hand-written
                    divs shaped like blocks: nothing could be dragged, edited or
                    run. It now mounts the same blocks, theme, toolbox and Python
                    generator as Block Studio, so editing here changes the script
                    the Python tab shows and the footer uploads. */}
                {experimentTab === 'blocks' && (
                  <div className="space-y-4">
                    {/* The hint that used to sit opposite this label is gone,
                        so the row is a single element and the flex wrapper it
                        needed went with it. */}
                    <span className="block text-xs font-extrabold uppercase text-slate-600 tracking-wider">
                      Block Studio Visual Workspace
                    </span>

                    <LabBlockCanvas
                      program={blockProgram}
                      onCodeChange={setBlockCode}
                      onProgramChange={setLabWorkspace}
                      className="h-[clamp(360px,52vh,620px)] rounded-xl border-2 border-slate-200/90 shadow-sm overflow-hidden"
                    />
                  </div>
                )}

                {/* TAB 2: PYTHON CODE RAW VIEW */}
                {experimentTab === 'code' && (
                  <div className="rounded-2xl bg-[#0A1120] border border-slate-800 overflow-hidden shadow-inner">
                    <div className="px-5 py-3 bg-[#0A1120] border-b border-slate-800 flex items-center justify-between text-xs text-slate-400">
                      <span className="font-mono text-cyan-400 font-bold">lab_experiment.py</span>
                      <button
                        onClick={() => handleCopy(activeCode)}
                        className="hover:text-white flex items-center gap-1.5 font-semibold text-xs cursor-pointer"
                      >
                        {copiedCode ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                        <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                      </button>
                    </div>
                    {/* Same clamp as the block canvas, so switching tabs does
                        not make the panel jump. max-h-64 cut most scripts off
                        after about a dozen lines. */}
                    <div className="p-5 font-mono text-xs sm:text-sm text-sky-200 overflow-x-auto max-h-[clamp(360px,52vh,620px)] scrollbar-thin scrollbar-thumb-slate-800 leading-relaxed">
                      <pre className="whitespace-pre">{activeCode}</pre>
                    </div>
                  </div>
                )}

              </div>

              {/* Bottom Actions Footer (Lunar White Theme). Its gutter has to
                  match the body's: the two were both centred on a 72rem column
                  before, and now both are full width. Left as it was, the
                  buttons would have stayed boxed into the middle while the
                  content above them ran to the edges. */}
              <div className="py-4 px-4 sm:px-6 bg-slate-50/90 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      onOpenSerialMonitor?.();
                    }}
                    className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 shadow-2xs transition-all flex items-center gap-2 cursor-pointer active:scale-95"
                  >
                    <Terminal size={15} className="text-emerald-600" />
                    <span>Serial Monitor</span>
                  </button>

                  <button
                    // The lab deliberately stays open in the URL. Clearing it
                    // first was what made Back land on the bare kit page:
                    // leaving it set means the entry we return to still names
                    // this lab, so Back reopens it where it was left.
                    onClick={() => {
                      // Hand the lab's blocks over so the full studio opens on
                      // this program rather than on the student's last project.
                      // An empty canvas is deliberately not handed over: the
                      // studio autosaves, so importing nothing would wipe their
                      // saved project instead of replacing it.
                      const carried = labWorkspace?.blocks?.blocks?.length
                        ? labWorkspace
                        : null;
                      onOpenBlockCode?.(carried);
                    }}
                    className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 shadow-2xs transition-all flex items-center gap-2 cursor-pointer active:scale-95"
                  >
                    <Code size={15} className="text-indigo-600" />
                    <span>Open in Full Block Studio</span>
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    onClick={closeExperiment}
                    className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                  >
                    Close
                  </button>

                  <button
                    onClick={() => onUploadCode?.(activeCode)}
                    className="lof-primary border px-5 py-2.5 rounded-lg text-xs sm:text-sm font-bold text-white hover:shadow-emerald-500/20 transition-all flex items-center gap-2 active:scale-95 cursor-pointer"
                  >
                    <Upload size={15} />
                    <span>Upload & Run on TITAN</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        );
      })()}

    </div>
  );
}
