import { useEffect, useRef } from 'react';
import * as Blockly from 'blockly';
import 'blockly/blocks';
import * as En from 'blockly/msg/en';

import { registerCustomBlocks } from '../blockly/blocks/customBlocks';
import {
  registerPythonGenerators,
  generateTitanWorkspaceCode,
} from '../blockly/generators/pythonGenerator';
import { currentBlocklyTheme } from '../blockly/theme/lunarTheme';
import { toolboxDefinition } from '../blockly/toolbox/toolboxDefinition';
import '../blockly/blocklyCustom.css';

/**
 * A live Blockly workspace for a component lab.
 *
 * Same blocks, theme, toolbox and Python generator as Block Studio, so a lab is
 * not a second block system to keep in step - it is the same one, smaller.
 *
 * Unlike BlocklyIDE this deliberately keeps NO localStorage: a lab is a scratch
 * space for one experiment, and autosaving it would overwrite the student's
 * actual Block Studio project.
 */

// Registration is global to Blockly and must happen once per page, not per
// mount - re-registering throws on the second lab you open.
let registered = false;
function ensureBlockly() {
  if (registered) return;
  Blockly.setLocale(En);
  registerCustomBlocks();
  registerPythonGenerators();
  registered = true;
}

export function LabBlockCanvas({ program, onCodeChange, onProgramChange, className = '' }) {
  const hostRef = useRef(null);
  // Held in refs so a new callback identity does not tear down the workspace
  // and throw away whatever the student has just dragged.
  const onCodeChangeRef = useRef(onCodeChange);
  onCodeChangeRef.current = onCodeChange;
  const onProgramChangeRef = useRef(onProgramChange);
  onProgramChangeRef.current = onProgramChange;

  useEffect(() => {
    ensureBlockly();
    const host = hostRef.current;
    if (!host) return undefined;

    const workspace = Blockly.inject(host, {
      toolbox: toolboxDefinition,
      theme: currentBlocklyTheme(),
      renderer: 'zelos',
      grid: { spacing: 24, length: 2, colour: '#8A94AB', snap: true },
      zoom: {
        controls: true,
        wheel: true,
        // Only the scale before fitProgram runs. A fixed guess cannot suit
        // every lab - the longer seeds are eight statements deep and ran off
        // the bottom at 0.9 - so the real starting scale is measured below.
        startScale: 0.9,
        maxScale: 2.5,
        minScale: 0.4,
        scaleSpeed: 1.1,
      },
      trashcan: true,
      move: { scrollbars: { horizontal: true, vertical: true }, drag: true, wheel: false },
    });

    if (program) {
      try {
        Blockly.serialization.workspaces.load(program, workspace);
      } catch {
        // A malformed seed must leave the student an empty canvas, not a dead one.
      }
    }

    const emit = () => {
      // Mid-drag the tree is half-connected and the generated Python is
      // meaningless, so wait for the block to land.
      if (workspace.isDragging()) return;
      try {
        onCodeChangeRef.current?.(generateTitanWorkspaceCode(workspace));
      } catch {
        // A generator error should not take the canvas down with it.
      }
      try {
        // The blocks themselves, not the Python they generate. Only a
        // serialized workspace can be loaded back into a Blockly canvas, and
        // that is what 'Open in Full Block Studio' carries across - so what
        // the student has dragged here travels with it, not just the seed.
        onProgramChangeRef.current?.(Blockly.serialization.workspaces.save(workspace));
      } catch {
        // Likewise: a serialization failure must not take the canvas down.
      }
    };
    emit();
    workspace.addChangeListener(emit);

    // Blockly measures its host once, at inject. The lab panel is still
    // animating in at that point and can be resized afterwards, so re-measure
    // on settle and on every resize - otherwise blocks render offset from the
    // pointer and dragging feels broken.
    const resize = () => Blockly.svgResize(workspace);
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    // Follow the app's light/dark switch, the same way Block Studio does.
    // currentBlocklyTheme() above is read once at inject, so without this a
    // lab kept whatever theme was active when it opened - a canvas left dark
    // on a light page if the student switched while the lab was up.
    const themeObserver = new MutationObserver(() => {
      workspace.setTheme(currentBlocklyTheme());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    // Scale the seeded program to the panel so the whole thing is visible
    // without scrolling. It waits for the same settle as the resize above:
    // zoomToFit measures the viewport, and before the panel has reached its
    // final size it would fit the blocks to the wrong box.
    const fitProgram = () => {
      resize();
      // An empty canvas has nothing to fit.
      if (!workspace.getTopBlocks(false).length) return;
      workspace.zoomToFit();
      // zoomToFit scales up as readily as down, as far as maxScale, so a
      // short lab would otherwise open magnified. Natural size is the cap.
      if (workspace.getScale() > 1) workspace.setScale(1);
      workspace.scrollCenter();
    };
    const settle = setTimeout(fitProgram, 80);

    return () => {
      clearTimeout(settle);
      observer.disconnect();
      themeObserver.disconnect();
      workspace.dispose();
    };
  }, [program]);

  return <div ref={hostRef} className={className} />;
}
