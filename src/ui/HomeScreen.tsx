import { useEffect, useRef, useState } from 'react';
import { APP_VERSION } from '../core/constants';
import { BUILD_ID, checkForUpdate, getPwaState, subscribePwa } from '../pwa';
import { createProject } from '../core/ops';
import type { ProjectDoc } from '../core/types';
import { PageThumb } from '../render/PageArt';
import { cleanUnderlays, removeUnderlaysOf } from '../storage/underlayDb';
import { cleanFinish, removeFinishOf } from '../storage/finishDb';
import { loadLink } from '../core/mmbLink';
import { useCloud } from '../state/cloud';
import { cloudLine, CloudNotice } from './CloudSave';
import { deleteProject, getAllMeta, loadAllProjects, saveProject, type MetaRecord } from '../storage/db';
import { exportProject, findSameProject, readProjectFile, saveImported } from './backup';
import { BackupReminder, remindersFor } from './BackupReminder';
import { Icon } from './Icon';
import { NavBand } from './NavBand';
import { FlowBar } from './FlowBar';
import { COURSES, courseById, type Course } from '../core/lessons';
import { unseenNews, type NewsItem } from '../core/news';
import { Welcome } from './Welcome';
import { loadNewsSeen, loadRecommend, saveNewsSeen, setWelcomeDone, welcomeDone } from './onboardingState';
import { loadDoneCourses } from './tutorialState';
import { startCourse as startCourseNow } from './courseStart';
import { navigate } from './router';
import { ConfirmSheet, Sheet, TextInputSheet } from './Sheet';
import { MmbInboxCard, MmbLinkSheet, useMmbInbox } from './MmbLink';
import { DeviceInboxCard, useDeviceBox } from './DeviceTransfer';
import { SAMPLE_PROJECT_FILES, isSampleProject, oldSampleProjects, sampleFromRaw } from '../core/samples';
import { addDefaultPuppets } from '../core/puppets';
import { UpdateNotice } from './UpdateNotice';

