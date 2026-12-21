// 人物・吹き出し・キャラ用のシート（選択対象に応じて開く）
import { Fragment, useState } from 'react';
import { addCharacter, COMPOSITIONS, deleteCharacter, SFX_STYLES, SFX_WORDS, updateCharacter, VOICES, type Composition } from '../core/ops';
import { jointsFor, POSE_CATEGORIES, POSES, VIEWS, type PoseCategory } from '../core/poses';
import type { Bubble, BubbleShape as Shape, Figure, FigureView, Framing, PartCloseup, PartKind, ProjectDoc, SfxStyle, TailType, Voice } from '../core/types';
import { BUBBLE_SHAPES, BubbleShape, TAIL_TYPES } from '../render/BubbleShape';
import { FRAMINGS, visibleBounds } from '../core/figureModel';
import { PART_GROUPS, PART_KINDS, partBounds } from '../core/partModel';
import { PartShape } from '../render/PartShape';
import { FigureShape } from '../render/FigureShape';
import type { ProjectStore } from '../state/projectStore';
import { Icon } from './Icon';
import { CbPastePanel } from './CbPaste';
import { PUPPETS } from '../core/puppets';
import { ConfirmSheet, Sheet } from './Sheet';

/** 小さな人物の見本 */
export function FigurePreview({ view, preset, flipX = false, framing = 'full' }: { view: FigureView; preset: string; flipX?: boolean; framing?: Framing }) {
  const joints = jointsFor(preset, view);
  const b = visibleBounds(view, joints, framing);
  const size = Math.max(b.w, b.h) + 16;
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const fig: Figure = { id: 'p', pageId: '', characterId: null, panelId: null, x: 0, y: 0, scale: 1, rotation: 0, flipX, view, framing, pose: { preset, joints }, locked: false };
  return (
    <svg viewBox={`${(flipX ? -cx : cx) - size / 2} ${cy - size / 2} ${size} ${size}`} className="preview-svg">
      <FigureShape fig={fig} />
    </svg>
  );
}

