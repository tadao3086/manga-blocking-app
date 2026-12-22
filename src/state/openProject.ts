// いま画面で開いている作品（クラウド保存が、編集中の作品を上書きしないために見る）
import type { ProjectStore } from './projectStore';

let open: ProjectStore | null = null;
export const openProject = () => open;
export function setOpenProject(s: ProjectStore | null) {
  open = s;
}