export function HomeScreen({ toast }: { toast: (t: string) => void }) {
  const [projects, setProjects] = useState<ProjectDoc[] | null>(null);
  const [sheet, setSheet] = useState<
    | null
    | { kind: 'new' }
    | { kind: 'menu' | 'delete' | 'rename'; doc: ProjectDoc }
    | { kind: 'import-conflict'; doc: ProjectDoc; current: { name: string; updatedAt: number } }
  >(null);
  const [meta, setMeta] = useState<Map<string, MetaRecord>>(new Map());
  const fileRef = useRef<HTMLInputElement>(null);
  const [courses, setCourses] = useState(false);
  const mmb = useMmbInbox();
  const box = useDeviceBox(mmb.link);
  const [linkSheet, setLinkSheet] = useState(false);
  const cloud = useCloud();
  const [sampleDel, setSampleDel] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const addSamples = async () => {
    if (sampleBusy) return;
    setSampleBusy(true);
    try {
      const now = Date.now();
      // 先頭のファイルがいちばん上に並ぶよう、先頭ほど新しくする
      for (let i = SAMPLE_PROJECT_FILES.length - 1; i >= 0; i--) {
        const res = await fetch(SAMPLE_PROJECT_FILES[i]);
        if (!res.ok) throw new Error('fetch');
        await saveProject(sampleFromRaw(await res.json(), now + (SAMPLE_PROJECT_FILES.length - 1 - i)));
      }
      toast('サンプル作品「作る側へ」を入れました');
      reload();
    } catch {
      toast('サンプルを読み込めませんでした（通信を確かめてください）');
    } finally {
      setSampleBusy(false);
    }
  };
  const startCourse = async (c: Course) => {
    setCourses(false);
    await startCourseNow(c);
  };
  const [pwa, setPwa] = useState(getPwaState());
  useEffect(() => subscribePwa(setPwa), []);

  const reload = () => {
    loadAllProjects().then((all) => {
      setProjects(all);
      // 消した作品・ページの下敷きを片づける（失敗しても困らない）
      cleanUnderlays(all, !!loadLink()).catch((e) => console.error('underlay clean failed', e));
      cleanFinish(all.map((p) => p.id), !!loadLink()).catch((e) => console.error('finish clean failed', e));
    }).catch(() => setProjects([]));
    getAllMeta().then(setMeta).catch(() => undefined);
  };
  // 開いたとき・ほかの端末の変更を取り込んだとき
  useEffect(() => {
    reload();
  }, [cloud.applied.n]);
  // 古い版のサンプル（てんてこ舞い・空とぶ配達便など）が残っていたら消して、「作る側へ」に入れ替える
  const [oldChecked, setOldChecked] = useState(false);
  useEffect(() => {
    if (!projects || oldChecked) return;
    setOldChecked(true);
    const old = oldSampleProjects(projects);
    if (!old.length) return;
    void (async () => {
      for (const p of old) await deleteProject(p.id);
      if (!projects.some((p) => isSampleProject(p) && !old.includes(p))) await addSamples();
      else reload();
    })();
  }, [projects, oldChecked]);

  // はじめての案内（作品がまだない端末だけ）と、新機能のお知らせ（更新のあと1回だけ）
  const [welcome, setWelcome] = useState(false);
  const [news, setNews] = useState<NewsItem | null>(null);
  const [recommend, setRecommend] = useState(loadRecommend);
  const decided = useRef(false);
  useEffect(() => {
    if (!projects || decided.current) return;
    decided.current = true;
    if (!welcomeDone()) {
      // 開いた時点で「見た」にする（途中で閉じても、2回目からは自動で開かない）
      setWelcomeDone();
      if (projects.length === 0) {
        saveNewsSeen(APP_VERSION);
        setWelcome(true);
        return;
      }
    }
    setNews(unseenNews(loadNewsSeen()));
  }, [projects]);
  const closeNews = () => {
    saveNewsSeen(APP_VERSION);
    setNews(null);
  };

  const fmt = (t: number) =>
    new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="screen">
      <header className="topbar">
        <div className="topbar-title">
          <span className="app-name">MANGA BLOCKING</span>
        </div>
        <button className="btn btn-small" onClick={() => navigate({ name: 'guide' })}>
          <Icon name="info" size={18} />
          書き方
        </button>
        <button className="btn btn-small" onClick={() => fileRef.current?.click()}>
          <Icon name="upload" size={18} />
          読み込み
        </button>
      </header>

      <main className="scroll-area">
        <UpdateNotice />
        <FlowBar here={3} />
        <CloudNotice onOpen={() => setLinkSheet(true)} />
        <MmbInboxCard link={mmb.link} items={mmb.items} error={mmb.error} toast={toast} onReceived={() => void mmb.refresh()} />
        <DeviceInboxCard link={mmb.link} groups={box.groups} toast={toast} onReceived={() => void box.refresh()} />
        {projects && !mmb.link && <BackupReminder items={remindersFor(projects.filter((p) => !isSampleProject(p)), meta)} toast={toast} onChanged={reload} />}
        {projects && projects.length > 0 && (() => {
          const latest = projects.reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a));
          return <NavBand doc={latest} prefix={`続き：${latest.name}`} toast={toast} />;
        })()}
        {(() => {
          const done = loadDoneCourses();
          const n = COURSES.filter((c) => done.has(c.id)).length;
          return (
            <button className="tutorial-start" onClick={() => setCourses(true)}>
              <Icon name="info" size={20} />
              <span className="tutorial-start-text">
                <strong>
                  チュートリアル <em>{n} / {COURSES.length}</em>
                </strong>
                <span className="tut-progress" aria-hidden="true">
                  <i style={{ width: `${(n / COURSES.length) * 100}%` }} />
                </span>
                <small>{n === COURSES.length ? '全部できた！いつでも復習できます' : recommend && !done.has(recommend) ? `おすすめ：「${courseById(recommend).name}」から` : '基本の操作を素材ごとに練習（人物・パーツ・吹き出し・コマ・ページ）'}</small>
              </span>
            </button>
          );
        })()}
        <div className="home-list">
          <button className="project-card project-new" onClick={() => setSheet({ kind: 'new' })}>
            <Icon name="plus" size={30} />
            <span>新しい作品</span>
          </button>
          {projects?.map((p) => {
            const first = p.pages[p.pageOrder[0]];
            return (
              <div key={p.id} className="project-card">
                <button
                  className="project-open"
                  onClick={() => navigate({ name: 'project', projectId: p.id })}
                  aria-label={`${p.name}を開く`}
                >
                  <div className="project-thumb">{first && <PageThumb doc={p} page={first} />}</div>
                  <div className="project-meta">
                    <div className="project-name">
                      {isSampleProject(p) && <span className="sample-badge">サンプル</span>}
                      {p.name}
                    </div>
                    <div className="project-sub">
                      {p.pageOrder.length}ページ ・ {fmt(p.updatedAt)}
                    </div>
                  </div>
                </button>
                <button className="icon-btn" aria-label="作品メニュー" onClick={() => setSheet({ kind: 'menu', doc: p })}>
                  <Icon name="more" />
                </button>
              </div>
            );
          })}
        </div>
        {projects && projects.length === 0 && (
          <div className="sample-card">
            <strong>はじめてなら、サンプル作品で試せます</strong>
            <p>コマ割り・人物・吹き出し（セリフ入り）までできた見本「作る側へ」（1ページ・4コマ）を入れます。書き出しや作画AIへの渡し方を、そのまま試せます。いらなくなったら、ボタン1つでまとめて消せます。</p>
            <div className="sample-actions">
              <button className="btn btn-small btn-primary" disabled={sampleBusy} onClick={() => void addSamples()}>
                サンプル作品で試す
              </button>
              <button className="btn btn-small" onClick={() => setSheet({ kind: 'new' })}>
                新しく作る
              </button>
            </div>
          </div>
        )}
        {projects && projects.some(isSampleProject) && (
          <div className="sample-card sample-card-small">
            <span>サンプル作品が入っています（{projects.filter(isSampleProject).length}つ）</span>
            <button className="btn btn-small" onClick={() => setSampleDel(true)}>
              <Icon name="trash" size={16} />
              サンプルをまとめて消す
            </button>
          </div>
        )}
        {projects && projects.length === 0 && pwa.standalone && (
          <div className="notice-card">
            <strong>Safariで作った作品は、ここには出てきません</strong>
            <p>iPhoneでは、Safariとホーム画面のアプリで保存場所が別になります。Safariで作品のバックアップを書き出し、ここで右上の「読み込み」から読み込むと移せます。</p>
            <button className="btn btn-small" onClick={() => navigate({ name: 'guide' })}>
              くわしい手順（書き方ガイド）
            </button>
          </div>
        )}
        <button className={`mmb-entry ${mmb.link ? 'on' : ''}`} onClick={() => setLinkSheet(true)}>
          <Icon name={mmb.link ? 'check' : 'plus'} size={16} />
          {mmb.link ? `クラウド保存：${cloudLine(cloud)}` : 'MANGA MASTER BASE との受け渡し・クラウド保存'}
        </button>
        {projects && projects.length > 0 && !projects.some(isSampleProject) && (
          <button className="text-link sample-add" disabled={sampleBusy} onClick={() => void addSamples()}>
            サンプル作品を入れる
          </button>
        )}
        <p className="footnote">
          {mmb.link ? (
            <>作品は、この端末と、つないだMANGA MASTER BASEの両方に自動で保存されます。アイコンを消す前は、すぐ上の「クラウド保存」が「保存済み」になっているか確かめてください。</>
          ) : (
            <>
          作品データはこの端末のブラウザ内だけに保存されます。
          <br />
          大切な作品は、作品の「…」メニューの「バックアップを書き出す」で保存してください（7日たつとお知らせします）。
          <br />
          <b>ホーム画面のアイコンを削除すると、作品もいっしょに消えます</b>（アイコンを新しくするために入れ替えるときも同じです）。入れ替える前に、バックアップを書き出してください。
            </>
          )}
          <br />
          バージョン {APP_VERSION}
          {pwa.latest && pwa.latest.version !== APP_VERSION ? `（最新：${pwa.latest.version}）` : pwa.latest ? '（最新です）' : ''}
          {pwa.standalone ? '・ホーム画面のアプリ' : ''}
          <br />
          <button
            className="btn btn-small"
            onClick={async () => {
              const l = await checkForUpdate();
              if (!l) toast('確認できませんでした（オフラインかもしれません）');
              else if (l.build === BUILD_ID) toast(`最新の版です（${l.version}）`);
              else toast(`新しい版（${l.version}）を受け取っています…`);
            }}
          >
            更新を確認
          </button>
        </p>
      </main>

      {courses && (
        <Sheet title="チュートリアル" onClose={() => setCourses(false)}>
          {(() => {
            const done = loadDoneCourses();
            const n = COURSES.filter((c) => done.has(c.id)).length;
            return (
              <>
                <div className="course-head">
                  <strong>はじめの{COURSES.length}つ</strong>
                  <span>
                    {n} / {COURSES.length} できた
                  </span>
                </div>
                <span className="tut-progress big" aria-hidden="true">
                  <i style={{ width: `${(n / COURSES.length) * 100}%` }} />
                </span>
                <p className="sheet-text">上から順がおすすめ。どのコースも練習用の作品で始めます（あとで消してOK）。</p>
                <div className="menu-list">
                  {COURSES.map((c, k) => (
                    <button key={c.id} className={`menu-item course-item ${done.has(c.id) ? 'done' : ''} ${recommend === c.id && !done.has(c.id) ? 'rec' : ''}`} onClick={() => void startCourse(c)}>
                      <span className="course-no">{done.has(c.id) ? '✓' : k + 1}</span>
                      <span className="course-text">
                        <strong>
                          {c.name}
                          {recommend === c.id && !done.has(c.id) && <em className="course-rec">おすすめ</em>}
                        </strong>
                        <small>
                          {c.summary}（約{c.minutes}分）
                        </small>
                      </span>
                    </button>
                  ))}
                  <button
                    className="menu-item"
                    onClick={() => {
                      setCourses(false);
                      setWelcome(true);
                    }}
                  >
                    <Icon name="info" /> はじめての案内を見る
                  </button>
                </div>
              </>
            );
          })()}
        </Sheet>
      )}
      {welcome && (
        <Welcome
          onDone={(course) => {
            setWelcome(false);
            saveNewsSeen(APP_VERSION);
            setRecommend(loadRecommend());
            if (course) void startCourseNow(courseById(course));
          }}
        />
      )}
      {news && !welcome && !courses && (
        <div className="news-card" role="dialog" aria-label="新機能のお知らせ">
          <span className="news-badge">NEW</span>
          <div className="news-title">{news.title}</div>
          <p className="news-body">{news.body}</p>
          <div className="news-actions">
            <button className="btn btn-small" onClick={closeNews}>
              閉じる
            </button>
            {news.action === 'courses' && (
              <button
                className="btn btn-small btn-primary"
                onClick={() => {
                  closeNews();
                  setCourses(true);
                }}
              >
                {news.actionLabel ?? '見てみる'}
              </button>
            )}
          </div>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            const doc = await readProjectFile(f);
            const same = await findSameProject(doc);
            if (same) {
              // 同じ作品がすでにある：上書きするか、別の作品として残すかを選んでもらう
              setSheet({ kind: 'import-conflict', doc, current: same });
              return;
            }
            const saved = await saveImported(doc, 'new');
            toast(`「${saved.name}」を読み込みました`);
            reload();
          } catch (err) {
            toast((err as Error).message);
          }
        }}
      />

      {linkSheet && <MmbLinkSheet onClose={() => setLinkSheet(false)} onChanged={() => void mmb.refresh()} toast={toast} />}
      {sheet?.kind === 'new' && (
        <TextInputSheet
          title="新しい作品"
          initial=""
          placeholder="作品名（例：作る側へ 第1話）"
          okLabel="作成"
          onClose={() => setSheet(null)}
          onOk={async (name) => {
            // パペットマン2人を、最初から登録しておく
            const doc = addDefaultPuppets(createProject(name));
            await saveProject(doc);
            navigate({ name: 'project', projectId: doc.id });
          }}
        />
      )}
      {sheet?.kind === 'menu' && (
        <Sheet title={sheet.doc.name} onClose={() => setSheet(null)}>
          <div className="menu-list">
            <button className="menu-item" onClick={() => navigate({ name: 'export', projectId: sheet.doc.id })}>
              <Icon name="upload" /> 書き出し（作画AI用の画像ネーム）
            </button>
            <button
              className="menu-item"
              onClick={async () => {
                const doc = sheet.doc;
                setSheet(null);
                const r = await exportProject(doc);
                if (r !== 'cancelled') toast('バックアップを書き出しました');
                reload();
              }}
            >
              <Icon name="download" /> バックアップを書き出す
            </button>
            <button className="menu-item" onClick={() => setSheet({ kind: 'rename', doc: sheet.doc })}>
              <Icon name="edit" /> 名前を変更
            </button>
            <button className="menu-item danger" onClick={() => setSheet({ kind: 'delete', doc: sheet.doc })}>
              <Icon name="trash" /> 作品を削除
            </button>
          </div>
        </Sheet>
      )}
      {sheet?.kind === 'import-conflict' && (
        <Sheet title="同じ作品がすでにあります" onClose={() => setSheet(null)}>
          <p className="sheet-text">
            「{sheet.current.name}」がこの端末にあります。読み込むファイルをどう扱いますか？
            <br />
            <small>
              端末の作品：{fmt(sheet.current.updatedAt)} に更新　／　ファイル：{fmt(sheet.doc.updatedAt)} に保存
            </small>
          </p>
          {sheet.doc.updatedAt < sheet.current.updatedAt && (
            <p className="sheet-text warn">
              <strong>ファイルのほうが古いです。</strong>上書きすると、端末で後から加えた変更が消えます。
            </p>
          )}
          <div className="menu-list">
            <button
              className="menu-item"
              onClick={async () => {
                const saved = await saveImported(sheet.doc, 'copy');
                setSheet(null);
                toast(`「${saved.name}」として読み込みました`);
                reload();
              }}
            >
              <Icon name="copy" /> 別の作品として残す（おすすめ）
            </button>
            <button
              className="menu-item danger"
              onClick={async () => {
                const saved = await saveImported(sheet.doc, 'overwrite');
                setSheet(null);
                toast(`「${saved.name}」を上書きしました`);
                reload();
              }}
            >
              <Icon name="upload" /> 端末の作品を上書きする
            </button>
            <button className="menu-item" onClick={() => setSheet(null)}>
              やめる
            </button>
          </div>
        </Sheet>
      )}
      {sheet?.kind === 'rename' && (
        <TextInputSheet
          title="名前を変更"
          initial={sheet.doc.name}
          okLabel="変更"
          onClose={() => setSheet(null)}
          onOk={async (name) => {
            await saveProject({ ...sheet.doc, name, updatedAt: Date.now() });
            reload();
          }}
        />
      )}
      {sampleDel && projects && (
        <ConfirmSheet
          title="サンプルをまとめて消す"
          message={
            <>
              「サンプル」の印が付いた作品（{projects.filter(isSampleProject).length}つ）を消します。
              <br />
              自分で作った作品は消えません。サンプルを書きかえていた場合、その変更も消えます。
            </>
          }
          okLabel="まとめて消す"
          danger
          onClose={() => setSampleDel(false)}
          onOk={async () => {
            for (const p of projects.filter(isSampleProject)) await deleteProject(p.id);
            setSampleDel(false);
            toast('サンプル作品を消しました');
            reload();
          }}
        />
      )}
      {sheet?.kind === 'delete' && (
        <ConfirmSheet
          title="作品を削除"
          message={
            <>
              「{sheet.doc.name}」を削除します。
              <br />
              {mmb.link && <>つないでいるほかの端末と、クラウドからも消えます。</>}
              <strong>元に戻せません。</strong>必要ならバックアップを書き出してから削除してください。
            </>
          }
          okLabel="削除する"
          danger
          onClose={() => setSheet(null)}
          onOk={async () => {
            await deleteProject(sheet.doc.id);
            await Promise.all([removeFinishOf(sheet.doc.id), removeUnderlaysOf(sheet.doc.id)]).catch((e) => console.error('clean failed', e));
            toast('削除しました');
            reload();
          }}
        />
      )}
    </div>
  );
}
