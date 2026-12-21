import { ASPECTS, aspectById, PAGE_WIDTH } from '../core/constants';
import { useState } from 'react';
import { bbox, centroid, pointsToSvg } from '../core/geometry';
import { layoutTemplate, TEMPLATE_GROUPS, templatesIn, type PanelMod, type TemplateGroup } from '../core/templates';
import type { Vec } from '../core/types';

export function TemplatePicker({ aspectId, onPick }: { aspectId: string; onPick: (id: string) => void }) {
  const a = aspectById(aspectId);
  const w = PAGE_WIDTH;
  const h = Math.round(PAGE_WIDTH * a.ratio);
  const [group, setGroup] = useState<TemplateGroup>('basic');
  const g = TEMPLATE_GROUPS.find((x) => x.id === group)!;
  return (
    <>
      <div className="seg template-tabs" role="tablist" aria-label="コマ割りの目的">
        {TEMPLATE_GROUPS.map((x) => (
          <button key={x.id} role="tab" aria-selected={x.id === group} data-tour={`tplgroup-${x.id}`} className={`seg-item ${x.id === group ? 'active' : ''}`} onClick={() => setGroup(x.id)}>
            {x.name}
          </button>
        ))}
      </div>
      <p className="hint template-note">{g.note}</p>
      <div className="template-grid">
        {templatesIn(group).map((t) => (
          <button key={t.id} data-tour={`tpl-${t.id}`} className="template-item" onClick={() => onPick(t.id)} title={t.note}>
            <svg viewBox={`0 0 ${w} ${h}`} className="template-svg" style={{ aspectRatio: `${w} / ${h}` }}>
              <rect width={w} height={h} fill="#fff" />
              {layoutTemplate(t, w, h).map((p, i) => (
                <TemplatePanelPreview key={i} points={p.points} mod={p.mod} />
              ))}
            </svg>
            <span>{t.name}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** 型の見本の1コマ（枠なし＝点線、ベタ＝黒、集中線・白場・はみ出しは小さな印） */
function TemplatePanelPreview({ points, mod }: { points: Vec[]; mod?: PanelMod }) {
  const fill = mod?.bg === 'beta' ? '#222' : mod?.bg === 'gradient' ? '#ccc' : '#fff';
  const c = centroid(points);
  const b = bbox(points);
  return (
    <g>
      <polygon
        points={pointsToSvg(points)}
        fill={fill}
        stroke={mod?.frame === 'none' ? '#999' : '#222'}
        strokeWidth={mod?.frame === 'none' ? 8 : 14}
        strokeDasharray={mod?.frame === 'none' ? '30 22' : undefined}
      />
      {mod?.bg === 'speed' &&
        Array.from({ length: 16 }, (_, i) => {
          const ang = (i / 16) * Math.PI * 2;
          const r1 = Math.min(b.w, b.h) * 0.22, r2 = Math.min(b.w, b.h) * 0.48;
          return <line key={i} x1={c.x + Math.cos(ang) * r1} y1={c.y + Math.sin(ang) * r1} x2={c.x + Math.cos(ang) * r2} y2={c.y + Math.sin(ang) * r2} stroke="#555" strokeWidth={7} />;
        })}
      {mod?.overflow && (
        <g transform={`translate(${b.x + b.w / 2} ${b.y + b.h * 0.12}) scale(${Math.min(b.w, b.h) / 300})`}>
          <circle cx={0} cy={0} r={46} fill="#fff" stroke="#222" strokeWidth={14} />
          <rect x={-46} y={56} width={92} height={b.h * 1.2 * (300 / Math.min(b.w, b.h))} rx={30} fill="#fff" stroke="#222" strokeWidth={14} />
        </g>
      )}
    </g>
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
