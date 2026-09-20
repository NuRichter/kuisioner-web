/**
 * Titik masuk khusus pengujian antarmuka. Dipakai oleh scripts/ui-test.mjs untuk
 * membundel alur responden tanpa CSS, lalu menjalankannya di dalam jsdom.
 * Berkas ini tidak ikut pada build produksi.
 */
import ReactDOM from "react-dom/client";
import { Questionnaire } from "../src/pages/respondent/Questionnaire";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(<Questionnaire />);
