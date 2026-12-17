import React, { useEffect, useRef, useState } from 'react';
import * as Blockly from 'blockly';
import 'blockly/blocks';
import * as En from 'blockly/msg/en';
import { 
  Cpu, 
  Settings, 
  Wifi, 
  Tv, 
  SlidersHorizontal, 
  Repeat, 
  Sigma, 
  Type, 
  ListOrdered, 
  XCircle, 
  Sparkles, 
  Clock, 
  Box, 
  Folder, 
  Globe, 
  RotateCcw, 
  RotateCw, 
  Play, 
  Volume2, 
  Square,
  Upload, 
  Code, 
  Copy, 
  Check, 
  X,
  ChevronRight,
  Terminal,
  Trash2,
  Send,
  Save,
  FolderOpen
} from 'lucide-react';

import { registerCustomBlocks } from '../blockly/blocks/customBlocks';
import { registerPythonGenerators, generateTitanWorkspaceCode } from '../blockly/generators/pythonGenerator';
import { currentBlocklyTheme } from '../blockly/theme/lunarTheme';
import { toolboxDefinition } from '../blockly/toolbox/toolboxDefinition';
import '../blockly/blocklyCustom.css';
import { TitanSimulatorModal } from '../simulator';

// Register custom blocks and generators once
let blocksRegistered = false;
function initBlockly() {
  if (!blocksRegistered) {
    Blockly.setLocale(En);
    registerCustomBlocks();
    registerPythonGenerators();
    blocksRegistered = true;
  }
}

