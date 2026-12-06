import { useEffect, useMemo, useState } from 'react';
import type { DimKey, Dims, FeasiblePoint, Project } from './core/types';
import { exactSolve, feasibleSet } from './core/solver';
import { sampleProject } from './core/sample';
import { loadState, newId, parseState, saveState, type AppState, type SavedDesign } from './ui/storage';
import { ProjectForm } from './ui/ProjectForm';
import { DriverList } from './ui/DriverList';
import { FeasibleSet } from './ui/FeasibleSet';
import { DesignDetail } from './ui/DesignDetail';
import { SavedDesigns } from './ui/SavedDesigns';

const r1 = (v: number) => Math.round(v * 10) / 10;

export function App() {
  const [state, setState] = useState<AppState>(loadState);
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

  useEffect(() => saveState(state), [state]);

  const { project, saved } = state;
  const setProject = (p: Project) => setState((s) => ({ ...s, project: p }));

  const result = useMemo(() => feasibleSet(project), [project]);
  const exact = useMemo(() => {
    const given = { ...fixed };
    delete given[solveFor];
    return exactSolve(project, given);
  }, [project, fixed, solveFor]);

  const select = (pt: FeasiblePoint) => {
    setFixed({ w: pt.ext.w, h: pt.ext.h, d: r1(pt.ext.d) });
    setSolveFor(result.solvedDim);
  };

  const save = (name: string) => {
    if (!exact) return;
    const d: SavedDesign = { id: newId(), name, savedAt: new Date().toISOString(), project, box: exact.box };
    setState((s) => ({ ...s, saved: [...s.saved, d] }));
  };

  const load = (d: SavedDesign) => {
    setState((s) => ({ ...s, project: d.project }));
    setFixed({ w: d.box.ext.w, h: d.box.ext.h, d: d.box.ext.d });
    setSolveFor('d');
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
      setState(parseState(await file.text()));
      setFixed({});
    } catch (e) {
      alert(`Could not import: ${(e as Error).message}`);
    }
  };

  return (
    <div className="app">
      <header>
        <h1>Enclosure Generator</h1>
        <input
          className="projectname"
          value={project.name}
          onChange={(e) => setProject({ ...project, name: e.target.value })}
          aria-label="Project name"
        />
        <span className="muted">Sealed box · vertical driver stack · all sizes in mm</span>
        <button
          className="right"
          onClick={() => {
            if (confirm('Replace the current inputs with the sample project? Saved designs are kept.')) {
              setProject(sampleProject());
              setFixed({});
            }
          }}
        >
          Load sample
        </button>
      </header>
      <main>
        <div className="col inputs">
          <DriverList drivers={project.drivers} onChange={(drivers) => setProject({ ...project, drivers })} />
          <ProjectForm project={project} onChange={setProject} />
        </div>
        <div className="col">
          <FeasibleSet result={result} material={project.material} selected={exact?.box ?? null} onSelect={select} />
        </div>
        <div className="col">
          <DesignDetail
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
            onDelete={(id) => setState((s) => ({ ...s, saved: s.saved.filter((d) => d.id !== id) }))}
            onExport={exportJson}
            onImport={importJson}
          />
        </div>
      </main>
    </div>
  );
}
