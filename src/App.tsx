import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DimKey, Dims, FeasiblePoint, Project, VentPick } from './core/types';
import { exactSolve, feasibleSet, type FeasibleResult } from './core/solver';
import { sampleProject } from './core/sample';
import { initProject } from './core/init';
import { baffleOf } from './core/bounds';
import { keptOrNearest } from './core/freedoms';
import { withShift } from './core/layout';
import { constraintSteps } from './core/constraints';
import { loadState, newId, parseState, saveState, type AppState, type SavedDesign } from './ui/storage';
import { ProjectForm } from './ui/ProjectForm';
import { RulesCard } from './ui/RulesCard';
import { DriverList } from './ui/DriverList';
import { ConstraintsCard } from './ui/ConstraintsCard';
import { FreeParameters } from './ui/FreeParameters';
import { DesignDetail } from './ui/DesignDetail';
import { SavedDesigns } from './ui/SavedDesigns';
import { TextField } from './ui/TextField';
import { useVxeBasis } from './ui/vxeSource';
import { useVentModel } from './ui/driverDbSource';

/** A design's two grid dimensions (external): the ones the search steps; the third is solved from the volume. */
const gridDims = (pt: FeasiblePoint, solvedDim: DimKey): Partial<Dims> => {
  const g: Partial<Dims> = { w: pt.ext.w, h: pt.ext.h, d: pt.ext.d };
  delete g[solvedDim];
  return g;
};

/** The last search, kept so that the first render's two uses of it (and React's repeats) don't run it again. */
let lastSearch: { project: Project; result: FeasibleResult } | null = null;
const search = (project: Project): FeasibleResult => {
  if (lastSearch?.project !== project) lastSearch = { project, result: feasibleSet(project) };
  return lastSearch.result;
};

export function App() {
  const [state, setState] = useState<AppState>(loadState);
  const fileRef = useRef<HTMLInputElement>(null);
  // The selected design: two external dimensions (the third is solved from the volume). Set by Free parameters and,
  // when the designs that fit change, moved to the nearest one that does (see below). Starts on the first design.
  const [given, setGiven] = useState<Partial<Dims>>(() => {
    const r = search(state.project);
    return r.points[0] ? gridDims(r.points[0], r.solvedDim) : {};
  });
  // The vent picked for the selected design (results list, Free parameters): a preference the solver keeps when it fits.
  const [ventPick, setVentPick] = useState<VentPick | undefined>(undefined);
  // Driver position auto: where the user put the drivers (shift below the top position), if anywhere.
  const [shift, setShift] = useState<number | undefined>(undefined);

  useEffect(() => saveState(state), [state]);

  const { project, saved, viewing } = state;
  const setProject = (p: Project) => setState((s) => ({ ...s, project: p }));
  const updateProject = useCallback((f: (p: Project) => Project) => setState((s) => ({ ...s, project: f(s.project) })), []);
  const vxe = useVxeBasis(project, updateProject);
  const ventModel = useVentModel(project, updateProject, vxe.status);
  const viewed = viewing ? saved.find((d) => d.id === viewing) : undefined;
  const locked = !!viewed;

  const result = useMemo(() => search(project), [project]);
  const exact = useMemo(() => exactSolve(project, given, ventPick, shift), [project, given, ventPick, shift]);
  /** The project as the selected design has it: the drivers where the solver or the user put them. */
  const shown = useMemo(() => withShift(project, exact?.shift), [project, exact]);

  const steps = useMemo(() => constraintSteps(result.points, project), [result, project]);

  /** Select a design's box (the third dimension solved from the volume as in the search); the vent pick stays. */
  const selectBox = (pt: FeasiblePoint) => setGiven(gridDims(pt, result.solvedDim));

  // When the designs that fit change, a selection that is no longer one of them moves to the nearest one that is.
  useEffect(() => {
    if (locked) return;
    const { kept, i } = keptOrNearest({ result, steps }, exact?.box);
    if (!kept && i !== null) selectBox(result.points[i]);
    // Only when the kept designs change, not on every selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps]);

  const save = (name: string) => {
    if (!exact) return;
    const d: SavedDesign = {
      id: newId(),
      name,
      savedAt: new Date().toISOString(),
      // Standalone: the file's values are already in the project; only where they came from is kept.
      project: { ...shown, basis: shown.basis && { ...shown.basis, linked: false } },
      box: exact.box,
      ...(exact.vent ? { vent: exact.vent } : {}),
    };
    setState((s) => ({ ...s, saved: [...s.saved, d] }));
  };

  const load = (d: SavedDesign) => {
    setState((s) => ({ ...s, project: d.project, viewing: d.id }));
    setGiven({ w: d.box.ext.w, h: d.box.ext.h });
    setVentPick(undefined);
    setShift(d.project.layout.shift);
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
      setGiven({});
      setVentPick(undefined);
      setShift(undefined);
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
              setGiven({});
              setVentPick(undefined);
              setShift(undefined);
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
              setGiven({});
              setVentPick(undefined);
              setShift(undefined);
            }
          }}
        >
          Initialize
        </button>
      </header>
      <main>
        <fieldset className="col inputs" disabled={locked}>
          <DriverList drivers={project.drivers} baffle={baffleOf(project.material)} onChange={(drivers) => setProject({ ...project, drivers })} />
          <ProjectForm project={project} onChange={setProject} vxe={vxe} ventModel={ventModel} />
          <RulesCard project={project} onChange={setProject} />
        </fieldset>
        <fieldset className={locked ? 'col locked' : 'col'} disabled={locked}>
          <ConstraintsCard project={project} onProjectChange={setProject} exact={exact} diagnosis={result.diagnosis} />
          <FreeParameters
            project={project}
            result={result}
            steps={steps}
            exact={exact}
            given={given}
            pick={ventPick}
            onProjectChange={setProject}
            onPickBox={selectBox}
            onVentPick={setVentPick}
            onShift={setShift}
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
            project={shown}
            result={exact}
            diagnosis={result.diagnosis}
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