export function BlocklyIDE({ isOpen, onClose, device, onUploadCode, importProgram }) {
  const blocklyDivRef = useRef(null);
  const workspaceRef = useRef(null);
  const consoleBottomRef = useRef(null);
  const fileInputRef = useRef(null);
  // A lab's blocks, handed over by 'Open in Full Block Studio'. Held in a ref
  // and cleared once used: this is a one-time import, and re-running it on a
  // re-render would discard whatever the student had dragged since.
  const importProgramRef = useRef(importProgram);
  // True once a lab import has displaced a saved project, so the student is
  // told their own work is still there and can be brought back.
  const [displacedOwnProject, setDisplacedOwnProject] = useState(false);

  const [pythonCode, setPythonCode] = useState('');
  const [showPythonDrawer, setShowPythonDrawer] = useState(false);
  const [showSimulator, setShowSimulator] = useState(false);
  const [showSerialMonitor, setShowSerialMonitor] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [copied, setCopied] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [serialInput, setSerialInput] = useState('');

  // Auto-scroll serial console when output changes
  useEffect(() => {
    if (autoScroll && consoleBottomRef.current) {
      consoleBottomRef.current.scrollTop = consoleBottomRef.current.scrollHeight;
    }
  }, [device?.consoleOutput, autoScroll, showSerialMonitor]);

  // Category Configuration matching the Lunar Light design
  const categories = [
    { name: "LOF TITAN", icon: Cpu, color: "#38bdf8", bg: "#f0f9ff", customId: "titan" },
    { name: "Sensors", icon: Sparkles, color: "#06b6d4", bg: "#ecfeff", customId: "sensors" },
    { name: "Motors", icon: Settings, color: "#a855f7", bg: "#faf5ff", customId: "motors" },
    { name: "IOT", icon: Wifi, color: "#0ea5e9", bg: "#f0f9ff", customId: "iot" },
    { name: "Display", icon: Tv, color: "#8b5cf6", bg: "#f5f3ff", customId: "display" },
    // Audio holds the DFPlayer blocks. Without a rail entry the toolbox category
    // exists but is unreachable, so those blocks would be invisible.
    { name: "Audio", icon: Volume2, color: "#f59e0b", bg: "#fffbeb", customId: "audio" },
    { name: "Logic", icon: SlidersHorizontal, color: "#64748b", bg: "#f8fafc", customId: "logic" },
    { name: "Loops", icon: Repeat, color: "#22c55e", bg: "#f0fdf4", customId: "loops" },
    { name: "Math", icon: Sigma, color: "#8b5cf6", bg: "#f5f3ff", customId: "math" },
    { name: "Text", icon: Type, color: "#14b8a6", bg: "#f0fdfa", customId: "text" },
    { name: "Lists", icon: ListOrdered, color: "#8b5cf6", bg: "#f5f3ff", customId: "lists" },
    { name: "Variables", icon: XCircle, color: "#ec4899", bg: "#fdf2f8", customId: "variables" },
    { name: "Functions", icon: Sparkles, color: "#8b5cf6", bg: "#f5f3ff", customId: "functions" },
    { name: "Timing", icon: Clock, color: "#0284c7", bg: "#f0f9ff", customId: "timing" },
    { name: "Machine", icon: Box, color: "#6366f1", bg: "#eef2ff", customId: "machine", hasChevron: true },
    { name: "Files", icon: Folder, color: "#3b82f6", bg: "#eff6ff", customId: "files" },
    { name: "Network and Internet", icon: Globe, color: "#2563eb", bg: "#eff6ff", customId: "network", hasChevron: true }
  ];

  // Follow the app's light/dark switch.
  useEffect(() => {
    const observer = new MutationObserver(() => {
      workspaceRef.current?.setTheme(currentBlocklyTheme());
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    initBlockly();

    const timeout = setTimeout(() => {
      if (!blocklyDivRef.current) return;

      if (workspaceRef.current) {
        workspaceRef.current.dispose();
      }

      const workspace = Blockly.inject(blocklyDivRef.current, {
        toolbox: toolboxDefinition,
        theme: currentBlocklyTheme(),
        renderer: 'zelos',
        grid: {
          spacing: 24,
          length: 2,
          // mid-tone dots read on both the light and the dark canvas
          colour: '#8A94AB',
          snap: true
        },
        zoom: {
          controls: true,
          wheel: true,
          startScale: 1.05,
          maxScale: 2.5,
          minScale: 0.4,
          scaleSpeed: 1.1
        },
        trashcan: true,
        move: {
          scrollbars: {
            horizontal: true,
            vertical: true
          },
          drag: true,
          wheel: false
        }
      });

      workspaceRef.current = workspace;

      // Safely ensure default HTML toolbox elements are hidden
      try {
        const defaultToolbox = workspace.getToolbox();
        if (defaultToolbox) {
          if (defaultToolbox.HtmlDiv) defaultToolbox.HtmlDiv.style.display = 'none';
          if (typeof defaultToolbox.getHtmlDiv === 'function') defaultToolbox.getHtmlDiv().style.display = 'none';
        }
      } catch (e) {}

      // Load saved workspace from localStorage or default initial blocks
      const savedWorkspaceStr = localStorage.getItem("titan_auto_workspace");
      let loaded = false;

      // A lab handoff outranks the autosave: these are the blocks the student
      // just asked to open here. The autosave is their own project though, and
      // updateCode below will overwrite it the moment anything changes, so take
      // a copy first - that copy is what the restore bar puts back.
      const handoff = importProgramRef.current;
      importProgramRef.current = null;
      if (handoff) {
        try {
          if (savedWorkspaceStr) {
            localStorage.setItem("titan_workspace_before_lab", savedWorkspaceStr);
            setDisplacedOwnProject(true);
          }
          Blockly.serialization.workspaces.load(handoff, workspace);
          loaded = true;
        } catch (err) {
          console.warn("Lab block handoff could not be loaded:", err);
          setDisplacedOwnProject(false);
        }
      }

      if (!loaded && savedWorkspaceStr) {
        try {
          const parsed = JSON.parse(savedWorkspaceStr);
          // A save with no blocks in it is not a project. Deleting the last
          // block autosaves `{}`, and counting that as "has code" left the
          // canvas blank on every refresh from then on, with no way back to
          // the starter program - so fall through to it instead.
          if (parsed?.blocks?.blocks?.length) {
            Blockly.serialization.workspaces.load(parsed, workspace);
            loaded = true;
          }
        } catch (e) {}
      }

      if (!loaded) {
        const initialJson = {
          blocks: {
            languageVersion: 0,
            blocks: [
              {
                type: "project_info",
                x: 320,
                y: 60,
                fields: {
                  AUTHOR: "User",
                  DESCRIPTION: "My project"
                }
              },
              {
                type: "titan_start",
                x: 320,
                y: 200,
                inputs: {
                  DO: {
                    block: {
                      type: "titan_repeat_while",
                      fields: { MODE: "WHILE" },
                      inputs: {
                        BOOL: {
                          block: {
                            type: "logic_boolean",
                            fields: { BOOL: "TRUE" }
                          }
                        },
                        DO: {
                          block: {
                            type: "titan_print",
                            inputs: {
                              TEXT: {
                                shadow: {
                                  type: "titan_text",
                                  fields: { TEXT: "trg" }
                                }
                              }
                            },
                            next: {
                              block: {
                                type: "titan_wait",
                                fields: {
                                  TIME: 1,
                                  UNIT: "SECONDS"
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            ]
          }
        };

        try {
          Blockly.serialization.workspaces.load(initialJson, workspace);
        } catch (err) {
          console.warn("Initial block load warning:", err);
        }
      }

      // Ensure flyout scale is strictly fixed at 0.85 independent of main canvas zoom
      const FIXED_FLYOUT_SCALE = 0.85;

      const fixFlyout = () => {
        const fl = workspace.getFlyout() || workspace.getToolbox()?.getFlyout();
        if (fl) {
          fl.autoClose = true;
          if (fl.workspace_) {
            fl.workspace_.scale = FIXED_FLYOUT_SCALE;
            // Lock flyout workspace scale so it stays fixed regardless of main canvas zoom
            fl.workspace_.setScale = function() {
              this.scale = FIXED_FLYOUT_SCALE;
              Blockly.WorkspaceSvg.prototype.setScale.call(this, FIXED_FLYOUT_SCALE);
            };
          }

          if (!fl._titanScrollFixed) {
            const origShow = fl.show ? fl.show.bind(fl) : null;
            if (origShow) {
              fl.show = function(xmlList) {
                origShow(xmlList);
                if (this.workspace_) {
                  this.workspace_.scale = FIXED_FLYOUT_SCALE;
                  Blockly.WorkspaceSvg.prototype.setScale.call(this.workspace_, FIXED_FLYOUT_SCALE);
                  if (typeof this.reflow === 'function') {
                    this.reflow();
                  }
                }
                if (this.scrollbar_) {
                  try {
                    this.scrollbar_.setVisible(true);
                    this.scrollbar_.resize();
                  } catch (e) {}
                }
              };
            }

            const origReflow = fl.reflow ? fl.reflow.bind(fl) : null;
            if (origReflow) {
              fl.reflow = function() {
                if (this.workspace_) {
                  this.workspace_.scale = FIXED_FLYOUT_SCALE;
                }
                origReflow();
                if (this.workspace_) {
                  this.workspace_.scale = FIXED_FLYOUT_SCALE;
                  Blockly.WorkspaceSvg.prototype.setScale.call(this.workspace_, FIXED_FLYOUT_SCALE);
                }
                if (this.scrollbar_) {
                  try {
                    this.scrollbar_.setVisible(true);
                    this.scrollbar_.resize();
                  } catch (e) {}
                }
              };
            }

            // Stop wheel events over the flyout from zooming or panning the main canvas
            if (fl.svgGroup_) {
              fl.svgGroup_.addEventListener('wheel', (evt) => {
                evt.stopPropagation();
              }, { passive: false });
            }

            fl._titanScrollFixed = true;
          }
        }
      };
      fixFlyout();

      const closeFlyout = () => {
        const tb = workspace.getToolbox();
        const fl = workspace.getFlyout() || tb?.getFlyout();
        if (tb) tb.clearSelection();
        if (fl) {
          fl.hide();
          if (typeof fl.setVisible === 'function') fl.setVisible(false);
          if (fl.scrollbar_) {
            try {
              fl.scrollbar_.setVisible(false);
            } catch (e) {}
          }
        }
        setSelectedCategory(null);
      };

      // Generate Python code on change & handle blockly events
      const updateCode = (e) => {
        try {
          const code = generateTitanWorkspaceCode(workspace);
          setPythonCode(code);
          // Auto-persist workspace state
          const state = Blockly.serialization.workspaces.save(workspace);
          localStorage.setItem("titan_auto_workspace", JSON.stringify(state));
        } catch (err) {
          console.error("Generator error:", err);
        }
        try {
          const hasUndo = Boolean(workspace.undoStack_ && workspace.undoStack_.length > 0);
          const hasRedo = Boolean(workspace.redoStack_ && workspace.redoStack_.length > 0);
          setCanUndo(hasUndo);
          setCanRedo(hasRedo);
        } catch (e) {}

        // Close flyout when a block is created, moved, or clicked on workspace
        if (e && (
          e.type === Blockly.Events.BLOCK_CREATE ||
          (e.type === Blockly.Events.BLOCK_DRAG && !e.isStart) ||
          e.type === Blockly.Events.BLOCK_MOVE ||
          e.type === Blockly.Events.CLICK ||
          e.type === Blockly.Events.SELECTED
        )) {
          closeFlyout();
        }
      };

      workspace.addChangeListener(updateCode);
      updateCode();

      // Close flyout whenever clicking on the workspace canvas or outside
      const handleWorkspaceClick = (evt) => {
        const target = evt.target;
        if (target && target.closest) {
          if (
            target.closest('.category-pill') ||
            target.closest('.blocklyFlyout') ||
            target.closest('.blocklyDropdownMenu') ||
            target.closest('.blocklyWidgetDiv') ||
            target.closest('.serial-panel') ||
            target.closest('.action-btn')
          ) {
            return;
          }
        }
        closeFlyout();
      };

      window.addEventListener('pointerdown', handleWorkspaceClick, { capture: true });
      window.addEventListener('mousedown', handleWorkspaceClick, { capture: true });

      Blockly.svgResize(workspace);
    }, 100);

    return () => {
      clearTimeout(timeout);
      window.removeEventListener('pointerdown', () => {}, { capture: true });
      window.removeEventListener('mousedown', () => {}, { capture: true });
      if (workspaceRef.current) {
        workspaceRef.current.dispose();
        workspaceRef.current = null;
      }
    };
  }, [isOpen]);

  // Handle automatic workspace SVG resizing on container size changes & window resize
  useEffect(() => {
    if (!blocklyDivRef.current || !isOpen) return;

    const resizeWorkspace = () => {
      if (workspaceRef.current) {
        try {
          Blockly.svgResize(workspaceRef.current);
        } catch (e) {}
      }
    };

    const ro = new ResizeObserver(() => {
      resizeWorkspace();
    });
    ro.observe(blocklyDivRef.current);

    window.addEventListener('resize', resizeWorkspace);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', resizeWorkspace);
    };
  }, [isOpen]);

  // Trigger SVG resize smoothly during Python Code Drawer and Serial Monitor transitions
  useEffect(() => {
    if (!workspaceRef.current) return;

    try {
      Blockly.svgResize(workspaceRef.current);
    } catch (e) {}

    const t1 = setTimeout(() => {
      if (workspaceRef.current) Blockly.svgResize(workspaceRef.current);
    }, 50);
    const t2 = setTimeout(() => {
      if (workspaceRef.current) Blockly.svgResize(workspaceRef.current);
    }, 150);
    const t3 = setTimeout(() => {
      if (workspaceRef.current) Blockly.svgResize(workspaceRef.current);
    }, 300);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [showPythonDrawer, showSerialMonitor]);

  // Put the student's own project back after a lab import displaced it. The
  // copy was taken before the lab blocks were loaded; clearing first because
  // the canvas is not empty by this point.
  const restoreOwnProject = () => {
    const workspace = workspaceRef.current;
    const saved = localStorage.getItem("titan_workspace_before_lab");
    if (!workspace || !saved) {
      setDisplacedOwnProject(false);
      return;
    }
    try {
      workspace.clear();
      Blockly.serialization.workspaces.load(JSON.parse(saved), workspace);
      // The change listener re-saves it to titan_auto_workspace, so the
      // autosave is repaired as well as the canvas.
      setDisplacedOwnProject(false);
    } catch (err) {
      console.warn("Could not restore the previous workspace:", err);
    }
  };

  // Handle Category Selection with toggle (click to open, click again to close)
  const handleCategoryClick = (cat) => {
    if (!workspaceRef.current) return;
    const toolbox = workspaceRef.current.getToolbox();
    const flyout = workspaceRef.current.getFlyout() || toolbox?.getFlyout();

    if (selectedCategory === cat.name) {
      setSelectedCategory(null);
      if (toolbox) toolbox.clearSelection();
      if (flyout) {
        flyout.hide();
        if (typeof flyout.setVisible === 'function') flyout.setVisible(false);
        if (flyout.scrollbar_) {
          try {
            flyout.scrollbar_.setVisible(false);
          } catch (e) {}
        }
      }
      return;
    }

    setSelectedCategory(cat.name);
    if (toolbox) {
      const items = toolbox.getToolboxItems();
      const targetIndex = items.findIndex(item => {
        const name = (typeof item.getName === 'function') ? item.getName() : (item.name_ || item.name);
        const id = (typeof item.getId === 'function') ? item.getId() : (item.id_ || item.customId);
        const defName = item.toolboxItemDef_?.name;
        const defId = item.toolboxItemDef_?.customId;

        // Compared case- and whitespace-insensitively: the rail and the toolbox
        // are separate lists, and a stray capital used to mean a category simply
        // never opened. The audio/sound pair is aliased because the two files
        // disagreed on that name for a while - a saved workspace or an older
        // toolbox can still carry either.
        const n = (name || '').trim().toLowerCase();
        const dN = (defName || '').trim().toLowerCase();
        const targetN = (cat.name || '').trim().toLowerCase();
        const i = (id || '').trim().toLowerCase();
        const dI = (defId || '').trim().toLowerCase();
        const targetI = (cat.customId || '').trim().toLowerCase();

        return (
          n === targetN ||
          dN === targetN ||
          i === targetI ||
          dI === targetI ||
          (targetI === 'audio' && (i === 'sound' || dI === 'sound' || n === 'sound' || dN === 'sound')) ||
          (targetI === 'sound' && (i === 'audio' || dI === 'audio' || n === 'audio' || dN === 'audio'))
        );
      });

      if (targetIndex !== -1) {
        toolbox.selectItemByPosition(targetIndex);
        const fl = workspaceRef.current?.getFlyout() || toolbox?.getFlyout();
        if (fl && fl.workspace_) {
          fl.workspace_.scale = 0.85;
          Blockly.WorkspaceSvg.prototype.setScale.call(fl.workspace_, 0.85);
          if (typeof fl.reflow === 'function') fl.reflow();
          if (fl.scrollbar_) {
            try {
              fl.scrollbar_.setVisible(true);
              fl.scrollbar_.resize();
            } catch (e) {}
          }
        }
      }
    }
  };

  const handleUndo = () => {
    if (workspaceRef.current) {
      workspaceRef.current.undo(false);
    }
  };

  const handleRedo = () => {
    if (workspaceRef.current) {
      workspaceRef.current.undo(true);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(pythonCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Save Project to local file and storage
  const handleSaveProject = () => {
    if (!workspaceRef.current) return;
    try {
      const workspaceState = Blockly.serialization.workspaces.save(workspaceRef.current);
      const projectPayload = {
        format: "LOF_TITAN_PROJECT",
        version: "1.0",
        date: new Date().toISOString(),
        blocks: workspaceState,
        pythonCode: pythonCode
      };

      const jsonStr = JSON.stringify(projectPayload, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `titan_block_code_${new Date().toISOString().slice(0, 10)}.titan`;
      link.click();
      URL.revokeObjectURL(url);

      localStorage.setItem("titan_saved_project", jsonStr);
      setSaveStatus("Saved!");
      setTimeout(() => setSaveStatus(null), 2500);
    } catch (e) {
      console.error("Save error:", e);
      alert("Failed to save project: " + e.message);
    }
  };

  // Open / Load saved project file
  const handleFileLoad = (e) => {
    const file = e.target.files?.[0];
    if (!file || !workspaceRef.current) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const raw = event.target.result;
        const data = JSON.parse(raw);
        const blocksData = data.blocks || data;
        workspaceRef.current.clear();
        Blockly.serialization.workspaces.load(blocksData, workspaceRef.current);
        setSaveStatus("Loaded!");
        setTimeout(() => setSaveStatus(null), 2500);
      } catch (err) {
        console.error("Load file error:", err);
        alert("Invalid project file: " + err.message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleUploadToTitan = () => {
    if (onUploadCode) {
      // Generate from the workspace first, so the board runs what is on the
      // canvas right now. pythonCode only refreshes when the Python drawer is
      // opened, so uploading straight from it could flash stale code.
      if (workspaceRef.current) {
        const freshCode = generateTitanWorkspaceCode(workspaceRef.current);
        setPythonCode(freshCode);
        onUploadCode(freshCode);
      } else {
        onUploadCode(pythonCode);
      }
    }
  };

  const handleSendSerialCommand = (e) => {
    e.preventDefault();
    if (!serialInput.trim() || !device) return;
    device.writeToSerial(serialInput + '\r\n');
    setSerialInput('');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 top-[var(--app-nav-h,0px)] z-[150] flex items-center justify-center backdrop-blur-md bg-slate-900/60 transition-all duration-300">
      
      {/* Hidden File Input for Opening Saved Projects */}
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileLoad} 
        accept=".titan,.json" 
        className="hidden" 
      />

      {/* Main Glassmorphic Container Card (Lunar Light Theme) */}
      <div className="relative w-full h-full flex flex-col bg-canvas overflow-hidden">
        
        {/* Top Header Bar - Intelligent Responsive Layout */}
        <div className="flex flex-col xl:flex-row items-center xl:justify-between border-b border-line/80 bg-white/90 backdrop-blur-md shrink-0 z-20">
          
          {/* Title row, shown at every width. The BLOCK CODE heading sits left;
              on mobile/tablet the close button sits opposite it, and on desktop
              that button is hidden here because the toolbar carries its own, so
              the row collapses to the heading alone. h-12 on mobile and xl:h-16
              on desktop match the toolbar's height, so both sides of the bar
              share one baseline. */}
          <div className="flex items-center justify-between w-full xl:w-auto h-12 xl:h-16 px-3 sm:px-5">
            <h2 className="font-heading font-black text-lg sm:text-xl tracking-wider text-navy dark:text-heading whitespace-nowrap">
              BLOCK CODE
            </h2>
            {/* Close Button (Visible only on Mobile/Tablet in top row) */}
            <button 
              onClick={onClose} 
              className="xl:hidden p-1.5 hover:bg-slate-200 text-slate-500 hover:text-slate-800 rounded-full transition-colors"
              title="Close Workspace"
            >
              <X size={20} />
            </button>
          </div>

          {/* Action Toolbar (scrolls horizontally on mobile, single row on desktop).
              py-2.5 gives the controls equal space above and below on mobile - it
              previously had pb-2 only, so they sat flush against the row above.
              On desktop xl:h-16 restores the header height the brand used to set
              and items-center on the parent centres the controls in it; without
              it the buttons touched both borders. */}
          <div className="flex items-center gap-2 sm:gap-3 w-full xl:w-auto overflow-x-auto scrollbar-hide px-3 sm:px-5 py-2.5 xl:py-0 xl:h-16 shrink-0">
            
            {/* Center: Frosted Undo / Redo & Save / Load Project Tools */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Undo / Redo Glass Pill */}
              <div className="frosted-pill px-2.5 py-1 rounded-full flex items-center gap-2 text-slate-500 bg-slate-50 border border-slate-200 shrink-0">
                <button 
                  onClick={handleUndo} 
                  disabled={!canUndo}
                  className={`hover:text-slate-800 transition-colors p-1 rounded-full ${!canUndo ? 'opacity-40 cursor-not-allowed' : 'hover:bg-slate-100'}`}
                  title="Undo"
                >
                  <RotateCcw size={14} />
                </button>
                <div className="w-px h-3.5 bg-slate-300" />
                <button 
                  onClick={handleRedo} 
                  disabled={!canRedo}
                  className={`hover:text-slate-800 transition-colors p-1 rounded-full ${!canRedo ? 'opacity-40 cursor-not-allowed' : 'hover:bg-slate-100'}`}
                  title="Redo"
                >
                  <RotateCw size={14} />
                </button>
              </div>

              {/* Save / Open Project Pill */}
              <div className="frosted-pill px-3 py-1 rounded-full flex items-center gap-2.5 text-slate-600 bg-slate-50 border border-slate-200 shrink-0">
                <button 
                  onClick={handleSaveProject}
                  className="flex items-center gap-1.5 text-xs font-semibold hover:text-blue-600 transition-colors"
                  title="Save Block Code to File (.titan)"
                >
                  {saveStatus === "Saved!" ? <Check size={13} className="text-emerald-500" /> : <Save size={13} className="text-blue-500" />}
                  <span>{saveStatus || "Save"}</span>
                </button>
                <div className="w-px h-3.5 bg-slate-300" />
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 text-xs font-semibold hover:text-purple-600 transition-colors"
                  title="Open Saved Project File"
                >
                  <FolderOpen size={13} className="text-purple-500" />
                  <span>Open</span>
                </button>
              </div>
            </div>

            <div className="w-px h-5 bg-slate-200 mx-1 shrink-0" />

            {/* Run / Start Button */}
            <button 
              onClick={() => device?.sendCommand ? device.sendCommand('RUN') : null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 border border-emerald-300 transition-all shadow-sm active:scale-95 shrink-0"
              title="Execute active Python code on LOF TITAN"
            >
              <Play size={13} className="fill-current text-emerald-500" />
              <span>Run</span>
            </button>

            {/* Stop Button */}
            <button 
              onClick={() => device?.sendCommand ? device.sendCommand('STOP') : null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 border border-rose-300 transition-all shadow-sm active:scale-95 shrink-0"
              title="Stop Rover / Program"
            >
              <Square size={12} className="fill-current text-rose-500" />
              <span>Stop</span>
            </button>

            {/* Reset Button */}
            <button 
              onClick={() => device?.sendCommand ? device.sendCommand('RESET') : null}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200 transition-all active:scale-95 shrink-0"
              title="Soft Reset TITAN"
            >
              <RotateCcw size={12} />
              <span className="hidden xl:inline">Reset</span>
            </button>

            {/* Serial Monitor Toggle Button */}
            <button 
              onClick={() => setShowSerialMonitor(!showSerialMonitor)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all border shrink-0 ${
                showSerialMonitor 
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' 
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
              title="Open Live Serial REPL Monitor"
            >
              <Terminal size={14} className={showSerialMonitor ? 'text-white' : 'text-emerald-500'} />
              <span className="hidden xl:inline">Serial</span>
            </button>

            {/* Python Code Drawer Toggle */}
            <button 
              onClick={() => setShowPythonDrawer(!showPythonDrawer)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all border shrink-0 ${
                showPythonDrawer 
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm' 
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
              title="Toggle Python Code Inspector"
            >
              <Code size={14} className={showPythonDrawer ? 'text-white' : 'text-blue-500'} />
              <span className="hidden xl:inline">Python</span>
            </button>

            {/* Simulate on a virtual TITAN. Generates from the workspace first so
                the simulator runs what is on the canvas right now, not whatever
                was last pushed to the Python drawer. */}
            <button
              onClick={() => {
                if (workspaceRef.current) {
                  setPythonCode(generateTitanWorkspaceCode(workspaceRef.current));
                }
                setShowSimulator(true);
              }}
              className="lof-primary flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold text-white shadow-md hover:shadow-[0_0_15px_rgba(16,185,129,0.4)] transition-all active:scale-95 shrink-0 cursor-pointer"
              title="Open the interactive LOF TITAN visual simulator"
            >
              <Play size={13} fill="currentColor" />
              <span>Simulate</span>
            </button>

            {/* Run on TITAN Button */}
            <button 
              onClick={handleUploadToTitan}
              className="lof-primary flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold text-white shadow-md hover:shadow-lg transition-all active:scale-95 shrink-0"
              title="Deploy and Upload MicroPython code directly to LOF TITAN"
            >
              <Upload size={13} />
              <span>Run on TITAN</span>
            </button>

            {/* Close Button (Visible only on Desktop in toolbar) */}
            <button 
              onClick={onClose} 
              className="hidden xl:flex p-1.5 hover:bg-slate-200 text-slate-500 hover:text-slate-800 rounded-full transition-colors shrink-0"
              title="Close Workspace"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content Area: Sidebar + Workspace + Drawers */}
        <div className="flex-1 flex overflow-hidden relative">
          
          {/* Left Custom Sidebar (Clean White Theme) */}
          <div className="w-[64px] sm:w-[248px] shrink-0 bg-white border-r border-line flex flex-col justify-between relative overflow-hidden select-none z-10">
            
            {/* Category List */}
            <div className="flex-1 overflow-y-auto px-1.5 sm:px-3 py-3 space-y-1.5 scrollbar-thin scrollbar-thumb-slate-200">
              {categories.map((cat) => {
                const IconComponent = cat.icon;
                const isActive = selectedCategory === cat.name;
                // Only the brand label follows the theme. Every other
                // category keeps its own colour, which reads the same in
                // both themes.
                const isBrand = cat.name === 'LOF TITAN';
                return (
                  <button
                    key={cat.name}
                    onClick={() => handleCategoryClick(cat)}
                    title={cat.name}
                    className={`category-pill w-full flex items-center justify-center sm:justify-between px-2 sm:px-3 py-2.5 rounded-xl text-sm font-semibold border transition-all text-left ${
                      isActive 
                        ? 'bg-slate-50 shadow-[0_2px_8px_rgba(148,163,184,0.2)] border-slate-200' 
                        : 'bg-transparent border-transparent hover:bg-slate-50/70 hover:border-slate-200/60'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div 
                        className="w-6 h-6 rounded-lg flex items-center justify-center"
                        style={{ color: cat.color }}
                      >
                        <IconComponent size={18} strokeWidth={2.2} />
                      </div>
                      {/* Below sm the sidebar is a 64px icon rail; the label would
                          not fit, so the icon carries the meaning and title=
                          provides the name on hover/long-press. */}
                      <span
                        className={`hidden sm:inline whitespace-nowrap ${isBrand ? 'text-muted' : ''}`}
                        /* muted is a semantic grey with its own value in
                           each theme, so one class covers both - no dark:
                           variant needed. The brand label carries no
                           inline colour because an inline style would
                           outrank the class and pin it to one tone. The
                           other categories are unchanged. */
                        style={isBrand ? undefined : { color: cat.color }}
                      >
                        {cat.name}
                      </span>
                    </div>

                    {cat.hasChevron && (
                      <ChevronRight size={14} className="hidden sm:block text-slate-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center Workspace + Embedded Serial Monitor Layout */}
          <div className="flex-1 flex flex-col relative overflow-hidden bg-subtle">
            
            {/* Center Blockly Workspace */}
            <div className="flex-1 relative lunar-blockly-wrapper">
              <div ref={blocklyDivRef} className="absolute inset-0" />

              {/* A lab's blocks have replaced what was saved here. Floated over
                  the canvas rather than placed above it so it costs the
                  workspace no height, and offers the way back: the import is
                  otherwise a silent, unundoable overwrite of a student's own
                  project. */}
              {displacedOwnProject && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100%-1.5rem)] flex items-center gap-3 pl-4 pr-2.5 py-2.5 rounded-xl bg-panel border border-line shadow-lg animate-fade-in">
                  <span className="text-xs sm:text-sm font-semibold text-ink">
                    Opened the lab&rsquo;s blocks. Your own project is saved.
                  </span>
                  <button
                    onClick={restoreOwnProject}
                    className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-brand hover:bg-brand-700 transition-colors cursor-pointer flex items-center gap-1.5 active:scale-95"
                  >
                    <RotateCcw size={13} />
                    <span className="whitespace-nowrap">Restore mine</span>
                  </button>
                  <button
                    onClick={() => setDisplacedOwnProject(false)}
                    aria-label="Dismiss"
                    className="shrink-0 p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle transition-colors cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
            </div>

            {/* Integrated Serial Monitor Bottom Panel */}
            {showSerialMonitor && (
              <div className="serial-panel h-56 bg-[#0A1120] border-t border-slate-700/80 flex flex-col z-20 shadow-[0_-5px_25px_rgba(0,0,0,0.3)] animate-fade-in shrink-0">
                
                {/* Serial Bar Header */}
                <div className="px-4 py-2 bg-[#111A2D] border-b border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Terminal size={15} className="text-emerald-400" />
                    <span className="text-xs font-bold text-slate-200">TITAN Serial REPL Monitor</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                      device?.status === 'CONNECTED_IDLE' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-300'
                    }`}>
                      {device?.deviceName || device?.status || 'Device'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setAutoScroll(!autoScroll)}
                      className={`text-[11px] px-2 py-0.5 rounded flex items-center gap-1.5 transition-colors ${
                        autoScroll ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                      }`}
                      title="Toggle auto-scroll"
                    >
                      <div className={`w-1.5 h-1.5 rounded-full ${autoScroll ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                      <span>Scroll</span>
                    </button>

                    <button
                      onClick={() => device?.clearConsole ? device.clearConsole() : null}
                      className="p-1 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 rounded transition-colors"
                      title="Clear Console Output"
                    >
                      <Trash2 size={14} />
                    </button>

                    <button
                      onClick={() => setShowSerialMonitor(false)}
                      className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded transition-colors"
                      title="Close Serial Monitor"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>

                {/* Serial Console Stream Output */}
                <div className="flex-1 p-3 overflow-y-auto font-mono text-xs text-emerald-400 selection:bg-emerald-500/30" ref={consoleBottomRef}>
                  {!device?.consoleOutput || device.consoleOutput.length === 0 ? (
                    <div className="text-slate-500 italic">Waiting for REPL serial output from LOF TITAN...</div>
                  ) : (
                    <pre className="whitespace-pre-wrap break-all leading-relaxed">{device.consoleOutput}</pre>
                  )}
                </div>

                {/* Serial Command Input Form */}
                <form onSubmit={handleSendSerialCommand} className="p-2 bg-[#111A2D] border-t border-slate-800 flex gap-2">
                  <input
                    type="text"
                    value={serialInput}
                    onChange={(e) => setSerialInput(e.target.value)}
                    placeholder="Send command to TITAN REPL..."
                    className="flex-1 bg-[#0A1120] text-slate-100 text-xs px-3 py-1.5 rounded-lg border border-slate-700/60 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                  <button
                    type="submit"
                    className="lof-primary px-3 py-1.5 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
                  >
                    <Send size={12} />
                    <span>Send</span>
                  </button>
                </form>

              </div>
            )}

          </div>

          {/* Right Slide-over Python Code Drawer */}
          {showPythonDrawer && (
            <div className="absolute inset-0 w-full sm:static sm:w-[420px] bg-[#111A2D] text-slate-200 border-l border-slate-800 flex flex-col z-30 sm:z-20 animate-fade-in shadow-2xl shrink-0">
              
              <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-900/80">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-300">
                  <Code size={16} className="text-sky-400" />
                  <span>Generated MicroPython Code</span>
                </div>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={handleCopyCode}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                  >
                    {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button 
                    onClick={() => setShowPythonDrawer(false)}
                    className="text-slate-400 hover:text-white p-1 rounded-md transition-colors"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              <div className="flex-1 p-4 overflow-auto font-mono text-xs leading-relaxed text-sky-200 bg-[#0A1120]">
                <pre className="whitespace-pre-wrap selection:bg-sky-500/30">
                  {pythonCode || "# Add blocks connected to TITAN Start to generate MicroPython code"}
                </pre>
              </div>

              <div className="p-3 border-t border-slate-800 bg-slate-900/90 flex gap-2">
                <button
                  onClick={handleUploadToTitan}
                  className="lof-primary border flex-1 py-2 rounded-lg text-white text-xs font-bold transition-all flex items-center justify-center gap-2 active:scale-95"
                >
                  <Upload size={14} />
                  <span>Run on TITAN</span>
                </button>
              </div>
            </div>
          )}

        </div>
      </div>

      <TitanSimulatorModal
        isOpen={showSimulator}
        onClose={() => setShowSimulator(false)}
        workspace={workspaceRef.current}
        pythonCode={pythonCode}
        sourceTitle="Blockly Workspace"
      />
    </div>
  );
}
