import { setStep } from "./game/turtle.js";

export function bindUi({
  runner,
  workspace,
  scene,
  turtle,
  onToggleLang = () => {},
  doc = document,
}) {
  const $ = (id) => doc.getElementById(id);
  const play = $("play");
  const stop = $("stop");

  play.addEventListener("click", () => runner.run());
  stop.addEventListener("click", () => {
    runner.stop();
    scene.resetScene();
    // Disabling the focused button would drop keyboard focus to <body>.
    if (doc.activeElement === stop) play.focus();
    stop.disabled = true;
  });
  $("undo").addEventListener("click", () => workspace.undo(false));
  $("redo").addEventListener("click", () => workspace.undo(true));

  const applySpeed = (value) => runner.setSpeed(55 - Number(value));
  const applyStep = (value) => {
    setStep(turtle, Number(value));
    $("passo-valor").textContent = value;
  };
  $("velocidade").addEventListener("input", (e) => applySpeed(e.target.value));
  $("passo").addEventListener("input", (e) => applyStep(e.target.value));

  const preloader = $("preloader");
  setTimeout(() => {
    preloader.style.opacity = "0";
    setTimeout(() => {
      preloader.style.visibility = "hidden";
    }, 500);
  }, 1000);

  // The welcome dialog is modal: keep keyboard focus out of the app behind it
  // until it is dismissed (Start or Escape), then hand focus to Run.
  const welcome = $("welcome");
  const behindWelcome = [...welcome.parentElement.children].filter(
    (el) => el !== welcome,
  );
  const setInert = (on) => behindWelcome.forEach((el) => (el.inert = on));
  const closeWelcome = () => {
    if (welcome.style.display === "none") return;
    welcome.style.display = "none";
    setInert(false);
    play.focus();
  };
  if (welcome.style.display !== "none") setInert(true);
  $("start").addEventListener("click", closeWelcome);
  welcome.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeWelcome();
  });
  $("lang")?.addEventListener("click", onToggleLang);

  const setRunning = (running) => {
    // After a run ends, Stop stays enabled so it can reset the drawing.
    if (running) stop.disabled = false;
    // Disabling the focused Run button would drop keyboard focus to <body>.
    if (running && doc.activeElement === play) stop.focus();
    play.disabled = running;
  };
  setRunning(false);
  stop.disabled = true;
  applySpeed($("velocidade").value);
  applyStep($("passo").value);
  return { setRunning };
}
