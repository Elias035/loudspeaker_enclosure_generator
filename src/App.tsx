import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DimKey, Dims, FeasiblePoint, Project, VentPick } from './core/types';
import { exactSolve, feasibleSet } from './core/solver';
import { sampleProject } from './core/sample';
import { initProject } from './core/init';
import { baffleOf } from './core/bounds';
import { pickOf } from './core/freedoms';
import { loadState, newId, parseState, saveState, type AppState, type SavedDesign } from './ui/storage';
import { ProjectForm } from './ui/ProjectForm';
import { RulesCard } from './ui/RulesCard';
import { DriverList } from './ui/DriverList';
import { DimensionPicker } from './ui/DimensionPicker';
import { DesignDetail } from './ui/DesignDetail';
import { SavedDesigns } from './ui/SavedDesigns';
import { TextField } from './ui/TextField';
import { useVxeBasis } from './ui/vxeSource';

const r1 = (v: number) => Math.round(v * 10) / 10;

export function App() {
  const [state, setState] = useState<AppState>(loadState);
  const fileRef = useRef<HTMLInputElement>(null);
  // Start with the first feasible combination selected so the design panel isn't empty.
  const [initial] = useState(() => {
    const r = feasibleSet(state.project);
    const pt = r.points[0];
    return pt
      ? { fixed: { w: pt.ext.w, h: pt.ext.h, d: r1(pt.ext.d) }, solveFor: r.solvedDim }
      : { fixed: {}, solveFor: 'd' as DimKey };
  });
  const [fixed, setFixed] = useState<Partial<Dims>>(initial.fixed);
  const [solveFor, setSolveFor] = useState<DimKey>(initial.solveFor);
  // The vent picked for the selected design (results list, Free parameters): a preference the solver keeps when it fits.
  const [ventPick, setVentPick] = useState<VentPick | undefined>(undefined);

  useEffect(() => saveState(state), [state]);

  const { project, saved, viewing } = state;
  const setProject = (p: Project) => setState((s) => ({ ...s, project: p }));
  const updateProject = useCallback((f: (p: Project) => Project) => setState((s) => ({ ...s, project: f(s.project) })), []);
  const vxe = useVxeBasis(project, updateProject);
  const viewed = viewing ? saved.find((d) => d.id === viewing) : undefined;
  const locked = !!viewed;

  const result = useMemo(() => feasibleSet(project), [project]);
  const given = useMemo(() => {
    const g = { ...fixed };
    delete g[solveFor];
    return g;
  }, [fixed, solveFor]);
  const exact = useMemo(() => exactSolve(project, given, ventPick), [project, given, ventPick]);

  /** Select a design's box (the third dimension solved from the volume as in the search). */
  const selectBox = (pt: FeasiblePoint) => {
    setFixed({ w: pt.ext.w, h: pt.ext.h, d: r1(pt.ext.d) });
    setSolveFor(result.solvedDim);
  };
  /** Select a design from the results: its box and its vent. */
  const select = (pt: FeasiblePoint) => {
    selectBox(pt);
    setVentPick(pt.vent && pickOf(pt.vent));
  };

  const save = (name: string) => {
    if (!exact) return;
    const d: SavedDesign = {
      id: newId(),
      name,
      savedAt: new Date().toISOString(),
      // Standalone: the file's values are already in the project; only where they came from is kept.
      project: { ...project, basis: project.basis && { ...project.basis, linked: false } },
      box: exact.box,
      ...(exact.vent ? { vent: exact.vent } : {}),
    };
    setState((s) => ({ ...s, saved: [...s.saved, d] }));
  };

  const load = (d: SavedDesign) => {
    setState((s) => ({ ...s, project: d.project, viewing: d.id }));
    setFixed({ w: d.box.ext.w, h: d.box.ext.h, d: d.box.ext.d });
    setSolveFor('d');
    setVentPick(undefined);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${project.name.replace(/[^\w-]+/g, '_') || 'enclosure'}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importJson = async (file: File) => {
    try {
      setState({ ...parseState(await file.text()), viewing: null });
      setFixed({});
      setVentPick(undefined);
    } catch (e) {
      alert(`Could not import: ${(e as Error).message}`);
    }
  };

  return (
    <div className="app">
      <header>
        <h1>Enclosure Generator</h1>
        <label className="projectlabel">
          Name (for export):
          <TextField
            className="projectname"
            placeholder="empty"
            value={project.name}
            onChange={(name) => setProject({ ...project, name })}
          />
        </label>
        <span className="right row tight">
          <button onClick={exportJson} title="Download the whole project, including saved designs, as a JSON file">
            Export JSON
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            title="Open a project JSON file. Replaces the current inputs and saved designs."
          >
            Import JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importJson(f);
              e.target.value = '';
            }}
          />
        </span>
        <button
          className="quiet"
          title="Replace the current inputs with the example 3-way project. Saved designs are kept."
          onClick={() => {
            if (confirm('Replace the current inputs with the example project? Saved designs are kept.')) {
              setState((s) => ({ ...s, project: sampleProject(), viewing: null }));
              setFixed({});
              setVentPick(undefined);
            }
          }}
        >
          Reset to example
        </button>
        <button
          className="quiet"
          title="Clear the current inputs: no drivers or constraints, every value empty, auto or 0. Saved designs are kept."
          onClick={() => {
            if (confirm('Clear the current inputs (drivers, constraints and all values)? Saved designs are kept.')) {
              setState((s) => ({ ...s, project: initProject(), viewing: null }));
              setFixed({});
              setVentPick(undefined);
            }
          }}
        >
          Initialize
        </button>
      </header>
      <main>
        <fieldset className="col inputs" disabled={locked}>
          <DriverList drivers={project.drivers} baffle={baffleOf(project.material)} onChange={(drivers) => setProject({ ...project, drivers })} />
          <ProjectForm project={project} onChange={setProject} vxe={vxe} />
          <RulesCard project={project} onChange={setProject} />
        </fieldset>
        <fieldset className={locked ? 'col locked' : 'col'} disabled={locked}>
          <DimensionPicker
            project={project}
            onProjectChange={setProject}
            result={result}
            selected={exact?.box ?? null}
            selectedVent={exact?.ventKey}
            onSelect={select}
            exact={exact}
            given={given}
            ventPick={ventPick}
            onPickBox={selectBox}
            onVentPick={setVentPick}
          />
        </fieldset>
        <div className="col">
          {viewed && (
            <div className="viewing card small">
              viewing saved design <b>{viewed.name}</b> (read-only)
              <button
                title="Make the open enclosure an editable copy of this design. The saved design stays as it is."
                onClick={() => setState((s) => ({ ...s, viewing: null }))}
              >
                Edit a copy
              </button>
            </div>
          )}
          <DesignDetail
            locked={locked}
            project={project}
            fixed={fixed}
            solveFor={solveFor}
            result={exact}
            onFixedChange={(f, s) => {
              setFixed(f);
              setSolveFor(s);
            }}
            onSave={save}
          />
          <SavedDesigns
            saved={saved}
            onLoad={load}
            onDelete={(id) =>
              setState((s) => ({ ...s, saved: s.saved.filter((d) => d.id !== id), viewing: s.viewing === id ? null : s.viewing }))
            }
          />
        </div>
      </main>
    </div>
  );
}