// ---------------- ポーズ ----------------
export function PoseSheet({ fig, onPick, onJoint, onClose }: { fig: Figure; onPick: (id: string) => void; onJoint: () => void; onClose: () => void }) {
  const current = POSES.find((p) => p.id === fig.pose.preset);
  const [cat, setCat] = useState<PoseCategory>(current?.category ?? 'stand');
  return (
    <Sheet title="ポーズ" onClose={onClose}>
      <div className="seg">
        {POSE_CATEGORIES.map((c) => (
          <button key={c.id} data-tour={`posecat-${c.id}`} className={`seg-item ${cat === c.id ? 'active' : ''}`} onClick={() => setCat(c.id)}>
            {c.name}
          </button>
        ))}
      </div>
      <div className="pick-grid">
        {POSES.filter((p) => p.category === cat).map((p) => (
          <button key={p.id} data-tour={`pose-${p.id}`} className={`pick-item ${fig.pose.preset === p.id ? 'active' : ''}`} onClick={() => onPick(p.id)}>
            <FigurePreview view={p.view ?? fig.view} preset={p.id} flipX={fig.flipX} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
      <button className="btn wide" data-tour="pose-joint" onClick={onJoint}>
        <Icon name="pose" size={18} /> 関節を手で調整する
      </button>
      {fig.pose.custom && <p className="hint">今は手で調整したポーズです。プリセットを選ぶと、そのポーズに置き換わります。</p>}
    </Sheet>
  );
}

// ---------------- 向き ----------------
export function ViewSheet({ fig, onPick, onFlip, onClose }: { fig: Figure; onPick: (v: FigureView) => void; onFlip: () => void; onClose: () => void }) {
  return (
    <Sheet title="体の向き" onClose={onClose}>
      <div className="pick-grid five">
        {VIEWS.map((v) => (
          <button key={v.id} className={`pick-item ${fig.view === v.id ? 'active' : ''}`} onClick={() => onPick(v.id)}>
            <FigurePreview view={v.id} preset={fig.pose.preset} flipX={fig.flipX} />
            <span>{v.name}</span>
          </button>
        ))}
      </div>
      <button className="btn wide" data-tour="view-flip" onClick={onFlip}>
        ⇄ 左右を反転（今：{fig.flipX ? '左向き' : '右向き'}）
      </button>
    </Sheet>
  );
}

// ---------------- キャラを選ぶ ----------------
/** 新しく置く素材の入れる先（画面のまん中のコマ） */
export function PlaceTarget({ target, openPanel = false }: { target: string | null; openPanel?: boolean }) {
  return (
    <p className="place-target">
      <Icon name="pin" size={16} /> 入れる先：{target ? `${target}（${openPanel ? 'いま開いているコマ' : '画面のまん中のコマ'}）` : 'コマの外（コマがまだありません）'}
    </p>
  );
}

export function CharacterPickSheet({
  doc,
  title,
  value,
  allowNone,
  narration,
  onNarration,
  onPick,
  onManage,
  onClose,
  target,
  targetIsOpenPanel,
}: {
  doc: ProjectDoc;
  title: string;
  /** 新しく置くときの入れる先（コマの名前）。置くときだけ出す */
  target?: string | null;
  /** 入れる先が「いま開いているコマ」（コマ拡大中） */
  targetIsOpenPanel?: boolean;
  value: string | null | undefined;
  allowNone: boolean;
  /** 「なし（ナレーション）」を出す（吹き出しだけ） */
  narration?: boolean;
  onNarration?: () => void;
  onPick: (id: string | null) => void;
  onManage: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      {target !== undefined && <PlaceTarget target={target} openPanel={targetIsOpenPanel} />}
      <div className="chip-list">
        {doc.characters.map((c) => (
          <button key={c.id} data-tour={`char-${c.label}`} className={`chip ${!narration && value === c.id ? 'active' : ''}`} onClick={() => onPick(c.id)}>
            <span className="chip-id">{c.label}</span>
            {c.name}
          </button>
        ))}
        {onNarration && (
          <button className={`chip ${narration ? 'active' : ''}`} onClick={onNarration}>
            <span className="chip-id">ナ</span>なし（ナレーション）
          </button>
        )}
        {allowNone && (
          <button className={`chip ${!narration && value === null ? 'active' : ''}`} onClick={() => onPick(null)}>
            <span className="chip-id muted">?</span>未設定
          </button>
        )}
      </div>
      {doc.characters.length === 0 && <p className="hint">キャラがまだ登録されていません。未設定のまま置いて、あとで決めることもできます。</p>}
      <button className="btn wide" onClick={onManage}>
        <Icon name="edit" size={18} /> キャラを登録・編集
      </button>
    </Sheet>
  );
}

// ---------------- 吹き出しのセリフ（話者＋セリフ本文） ----------------
/** 話者はタップしたらすぐ反映。セリフは「決定」か、×・背景タップで閉じたときに保存する（打った文字を失わない） */
export function DialogueSheet({
  doc,
  b,
  onSpeaker,
  onSave,
  onManage,
  onClose,
}: {
  doc: ProjectDoc;
  b: Bubble;
  onSpeaker: (v: string | 'narration' | null) => void;
  onSave: (text: string) => void;
  onManage: () => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(b.dialogue ?? '');
  const narration = !!b.narration;
  const saveAndClose = () => {
    if (text !== (b.dialogue ?? '')) onSave(text);
    onClose();
  };
  return (
    <Sheet title="この吹き出しのセリフ" onClose={saveAndClose}>
      <div className="dialogue-label">話者</div>
      <div className="chip-list">
        {doc.characters.map((c) => (
          <button key={c.id} data-tour={`char-${c.label}`} className={`chip ${!narration && b.speakerId === c.id ? 'active' : ''}`} onClick={() => onSpeaker(c.id)}>
            <span className="chip-id">{c.label}</span>
            {c.name}
          </button>
        ))}
        <button className={`chip ${narration ? 'active' : ''}`} onClick={() => onSpeaker('narration')}>
          <span className="chip-id">ナ</span>なし（ナレーション）
        </button>
        <button className={`chip ${!narration && b.speakerId === null ? 'active' : ''}`} onClick={() => onSpeaker(null)}>
          <span className="chip-id muted">?</span>未設定
        </button>
      </div>
      {doc.characters.length === 0 && <p className="hint">キャラがまだ登録されていません。下の「キャラを登録・編集」から登録できます。</p>}
      <label className="dialogue-label" htmlFor="dialogue-input">セリフ</label>
      <textarea
        id="dialogue-input"
        className="dialogue-input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="例：このアプリを使えば、今日から漫画家だよ！"
        rows={4}
        onFocus={(e) => {
          // キーボードが出きってから、入力欄が見える所まで動かす
          const el = e.currentTarget;
          window.setTimeout(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 350);
        }}
      />
      <p className="hint dialogue-note">セリフの入力は任意です。入れておくと、どのコマで誰が何を話すかが見えて、完成イメージをつかみやすくなります。入れなくても、これまでどおりテキストネームでセリフを伝えれば大丈夫です。入れたセリフは画像ネームのPNGには描かれません（吹き出しは空のまま）。</p>
      <div className="sheet-actions">
        <button className="btn" disabled={!text} onClick={() => setText('')}>
          セリフを消す
        </button>
        <button className="btn btn-primary" data-tour="dialogue-ok" onClick={saveAndClose}>
          決定
        </button>
      </div>
      <button className="btn wide" onClick={() => {
        if (text !== (b.dialogue ?? '')) onSave(text);
        onManage();
      }}>
        <Icon name="edit" size={18} /> キャラを登録・編集
      </button>
    </Sheet>
  );
}

// ---------------- キャラ登録・編集（作品ごと） ----------------
export function CharacterManageSheet({ store, onClose, toast }: { store: ProjectStore; onClose: () => void; toast?: (m: string) => void }) {
  const [, force] = useState(0);
  const [pasting, setPasting] = useState(false);
  const [name, setName] = useState('');
  const [del, setDel] = useState<string | null>(null);
  const refresh = () => force((n) => n + 1);
  const chars = store.current.characters;

  if (del) {
    const c = chars.find((x) => x.id === del);
    return (
      <ConfirmSheet
        title="キャラを削除"
        message={<>「{c?.label}：{c?.name}」を削除します。このキャラの人物・吹き出しは「未設定」になります（人物や吹き出し自体は消えません）。</>}
        okLabel="削除する"
        danger
        onClose={() => setDel(null)}
        onOk={() => {
          store.update((d) => deleteCharacter(d, del));
          setDel(null);
        }}
      />
    );
  }

  return (
    <Sheet title="キャラ登録（この作品）" onClose={onClose}>
      <button className={`btn wide ${pasting ? 'btn-primary' : ''}`} data-tour="cb-paste" onClick={() => setPasting(!pasting)}>
        <Icon name="paste" size={18} /> CHARACTER BASE から貼り付けて登録
      </button>
      {pasting && (
        <CbPastePanel
          store={store}
          toast={toast ?? (() => undefined)}
          onDone={() => {
            setPasting(false);
            refresh();
          }}
        />
      )}
      <h3 className="sheet-sub">最初から入っているキャラ</h3>
      <div className="puppet-list">
        {PUPPETS.map((p) => {
          const has = chars.some((c) => c.name === p.name);
          return (
            <div key={p.id} className="puppet-card">
              <img src={p.sheet} alt={`${p.name}の設定画`} loading="lazy" />
              <div className="puppet-body">
                <strong>{p.name}</strong>
                <small>顔を描かない、どんな話にも使える役者キャラ</small>
                <div className="puppet-actions">
                  <button
                    className={`btn btn-small ${has ? '' : 'btn-primary'}`}
                    disabled={has}
                    onClick={() => {
                      store.update((d) => {
                        const id = addCharacter(d, p.name);
                        updateCharacter(d, id, { look: p.look });
                      });
                      refresh();
                      toast?.(`${p.name}を登録しました`);
                    }}
                  >
                    {has ? '登録済み' : 'この作品に登録'}
                  </button>
                  <a className="btn btn-small" href={p.sheet} download={`${p.name} 設定画.jpg`}>
                    設定画を保存
                  </a>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="hint">設定画は、ChatGPT に画像ネームを渡すときの「キャラクター参照画像」として添付します。</p>
      <div className="char-list">
        {chars.map((c) => (
          <div key={c.id} className="char-row">
            <input
              className="text-input id-input"
              defaultValue={c.label}
              maxLength={3}
              aria-label="表示ID"
              onBlur={(e) => {
                const v = e.target.value.trim().toUpperCase();
                if (v && v !== c.label && !chars.some((x) => x.label === v)) store.update((d) => updateCharacter(d, c.id, { label: v }));
                else e.target.value = c.label;
                refresh();
              }}
            />
            <div className="char-fields">
              <input
                className="text-input"
                defaultValue={c.name}
                maxLength={30}
                aria-label="名前"
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v && v !== c.name) store.update((d) => updateCharacter(d, c.id, { name: v }));
                  refresh();
                }}
              />
              <input
                className="text-input look-input"
                defaultValue={c.look ?? ''}
                maxLength={80}
                aria-label={`${c.name}の見た目の目印`}
                placeholder="見た目の目印（例：うさ耳、黒と白の髪）"
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v !== (c.look ?? '')) store.update((d) => updateCharacter(d, c.id, { look: v || undefined }));
                  refresh();
                }}
              />
            </div>
            <button className="icon-btn" aria-label="削除" onClick={() => setDel(c.id)}>
              <Icon name="trash" />
            </button>
          </div>
        ))}
      </div>
      <p className="hint">見た目の目印は、補助情報シートに書かれます。参照画像だけでは伝わらなかったときの保険です（耳・しっぽ・髪の色など、取り違えると困る特徴だけ短く）。</p>
      <form
        className="char-add"
        onSubmit={(e) => {
          e.preventDefault();
          const v = name.trim();
          if (!v) return;
          store.update((d) => void addCharacter(d, v));
          setName('');
          refresh();
        }}
      >
        <input className="text-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="キャラの名前（例：ミナ）" maxLength={30} />
        <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
          追加
        </button>
      </form>
      <p className="hint">IDは A・B… の順で自動で付きます（左の欄で変更できます）。補助情報シートで「右側の人物＝A」のように使われます。</p>
    </Sheet>
  );
}

// ---------------- 吹き出しの形 ----------------
function BubblePreview({ shape, tailType, tall }: { shape: Shape; tailType: TailType; tall?: boolean }) {
  const b: Bubble = tall
    ? { id: `pv-tall`, pageId: '', panelId: null, shape, x: 46, y: 6, w: 58, h: 128, tail: { x: 36, y: 154 }, tailType, flipX: false, speakerId: null, text: '', locked: false }
    : { id: `pv-${shape}`, pageId: '', panelId: null, shape, x: 30, y: 14, w: 90, h: 110, tail: { x: 28, y: 150 }, tailType, flipX: false, speakerId: null, text: '', locked: false };
  return (
    <svg viewBox="0 0 150 160" className="preview-svg">
      <BubbleShape b={b} />
    </svg>
  );
}

export function BubbleShapeSheet({
  b,
  onPick,
  onTail,
  onTall,
  onVoice,
  onClose,
}: {
  b: Bubble;
  onPick: (s: Shape) => void;
  onTail: (t: TailType) => void;
  /** 縦長の楕円にする（1.36.0） */
  onTall: () => void;
  /** 声の大きさ（1.36.0） */
  onVoice: (v: Voice | null) => void;
  onClose: () => void;
}) {
  const tallNow = b.shape === 'ellipse' && b.h > b.w * 1.7;
  return (
    <Sheet title="吹き出しの形" onClose={onClose}>
      <div className="pick-grid">
        {BUBBLE_SHAPES.map((s) => (
          <Fragment key={s.id}>
            <button data-tour={`shape-${s.id}`} className={`pick-item ${b.shape === s.id && !(s.id === 'ellipse' && tallNow) ? 'active' : ''}`} onClick={() => onPick(s.id)}>
              <BubblePreview shape={s.id} tailType={b.tailType} />
              <span>{s.name}</span>
              <small>{s.use}</small>
            </button>
            {s.id === 'ellipse' && (
              <button data-tour="shape-tall" className={`pick-item ${tallNow ? 'active' : ''}`} onClick={onTall}>
                <BubblePreview shape="ellipse" tailType={b.tailType} tall />
                <span>縦長</span>
                <small>長めのセリフ</small>
              </button>
            )}
          </Fragment>
        ))}
      </div>
      <h3 className="sheet-sub">しっぽ</h3>
      <div className="seg">
        {TAIL_TYPES.map((t) => (
          <button key={t.id} className={`seg-item ${b.tailType === t.id ? 'active' : ''}`} onClick={() => onTail(t.id)}>
            {t.name}
            <small>{t.use}</small>
          </button>
        ))}
      </div>
      <h3 className="sheet-sub">声の大きさ（吹き出しの大きさが変わります）</h3>
      <div className="seg">
        {VOICES.map((v) => (
          <button key={v.id} data-tour={`voice-${v.id}`} className={`seg-item ${(b.voice ?? 'normal') === v.id ? 'active' : ''}`} onClick={() => onVoice(v.id === 'normal' ? null : v.id)}>
            {v.name}
          </button>
        ))}
      </div>
      <p className="hint">声の大きさは補助情報シートにも「大声（太く大きな文字）」のように書かれます。大きさは、あとから手で変えても大丈夫です。</p>
    </Sheet>
  );
}

// ---------------- 擬音（1.36.0） ----------------
export function SfxSheet({
  b,
  onSave,
  onStyle,
  onClose,
}: {
  b: Bubble;
  onSave: (word: string) => void;
  onStyle: (s: SfxStyle) => void;
  onClose: () => void;
}) {
  const [word, setWord] = useState(b.dialogue ?? '');
  const saveAndClose = () => {
    if (word !== (b.dialogue ?? '')) onSave(word);
    onClose();
  };
  return (
    <Sheet title="擬音（描き文字）" onClose={saveAndClose}>
      <p className="hint">画像ネームには、薄い点線の四角（場所と大きさ）だけが描かれます。言葉と書き方は補助情報シートに書かれ、作画AIが描き文字にします。</p>
      <label className="dialogue-label" htmlFor="sfx-input">書く言葉</label>
      <input id="sfx-input" className="text-input" value={word} placeholder="例：ドン！" onChange={(e) => setWord(e.target.value)} />
      <div className="dialogue-label">候補</div>
      <div className="chip-list">
        {SFX_WORDS.map((w) => (
          <button key={w.word} className={`chip ${word === w.word ? 'active' : ''}`} onClick={() => { setWord(w.word); onSave(w.word); }}>
            {w.word}<small className="chip-sub">{w.use}</small>
          </button>
        ))}
      </div>
      <div className="dialogue-label">書き方</div>
      <div className="chip-list">
        {SFX_STYLES.map((st) => (
          <button key={st.id} data-tour={`sfx-${st.id}`} className={`chip ${(b.sfxStyle ?? 'bold') === st.id ? 'active' : ''}`} onClick={() => onStyle(st.id)}>
            {st.name}
          </button>
        ))}
      </div>
      <button className="btn btn-primary wide" onClick={saveAndClose}>決定</button>
    </Sheet>
  );
}

// ---------------- 写す範囲 ----------------
export function FramingSheet({
  fig,
  onPick,
  onCustom,
  onCompose,
  onClose,
}: {
  fig: Figure;
  onPick: (f: Framing) => void;
  onCustom: () => void;
  onCompose: (c: Composition) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="写す範囲・構図" onClose={onClose}>
      <h3 className="sheet-sub">構図（コマに合わせて大きさ・位置も自動で決める）</h3>
      <div className="compose-list">
        {COMPOSITIONS.map((c) => (
          <button key={c.id} className="compose-item" onClick={() => onCompose(c.id)}>
            <strong>{c.name}</strong>
            <small>{c.note}</small>
          </button>
        ))}
      </div>
      <h3 className="sheet-sub">写す範囲だけ変える（大きさ・位置はそのまま）</h3>
      <div className="pick-grid four">
        {FRAMINGS.map((fr) => (
          <button key={fr.id} data-tour={`framing-${fr.id}`} className={`pick-item ${(fig.framing ?? 'full') === fr.id ? 'active' : ''}`} onClick={() => onPick(fr.id)}>
            <FigurePreview view={fig.view} preset={fig.pose.preset} flipX={fig.flipX} framing={fr.id} />
            <span>{fr.name}</span>
          </button>
        ))}
      </div>
      <button className={`btn wide ${fig.framing === 'custom' ? 'btn-on' : ''}`} onClick={onCustom}>
        <Icon name="cut" size={18} /> 切れ目を手で調整（上・下）
      </button>
      <p className="hint">プリセットを選ぶと、見えている部分の大きさと位置はそのままで切り替わります。好きな位置で切りたいときは「切れ目を手で調整」を使います（プリセットを選んだあとの微調整にも使えます）。コマの枠で切りたいときは、全身のまま人物をコマの外へずらしてください。</p>
    </Sheet>
  );
}

// ---------------- パーツ ----------------
function PartPreview({ kind }: { kind: PartKind }) {
  const b = partBounds(kind);
  const size = Math.max(b.w, b.h) + 16;
  const p: PartCloseup = { id: 'pv', pageId: '', panelId: null, characterId: null, kind, x: 0, y: 0, scale: 1, rotation: 0, flipX: false, locked: false };
  return (
    <svg viewBox={`${b.x + b.w / 2 - size / 2} ${b.y + b.h / 2 - size / 2} ${size} ${size}`} className="preview-svg">
      <PartShape p={p} />
    </svg>
  );
}

export function PartKindGrid({ value, onPick }: { value?: PartKind; onPick: (k: PartKind) => void }) {
  return (
    <>
      {PART_GROUPS.map((g) => (
        <div key={g.id}>
          <h3 className="sheet-sub">{g.name}</h3>
          <div className="pick-grid">
            {PART_KINDS.filter((k) => k.group === g.id).map((k) => (
              <button key={k.id} data-tour={`kind-${k.id}`} className={`pick-item ${value === k.id ? 'active' : ''}`} onClick={() => onPick(k.id)}>
                <PartPreview kind={k.id} />
                <span>{k.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

export function PartAddSheet({
  doc,
  onAdd,
  onManage,
  onClose,
  target,
  targetIsOpenPanel,
}: {
  doc: ProjectDoc;
  target: string | null;
  /** 入れる先が「いま開いているコマ」（コマ拡大中） */
  targetIsOpenPanel?: boolean;
  onAdd: (kind: PartKind, characterId: string | null) => void;
  onManage: () => void;
  onClose: () => void;
}) {
  const [who, setWho] = useState<string | null>(null);
  return (
    <Sheet title="パーツを置く" onClose={onClose}>
      <PlaceTarget target={target} openPanel={targetIsOpenPanel} />
      <h3 className="sheet-sub">誰のパーツ？</h3>
      <div className="chip-list">
        {doc.characters.map((c) => (
          <button key={c.id} className={`chip ${who === c.id ? 'active' : ''}`} onClick={() => setWho(c.id)}>
            <span className="chip-id">{c.label}</span>
            {c.name}
          </button>
        ))}
        <button className={`chip ${who === null ? 'active' : ''}`} onClick={() => setWho(null)}>
          <span className="chip-id muted">?</span>未設定
        </button>
        <button className="chip ghost" onClick={onManage}>＋ キャラ登録</button>
      </div>
      <PartKindGrid onPick={(k) => onAdd(k, who)} />
      <p className="hint">表情や細かな形は描きません。表情・動きの詳しい指定はテキストネームに書いてください。</p>
    </Sheet>
  );
}
