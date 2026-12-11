import { ASPECTS, aspectById, PAGE_WIDTH } from '../core/constants';
import { pointsToSvg, rectPoints } from '../core/geometry';
import { layoutTemplate, TEMPLATES } from '../core/templates';

export function TemplatePicker({ aspectId, onPick }: { aspectId: string; onPick: (id: string) => void }) {
  const a = aspectById(aspectId);
  const w = PAGE_WIDTH;
  const h = Math.round(PAGE_WIDTH * a.ratio);
  return (
    <div className="template-grid">
      {TEMPLATES.map((t) => (
        <button key={t.id} data-tour={`tpl-${t.id}`} className="template-item" onClick={() => onPick(t.id)}>
          <svg viewBox={`0 0 ${w} ${h}`} className="template-svg" style={{ aspectRatio: `${w} / ${h}` }}>
            <rect width={w} height={h} fill="#fff" />
            {layoutTemplate(t, w, h).map((r, i) => (
              <polygon key={i} points={pointsToSvg(rectPoints(r))} fill="#fff" stroke="#222" strokeWidth={14} />
            ))}
          </svg>
          <span>{t.name}</span>
        </button>
      ))}
    </div>
  );
}

export function AspectPicker({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  return (
    <div className="aspect-row">
      {ASPECTS.map((a) => (
        <button
          key={a.id}
          data-tour={`aspect-${a.id}`}
          className={`aspect-item ${a.id === value ? 'active' : ''}`}
          onClick={() => onPick(a.id)}
          aria-pressed={a.id === value}
        >
          <span className="aspect-shape" style={{ aspectRatio: `1 / ${a.ratio}` }} />
          <span className="aspect-label">{a.label}</span>
          <span className="aspect-sub">{a.sub}</span>
        </button>
      ))}
    </div>
  );
}
