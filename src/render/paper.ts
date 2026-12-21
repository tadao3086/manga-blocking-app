// 人物・パーツの「白い部分」の色（1.35.0）。ふだんは白。背景が「シルエット」のコマでは黒く塗る。
// SVGのフィルターはPNG書き出しで効かない環境があるので、色そのものを切り替える。
import { createContext, useContext } from 'react';

export const PaperContext = createContext('#fff');
export const usePaper = () => useContext(PaperContext);
