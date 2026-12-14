// ほかの端末との送り・受け取り（iPhone ⇄ Mac）：ホームの「ほかの端末から届いた作品」と、作品メニューの「ほかの端末へ送る」
import { useCallback, useEffect, useState } from "react";
import {
  deviceDone,
  deviceList,
  fetchPayload,
  groupDeviceItems,
  sendProject,
  thisDevice,
  type DeviceGroup,
  type DevicePayload,
} from "../core/deviceTransfer";
import {
  loadLink,
  loadOrigins,
  rememberOrigin,
  type MmbLink,
} from "../core/mmbLink";
import { migrateProject } from "../core/migrate";
import type { ProjectDoc } from "../core/types";
import { exportProject, findSameProject, saveImported } from "./backup";
import { Icon } from "./Icon";
import { navigate } from "./router";
import { Sheet } from "./Sheet";

const KEEP_DAYS = 7;
const daysLeft = (iso: string) =>
  Math.max(
    0,
    Math.ceil(
      (Date.parse(iso) + KEEP_DAYS * 86400_000 - Date.now()) / 86400_000,
    ),
  );
const sizeLabel = (n: number) =>
  n < 1_000_000
    ? `${Math.max(1, Math.round(n / 1000))}KB`
    : `${(n / 1_000_000).toFixed(1)}MB`;

