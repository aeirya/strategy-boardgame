import type { OrderKind, UnitType } from "@tabletop/rules";
import { useState, type CSSProperties, type PointerEvent } from "react";
import type { MapPoint } from "./visualMap";
import { IconDesignPaths, boardIconStorageKey, cloneIconDesign, cloneIconDesignLibrary, defaultBoardIconDesigns, defaultOrderIconDesigns, defaultUnitIconDesigns, iconDesignToPath, loadIconDesigns, orderIconStorageKey, roundIconCoordinate, unitIconStorageKey, unitIconVersionEvent, type IconDesign, type IconDesignLibrary, type IconShape } from "./icons";
import { boardIconKinds, boardIconLabel, orderKinds, orderLabel, unitLabel, unitTypes, type BoardIconKind } from "./labels";

type EditableIconTarget =
  | { group: "units"; key: UnitType; label: string }
  | { group: "orders"; key: OrderKind; label: string }
  | { group: "board"; key: BoardIconKind; label: string };

export function IconDesigner({ onClose }: { onClose: () => void }) {
  const [selectedTarget, setSelectedTarget] = useState<EditableIconTarget>({ group: "units", key: "infantry", label: unitLabel("infantry") });
  const [designs, setDesigns] = useState(loadIconDesigns);
  const [history, setHistory] = useState<IconDesignLibrary[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const [importMessage, setImportMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const design = getEditableIconDesign(designs, selectedTarget);
  const targetGroups: Array<{ group: EditableIconTarget["group"]; label: string; targets: EditableIconTarget[] }> = [
    { group: "units", label: "Units", targets: unitTypes.map((key) => ({ group: "units", key, label: unitLabel(key) })) },
    { group: "orders", label: "Action Tokens", targets: orderKinds.map((key) => ({ group: "orders", key, label: orderLabel(key) })) },
    { group: "board", label: "Map & Tracks", targets: boardIconKinds.map((key) => ({ group: "board", key, label: boardIconLabel(key) })) }
  ];

  function rememberState() {
    setHistory((entries) => [...entries, cloneIconDesignLibrary(designs)]);
  }

  function updateSelected(next: IconDesign) {
    setSaved(false);
    setDesigns((current) => setEditableIconDesign(current, selectedTarget, next));
  }

  function updatePrimaryShape(next: IconDesign) {
    const shapes = design.shapes?.length
      ? [{ ...design.shapes[0], points: next.points, closed: next.closed }, ...design.shapes.slice(1)]
      : undefined;
    updateSelected({ ...next, shapes });
  }

  function save() {
    window.localStorage.setItem(unitIconStorageKey, JSON.stringify(designs.units));
    window.localStorage.setItem(orderIconStorageKey, JSON.stringify(designs.orders));
    window.localStorage.setItem(boardIconStorageKey, JSON.stringify(designs.board));
    window.dispatchEvent(new Event(unitIconVersionEvent));
    setSaved(true);
  }

  function resetSelected() {
    rememberState();
    const defaultDesign = selectedTarget.group === "units"
      ? defaultUnitIconDesigns[selectedTarget.key]
      : selectedTarget.group === "orders"
        ? defaultOrderIconDesigns[selectedTarget.key]
        : defaultBoardIconDesigns[selectedTarget.key];
    updateSelected(cloneIconDesign(defaultDesign));
  }

  function clearSelected() {
    rememberState();
    updateSelected({ closed: design.closed, points: [] });
  }

  function undo() {
    setHistory((entries) => {
      const previous = entries.at(-1);
      if (!previous) return entries;
      setDesigns(previous);
      return entries.slice(0, -1);
    });
  }

  async function importFromClipboard() {
    try {
      const clipboardText = await navigator.clipboard.readText();
      const imported = parseClipboardIcon(clipboardText);
      rememberState();
      updateSelected(imported);
      setImportMessage({
        kind: "success",
        text: imported.shapes ? `Imported ${imported.shapes.length} shapes` : `Imported ${imported.points.length} points`
      });
    } catch (error) {
      setImportMessage({
        kind: "error",
        text: error instanceof Error ? error.message : "Could not read an SVG path from the clipboard."
      });
    }
  }

  function addPoint(event: PointerEvent<SVGSVGElement>) {
    rememberState();
    updatePrimaryShape({ ...design, points: [...design.points, pointerToIconPoint(event)] });
  }

  function movePoint(event: PointerEvent<SVGSVGElement>) {
    if (dragIndex === null) return;
    const nextPoints = design.points.map((point, index) => index === dragIndex ? pointerToIconPoint(event) : point);
    updatePrimaryShape({ ...design, points: nextPoints });
  }

  const previewPath = design.shapes?.length
    ? design.shapes.map(iconDesignToPath).join("\n")
    : iconDesignToPath(design);

  return (
    <section id="icon-designer" className="panel icon-designer" aria-label="Icon designer">
      <div className="panel-heading designer-heading">
        <p className="eyebrow">Tool</p>
        <h2>Icon Designer</h2>
        <button onClick={onClose} aria-label="Close icon designer">Close</button>
      </div>
      <div className="designer-shell">
        <aside className="designer-list" aria-label="Unit icons">
          {targetGroups.map((group) => (
            <div key={group.group} className="designer-target-group">
              <strong>{group.label}</strong>
              {group.targets.map((target) => (
                <button
                  key={`${target.group}-${target.key}`}
                  className={selectedTarget.group === target.group && selectedTarget.key === target.key ? "selected" : ""}
                  onClick={() => setSelectedTarget(target)}
                >
                  <svg viewBox="-18 -18 36 36" aria-hidden="true">
                    <IconDesignPaths design={getEditableIconDesign(designs, target)} />
                  </svg>
                  <span>{target.label}</span>
                </button>
              ))}
            </div>
          ))}
        </aside>
        <div className="designer-stage">
          <svg
            className="point-canvas"
            viewBox="-20 -20 40 40"
            onPointerDown={addPoint}
            onPointerMove={movePoint}
            onPointerUp={() => setDragIndex(null)}
            onPointerLeave={() => setDragIndex(null)}
          >
            <defs>
              <pattern id="iconGrid" width="4" height="4" patternUnits="userSpaceOnUse">
                <path d="M4,0 L0,0 L0,4" />
              </pattern>
            </defs>
            <rect x="-20" y="-20" width="40" height="40" />
            <rect className="designer-grid" x="-20" y="-20" width="40" height="40" />
            <path className="designer-axis" d="M-20,0 L20,0 M0,-20 L0,20" />
            <g className="designer-path"><IconDesignPaths design={design} /></g>
            {design.points.map((point, index) => (
              <circle
                key={`${index}-${point[0]}-${point[1]}`}
                className="designer-point"
                cx={point[0]}
                cy={point[1]}
                r="1.35"
                onPointerDown={(event) => {
                  event.stopPropagation();
                  rememberState();
                  setDragIndex(index);
                }}
              />
            ))}
          </svg>
          <div className="designer-preview">
            <svg viewBox="-24 -24 48 48" aria-hidden="true">
              <circle r="18" />
              <IconDesignPaths design={design} />
            </svg>
            <span>{selectedTarget.label}</span>
          </div>
        </div>
        <aside className="designer-controls" aria-label="Icon controls">
          <label className="toggle">
            <input
              checked={design.closed}
              onChange={(event) => {
                rememberState();
                updatePrimaryShape({ ...design, closed: event.target.checked });
              }}
              type="checkbox"
            />
            Closed shape
          </label>
          <button onClick={undo} disabled={history.length === 0}>Undo</button>
          <button onClick={importFromClipboard}>Import from Clipboard</button>
          {importMessage && <span className={`designer-import-message ${importMessage.kind}`}>{importMessage.text}</span>}
          <button onClick={clearSelected} disabled={design.points.length === 0}>Clear</button>
          <button onClick={resetSelected}>Reset</button>
          <button className="primary" onClick={save}>Save</button>
          {saved && <span className="designer-saved">Saved</span>}
          <textarea readOnly value={previewPath} aria-label="SVG path" />
        </aside>
      </div>
    </section>
  );
}

function getEditableIconDesign(designs: IconDesignLibrary, target: EditableIconTarget): IconDesign {
  if (target.group === "units") return designs.units[target.key];
  if (target.group === "orders") return designs.orders[target.key];
  return designs.board[target.key];
}

function setEditableIconDesign(designs: IconDesignLibrary, target: EditableIconTarget, design: IconDesign): IconDesignLibrary {
  if (target.group === "units") return { ...designs, units: { ...designs.units, [target.key]: design } };
  if (target.group === "orders") return { ...designs, orders: { ...designs.orders, [target.key]: design } };
  return { ...designs, board: { ...designs.board, [target.key]: design } };
}

function parseClipboardIcon(value: string): IconDesign {
  const trimmed = value.trim();
  if (!trimmed) throw new Error("The clipboard is empty.");

  if (trimmed.startsWith("<")) {
    const svg = /^<svg[\s>]/i.test(trimmed) ? trimmed : `<svg xmlns="http://www.w3.org/2000/svg">${trimmed}</svg>`;
    const document = new DOMParser().parseFromString(svg, "image/svg+xml");
    if (document.querySelector("parsererror")) throw new Error("The clipboard does not contain valid SVG.");
    const shapes = Array.from(document.querySelectorAll("path")).map((path) => {
      const pathData = path.getAttribute("d")?.trim();
      if (!pathData) throw new Error("Every imported SVG path must contain path data.");
      const shape = parseStraightPath(pathData);
      const inheritedAttribute = (name: string) => {
        let element: Element | null = path;
        while (element) {
          if (element.hasAttribute(name)) return element.getAttribute(name) ?? undefined;
          element = element.parentElement;
        }
        return undefined;
      };
      return {
        ...shape,
        fill: inheritedAttribute("fill"),
        stroke: inheritedAttribute("stroke"),
        strokeWidth: inheritedAttribute("stroke-width"),
        strokeLinecap: inheritedAttribute("stroke-linecap") as CSSProperties["strokeLinecap"],
        strokeLinejoin: inheritedAttribute("stroke-linejoin") as CSSProperties["strokeLinejoin"]
      };
    });
    if (shapes.length === 0) throw new Error("The SVG does not contain any paths.");
    return { points: shapes[0].points, closed: shapes[0].closed, shapes };
  }

  return parseStraightPath(trimmed);
}

function parseStraightPath(pathData: string): IconShape {
  const tokens = pathData.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) ?? [];
  const separators = pathData.replace(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi, "");
  if (/[^\s,]/.test(separators)) throw new Error("The clipboard contains invalid SVG path data.");

  const points: MapPoint[] = [];
  let command = "";
  let index = 0;
  let x = 0;
  let y = 0;
  let closed = false;
  const readNumber = () => {
    const token = tokens[index++];
    if (token === undefined || /[a-z]/i.test(token)) throw new Error(`SVG command ${command} is missing a coordinate.`);
    return Number(token);
  };

  while (index < tokens.length) {
    if (/[a-z]/i.test(tokens[index])) command = tokens[index++];
    if (!command) throw new Error("SVG path data must start with a move command.");
    const relative = command === command.toLowerCase();
    switch (command.toUpperCase()) {
      case "M":
      case "L": {
        const nextX = readNumber();
        const nextY = readNumber();
        x = relative ? x + nextX : nextX;
        y = relative ? y + nextY : nextY;
        points.push([roundIconCoordinate(x), roundIconCoordinate(y)]);
        if (command.toUpperCase() === "M") command = relative ? "l" : "L";
        break;
      }
      case "H":
        x = relative ? x + readNumber() : readNumber();
        points.push([roundIconCoordinate(x), roundIconCoordinate(y)]);
        break;
      case "V":
        y = relative ? y + readNumber() : readNumber();
        points.push([roundIconCoordinate(x), roundIconCoordinate(y)]);
        break;
      case "Z":
        closed = true;
        command = "";
        break;
      default:
        throw new Error(`SVG command ${command} is not supported. Use straight-line M, L, H, V, and Z commands.`);
    }
  }

  if (points.length === 0) throw new Error("The SVG path does not contain any points.");
  return { points, closed };
}

function pointerToIconPoint(event: PointerEvent<SVGSVGElement>): MapPoint {
  const rect = event.currentTarget.getBoundingClientRect();
  return [
    roundIconCoordinate(((event.clientX - rect.left) / rect.width) * 40 - 20),
    roundIconCoordinate(((event.clientY - rect.top) / rect.height) * 40 - 20)
  ];
}