/** 箱の中身（作品ごと）。つないでいない・電波が無いときは空 */
export function useDeviceBox(link: MmbLink | null) {
  const [groups, setGroups] = useState<DeviceGroup[]>([]);
  const refresh = useCallback(async () => {
    const l = loadLink();
    if (!l) return setGroups([]);
    try {
      setGroups(groupDeviceItems(await deviceList(l), thisDevice().id));
    } catch {
      setGroups([]); // 電波が無い・MANGA MASTER BASE が古いときは黙っておく
    }
  }, []);
  useEffect(() => {
    void refresh();
    const onVis = () =>
      document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [refresh, link?.code]);
  return { groups, refresh };
}

/** ホーム：ほかの端末から届いた作品（届いていなければ何も出さない） */
export function DeviceInboxCard({
  link,
  groups,
  toast,
  onReceived,
}: {
  link: MmbLink | null;
  groups: DeviceGroup[];
  toast: (t: string) => void;
  onReceived: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<{
    g: DeviceGroup;
    doc: ProjectDoc;
    payload: DevicePayload;
    current: string;
  } | null>(null);
  const arrived = groups.filter((g) => !g.mine);
  if (!link || !arrived.length) return null;

  const finish = async (
    g: DeviceGroup,
    doc: ProjectDoc,
    payload: DevicePayload,
    mode: "new" | "overwrite" | "copy",
  ) => {
    setBusy(g.batch);
    try {
      const saved = await saveImported(doc, mode, `（${g.deviceName}から）`);
      if (payload.origin) rememberOrigin(saved.id, payload.origin);
      for (const id of g.ids) await deviceDone(link, id).catch(() => undefined); // 消せなくても7日で消える
      toast(
        mode === "overwrite"
          ? `「${saved.name}」を上書きしました`
          : `「${saved.name}」を受け取りました`,
      );
      setAsk(null);
      onReceived();
      navigate({ name: "project", projectId: saved.id });
    } catch (e) {
      toast((e as Error).message);
      setBusy(null);
    }
  };
  const open = async (g: DeviceGroup) => {
    setBusy(g.batch);
    try {
      const payload = await fetchPayload(link, g);
      const doc = migrateProject(payload.project);
      const same = await findSameProject(doc);
      if (!same) return finish(g, doc, payload, "new");
      setAsk({ g, doc, payload, current: same.name });
      setBusy(null);
    } catch (e) {
      toast((e as Error).message);
      setBusy(null);
    }
  };

  return (
    <>
      <section
        className="mmb-inbox device-inbox"
        aria-label="ほかの端末から届いた作品"
      >
        <div className="mmb-inbox-head">
          <Icon name="download" size={18} />
          <strong>ほかの端末から届いた作品</strong>
          <span className="mmb-count">{arrived.length}</span>
        </div>
        <ul>
          {arrived.map((g) => (
            <li key={g.batch}>
              <span className="mmb-item-text">
                <span className="mmb-item-title">{g.name}</span>
                <small>
                  {g.deviceName}から・{sizeLabel(g.size)}・あと
                  {daysLeft(g.createdAt)}日で自動で消えます
                </small>
              </span>
              {g.complete ? (
                <button
                  className="btn btn-primary btn-small"
                  disabled={!!busy}
                  onClick={() => void open(g)}
                >
                  {busy === g.batch ? "受け取り中…" : "開く"}
                </button>
              ) : (
                <small>届く途中です</small>
              )}
            </li>
          ))}
        </ul>
      </section>
      {ask && (
        <Sheet title="同じ作品があります" onClose={() => setAsk(null)}>
          <p className="hint">
            この端末にも「{ask.current}」があります。{ask.g.deviceName}
            から届いた作品をどう受け取りますか？
          </p>
          <ul className="device-choices">
            <li>
              <b>上書きする</b>：この端末の「{ask.current}
              」を、届いた内容に置きかえます。この端末だけで直した所は消えます。
            </li>
            <li>
              <b>別の作品として追加</b>：今の作品はそのまま残し、「
              {ask.doc.name}（{ask.g.deviceName}から）」として追加します。
            </li>
          </ul>
          <div className="device-choice-btns">
            <button
              className="btn btn-danger"
              disabled={!!busy}
              onClick={() =>
                void finish(ask.g, ask.doc, ask.payload, "overwrite")
              }
            >
              上書きする
            </button>
            <button
              className="btn btn-primary"
              disabled={!!busy}
              onClick={() => void finish(ask.g, ask.doc, ask.payload, "copy")}
            >
              別の作品として追加
            </button>
            <button
              className="btn"
              disabled={!!busy}
              onClick={() => setAsk(null)}
            >
              やめる（届いたまま残す）
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}

/** 作品メニュー：この作品をほかの端末へ送る */
export function DeviceSendSheet({
  doc,
  onClose,
  toast,
  beforeSend,
}: {
  doc: ProjectDoc;
  onClose: () => void;
  toast: (t: string) => void;
  beforeSend: () => Promise<ProjectDoc>;
}) {
  const link = loadLink();
  const me = thisDevice();
  const { groups, refresh } = useDeviceBox(link);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const sent = groups.filter((g) => g.mine);

  return (
    <Sheet title="ほかの端末へ送る" onClose={onClose}>
      {!link ? (
        <div className="device-send">
          <p className="hint">
            「{doc.name}」をファイルにして、もう一方の端末（iPhone・Mac など）へ運びます。
          </p>
          <ol className="mmb-steps">
            <li>下の「この作品をファイルにする」を押す（iPhoneでは共有の画面が開きます。Macではダウンロードに保存されます）</li>
            <li>メール・LINEの自分あてのトーク・iCloud Drive や Google ドライブなどで、自分あてに送る</li>
            <li>もう一方の端末でこのアプリを開き、ホーム右上の「読み込み」でそのファイルを選ぶ</li>
          </ol>
          <p className="hint">
            もう一方の端末に同じ作品があるときは、読み込むときに「上書きする」か「別の作品として残す」かを選べます。
          </p>
          <button
            className="btn btn-primary device-wide"
            disabled={!!busy}
            onClick={async () => {
              setBusy("file");
              try {
                const r = await exportProject(await beforeSend());
                if (r !== "cancelled") toast("作品をファイルにしました");
              } catch (e) {
                toast(`ファイルにできませんでした：${(e as Error).message}`);
              } finally {
                setBusy(null);
              }
            }}
          >
            {busy === "file" ? "ファイルにしています…" : "この作品をファイルにする"}
          </button>
          <p className="footnote">
            自分専用の MANGA MASTER BASE（しっかりコース）とつないでいる人は、ファイルにせずに送れます（ホームのいちばん下から）。
          </p>
        </div>
      ) : (
        <div className="device-send">
          <p className="hint">
            「{doc.name}
            」を、もう一方の端末へ送ります。相手の端末でこのアプリを開くと、ホームに「ほかの端末から届いた作品」と出ます。
            <b>{KEEP_DAYS}日以内</b>
            に受け取ってください（過ぎると消えます）。相手の端末の電源は切れていても大丈夫です。
          </p>
          <p className="hint">
            受け取る端末も、MANGA MASTER BASE とつないでおいてください。
          </p>
          <button
            className="btn btn-primary device-wide"
            disabled={!!busy}
            onClick={async () => {
              setBusy("準備しています…");
              setDone(false);
              try {
                const cur = await beforeSend();
                const origin = loadOrigins()[cur.id];
                await sendProject(
                  link,
                  {
                    app: "manga-name-tool",
                    kind: "blocking-project",
                    project: cur,
                    origin,
                  },
                  cur.name,
                  (i, n) =>
                    setBusy(
                      n > 1 ? `送っています…（${i}/${n}）` : "送っています…",
                    ),
                );
                setDone(true);
                toast(`「${cur.name}」を送りました`);
                void refresh();
              } catch (e) {
                toast((e as Error).message);
              } finally {
                setBusy(null);
              }
            }}
          >
            <Icon name="upload" size={18} /> {busy ?? "この作品を送る"}
          </button>
          <p className="footnote">いまの端末：{me.name}</p>
          {done && (
            <p className="device-ok">
              ✓
              送りました。もう一方の端末でこのアプリを開いて、ホームの「ほかの端末から届いた作品」から受け取ってください。
            </p>
          )}
          {sent.length > 0 && (
            <div className="device-sent">
              <strong>この端末から送って、まだ受け取られていないもの</strong>
              <ul>
                {sent.map((g) => (
                  <li key={g.batch}>
                    <span className="mmb-item-text">
                      <span className="mmb-item-title">{g.name}</span>
                      <small>
                        あと{daysLeft(g.createdAt)}日で自動で消えます
                      </small>
                    </span>
                    <button
                      className="btn btn-small"
                      disabled={!!busy}
                      onClick={async () => {
                        setBusy("取り消しています…");
                        try {
                          for (const id of g.ids) await deviceDone(link, id);
                          toast("送るのを取り消しました");
                        } catch (e) {
                          toast((e as Error).message);
                        }
                        setBusy(null);
                        void refresh();
                      }}
                    >
                      取り消す
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
